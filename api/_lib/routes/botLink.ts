import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setCors } from '../cors.js';
import { initFirebase, getUid } from '../shared.js';
import { openLink, connectedTelegrams, disconnectTelegram } from '../studentBot.js';
import { saveBotReport } from '../botSave.js';

/**
 * The Telegram bot's links (src/pages/TelegramLinkPage.tsx). A signed-in
 * student sends the link's code; when opening it would connect a Telegram
 * account, this first answers { kind: 'confirm', telegram } and changes
 * nothing. Sent again with `confirm: true` (their tap on Connect), it connects their Telegram to their site
 * account and, for a "See full feedback" link, saves the check they got in
 * the bot to this account and returns the essay, which the site then opens
 * with that check already in place (openLink in api/_lib/studentBot.ts).
 *
 * The Account page (src/components/profile/TelegramCard.tsx) uses the same
 * address: { action: 'list' } and { action: 'disconnect', telegramId }.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res, 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try { initFirebase(); } catch (e) {
    console.error('bot-link: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }
  let uid: string;
  try { uid = await getUid(req); } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }

  const { code, confirm, action, telegramId } = (req.body ?? {}) as { code?: unknown; confirm?: unknown; action?: unknown; telegramId?: unknown };
  if (action === 'list' || action === 'disconnect') {
    try {
      if (action === 'list') return res.status(200).json({ accounts: await connectedTelegrams(uid) });
      if (typeof telegramId !== 'string' || !/^\d{1,20}$/.test(telegramId)) return res.status(400).json({ error: 'Which Telegram? Reload the page and try again.' });
      const done = await disconnectTelegram(uid, telegramId);
      if (done === 'not-connected') return res.status(404).json({ error: 'That Telegram is not connected to your account any more. Reload the page.' });
      if (done === 'locked') return res.status(400).json({ error: 'You sign in with this Telegram, so it cannot be disconnected.' });
      return res.status(200).json(done);
    } catch (e) {
      console.error(`bot-link: ${action} failed:`, e);
      return res.status(500).json({ error: action === 'list' ? 'Could not read your Telegram connection.' : 'Could not disconnect. Please try again.' });
    }
  }
  if (typeof code !== 'string') return res.status(400).json({ error: 'The link is incomplete.' });
  try {
    const opened = await openLink(code, uid, saveBotReport, confirm === true);
    if (opened === 'not-ready') {
      return res.status(409).json({ error: 'Your account is still being set up. Wait a few seconds, then reload this page.' });
    }
    if (!opened) {
      return res.status(404).json({ error: 'This link was already opened, or it has expired. Each link opens once: for a new one, go back to the Telegram bot.' });
    }
    return res.status(200).json(opened);
  } catch (e) {
    console.error('bot-link: could not open the link:', e);
    return res.status(500).json({ error: 'Could not open the link. Please try again.' });
  }
}
