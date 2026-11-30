import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomBytes } from 'crypto';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getStudent, initFirebase } from '../shared.js';
import { db } from '../db.js';
import { CodeError, sendCode, testerSignIn, verifyCode, type Deps } from '../emailCode.js';
import { codeEmailHtml } from '../codeEmailHtml.js';
import { WELCOME_EMAIL_HTML, WELCOME_EMAIL_SUBJECT, WELCOME_EMAIL_TEXT } from '../welcomeEmailHtml.js';

/**
 * POST /api/email-code
 *   { action: 'send', email }                      emails a 6-digit code
 *   { action: 'verify', email, code }              returns { customToken, created } for signInWithCustomToken
 *   { action: 'verify', email, code, password }    the same, for sign-up (a new account gets this password)
 *                                                  and for confirming the email of an existing password account
 *   { action: 'welcome' } + Authorization: Bearer <ID token>
 *                                                  the welcome email, once, to a new account's own confirmed address
 *   { action: 'tester', email, password }          the shared test account (api/_lib/testerAccount.ts), on only when TESTER_PASSWORD is set in Vercel,
 *                                                  signed in, and made the first time, with no code
 *
 * The rules live in api/_lib/emailCode.ts. The codes and their limits are in
 * the email_codes and email_code_ips collections, which only this server
 * touches: the Firestore rules give browsers no access to them.
 *
 * Email goes out through Resend (RESEND_API_KEY, RESEND_FROM). Without a key,
 * local development prints the code in the terminal instead, and the live site
 * says email sign-in is not switched on.
 */

const DEFAULT_FROM = 'WriteReady <code@writeready.uz>';

/** RESEND_FROM as set in Vercel or .env; quotes pasted around it are dropped. */
function sender(): string {
  const raw = (process.env.RESEND_FROM ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  return raw || DEFAULT_FROM;
}

/** One email through Resend. Throws when Resend refuses it. */
async function resend(key: string, email: { to: string; subject: string; text: string; html: string }): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: sender(), to: [email.to], subject: email.subject, text: email.text, html: email.html }),
  });
  if (!res.ok) {
    // Resend's own message says what is wrong (an unverified domain, a bad key).
    console.error(`email: Resend refused (${res.status}):`, await res.text().catch(() => ''));
    throw new Error(`Resend ${res.status}`);
  }
}

async function sendWithResend(email: string, code: string): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    if (process.env.VERCEL_ENV === 'production') {
      throw new CodeError(503, 'Email sign-in is not switched on yet. Use Google or your password for now.');
    }
    console.log(`email-code: no RESEND_API_KEY, so nothing was emailed. The code for ${email} is ${code}`);
    return;
  }

  const text = [
    `Your WriteReady sign-in code is ${code}`,
    '',
    'It works for 10 minutes. If you did not ask for it, ignore this email.',
    '',
    `WriteReady kirish kodingiz: ${code}. Kod 10 daqiqa amal qiladi.`,
  ].join('\n');
  await resend(key, { to: email, subject: `${code} is your WriteReady sign-in code`, text, html: codeEmailHtml(code) });
}

/** A profile older than this gets no welcome email: it is for new accounts only. */
const WELCOME_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * The welcome email, sent once per account to the signed-in student's own
 * confirmed address. The site asks for it right after it makes a new profile
 * (src/contexts/AuthContext.tsx). `welcomeEmailAt` on the profile is taken in a
 * transaction before sending, so two tabs cannot send it twice; a failed send
 * gives it back, so the next try can send it. Accounts made by a learning
 * centre, staff, and accounts with no email (Telegram) get none.
 */
async function sendWelcome(req: VercelRequest): Promise<boolean> {
  const student = await getStudent(req);
  if (student.isStaff || !student.email) return false;
  if (!(await getAuth().getUser(student.uid)).emailVerified) return false;

  const ref = db().collection('users').doc(student.uid);
  const claimed = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.data();
    if (!d || d.welcomeEmailAt || d.centerId || d.studentLogin) return false;
    const created = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : 0;
    if (!created || Date.now() - created > WELCOME_WINDOW_MS) return false;
    tx.update(ref, { welcomeEmailAt: FieldValue.serverTimestamp() });
    return true;
  });
  if (!claimed) return false;

  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    console.log(`email-code: no RESEND_API_KEY, so the welcome email to ${student.email} was not sent.`);
    return false;
  }
  try {
    await resend(key, { to: student.email, subject: WELCOME_EMAIL_SUBJECT, text: WELCOME_EMAIL_TEXT, html: WELCOME_EMAIL_HTML });
    return true;
  } catch (e) {
    await ref.update({ welcomeEmailAt: FieldValue.delete() }).catch(() => {});
    throw e;
  }
}

function clientIp(req: VercelRequest): string {
  return String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
}

/** The Firebase Auth side of the rules. */
export function firebaseAuthDeps(): Deps['auth'] {
  const auth = getAuth();
  return {
    async getUserByEmail(email) {
      try {
        const u = await auth.getUserByEmail(email);
        return { uid: u.uid, disabled: u.disabled, emailVerified: u.emailVerified };
      } catch (e) {
        if ((e as { code?: string }).code === 'auth/user-not-found') return null;
        throw e;
      }
    },
    async createUser(email, password) {
      return (await auth.createUser(password ? { email, password, emailVerified: true } : { email, emailVerified: true })).uid;
    },
    async claim(uid, password) {
      // No password chosen: the old one becomes one nobody knows. Not unlinked,
      // because unlinking the password also takes the email off the account.
      const hasPassword = !password && (await auth.getUser(uid)).providerData.some((p) => p.providerId === 'password');
      const next = password ?? (hasPassword ? randomBytes(24).toString('base64url') : undefined);
      await auth.updateUser(uid, { emailVerified: true, ...(next ? { password: next } : {}) });
      // Whoever set the old password may still be signed in somewhere.
      await auth.revokeRefreshTokens(uid);
    },
    createCustomToken: (uid) => auth.createCustomToken(uid),
  };
}

function firestoreDeps(): Deps {
  const store = db();
  return {
    now: () => Date.now(),
    send: sendWithResend,
    update: (collection, key, fn) =>
      store.runTransaction(async (tx) => {
        const ref = store.collection(collection).doc(key);
        const snap = await tx.get(ref);
        const { next, result } = fn(snap.exists ? (snap.data() as Record<string, unknown>) : null);
        if (next === null) tx.delete(ref);
        else if (next) tx.set(ref, next);
        return result;
      }),
    auth: firebaseAuthDeps(),
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try { initFirebase(); } catch (e: unknown) {
    console.error('email-code: Firebase init failed:', e);
    return res.status(500).json({ error: 'The sign-in service could not start. Try again in a minute.' });
  }

  const { action, email, code, password } = req.body ?? {};
  try {
    const deps = firestoreDeps();
    if (action === 'send') {
      await sendCode(deps, email, clientIp(req));
      return res.status(200).json({ sent: true });
    }
    if (action === 'verify') {
      // A password means sign-up: the account is made with it once the code checks out.
      const { token, created } = await verifyCode(deps, email, code, password);
      return res.status(200).json({ customToken: token, created });
    }
    if (action === 'welcome') {
      try {
        return res.status(200).json({ sent: await sendWelcome(req) });
      } catch (e) {
        const m = e instanceof Error ? e.message : '';
        if (m === 'MISSING_TOKEN' || m === 'EMAIL_NOT_CONFIRMED' || (e as { code?: string }).code?.startsWith('auth/')) {
          return res.status(401).json({ error: 'Sign in first.' });
        }
        throw e;
      }
    }
    if (action === 'tester') {
      const { token, created } = await testerSignIn(deps, email, password, clientIp(req));
      return res.status(200).json({ customToken: token, created });
    }
    return res.status(400).json({ error: 'Unknown action.' });
  } catch (e: unknown) {
    if (e instanceof CodeError) return res.status(e.status).json({ error: e.message });
    console.error('email-code:', e);
    return res.status(500).json({ error: 'Something went wrong. Try again in a minute.' });
  }
}
