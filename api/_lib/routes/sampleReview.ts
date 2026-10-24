import type { VercelRequest, VercelResponse } from '@vercel/node';
import { initFirebase, readStaffToken, isAdminToken } from '../shared.js';
import { db } from '../db.js';
import { SAMPLES } from '../samples/model.js';
import { sendForReview } from '../samples/review.js';

/**
 * The admin panel's Samples section (src/pages/writing/admin/SamplesSection.tsx)
 * sends a pending sample to the admin's Telegram chat again. Admin only, with
 * the same staff check as api/_lib/routes/botBroadcast.ts.
 *
 * POST { sampleId } -> { sent: true }
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try { initFirebase(); } catch (e) {
    console.error('sample-review: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }

  const staff = await readStaffToken(req);
  if (staff === null) return res.status(401).json({ error: 'Please sign in to the admin panel again.' });
  if (!isAdminToken(staff)) return res.status(403).json({ error: 'Admin only.' });

  const sampleId = (req.body ?? {}).sampleId;
  if (typeof sampleId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(sampleId)) {
    return res.status(400).json({ error: 'Choose a sample to send.' });
  }

  const snap = await db().collection(SAMPLES).doc(sampleId).get();
  if (!snap.exists) return res.status(404).json({ error: 'That sample no longer exists.' });
  if (snap.get('status') !== 'pending') {
    return res.status(409).json({ error: 'Only a sample still waiting for review can be sent again.' });
  }

  try {
    const sent = await sendForReview(sampleId, { resend: true });
    if (!sent) {
      return res.status(502).json({ error: 'The sample could not be sent. Check the admin chat settings on the server.' });
    }
    return res.status(200).json({ sent: true });
  } catch (e) {
    // Never pass Telegram's own message on: it can carry details of the bot.
    console.error(`sample-review: could not send ${sampleId}:`, e);
    return res.status(502).json({ error: 'Telegram did not accept the message. Please try again in a minute.' });
  }
}
