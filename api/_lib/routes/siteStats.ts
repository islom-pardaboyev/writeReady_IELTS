import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirestore } from 'firebase-admin/firestore';
import { initFirebase, readStaffToken, isAdminToken } from '../shared.js';
import { ttlCache } from '../ttlCache.js';

/**
 * The two numbers on the home page's first screen (src/lib/siteStats.ts):
 * how many students have signed up, and how many real exam questions the
 * writing modes can give.
 *
 *   GET            { students, questions } for anyone. Each is the real count,
 *                  unless the admin set a number of their own (Admin ->
 *                  Settings -> Home page numbers); a number that cannot be
 *                  read is null and the page leaves that figure out rather
 *                  than show a made-up one. Cached for five minutes.
 *   POST (admin)   { action: 'get' }  the real counts and the numbers set
 *                  { action: 'set', students, questions }  save them, null to
 *                  go back to the real count
 *
 * The real counts are database counts (Admin SDK), so the user list itself
 * is never sent to the browser. The numbers set live in config/siteStats.
 */

const MAX = 100_000_000;

interface Stored { students?: number; questions?: number }

async function realCounts() {
  const db = getFirestore();
  const [users, task1, task2] = await Promise.all([
    db.collection('users').count().get(),
    db.collection('task1_reports').count().get(),
    db.collection('task2_reports').count().get(),
  ]);
  return { students: users.data().count, questions: task1.data().count + task2.data().count };
}

const stored = async (): Promise<Stored> => {
  const snap = await getFirestore().collection('config').doc('siteStats').get();
  return (snap.exists ? snap.data() : {}) as Stored;
};

const wanted = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX ? Math.round(v) : null;

/**
 * What the public GET answers, kept for a minute on a warm server: a request
 * that gets past the CDN (a new address, another region) would otherwise run
 * three count queries and a read each time. An answer built while a count
 * could not be read is not kept. The admin calls below always read live.
 */
const publicAnswer = ttlCache<{ body: { students: number | null; questions: number | null }; complete: boolean }>(60_000);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try { initFirebase(); } catch (e) {
    console.error('site-stats: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    try {
      const { body } = await publicAnswer.get(async () => {
        let complete = true;
        const [real, set] = await Promise.all([
          realCounts().catch(() => { complete = false; return null; }),
          stored().catch(() => { complete = false; return {} as Stored; }),
        ]);
        return {
          body: {
            students: wanted(set.students) ?? real?.students ?? null,
            questions: wanted(set.questions) ?? real?.questions ?? null,
          },
          complete,
        };
      }, (a) => a.complete);
      return res.status(200).json(body);
    } catch (e) {
      console.error('site-stats: read failed:', e);
      return res.status(200).json({ students: null, questions: null });
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const staff = await readStaffToken(req);
  if (staff === null) return res.status(401).json({ error: 'Please sign in to the admin panel again.' });
  if (!isAdminToken(staff)) return res.status(403).json({ error: 'Admin only.' });

  const { action, students, questions } = (req.body ?? {}) as { action?: string; students?: unknown; questions?: unknown };
  try {
    if (action === 'set') {
      const next: Record<string, number | FirebaseFirestore.FieldValue> = {};
      const { FieldValue } = await import('firebase-admin/firestore');
      for (const [key, value] of [['students', students], ['questions', questions]] as const) {
        if (value === null) next[key] = FieldValue.delete();
        else {
          const n = wanted(value);
          if (n === null) return res.status(400).json({ error: `Enter a whole number for ${key}, or leave it empty.` });
          next[key] = n;
        }
      }
      await getFirestore().collection('config').doc('siteStats').set(next, { merge: true });
      publicAnswer.clear();
    }
    const [real, set] = await Promise.all([realCounts(), stored()]);
    return res.status(200).json({
      real,
      set: { students: wanted(set.students), questions: wanted(set.questions) },
    });
  } catch (e) {
    console.error('site-stats: admin call failed:', e);
    return res.status(500).json({ error: 'Could not reach the numbers. Try again.' });
  }
}
