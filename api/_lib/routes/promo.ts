import type { VercelRequest, VercelResponse } from '@vercel/node';
import { initFirebase, getStudent } from '../shared.js';
import { PromoError, redeemPromo } from '../promo.js';

/**
 * A student enters a promo code on the Pricing page (api/_lib/promo.ts).
 *
 *   POST { code }   uses the code for the signed-in student
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try { initFirebase(); } catch (e) {
    console.error('promo: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }
  let student;
  try {
    student = await getStudent(req);
  } catch {
    return res.status(401).json({ error: 'Please sign in to use a promo code.' });
  }
  // Staff sign-ins are not student accounts.
  if (student.isStaff) return res.status(403).json({ error: 'Promo codes are for student accounts.' });

  const body = (req.body ?? {}) as Record<string, unknown>;
  try {
    const result = await redeemPromo(student.uid, student.email, body.code);
    return res.status(200).json(result);
  } catch (e) {
    if (e instanceof PromoError) return res.status(400).json({ error: e.message, problem: e.problem });
    console.error('promo: redeem failed:', e);
    return res.status(500).json({ error: 'The code could not be used just now. Please try again.' });
  }
}
