import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { TESTER_EMAIL, isTesterEmail } from './testerAccount.js';
import { emailProblem } from './emailShape.js';

// Sign-in with a code sent by email: the student types their address, gets a
// 6-digit code, types it in, and is signed in to the account with that email
// (or a new one), whether they first signed up with Google or a password.
// Useful on a shared computer where they will not sign in to Google.
//
// Sign-up with a password goes through the same code: the account is created
// only after the student proves the address is theirs.
//
// The logic here only talks to the small `Deps` below; api/_lib/routes/emailCode.ts wires it
// to Firestore, Firebase Auth and the email sender.

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
/** Shortest wait between two codes for one address. */
const RESEND_GAP_MS = 60 * 1000;
/** Codes one address can be sent in an hour: a wrong address cannot be flooded. */
const SENDS_PER_HOUR = 5;
/** Codes one network can ask for in an hour: a whole class on one connection still fits. */
const IP_SENDS_PER_HOUR = 30;
/**
 * Codes the whole site may send in an hour. Someone with many IP addresses
 * passes the network limit above every time; this is what stops them using
 * the site to flood inboxes or burn the email allowance. Counted over
 * ALL_SENDS_SHARDS documents so a busy minute does not jam one of them.
 */
const ALL_SENDS_PER_HOUR = 150;
const ALL_SENDS_SHARDS = 10;
/**
 * Wrong codes one address may have in a day, across all its codes. Without
 * it, five codes an hour with five tries each let a stranger make 600 guesses
 * a day at someone's account; with it, 20, about a 1-in-50,000 chance a day.
 * A student who mistypes a few times never gets near it.
 */
const WRONG_CODES_PER_DAY = 20;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const TOO_MANY_TODAY = 'Too many wrong codes were tried for this email today. Try again tomorrow, or sign in with Google or your password.';

/** The wrong codes counted for an address in the current 24 hours. */
function wrongToday(cur: Doc | null, now: number): { failWindowStart: number; fails: number } {
  const start = Number(cur?.failWindowStart);
  if (!cur || !Number.isFinite(start) || now - start >= DAY) return { failWindowStart: now, fails: 0 };
  return { failWindowStart: start, fails: Number(cur.fails) || 0 };
}

type Doc = Record<string, unknown>;

/**
 * One read-modify-write on one document, all or nothing (a Firestore
 * transaction in production). `next` undefined leaves the document as it is,
 * null deletes it, an object replaces it. Throwing inside `fn` changes nothing.
 */
export type Update = <R>(
  collection: 'email_codes' | 'email_code_ips',
  key: string,
  fn: (current: Doc | null) => { next: Doc | null | undefined; result: R },
) => Promise<R>;

export interface Deps {
  update: Update;
  send: (email: string, code: string) => Promise<void>;
  /**
   * Why a code should not go to this address (a throwaway inbox service, a
   * domain that takes no mail), or null. Asked before anything is counted, so
   * a bad address spends no limit and no email (api/_lib/emailDomain.ts).
   */
  mailbox: (email: string) => Promise<string | null>;
  auth: {
    getUserByEmail(email: string): Promise<{ uid: string; disabled: boolean; emailVerified: boolean } | null>;
    /** Creates an account for an address the student has just proved is theirs, with a password when they chose one. */
    createUser(email: string, password?: string): Promise<string>;
    /**
     * Marks an unconfirmed account's email as proven. Its old password was
     * never proven to be the owner's, so it becomes `password` when they chose
     * one, or one nobody knows, and every other session on the account is ended.
     */
    claim(uid: string, password?: string): Promise<void>;
    createCustomToken(uid: string): Promise<string>;
  };
  now: () => number;
}

/** An error the student should see, with the HTTP status to send it with. */
export class CodeError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Document ids are hashes, so no email address or network address is stored as a key. */
const keyFor = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 40);

const hashCode = (salt: string, code: string) => createHash('sha256').update(`${salt}:${code}`).digest('hex');

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

function normalizeEmail(raw: unknown): string {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  // The same check as the sign-in form (api/_lib/emailShape.ts): "name@gmail"
  // or "name@gmial.com" is answered with the likely address, before any limit.
  const problem = emailProblem(email);
  if (problem) throw new CodeError(400, problem);
  // Staff and learning-centre accounts use made-up addresses that cannot
  // receive email, and have sign-ins of their own. Never mint a token for them.
  if (email.endsWith('@writeready.internal')) throw new CodeError(400, 'Staff sign in on their own portal.');
  if (email.endsWith('@writeready.student')) throw new CodeError(400, 'Learning centre students sign in on the Student tab.');
  return email;
}

/** Sends a fresh code to `rawEmail`. Answers the same whether or not an account exists. */
export async function sendCode(deps: Deps, rawEmail: unknown, ip: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  const refused = await deps.mailbox(email);
  if (refused) throw new CodeError(400, refused);
  const now = deps.now();

  await deps.update('email_code_ips', keyFor(`ip:${ip || 'unknown'}`), (cur) => {
    const fresh = !cur || now - Number(cur.windowStart) >= HOUR;
    const count = fresh ? 0 : Number(cur.count) || 0;
    if (count >= IP_SENDS_PER_HOUR) {
      throw new CodeError(429, 'Too many codes were asked for from this network. Try again in an hour.');
    }
    return { next: { windowStart: fresh ? now : Number(cur!.windowStart), count: count + 1 }, result: undefined };
  });

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const salt = randomBytes(16).toString('hex');
  const key = keyFor(email);
  const previous = await deps.update('email_codes', key, (cur) => {
    // No new code once today's wrong codes are used up: each one is more guesses.
    const wrong = wrongToday(cur, now);
    if (wrong.fails >= WRONG_CODES_PER_DAY) throw new CodeError(429, TOO_MANY_TODAY);
    if (cur && now - Number(cur.lastSentAt) < RESEND_GAP_MS) {
      throw new CodeError(429, 'A code was just sent. Wait a minute before asking for another.');
    }
    const fresh = !cur || now - Number(cur.windowStart) >= HOUR;
    const sends = fresh ? 0 : Number(cur.sends) || 0;
    if (sends >= SENDS_PER_HOUR) throw new CodeError(429, 'Too many codes for this email. Try again in an hour.');
    // Only a salted hash of the code is stored. A new code replaces the old one.
    return {
      next: {
        codeHash: hashCode(salt, code),
        salt,
        expiresAt: now + CODE_TTL_MS,
        attempts: 0,
        lastSentAt: now,
        windowStart: fresh ? now : Number(cur!.windowStart),
        sends: sends + 1,
        ...wrong,
      },
      result: cur,
    };
  });

  try {
    const shard = Math.floor(Math.random() * ALL_SENDS_SHARDS);
    const hour = Math.floor(now / HOUR);
    const perShard = Math.ceil(ALL_SENDS_PER_HOUR / ALL_SENDS_SHARDS);
    await deps.update('email_code_ips', keyFor(`all:${shard}`), (cur) => {
      const count = cur && Number(cur.hour) === hour ? Number(cur.count) || 0 : 0;
      if (count >= perShard) {
        throw new CodeError(429, 'Too many sign-in emails are being sent right now. Try again later, or sign in with Google or your password.');
      }
      return { next: { hour, count: count + 1 }, result: undefined };
    });
    await deps.send(email, code);
  } catch (e) {
    // The email never left: give back this send, so the student is not made to wait.
    await deps.update('email_codes', key, () => ({ next: previous ?? null, result: undefined })).catch(() => {});
    if (e instanceof CodeError) throw e;
    throw new CodeError(502, 'We could not send the email. Check the address and try again.');
  }
}

const MIN_PASSWORD = 6;
const MAX_PASSWORD = 128;

/**
 * Checks the code and returns a Firebase custom token for the account with
 * that email. Sign-up passes the password the student chose: the account is
 * only created once the code proves the address is theirs. So does password
 * sign-in to an account whose email was never confirmed. `created` says
 * whether a new account was made; an address that already had a confirmed
 * one is simply signed in, and its password is left as it was.
 */
export async function verifyCode(
  deps: Deps,
  rawEmail: unknown,
  rawCode: unknown,
  rawPassword?: unknown,
): Promise<{ token: string; created: boolean }> {
  const email = normalizeEmail(rawEmail);
  const code = typeof rawCode === 'string' ? rawCode.replace(/\s/g, '') : '';
  if (!/^\d{6}$/.test(code)) throw new CodeError(400, 'Enter the 6-digit code from the email.');
  // Checked before the code is used, so a password that is too short does not cost the code.
  let password: string | undefined;
  if (rawPassword !== undefined) {
    password = typeof rawPassword === 'string' ? rawPassword : '';
    if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
      throw new CodeError(400, `Choose a password of at least ${MIN_PASSWORD} characters.`);
    }
  }
  const now = deps.now();

  type Outcome = { kind: 'missing' | 'expired' | 'locked' | 'lockedToday' | 'ok' } | { kind: 'wrong'; left: number; today: boolean };
  const outcome = await deps.update<Outcome>('email_codes', keyFor(email), (cur) => {
    if (!cur || typeof cur.codeHash !== 'string') return { next: undefined, result: { kind: 'missing' } };
    const wrong = wrongToday(cur, now);
    // What stays after a code is used up: the sending limits and today's
    // wrong codes, not the code.
    const limits = { lastSentAt: cur.lastSentAt, windowStart: cur.windowStart, sends: cur.sends, ...wrong };
    if (wrong.fails >= WRONG_CODES_PER_DAY) return { next: undefined, result: { kind: 'lockedToday' } };
    if (now > Number(cur.expiresAt)) return { next: limits, result: { kind: 'expired' } };
    const attempts = Number(cur.attempts) || 0;
    if (attempts >= MAX_ATTEMPTS) return { next: undefined, result: { kind: 'locked' } };
    if (sameHash(hashCode(String(cur.salt), code), cur.codeHash)) return { next: limits, result: { kind: 'ok' } };
    const leftOnCode = MAX_ATTEMPTS - attempts - 1;
    const leftToday = WRONG_CODES_PER_DAY - wrong.fails - 1;
    return {
      next: { ...cur, attempts: attempts + 1, failWindowStart: wrong.failWindowStart, fails: wrong.fails + 1 },
      result: { kind: 'wrong', left: Math.min(leftOnCode, leftToday), today: leftToday <= 0 },
    };
  });

  switch (outcome.kind) {
    case 'missing':
      throw new CodeError(400, 'Ask for a code first.');
    case 'expired':
      throw new CodeError(400, 'This code has expired. Ask for a new one.');
    case 'locked':
      throw new CodeError(429, 'Too many wrong tries. Ask for a new code.');
    case 'lockedToday':
      throw new CodeError(429, TOO_MANY_TODAY);
    case 'wrong':
      if (outcome.left <= 0 && outcome.today) throw new CodeError(429, TOO_MANY_TODAY);
      throw new CodeError(
        400,
        outcome.left > 0
          ? `That code is not right. ${outcome.left} ${outcome.left === 1 ? 'try' : 'tries'} left.`
          : 'That code is not right. Ask for a new one.',
      );
  }

  const existing = await deps.auth.getUserByEmail(email);
  let uid: string;
  if (existing) {
    if (existing.disabled) throw new CodeError(403, 'This account is switched off. Message us on Telegram.');
    uid = existing.uid;
    // They just proved the address is theirs. Whoever set the password of an
    // unconfirmed account may not have been them (anyone can make one through
    // Firebase's public sign-up address), so that password does not survive.
    if (!existing.emailVerified) await deps.auth.claim(uid, password);
  } else {
    uid = await deps.auth.createUser(email, password);
  }
  return { token: await deps.auth.createCustomToken(uid), created: !existing };
}

/**
 * The shared test account's password: a secret set in Vercel as
 * TESTER_PASSWORD, never written in the code. Without it (or with one shorter
 * than MIN_TESTER_PASSWORD) the test account is switched off, so a fresh
 * deployment or a preview has no back door. It used to be a fixed word in this
 * file, which let anyone who guessed it sign in on the live site with no code.
 */
const MIN_TESTER_PASSWORD = 12;
/** Wrong test-account passwords one network may try in an hour. */
const TESTER_FAILS_PER_HOUR = 5;

function testerPassword(): string {
  const secret = process.env.TESTER_PASSWORD ?? '';
  return secret.length >= MIN_TESTER_PASSWORD ? secret : '';
}

function samePassword(secret: string, given: string): boolean {
  const a = createHash('sha256').update(secret).digest();
  const b = createHash('sha256').update(given).digest();
  return timingSafeEqual(a, b);
}

/**
 * Signs in the shared test account with its password and no emailed code,
 * making it the first time (see api/_lib/testerAccount.ts). Anything else is
 * refused, so this is no way into any other account. It is signed in with a
 * custom token, so it keeps working even if someone signed in as the tester
 * changes the password on My Account.
 *
 * Off unless TESTER_PASSWORD is set, and a network that gets the password
 * wrong TESTER_FAILS_PER_HOUR times is refused for the rest of the hour.
 */
export async function testerSignIn(
  deps: Pick<Deps, 'auth' | 'update' | 'now'>,
  rawEmail: unknown,
  rawPassword: unknown,
  ip = 'unknown',
): Promise<{ token: string; created: boolean }> {
  const refused = new CodeError(401, 'Incorrect email or password.');
  const secret = testerPassword();
  if (!secret || !isTesterEmail(rawEmail)) throw refused;

  const now = deps.now();
  const limitKey = keyFor(`tester:${ip || 'unknown'}`);
  const locked = await deps.update('email_code_ips', limitKey, (cur) => {
    const fresh = !cur || now - Number(cur.windowStart) >= HOUR;
    return { next: undefined, result: !fresh && (Number(cur!.count) || 0) >= TESTER_FAILS_PER_HOUR };
  });
  if (locked) throw new CodeError(429, 'Too many wrong passwords. Try again in an hour.');

  if (typeof rawPassword !== 'string' || !samePassword(secret, rawPassword)) {
    await deps.update('email_code_ips', limitKey, (cur) => {
      const fresh = !cur || now - Number(cur.windowStart) >= HOUR;
      return { next: { windowStart: fresh ? now : Number(cur!.windowStart), count: (fresh ? 0 : Number(cur!.count) || 0) + 1 }, result: undefined };
    });
    throw refused;
  }

  const existing = await deps.auth.getUserByEmail(TESTER_EMAIL);
  let uid: string;
  if (existing) {
    if (existing.disabled) throw new CodeError(403, 'This account is switched off. Message us on Telegram.');
    uid = existing.uid;
    // Made some other way before this existed: mark it confirmed, or the site and the API keep it out.
    if (!existing.emailVerified) await deps.auth.claim(uid, secret);
  } else {
    uid = await deps.auth.createUser(TESTER_EMAIL, secret);
  }
  return { token: await deps.auth.createCustomToken(uid), created: !existing };
}
