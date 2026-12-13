import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setCors } from './_lib/cors.js';
import { getFirestore, FieldValue, type Firestore } from 'firebase-admin/firestore';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { initFirebase, type StaffClaims } from './_lib/shared.js';
import { checkPassword, staffAuthId } from './_lib/staffSetup.js';
import { withErrorTracking } from './_lib/errorTracking.js';

// Server-side credential check for the admin / learning-center / teacher
// panels, which all live on the isolated `admin-panel` secondary Firebase
// app (see src/firebase/adminConfig.ts). Credentials are checked here with
// the Admin SDK, which never leaves the server, and the caller gets a
// short-lived custom token for the Firebase Auth account tied to each role's
// fixed internal email. The browser never sees a stored password.
//
// Teacher logins live in `teacherAuth`, which no browser can read. The public
// `teachers` profiles are readable by every student, and logins used to be
// stored there.
//
// The admin needs two things: the password, and the site owner's own signed-in
// session on the main site (a verified Google or email-code login for
// OWNER_EMAIL, sent as `Authorization: Bearer <ID token>`). A password that is
// guessed, or that leaked, is not enough on its own. The /admin page only shows
// its form to that session already; this makes the server ask for it too.

const ADMIN_FB_EMAIL = 'admin@writeready.internal';
// The site owner's own account on the main site. Same address as OWNER_EMAIL
// in src/firebase/adminConfig.ts; OWNER_EMAIL in Vercel overrides it.
const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'ipardaboyev574@gmail.com').trim().toLowerCase();
const CENTER_FB_PREFIX = 'center_';
const TEACHER_FB_PREFIX = 'teacher_';

// Wrong passwords allowed per IP address before sign-in is paused. Staff sign
// in rarely, so this never gets in their way, but it turns guessing the admin
// password into years of work instead of an afternoon.
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

// Look up the Firebase Auth account for a fixed internal email (creating it
// with a random, never-reused password if it doesn't exist yet) and return a
// fresh custom token for its uid. Looking the uid up by email — rather than
// choosing one ourselves — keeps each staff member on the account they
// always had.
//
// The token carries the role (`claims`). firestore.rules and the api/ routes
// decide who is staff from these claims alone, never from the email: only
// this server can put claims in a token, while an email can be changed from
// the browser on some Firebase settings. The email-code sign-in mints tokens
// with no claims, so a student is never staff whatever their address says.
async function mintCustomTokenForEmail(auth: StaffAuth, email: string, claims: StaffClaims): Promise<string> {
  let uid: string;
  try {
    uid = (await auth.getUserByEmail(email)).uid;
  } catch {
    uid = (await auth.createUser({ email, password: randomBytes(32).toString('hex') })).uid;
  }
  return auth.createCustomToken(uid, { ...claims });
}

/** Whether the request carries the site owner's verified sign-in on the main site. */
async function ownerSignedIn(auth: StaffAuth, req: VercelRequest): Promise<boolean> {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return false;
  try {
    const d = await auth.verifyIdToken(token);
    return d.email_verified === true && (d.email ?? '').toLowerCase() === OWNER_EMAIL;
  } catch {
    return false;
  }
}

/** Compares two secrets in constant time, so response timing leaks nothing. */
function sameSecret(stored: unknown, given: string): boolean {
  if (typeof stored !== 'string' || !stored) return false;
  const a = createHash('sha256').update(stored).digest();
  const b = createHash('sha256').update(given).digest();
  return timingSafeEqual(a, b);
}

function clientKey(req: VercelRequest): string {
  const ip = String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  // Hashed, so no raw address is stored.
  return `ip_${createHash('sha256').update(ip || 'unknown').digest('hex').slice(0, 24)}`;
}

/**
 * Wrong passwords for one login, from any address. The per-address limit
 * alone let someone with many addresses keep guessing one teacher's or
 * center's password; this caps the guesses at the account, with room enough
 * that a stranger cannot easily lock the real owner out.
 */
const MAX_FAILURES_PER_LOGIN = 20;

function loginKey(login: string): string {
  return `login_${createHash('sha256').update(login.toLowerCase()).digest('hex').slice(0, 24)}`;
}

async function isLockedOut(db: Firestore, key: string, max = MAX_FAILURES): Promise<boolean> {
  const d = (await db.collection('login_limits').doc(key).get()).data();
  return !!d && Date.now() - Number(d.windowStart) < FAILURE_WINDOW_MS && Number(d.count) >= max;
}

async function recordFailure(db: Firestore, key: string): Promise<void> {
  const ref = db.collection('login_limits').doc(key);
  await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    const fresh = !d || Date.now() - Number(d.windowStart) >= FAILURE_WINDOW_MS;
    tx.set(ref, fresh ? { windowStart: Date.now(), count: 1 } : { windowStart: d.windowStart, count: Number(d.count) + 1 });
  });
}

/**
 * The teacher with this login, from teacherAuth, or from an old public profile.
 * Only the login is used: passwords are checked against staffAuth.
 */
async function findTeacherLogin(db: Firestore, login: string) {
  const auth = await db.collection('teacherAuth').where('login', '==', login).limit(1).get();
  if (!auth.empty) return { teacherId: auth.docs[0].id, legacy: false };
  const legacy = await db.collection('teachers').where('login', '==', login).limit(1).get();
  if (!legacy.empty) return { teacherId: legacy.docs[0].id, legacy: true };
  return null;
}

type StaffAuth = Pick<Auth, 'getUserByEmail' | 'createUser' | 'createCustomToken' | 'verifyIdToken'>;

interface LoginDeps {
  init: () => void;
  db: () => Firestore;
  auth: () => StaffAuth;
}

/**
 * Whether the password is the one this teacher or center chose
 * (`staffAuth/{kind}_{id}`, a scrypt hash). The old plain `password` fields are
 * never read: since 2026-12-03 every partner sets their own password through
 * a setup link (api/_lib/routes/staffSetup.ts).
 */
async function partnerPasswordOk(db: Firestore, kind: 'center' | 'teacher', id: string, password: string): Promise<boolean> {
  const rec = (await db.collection('staffAuth').doc(staffAuthId(kind, id)).get()).data();
  return checkPassword(password, rec);
}

export default withErrorTracking('staff-login', createHandler({ init: initFirebase, db: getFirestore, auth: getAuth }));

export function createHandler(deps: LoginDeps) {
  return (req: VercelRequest, res: VercelResponse) => handle(deps, req, res);
}

async function handle(deps: LoginDeps, req: VercelRequest, res: VercelResponse) {
  setCors(req, res, 'POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try { deps.init(); } catch (e: unknown) {
    console.error('staff-login: Firebase init failed:', e);
    return res.status(500).json({ error: 'The sign-in service could not start. Try again in a minute.' });
  }

  const { role, login, password } = req.body ?? {};
  if (typeof login !== 'string' || typeof password !== 'string' || !login.trim() || !password) {
    return res.status(400).json({ error: 'login and password are required.' });
  }
  const trimmedLogin = login.trim();
  const db = deps.db();
  const auth = deps.auth();

  const key = clientKey(req);
  const accountKey = loginKey(trimmedLogin);
  try {
    const [byAddress, byLogin] = await Promise.all([isLockedOut(db, key), isLockedOut(db, accountKey, MAX_FAILURES_PER_LOGIN)]);
    if (byAddress || byLogin) {
      return res.status(429).json({ error: 'Too many wrong passwords. Wait 15 minutes and try again.' });
    }
  } catch (e) {
    // Fail closed: if the limit cannot be read, a password guesser must not get
    // unlimited tries. Staff wait a minute instead.
    console.error('staff-login: rate-limit check failed, refusing:', e);
    return res.status(503).json({ error: 'Sign-in is busy right now. Please try again in a minute.' });
  }

  const fail = async (status: number, error: string) => {
    await Promise.all([recordFailure(db, key), recordFailure(db, accountKey)])
      .catch((e) => console.error('staff-login: could not record a failure:', e));
    return res.status(status).json({ error });
  };

  // The main /admin screen has one combined login form that tries admin
  // credentials, then falls back to a learning-center login — so when no
  // `role` is given we mirror that by trying both in order.
  if (!role || role === 'admin') {
    const adminLogin = process.env.ADMIN_LOGIN;
    const adminPassword = process.env.ADMIN_PASSWORD;
    // The owner check comes first and always runs, so a right password with
    // no owner session answers in the same time as a wrong password.
    const owner = await ownerSignedIn(auth, req);
    const passwordOk = !!adminLogin && !!adminPassword && trimmedLogin === adminLogin && sameSecret(adminPassword, password);
    if (passwordOk && owner) {
      const customToken = await mintCustomTokenForEmail(auth, ADMIN_FB_EMAIL, { staff: 'admin' });
      return res.status(200).json({ role: 'admin', customToken });
    }
    if (passwordOk) {
      // Not a guess, so it does not count towards the lockout: a real admin who forgot
      // to sign in as owner first must not lock their own address out.
      console.warn('staff-login: the admin password was right but the owner session was missing');
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }
    if (role === 'admin') return fail(401, 'Invalid admin credentials.');
  }

  if (!role || role === 'center') {
    const snap = await db.collection('learningCenters').where('login', '==', trimmedLogin).limit(1).get();
    if (snap.empty) {
      if (role === 'center') return fail(401, 'Incorrect login or password.');
    } else {
      const centerDoc = snap.docs[0];
      const data = centerDoc.data();
      if (!(await partnerPasswordOk(db, 'center', centerDoc.id, password))) {
        if (role === 'center') return fail(401, 'Incorrect login or password.');
      } else {
        const customToken = await mintCustomTokenForEmail(auth, `${CENTER_FB_PREFIX}${centerDoc.id}@writeready.internal`, { staff: 'center', centerId: centerDoc.id });
        return res.status(200).json({ role: 'center', customToken, centerId: centerDoc.id, centerName: data.name ?? 'Center' });
      }
    }
  }

  if (role === 'teacher') {
    const found = await findTeacherLogin(db, trimmedLogin);
    if (!found || !(await partnerPasswordOk(db, 'teacher', found.teacherId, password))) return fail(401, 'Incorrect login or password.');
    const teacherRef = db.collection('teachers').doc(found.teacherId);
    const teacher = await teacherRef.get();
    if (!teacher.exists) return fail(401, 'Incorrect login or password.');
    const data = teacher.data()!;
    if (data.active === false) return res.status(403).json({ error: 'This account is inactive. Please contact the admin.' });
    if (found.legacy) {
      // Move this login off the public profile now. One batch, so it is
      // never lost half way; if it fails, the admin panel moves it later.
      const batch = db.batch();
      batch.set(db.collection('teacherAuth').doc(found.teacherId), { login: trimmedLogin }, { merge: true });
      batch.update(teacherRef, { login: FieldValue.delete(), password: FieldValue.delete() });
      await batch.commit().catch((e) => console.error('staff-login: could not move a teacher login:', e));
    }
    const customToken = await mintCustomTokenForEmail(auth, `${TEACHER_FB_PREFIX}${found.teacherId}@writeready.internal`, { staff: 'teacher', teacherId: found.teacherId });
    return res.status(200).json({ role: 'teacher', customToken, teacherId: found.teacherId, teacherName: data.name ?? 'Teacher' });
  }

  return fail(401, 'Incorrect login or password.');
}
