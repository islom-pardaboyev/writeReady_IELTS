import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { initFirebase, getUid } from '../shared.js';
import { seal, unseal } from '../seal.js';

/**
 * The one report the sidebar's "Latest report" opens, kept so it follows the
 * student to any device.
 *
 * One document per student (latest_reports/{uid}), overwritten by each new
 * report, never a list, so it never grows. The address of a report carries the
 * essay (src/lib/reportEncoding.ts), so the document is sealed like the saved
 * reports (../seal.ts) and only this route reads it.
 *
 *   GET   the stored report, or { report: null }
 *   POST  replaces it with { id, task, topic, band, at }
 */
const MAX_ID_CHARS = 30_000;

interface Stored {
  id: string;
  task: 'task1' | 'task2';
  topic: string;
  band: number | null;
  at: number;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  let uid: string;
  try {
    initFirebase();
    uid = await getUid(req);
  } catch {
    return res.status(401).json({ error: 'Please sign in.' });
  }

  const ref = getFirestore().collection('latest_reports').doc(uid);
  try {
    if (req.method === 'GET') {
      const snap = await ref.get();
      const report = snap.exists ? unseal<Stored>(snap.get('sealed'), uid) : null;
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).json({ report });
    }

    const b = req.body ?? {};
    const valid =
      typeof b.id === 'string' && b.id.length > 0 && b.id.length <= MAX_ID_CHARS && /^[A-Za-z0-9_-]+$/.test(b.id) &&
      (b.task === 'task1' || b.task === 'task2') &&
      typeof b.topic === 'string' && Number.isFinite(b.at) &&
      (b.band === null || Number.isFinite(b.band));
    if (!valid) return res.status(400).json({ error: 'Invalid report.' });
    const value: Stored = { id: b.id, task: b.task, topic: b.topic.slice(0, 300), band: b.band, at: b.at };
    await ref.set({ sealed: seal(value, uid), updatedAt: FieldValue.serverTimestamp() });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('latest-report failed:', e);
    return res.status(500).json({ error: 'Could not reach the saved report.' });
  }
}
