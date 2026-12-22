import type { VercelRequest, VercelResponse } from '@vercel/node';
import { initFirebase, isAdminToken, readStaffToken } from '../shared.js';
import { SupportError, createGift, decide, notifyAdmins, readGift, wall, type Decision } from '../support.js';
import { mailboxProblem } from '../emailDomain.js';
import { underGlobalCap } from '../globalCap.js';

/**
 * Gifts from /support-the-project (api/_lib/support.ts has the rules).
 *
 *   POST { amount, currency, name, email, message, website }
 *        A visitor says they sent a gift -> { ok: true }. `website` is a field
 *        people never see: when a bot fills it in, nothing is saved, but the
 *        answer looks the same.
 *   POST { action: 'decide', id, decision }   Admins only (staff token).
 *        decision = confirm | quiet | reject | unlist | delete -> { outcome, status, emailed }
 *   GET  (/api/support-wall)   The wall: { count, supporters }. Cached for a minute.
 */

const DECISIONS = new Set<Decision>(['confirm', 'quiet', 'reject', 'unlist', 'delete']);

/** Gifts the admins are messaged about in an hour (createGift limits one address). */
const ALL_GIFTS_PER_HOUR = 30;

function clientIp(req: VercelRequest): string {
  return String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try { initFirebase(); } catch (e) {
    console.error('support: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }

  if (req.method === 'GET') {
    try {
      const data = await wall();
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      return res.status(200).json(data);
    } catch (e) {
      console.error('support: the wall could not be read:', e);
      return res.status(500).json({ error: 'The wall could not be read just now.' });
    }
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  if (body.action === 'decide') {
    const staff = await readStaffToken(req);
    if (!staff) return res.status(401).json({ error: 'Please sign in to the admin panel again.' });
    if (!isAdminToken(staff)) return res.status(403).json({ error: 'Only admins can confirm gifts.' });
    const id = typeof body.id === 'string' && /^[\w-]{1,40}$/.test(body.id) ? body.id : '';
    const decision = body.decision as Decision;
    if (!id || !DECISIONS.has(decision)) return res.status(400).json({ error: 'Unknown gift or decision.' });
    try {
      return res.status(200).json(await decide(id, decision, staff.email || staff.uid));
    } catch (e) {
      console.error(`support: ${decision} on ${id} failed:`, e);
      return res.status(500).json({ error: 'That did not work just now. Please try again.' });
    }
  }

  // A bot filled in the hidden field: answer as if it worked, save nothing.
  if (typeof body.website === 'string' && body.website.trim()) return res.status(200).json({ ok: true });
  try {
    const gift = readGift(body);
    // Throwaway inboxes and domains that take no mail are refused before anything is saved (api/_lib/emailDomain.ts).
    const refused = await mailboxProblem(gift.email);
    if (refused) return res.status(400).json({ error: refused });
    const id = await createGift(gift, clientIp(req));
    // All senders together, so many addresses cannot fill the admins' Telegram.
    // The gift is saved either way (the money is already sent); over the cap it
    // only waits in Admin -> Supporters. Counted after createGift, so sends one
    // address has refused cannot use up everyone's hour.
    const ring = await underGlobalCap('support_gifts', new Date().toISOString().slice(0, 13), ALL_GIFTS_PER_HOUR)
      .catch(() => false);
    // Before answering: the server may be frozen once it has replied.
    if (ring) await notifyAdmins(id, gift);
    else console.warn('support: hourly notice cap reached; a gift waits in Admin -> Supporters');
    return res.status(200).json({ ok: true });
  } catch (e) {
    if (e instanceof SupportError) return res.status(e.status).json({ error: e.message });
    console.error('support: a gift could not be saved:', e);
    return res.status(500).json({ error: 'We could not save this just now. Please try again.' });
  }
}
