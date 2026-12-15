import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { initFirebase, getStudent } from '../shared.js';
import { BORDER_IDS, isBorderId, isStickerId, unlockedFor } from '../avatarUnlock.js';

/**
 * Saves an animated sticker or an animated border on the student's profile.
 *
 *   POST { avatarId?, borderId? }   an "animated/..." sticker and/or a border (null takes it off)
 *
 * Plain avatars are saved from the browser (firestore.rules); these two are
 * the rewards, so only this route can write them, after counting the student's
 * AI reports: stickers open at 3, borders at 6, on any plan (./avatarUnlock.ts). The count is the history the student already has
 * (feedback_reports), so nothing needs a counter or a migration, and a report
 * that was refunded never saved one.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try { initFirebase(); } catch (e) {
    console.error('avatar: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }
  let student;
  try { student = await getStudent(req); } catch {
    return res.status(401).json({ error: 'Please sign in.' });
  }
  if (student.isStaff) return res.status(403).json({ error: 'Avatars are for student accounts.' });

  // One or both, so choosing a sticker and a border is a single request.
  const body = (req.body ?? {}) as Record<string, unknown>;
  const wantsSticker = body.avatarId !== undefined;
  const wantsBorder = body.borderId !== undefined;
  if (!wantsSticker && !wantsBorder) return res.status(400).json({ error: 'Send an avatarId or a borderId.' });
  const takingBorderOff = body.borderId === null;
  if (wantsSticker && !isStickerId(body.avatarId)) return res.status(400).json({ error: 'That avatar does not exist.' });
  if (wantsBorder && !takingBorderOff && !isBorderId(body.borderId)) return res.status(400).json({ error: `Borders are: ${BORDER_IDS.join(', ')}.` });

  try {
    const db = getFirestore();
    const ref = db.collection('users').doc(student.uid);
    // Taking a border off needs no check; putting anything on does. The profile
    // and the count are read together, and the count only when it is needed.
    const needsCount = wantsSticker || (wantsBorder && !takingBorderOff);
    const [snap, counted] = await Promise.all([
      ref.get(),
      needsCount ? db.collection('feedback_reports').where('uid', '==', student.uid).count().get() : null,
    ]);
    if (!snap.exists) return res.status(404).json({ error: 'Profile not found.' });
    if (counted) {
      const open = unlockedFor(counted.data().count);
      if (wantsSticker && !open.stickers) return res.status(403).json({ error: 'Stickers open after 3 AI reports.', problem: 'locked' });
      if (wantsBorder && !takingBorderOff && !open.borders) return res.status(403).json({ error: 'Borders open after 6 AI reports.', problem: 'locked' });
    }

    await ref.update({
      ...(wantsSticker ? { avatarId: body.avatarId } : {}),
      ...(wantsBorder ? { borderId: takingBorderOff ? FieldValue.delete() : body.borderId } : {}),
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('avatar: save failed:', e);
    return res.status(500).json({ error: 'Could not save it just now. Please try again.' });
  }
}
