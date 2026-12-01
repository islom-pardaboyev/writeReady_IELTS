import { createHash, timingSafeEqual } from 'crypto';
import type { Firestore } from 'firebase-admin/firestore';

/**
 * Who may make vocabulary topics through @writeready_bot. Two checks:
 *
 *   1. The Telegram username is in VOCAB_BOT_USERNAMES (comma separated,
 *      with or without "@"). Anyone else gets one polite line and nothing more.
 *   2. /start asks for the admin password, VOCAB_BOT_PASSWORD. The message
 *      holding it is deleted from the chat at once. Five wrong passwords lock
 *      it for an hour. "🚪 Sign out" forgets the login, so the next /start asks again.
 *
 * A login lasts SESSION_HOURS and belongs to the Telegram user id, not the
 * username: a username can be given up and taken by someone else, the id
 * cannot. Both are checked on every message, so removing a username from
 * VOCAB_BOT_USERNAMES ends that person's login at once.
 *
 * State lives in vocab_bot_sessions/{telegram user id}. The password itself is
 * never stored. Only the server (Admin SDK) reads the collection.
 */

export const SESSIONS = 'vocab_bot_sessions';
export const SESSION_HOURS = 12;
export const MAX_TRIES = 5;
export const LOCK_MINUTES = 60;

export interface Session {
  /** 'password': /login was sent and the next message is the password. */
  stage: 'none' | 'password' | 'in';
  /** Milliseconds since 1970, so the fake Firestore in checks needs no Timestamp. */
  expiresAt: number;
  wrongTries: number;
  lockedUntil: number;
  /** A topic being put together: the name sent before the picture, or the picture before the name. */
  pendingName?: string | null;
  pendingPhoto?: string | null;
  /** True after "🤖 AI vocab builder" was pressed: pictures and names now make topics. */
  building?: boolean;
}

const EMPTY: Session = { stage: 'none', expiresAt: 0, wrongTries: 0, lockedUntil: 0, pendingName: null, pendingPhoto: null, building: false };

const clean = (u: string) => u.trim().replace(/^@/, '').toLowerCase();

/** Check 1: the username is on the list. No list set means nobody is. */
export function usernameAllowed(username: string | undefined): boolean {
  if (!username) return false;
  const allowed = (process.env.VOCAB_BOT_USERNAMES ?? '').split(',').map(clean).filter(Boolean);
  return allowed.includes(clean(username));
}

/** Check 2: the password, compared in constant time (both sides hashed to the same length first). */
export function passwordMatches(sent: string): boolean {
  const real = process.env.VOCAB_BOT_PASSWORD ?? '';
  if (real.length < 8) return false; // not set up, or too short to mean anything
  const a = createHash('sha256').update(sent.trim()).digest();
  const b = createHash('sha256').update(real).digest();
  return timingSafeEqual(a, b);
}

export async function readSession(fs: Firestore, userId: number): Promise<Session> {
  const snap = await fs.collection(SESSIONS).doc(String(userId)).get();
  return snap.exists ? { ...EMPTY, ...(snap.data() as Partial<Session>) } : { ...EMPTY };
}

export async function writeSession(fs: Firestore, userId: number, patch: Partial<Session>): Promise<void> {
  await fs.collection(SESSIONS).doc(String(userId)).set(patch, { merge: true });
}

export const loggedIn = (s: Session, now = Date.now()) => s.stage === 'in' && s.expiresAt > now;

// One flat shape on purpose: Vercel type-checks api/ without strict mode, where
// `if (result.ok)` does not narrow a union and the else branch fails to build.
export type PasswordResult = { ok: boolean; locked: boolean; triesLeft: number };

/** Checks a password sent after /login and records the outcome. */
export async function tryPassword(fs: Firestore, userId: number, sent: string, now = Date.now()): Promise<PasswordResult> {
  if (passwordMatches(sent)) {
    await writeSession(fs, userId, { stage: 'in', expiresAt: now + SESSION_HOURS * 3600_000, wrongTries: 0, lockedUntil: 0 });
    return { ok: true, locked: false, triesLeft: MAX_TRIES };
  }
  const s = await readSession(fs, userId);
  const wrongTries = s.wrongTries + 1;
  if (wrongTries >= MAX_TRIES) {
    await writeSession(fs, userId, { stage: 'none', wrongTries: 0, lockedUntil: now + LOCK_MINUTES * 60_000 });
    return { ok: false, locked: true, triesLeft: 0 };
  }
  await writeSession(fs, userId, { stage: 'password', wrongTries });
  return { ok: false, locked: false, triesLeft: MAX_TRIES - wrongTries };
}
