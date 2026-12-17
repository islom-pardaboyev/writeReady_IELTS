import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setCors } from '../cors.js';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { initFirebase, getUid } from '../shared.js';
import { sweepStaleCharges } from '../charges.js';
import { poolRefundWrites } from '../centerPool.js';
import { visitUpdate } from '../visits.js';

/**
 * Records that a signed-in person is on the site, so the admin panel can show
 * when each student was last here.
 *
 * The browser calls this when the site opens, when the student moves to
 * another page, and when a tab comes back into view (src/lib/seen.ts), at
 * most once per ten minutes and never on a timer. api/pre-check.ts and
 * api/check-practice.ts stamp the same field while they save anyway. The
 * body carries nothing and the only thing written is the clock: `lastActiveAt`,
 * and today's entry in `visits` (../visits.ts).
 *
 * Firestore rules let a student change almost nothing on their own profile, so
 * the stamp is written here with the Admin SDK instead of from the browser.
 *
 * It also gives back any report credit still pending for a report that could
 * not finish (../charges.ts), so the student's count is right when they look.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res, 'POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try { initFirebase(); } catch (e: unknown) {
    console.error('seen: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }

  let uid: string;
  try { uid = await getUid(req); } catch {
    return res.status(401).json({ error: 'Please sign in.' });
  }

  try {
    // A missing profile is left alone (never created half-built here), so
    // createUserProfile() can still write the real thing.
    const db = getFirestore();
    const ref = db.collection('users').doc(uid);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw Object.assign(new Error('no profile'), { code: 5 });
      const { fields, refunded, poolRefunds } = sweepStaleCharges(snap.data()!);
      // A learning center's pool takes its reports back too (../centerPool.ts).
      // Read before the first write, as Firestore requires.
      const poolWrites = await poolRefundWrites(tx, db, poolRefunds);
      if (refunded) console.warn(`seen: gave ${uid} back ${refunded} report credit(s) for reports that never finished`);
      for (const w of poolWrites) tx.set(w.ref, w.fields, { merge: true });
      // merge, not update(): update() would replace the whole pendingCharges
      // map instead of deleting the given entries. The profile exists (read
      // above, in this transaction), so nothing is created.
      const { set, drop } = visitUpdate(snap.data()!.visits, Date.now());
      const visits = { ...set, ...Object.fromEntries(drop.map((day) => [day, FieldValue.delete()])) };
      tx.set(ref, { ...fields, visits, lastActiveAt: FieldValue.serverTimestamp() }, { merge: true });
    });
  } catch (e: unknown) {
    // Still nothing worth showing a visitor an error over, but a stamp that
    // never lands leaves the admin panel quietly wrong, so it goes to the log
    // and the browser hears about it — src/lib/seen.ts then tries again on the
    // next visit instead of going quiet for ten minutes. A missing profile
    // (grpc NOT_FOUND) is the ordinary case and fixes itself once
    // createUserProfile() has run; anything else is a real problem.
    const code = (e as { code?: number | string }).code;
    const missing = code === 5 || code === 'not-found';
    if (missing) console.warn(`seen: ${uid} has no profile yet, nothing stamped`);
    else console.error(`seen: could not stamp ${uid}:`, e);
    return res.status(missing ? 404 : 500).json({ error: 'Not stamped.' });
  }
  return res.status(204).end();
}
