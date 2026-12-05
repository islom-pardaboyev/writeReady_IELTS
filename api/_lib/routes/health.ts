import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirestore } from 'firebase-admin/firestore';
import { initFirebase } from '../shared.js';

/**
 * GET /api/health: whether the server and the database answer, and which
 * commit is live. For an uptime monitor, and for checking a deploy or a
 * rollback (docs/runbook.md). One read, shared for 30 seconds by the CDN.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).json({ error: 'Method not allowed' });
  const commit = (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7) || null;
  try {
    initFirebase();
    await getFirestore().collection('config').doc('featureFlags').get();
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30');
    return res.status(200).json({ ok: true, commit });
  } catch (e) {
    console.error('health: the database did not answer:', e);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ ok: false, commit });
  }
}
