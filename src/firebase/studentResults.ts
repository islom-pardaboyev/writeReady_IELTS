import { collection, getDocs, query, where, type Firestore } from 'firebase/firestore';
import { db } from './config';
import { RESULTS_COLLECTION, byNewest, resultFromDoc, type StudentResult } from '@/lib/studentResults';

/**
 * Students' IELTS results, shown on the home page (the newest three) and on
 * /results (all of them). The admin panel's Results section adds them; the
 * certificate picture is kept through /api/blog-image like a blog cover.
 *
 * studentResults/{id}. Anyone may read one that is `visible` (firestore.rules),
 * so the public query must ask for visible == true. Sorting happens here, not
 * in the query, so the collection needs no composite index.
 */

const MAX_AGE = 5 * 60 * 1000;
let kept: { at: number; results: Promise<StudentResult[]> } | null = null;

async function readPublicResults(dbInstance: Firestore): Promise<StudentResult[]> {
  const snap = await getDocs(query(collection(dbInstance, RESULTS_COLLECTION), where('visible', '==', true)));
  return snap.docs.map((d) => resultFromDoc(d.id, d.data())).sort(byNewest);
}

/**
 * Every result that is switched on, newest first. The home page and /results
 * both ask, and a visit often does both, so the answer is kept in memory for a
 * few minutes (like config/featureFlags in src/lib/flags.ts) and shared. Only
 * the visitors' own database is kept; the admin panel's section reads live and
 * calls forgetPublicResults() after a change. A failed read is not kept.
 */
export async function getPublicResults(dbInstance: Firestore = db): Promise<StudentResult[]> {
  if (dbInstance !== db) return readPublicResults(dbInstance);
  if (!kept || Date.now() - kept.at >= MAX_AGE) {
    const mine = { at: Date.now(), results: readPublicResults(dbInstance) };
    kept = mine;
    mine.results.catch(() => { if (kept === mine) kept = null; });
  }
  return [...(await kept.results)];
}

/** Drops the kept list: the admin has just added, changed or removed a result. */
export function forgetPublicResults(): void {
  kept = null;
}
