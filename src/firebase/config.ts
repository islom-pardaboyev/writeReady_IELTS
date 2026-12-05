import { initializeApp } from 'firebase/app';
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  getRedirectResult,
  getAuth,
  connectAuthEmulator,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { startAnalytics } from '../lib/analytics';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBX1nra0EqXDL7xkL6fD_AcMOc09pEKY1M',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'writing-database-d0b7c.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'writing-database-d0b7c',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'writing-database-d0b7c.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '1004044443581',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:1004044443581:web:3bfdf0ab147ed0b7bfbcd4',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-SGCXYWD9F7',
};

/**
 * VITE_USE_EMULATORS=1 on a dev server: sign-in and the database are the local
 * test ones (npm run emulators, docs/runbook.md), never the live project.
 */
export const useEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1';
if (useEmulators) firebaseConfig.projectId = 'demo-writeready';

export const app = initializeApp(firebaseConfig);
/**
 * The same storage as getAuth() uses, but without its popup helper. On a phone
 * (Telegram's Mini App included) getAuth() first loads Google's hidden sign-in
 * frame (apis.google.com and firebaseapp.com/__/auth/iframe) and holds every
 * sign-in, and the "who is signed in" answer, until it arrives; on a slow
 * connection that was seconds, and up to a minute. Only the Google button
 * needs that frame: it gets it from googlePopup below.
 */
export const auth = (() => {
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    });
  } catch (e) {
    // Only while developing: a hot reload runs this file again on the same app.
    if (import.meta.env.DEV) return getAuth(app);
    throw e;
  }
})();
export const db = getFirestore(app);
if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

/** What "Continue with Google" passes to signInWithPopup. */
export const googlePopup = browserPopupRedirectResolver;

/**
 * Loads Google's sign-in frame ahead of a click on "Continue with Google".
 * Phones and Safari block a popup that opens after a wait, and the frame
 * would otherwise load at the click. Called where that button is shown.
 */
export function warmGooglePopup(): void {
  // With nothing to finish this only loads the frame, and answers null.
  void getRedirectResult(auth, googlePopup).catch(() => {});
}

// Google Analytics (Firebase Analytics, GA4) starts only after the visitor
// accepts it on the cookie notice. It never loads for anyone who declines, and
// it sends page patterns, never the full address. See src/lib/analytics.ts.
void startAnalytics(app);
