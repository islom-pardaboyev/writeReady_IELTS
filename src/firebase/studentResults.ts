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

/** Every result that is switched on, newest first. */
export async function getPublicResults(dbInstance: Firestore = db): Promise<StudentResult[]> {
  const snap = await getDocs(query(collection(dbInstance, RESULTS_COLLECTION), where('visible', '==', true)));
  return snap.docs.map((d) => resultFromDoc(d.id, d.data())).sort(byNewest);
}
