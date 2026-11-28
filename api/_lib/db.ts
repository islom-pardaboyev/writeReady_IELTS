import { getFirestore, type Firestore } from 'firebase-admin/firestore';

/** The Firestore that saved reports, score locks and verifications use. */
export const db = (): Firestore => getFirestore();
