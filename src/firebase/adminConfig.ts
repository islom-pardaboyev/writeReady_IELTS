import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  signOut,
  connectAuthEmulator,
  type User,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { firebaseConfig, useEmulators } from './config';

// Secondary Firebase app for admin panel — isolated from the main site's auth
// so admin logins never overwrite a regular user's session
const ADMIN_APP_NAME = 'admin-panel';
const adminApp =
  getApps().find((a) => a.name === ADMIN_APP_NAME) ||
  initializeApp(firebaseConfig, ADMIN_APP_NAME);

// Without getAuth()'s popup helper: the panels sign in with a token, never a
// Google popup, and this file loads on every page (MaintenanceGate), where on
// a phone getAuth() would fetch Google's hidden sign-in frame each time
// (see src/firebase/config.ts).
export const adminAuth = (() => {
  try {
    return initializeAuth(adminApp, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    });
  } catch {
    // Already made for this app (a hot reload while developing): the same one.
    return getAuth(adminApp);
  }
})();
export const adminDb = getFirestore(adminApp);
if (useEmulators) {
  // A hot reload runs this again on an app already connected.
  try {
    connectAuthEmulator(adminAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(adminDb, '127.0.0.1', 8080);
  } catch {
    // Connected already.
  }
}

// The admin role's Firebase Auth account always uses a fixed internal email
// (minted server-side in api/staff-login.ts). Recognizing an admin session is
// done from the role claim in the ID token (staffSessionOf below), never from
// comparing email addresses client-side.

type StaffSession =
  | { role: 'admin' }
  | { role: 'center'; centerId: string }
  | { role: 'teacher'; teacherId: string };

/**
 * The role api/staff-login.ts wrote into this panel session's sign-in token,
 * which is what firestore.rules and the api/ routes go by.
 *
 *   a StaffSession  the session works for that role
 *   null            no role: a session from before roles were added to
 *                   sign-in, which nothing accepts any more
 *   undefined       could not be read (offline with an expired token): keep
 *                   the session and let the next request decide
 */
export async function staffSessionOf(user: User): Promise<StaffSession | null | undefined> {
  let claims: Record<string, unknown>;
  try {
    claims = (await user.getIdTokenResult()).claims;
  } catch {
    return undefined;
  }
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  if (claims.staff === 'admin') return { role: 'admin' };
  if (claims.staff === 'center' && text(claims.centerId)) return { role: 'center', centerId: text(claims.centerId) };
  if (claims.staff === 'teacher' && text(claims.teacherId)) return { role: 'teacher', teacherId: text(claims.teacherId) };
  return null;
}

/**
 * Signs out a panel session that has no role. Every panel shares adminAuth,
 * so only a session that works for none of them is ended: a centre signed in
 * here is not signed out because someone opened /admin in another tab.
 */
export async function endSessionWithoutRole(user: User, session: StaffSession | null | undefined): Promise<void> {
  if (session === null && adminAuth.currentUser?.uid === user.uid) await signOut(adminAuth).catch(() => {});
}
