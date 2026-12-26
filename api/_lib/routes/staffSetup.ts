import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setCors } from '../cors.js';
import { getFirestore, FieldValue, type Firestore } from 'firebase-admin/firestore';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { initFirebase, readStaffToken, isAdminToken, type StaffToken } from '../shared.js';
import {
  MIN_PASSWORD, SETUP_LINK_MS, accessState, hashPassword, isStaffKind, linkState, makeSetupToken, setupKey, staffAuthId,
  type AccessState, type LinkRecord, type LinkState, type StaffKind,
} from '../staffSetup.js';

/**
 * Setup links for teachers and learning centers (rules in api/_lib/staffSetup.ts).
 *
 *   Admin (staff sign-in):
 *     POST { action: 'create', kind, targetId }  a new link; the partner's previous link stops
 *     POST { action: 'status' }                  the access state of every teacher and center
 *
 *   Anyone with the link:
 *     POST { action: 'peek', token }             whether it works, and the name and login it is for
 *     POST { action: 'set', token, password }    sets the password; the link is used up
 *
 * `staffSetupLinks/{sha256(token)}` and `staffAuth/{kind}_{id}` are read and
 * written only here and in api/staff-login.ts: firestore.rules keeps every
 * browser out of them, the admin's included.
 */

const SITE = 'https://writeready.uz';
const PORTAL: Record<StaffKind, string> = { center: '/center-admin', teacher: '/teacher-portal' };
const KIND_WORD: Record<StaffKind, string> = { center: 'learning center', teacher: 'teacher' };
const LINKS = 'staffSetupLinks';
const AUTH = 'staffAuth';

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

interface Deps {
  init: () => void;
  db: () => Firestore;
  auth: () => Pick<Auth, 'getUserByEmail' | 'revokeRefreshTokens'>;
  staff: (req: VercelRequest) => Promise<StaffToken | null>;
  now: () => number;
  /** The `at` of an admin_log entry. */
  stamp: () => unknown;
}

type Db = Firestore;
type Tx = FirebaseFirestore.Transaction;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function toLink(d: Record<string, unknown> | undefined): LinkRecord | null {
  if (!d || !isStaffKind(d.kind) || typeof d.targetId !== 'string') return null;
  return {
    kind: d.kind,
    targetId: d.targetId,
    createdAt: num(d.createdAt) ?? 0,
    expiresAt: num(d.expiresAt) ?? 0,
    usedAt: num(d.usedAt),
    stoppedAt: num(d.stoppedAt),
  };
}

function when(ms: number): string {
  return new Date(ms).toLocaleString('en-GB', {
    timeZone: 'Asia/Tashkent', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

/** The partner's name and login, or null when the center or teacher no longer exists. */
async function readTarget(db: Db, tx: Tx | null, kind: StaffKind, id: string): Promise<{ name: string; login: string } | null> {
  const get = (ref: FirebaseFirestore.DocumentReference) => (tx ? tx.get(ref) : ref.get());
  if (kind === 'center') {
    const snap = await get(db.collection('learningCenters').doc(id));
    if (!snap.exists) return null;
    const d = snap.data()!;
    return { name: str(d.name) || 'Center', login: str(d.login) };
  }
  const [profile, login] = await Promise.all([get(db.collection('teachers').doc(id)), get(db.collection('teacherAuth').doc(id))]);
  if (!profile.exists) return null;
  // A teacher whose login is still on the old public profile has no teacherAuth yet.
  return { name: str(profile.data()!.name) || 'Teacher', login: str(login.data()?.login) || str(profile.data()!.login) };
}

function logTarget(kind: StaffKind, id: string, name: string): Record<string, string> {
  return kind === 'center' ? { centerId: id, centerName: name } : { teacherId: id, teacherName: name };
}

async function createLink(db: Db, deps: Deps, kind: StaffKind, targetId: string): Promise<{ url: string; expiresAt: number }> {
  const now = deps.now();
  const { token, key } = makeSetupToken();
  const authRef = db.collection(AUTH).doc(staffAuthId(kind, targetId));
  const expiresAt = now + SETUP_LINK_MS;
  await db.runTransaction(async (tx) => {
    const target = await readTarget(db, tx, kind, targetId);
    if (!target) throw new HttpError(404, 'target', kind === 'center' ? 'Center not found.' : 'Teacher not found.');
    const authSnap = await tx.get(authRef);
    const previous = str(authSnap.data()?.currentLink);
    const previousSnap = previous ? await tx.get(db.collection(LINKS).doc(previous)) : null;
    if (previousSnap?.exists) {
      const p = previousSnap.data()!;
      if (p.usedAt == null && p.stoppedAt == null) tx.update(previousSnap.ref, { stoppedAt: now });
    }
    tx.set(db.collection(LINKS).doc(key), { kind, targetId, createdAt: now, expiresAt, usedAt: null, stoppedAt: null });
    tx.set(authRef, { kind, targetId, currentLink: key }, { merge: true });
    // In the same transaction, so a link is never made without its log line.
    tx.set(db.collection('admin_log').doc(), {
      kind: 'setup_link',
      summary: `Setup link made for ${target.name} (${KIND_WORD[kind]}), works until ${when(expiresAt)}`,
      ...logTarget(kind, targetId, target.name),
      actor: 'admin',
      at: deps.stamp(),
    });
  });
  return { url: `${SITE}/setup/${token}`, expiresAt };
}

async function allStatus(db: Db, now: number): Promise<{ centers: Record<string, AccessState>; teachers: Record<string, AccessState> }> {
  const [centers, teachers, auths] = await Promise.all([
    db.collection('learningCenters').get(),
    db.collection('teachers').get(),
    db.collection(AUTH).get(),
  ]);
  const authById = new Map(auths.docs.map((d) => [d.id, d.data()]));
  const linkKeys = [...new Set(auths.docs.map((d) => str(d.data().currentLink)).filter(Boolean))];
  const links = new Map<string, LinkRecord | null>();
  // One request for every current link, not one per teacher and center. getAll refuses an empty list.
  if (linkKeys.length) {
    const found = await db.getAll(...linkKeys.map((k) => db.collection(LINKS).doc(k)));
    for (const snap of found) links.set(snap.id, toLink(snap.data()));
  }
  const stateOf = (kind: StaffKind, id: string): AccessState => {
    const a = authById.get(staffAuthId(kind, id));
    const link = a && str(a.currentLink) ? links.get(str(a.currentLink)) ?? null : null;
    return accessState(a ? { hash: a.hash, passwordSetAt: num(a.passwordSetAt) } : undefined, link, now);
  };
  return {
    centers: Object.fromEntries(centers.docs.map((d) => [d.id, stateOf('center', d.id)])),
    teachers: Object.fromEntries(teachers.docs.map((d) => [d.id, stateOf('teacher', d.id)])),
  };
}

/** The link's record and the state it is in, read inside `tx` when one is given. */
async function readLink(db: Db, tx: Tx | null, token: string, now: number) {
  const key = setupKey(token);
  if (!key) return { key, link: null, state: 'unknown' as LinkState, target: null };
  const get = (ref: FirebaseFirestore.DocumentReference) => (tx ? tx.get(ref) : ref.get());
  const link = toLink((await get(db.collection(LINKS).doc(key))).data());
  if (!link) return { key, link, state: 'unknown' as LinkState, target: null };
  const authSnap = await get(db.collection(AUTH).doc(staffAuthId(link.kind, link.targetId)));
  const target = await readTarget(db, tx, link.kind, link.targetId);
  const state: LinkState = target ? linkState(link, str(authSnap.data()?.currentLink) || null, key, now) : 'unknown';
  return { key, link, state, target };
}

async function setPassword(db: Db, deps: Deps, token: string, password: string) {
  // A token that cannot be one of ours is refused before any hashing work.
  if (!setupKey(token)) throw new HttpError(410, 'unknown', 'This link no longer works.', { state: 'unknown' });
  if (password.length < MIN_PASSWORD) {
    throw new HttpError(400, 'password', `Use at least ${MIN_PASSWORD} characters.`);
  }
  if (password.length > 200) throw new HttpError(400, 'password', 'That password is too long.');
  const hashed = await hashPassword(password);
  const now = deps.now();
  const done = await db.runTransaction(async (tx) => {
    const r = await readLink(db, tx, token, now);
    if (r.state !== 'ok' || !r.link || !r.target) {
      throw new HttpError(410, r.state, 'This link no longer works.', { state: r.state });
    }
    tx.set(db.collection(AUTH).doc(staffAuthId(r.link.kind, r.link.targetId)), {
      kind: r.link.kind, targetId: r.link.targetId, hash: hashed.hash, salt: hashed.salt, passwordSetAt: now,
    }, { merge: true });
    tx.update(db.collection(LINKS).doc(r.key), { usedAt: now });
    // The server only knows the link was used, not by whom, so the log says just that.
    tx.set(db.collection('admin_log').doc(), {
      kind: 'password_set',
      summary: `Password set for ${r.target.name} (${KIND_WORD[r.link.kind]}) with the setup link made ${when(r.link.createdAt)}`,
      ...logTarget(r.link.kind, r.link.targetId, r.target.name),
      actor: 'setup link',
      at: deps.stamp(),
    });
    return { kind: r.link.kind, targetId: r.link.targetId, ...r.target };
  });

  // Anyone still signed in to this account with an older password is signed out.
  try {
    const user = await deps.auth().getUserByEmail(`${done.kind}_${done.targetId}@writeready.internal`);
    await deps.auth().revokeRefreshTokens(user.uid);
  } catch (e) {
    if ((e as { code?: string })?.code !== 'auth/user-not-found') console.error('staff-setup: could not sign out old sessions:', e);
  }
  return { kind: done.kind, login: done.login, portal: PORTAL[done.kind] };
}

export function createHandler(deps: Deps) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    setCors(req, res, 'POST, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try { deps.init(); } catch (e) {
      console.error('staff-setup: Firebase init failed:', e);
      return res.status(500).json({ error: 'The server could not start. Try again in a minute.', code: 'server' });
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = str(body.action);
    const db = deps.db();

    try {
      switch (action) {
        case 'create':
        case 'status': {
          if (!isAdminToken(await deps.staff(req))) throw new HttpError(401, 'auth', 'Sign in as admin again.');
          if (action === 'status') return res.status(200).json({ ok: true, ...(await allStatus(db, deps.now())) });
          const kind = body.kind;
          const targetId = str(body.targetId);
          if (!isStaffKind(kind) || !targetId || targetId.includes('/')) throw new HttpError(400, 'target', 'kind and targetId are required.');
          return res.status(200).json({ ok: true, ...(await createLink(db, deps, kind, targetId)) });
        }
        case 'peek': {
          const r = await readLink(db, null, str(body.token), deps.now());
          if (r.state !== 'ok' || !r.link || !r.target) return res.status(200).json({ ok: true, state: r.state });
          return res.status(200).json({ ok: true, state: 'ok', kind: r.link.kind, name: r.target.name, login: r.target.login });
        }
        case 'set':
          return res.status(200).json({ ok: true, ...(await setPassword(db, deps, str(body.token), str(body.password))) });
        default:
          return res.status(400).json({ error: 'Unknown action.', code: 'action' });
      }
    } catch (e) {
      if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, code: e.code, ...e.extra });
      console.error('staff-setup: unexpected failure:', e);
      return res.status(500).json({ error: 'Something went wrong. Try again.', code: 'server' });
    }
  };
}

export default createHandler({
  init: initFirebase,
  db: getFirestore,
  auth: getAuth,
  staff: readStaffToken,
  now: Date.now,
  stamp: () => FieldValue.serverTimestamp(),
});
