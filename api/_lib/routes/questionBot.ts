import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash, timingSafeEqual } from 'crypto';
import { initFirebase } from '../shared.js';
import { cronAllowed } from '../cronAuth.js';
import { botApi } from '../telegramApi.js';
import { handleInboxUpdate, reviewChatId, type InboxUpdate } from '../questionInbox/inbox.js';
import { claudeReader } from '../questionInbox/read.js';
import { db } from '../db.js';
import { handleVocabMessage, type VocabMessage } from '../vocabBot/bot.js';
import { claudeWriter } from '../vocabBot/generate.js';

/**
 * @writeready_bot's webhook (TELEGRAM_TOKEN): posts in the admin's question
 * channel and the Publish / Skip / replies on their previews
 * (api/_lib/questionInbox), and in its private chat the vocabulary topic
 * maker behind a login (api/_lib/vocabBot). The student bot has its own, /api/telegram.
 *
 * Connect it once after deploying (needs the CRON_SECRET):
 *   curl -H "Authorization: Bearer $CRON_SECRET" "https://www.writeready.uz/api/question-bot"
 */

const WEBHOOK_URL = 'https://www.writeready.uz/api/question-bot';

/** Derived from the token, so there is no second secret to keep. Only Telegram is given it. */
const secretFor = (token: string) => createHash('sha256').update(`writeready-question-bot:${token}`).digest('hex').slice(0, 48);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const token = process.env.TELEGRAM_TOKEN;
  if (!token) {
    console.error('question-bot: TELEGRAM_TOKEN is not set');
    return res.status(500).end();
  }
  const bot = botApi('TELEGRAM_TOKEN');

  if (req.method === 'GET') {
    if (!cronAllowed(req)) return res.status(401).json({ connected: false, error: 'Unauthorized' });
    try {
      await bot.tg('setWebhook', {
        url: WEBHOOK_URL,
        secret_token: secretFor(token),
        allowed_updates: ['channel_post', 'message', 'callback_query'],
      });
      const me = await bot.tg<{ username: string }>('getMe', {});
      const info = await bot.tg<{ pending_update_count?: number; last_error_message?: string }>('getWebhookInfo', {});
      return res.status(200).json({
        connected: true,
        bot: `@${me.username}`,
        questionChannelSet: Boolean((process.env.QUESTION_CHANNEL_ID ?? '').trim()),
        reviewChatSet: Boolean(reviewChatId()),
        pending: info.pending_update_count ?? 0,
        lastError: info.last_error_message ?? null,
      });
    } catch (e) {
      console.error('question-bot: could not set the webhook:', e);
      return res.status(502).json({ connected: false, error: 'Telegram did not accept the setup. Check TELEGRAM_TOKEN in Vercel.' });
    }
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const expected = Buffer.from(secretFor(token));
  const got = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] ?? ''));
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return res.status(401).end();

  const update = req.body as (InboxUpdate & { update_id?: number }) | undefined;
  if (update && typeof update.update_id === 'number') {
    try {
      initFirebase();
      const apiKey = () => {
        const key = process.env.ANTHROPIC_API_KEY;
        if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
        return key;
      };
      const handled = await handleInboxUpdate(update, () => claudeReader(apiKey()));
      // A private message the inbox did not take: vocabulary topics (api/_lib/vocabBot).
      if (!handled && update.message) {
        await handleVocabMessage(update.message as unknown as VocabMessage, {
          fs: db(), tg: bot.tg, download: bot.download, ask: () => claudeWriter(apiKey()),
        });
      }
    } catch (e) {
      console.error('question-bot: update failed:', e);
    }
  }
  // Always 200: Telegram sends a failed update again and again otherwise.
  return res.status(200).end();
}
