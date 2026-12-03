import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/**
 * Teachers and learning centers choose their own password
 * (docs/superpowers/specs/2026-12-03-staff-own-passwords-design.md).
 *
 * The admin makes a one-time setup link; the partner opens it and picks a
 * password. Only a scrypt hash of it is stored, in `staffAuth/{kind}_{id}`,
 * and the link is stored only as the sha256 of its token, in
 * `staffSetupLinks/{key}`. No browser can read either collection, the admin's
 * included (firestore.rules). The route is api/_lib/routes/staffSetup.ts and
 * the sign-in check is api/staff-login.ts. This file holds the pure rules.
 */

export type StaffKind = 'center' | 'teacher';

/** A setup link works for 48 hours, and once. */
export const SETUP_LINK_MS = 48 * 60 * 60 * 1000;
export const MIN_PASSWORD = 8;

export function staffAuthId(kind: StaffKind, id: string): string {
  return `${kind}_${id}`;
}

export function isStaffKind(v: unknown): v is StaffKind {
  return v === 'center' || v === 'teacher';
}

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** A new link token (only ever in the link) and its key (the only thing stored). */
export function makeSetupToken(): { token: string; key: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, key: sha256(token) };
}

/** The stored key for a token from a link, or '' when it cannot be one of ours. */
export function setupKey(token: string): string {
  return typeof token === 'string' && TOKEN_RE.test(token) ? sha256(token) : '';
}

const SCRYPT = { N: 16384, r: 8, p: 1 } as const;
const KEYLEN = 64;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEYLEN, SCRYPT, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = randomBytes(16);
  return { hash: (await derive(password, salt)).toString('hex'), salt: salt.toString('hex') };
}

/** Whether the password matches a stored hash. False for a missing or broken record. */
export async function checkPassword(password: string, rec: { hash?: unknown; salt?: unknown } | undefined): Promise<boolean> {
  if (!rec || typeof rec.hash !== 'string' || typeof rec.salt !== 'string' || !rec.hash || !rec.salt) return false;
  const stored = Buffer.from(rec.hash, 'hex');
  if (stored.length !== KEYLEN) return false;
  const given = await derive(password, Buffer.from(rec.salt, 'hex'));
  return timingSafeEqual(stored, given);
}

export interface LinkRecord {
  kind: StaffKind;
  targetId: string;
  createdAt: number;
  expiresAt: number;
  usedAt: number | null;
  stoppedAt: number | null;
}

export type LinkState = 'ok' | 'unknown' | 'used' | 'stopped' | 'expired';

/**
 * Whether a link still works. `currentKey` is the partner's current link
 * (staffAuth.currentLink): a link that is not it was replaced by a newer one.
 */
export function linkState(rec: LinkRecord | null, currentKey: string | null, key: string, now: number): LinkState {
  if (!rec) return 'unknown';
  if (rec.usedAt !== null) return 'used';
  if (rec.stoppedAt !== null || currentKey !== key) return 'stopped';
  if (now > rec.expiresAt) return 'expired';
  return 'ok';
}

export interface AccessState {
  state: 'none' | 'sent' | 'expired' | 'set';
  passwordSetAt: number | null;
  linkExpiresAt: number | null;
}

/**
 * What the admin panel shows for one partner. A live, unused link wins over
 * "set": a partner resetting a forgotten password shows as "sent".
 */
export function accessState(
  auth: { passwordSetAt?: number | null; hash?: unknown } | undefined,
  link: LinkRecord | null,
  now: number,
): AccessState {
  const passwordSetAt = typeof auth?.passwordSetAt === 'number' ? auth.passwordSetAt : null;
  const hasPassword = typeof auth?.hash === 'string' && auth.hash !== '';
  const open = link && link.usedAt === null && link.stoppedAt === null ? link : null;
  if (open && now <= open.expiresAt) return { state: 'sent', passwordSetAt, linkExpiresAt: open.expiresAt };
  if (hasPassword) return { state: 'set', passwordSetAt, linkExpiresAt: null };
  if (open) return { state: 'expired', passwordSetAt, linkExpiresAt: open.expiresAt };
  return { state: 'none', passwordSetAt, linkExpiresAt: null };
}
