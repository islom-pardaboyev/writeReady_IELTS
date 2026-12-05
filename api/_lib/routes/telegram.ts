import type { VercelRequest, VercelResponse } from '@vercel/node';
import { timingSafeEqual } from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
import { initFirebase } from '../shared.js';
import { extractJson, normalizeScores } from '../bandScore.js';
import { ensureWebhook, handleUpdate, syncBotProfile, type BotDeps, type Marked, type TgUpdate } from '../studentBot.js';
import { webhookSecret } from '../telegramApi.js';
import { saveBotReport } from '../botSave.js';
import { startMarking } from '../../feedback.js';
import { cronAllowed } from '../cronAuth.js';
import { handleReviewPress, type ReviewCallback } from '../samples/review.js';
import { handleSupportPress } from '../support.js';
import { prepareForPage } from '../samples/generate.js';

/**
 * The student Telegram bot's webhook. Telegram posts every message and button
 * press here; the bot itself is api/_lib/studentBot.ts.
 */

/**
 * The bands and topic in the AI's reply. Throws when there are no
 * real scores, which the bot treats as a failed check and gives back.
 *
 */
export function readCheck(raw: string): Marked {
  const parsed = extractJson(raw) as Record<string, unknown>;
  const scores = normalizeScores(parsed?.scores);
  if (!scores) throw new Error('the reply had no scores');
  const topic = typeof parsed.topic === 'string' && parsed.topic.trim() ? parsed.topic.trim().slice(0, 80) : 'General';
  return { scores, topic, raw };
}

const deps: BotDeps = {
  // The free weekly report's marking, exactly as the site asks for it.
  async mark({ question, essay, wordCount, lock }) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set');
    const message = await startMarking(new Anthropic({ apiKey }), {
      essayText: essay,
      questionText: question,
      taskType: 'Task 2',
      wordCount,
      scoreOnly: true,
      consistency: lock ? { kind: 'lock', scores: lock.scores } : null,
    }, null).finalMessage();
    if (message.stop_reason === 'max_tokens') throw new Error('the reply was cut off');
    return readCheck(message.content.map((b) => (b.type === 'text' ? b.text : '')).join(''));
  },

  // A connected student's check goes into their history on the site like a
  // weekly free report, so opening the essay there shows it again for free.
  saveToAccount: saveBotReport,
};

/**
 * The menu button, commands and descriptions, checked once by each new server
 * after a deploy (on its first update from Telegram), so a change shows in
 * Telegram within seconds instead of at the next hourly job (bot-daily). On
 * later updates this is a finished promise and costs nothing.
 */
let profileChecked: Promise<unknown> | null = null;

function checkProfileOnce(): Promise<unknown> {
  profileChecked ??= syncBotProfile().catch((e) => {
    console.error('telegram: could not check the bot menu:', e);
    profileChecked = null; // the next update tries again
  });
  return profileChecked;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const token = process.env.TELEGRAM_STUDENT_BOT_TOKEN;
  if (!token) {
    console.error('telegram: TELEGRAM_STUDENT_BOT_TOKEN is not set');
    return res.status(500).end();
  }

  // Connects the bot to this address (ensureWebhook). Needs the CRON_SECRET, so
  // a stranger cannot make the server call Telegram over and over:
  //   curl -H "Authorization: Bearer $CRON_SECRET" "https://www.writeready.uz/api/telegram?force=1"
  if (req.method === 'GET') {
    if (!cronAllowed(req)) return res.status(401).json({ connected: false, error: 'Unauthorized' });
    try {
      const status = await ensureWebhook(token, { force: req.query?.force === '1' });
      return res.status(200).json({ connected: true, ...status });
    } catch (e) {
      console.error('telegram: could not set the webhook:', e);
      return res.status(502).json({ connected: false, error: 'Telegram did not accept the setup. Check the bot token in Vercel.' });
    }
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  // Only Telegram knows this secret: it was given it when the webhook was set.
  const expected = Buffer.from(webhookSecret(token));
  const got = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] ?? ''));
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return res.status(401).end();

  const update = req.body as TgUpdate | undefined;
  // Alongside the update, not before it: the student's reply never waits on it.
  const profile = checkProfileOnce();
  if (update && typeof update.update_id === 'number') {
    try {
      initFirebase();
      // Approve / Reject on a sample answer, from the admin chat
      // (api/_lib/samples/review.ts). Anything else is the student bot's.
      const apiKey = process.env.ANTHROPIC_API_KEY;
      const onApproved = (sampleId: string) => prepareForPage(sampleId, apiKey ? new Anthropic({ apiKey }) : null);
      // Confirm / Reject on a gift from /support-the-project (api/_lib/support.ts).
      if (update.callback_query && (await handleSupportPress(update.callback_query as unknown as ReviewCallback))) {
        await profile;
        return res.status(200).end();
      }
      if (update.callback_query && (await handleReviewPress(update.callback_query as unknown as ReviewCallback, { onApproved }))) {
        await profile;
        return res.status(200).end();
      }
      await handleUpdate(update, deps);
    } catch (e) {
      console.error('telegram: update failed:', e);
    }
  }
  // Finished before answering: the server may be frozen once it has replied.
  await profile;
  // Always 200: Telegram sends an update again until it gets one, so a
  // broken update would otherwise come back forever.
  return res.status(200).end();
}
