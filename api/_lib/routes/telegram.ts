import type { VercelRequest, VercelResponse } from '@vercel/node';
import { timingSafeEqual } from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
import { initFirebase } from '../shared.js';
import { ensureWebhook, handleUpdate, syncBotProfile, type BotDeps, type TgUpdate } from '../studentBot.js';
import { botApi, isNetworkError, webhookSecret } from '../telegramApi.js';
import { saveBotReport } from '../botSave.js';
import { chartBlock, markWhole } from '../../feedback.js';
import { cronAllowed } from '../cronAuth.js';
import { runInBackground } from '../errorTracking.js';
import { handleReviewPress, type ReviewCallback } from '../samples/review.js';
import { handleSupportPress } from '../support.js';
import { prepareForPage } from '../samples/generate.js';

/**
 * The student Telegram bot's webhook. Telegram posts every message and button
 * press here; the bot itself is api/_lib/studentBot.ts.
 */

/**
 * How long the AI may write in the bot. The function stops at 300 seconds
 * (vercel.json), and the PDF still has to be made and sent after the marking.
 */
const MARK_MS = 240_000;

const deps: BotDeps = {
  // A report on the site, exactly: same model, same prompt, chart included.
  async mark({ taskType, question, essay, wordCount, chart, lock, anchor }) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set');
    const consistency = lock ? { kind: 'lock' as const, scores: lock.scores } : anchor ? { kind: 'anchor' as const, scores: anchor } : null;
    const marked = await markWhole(
      new Anthropic({ apiKey, maxRetries: 2 }),
      { essayText: essay, questionText: question, taskType, wordCount, consistency },
      chartBlock(chart),
      'report_bot',
      MARK_MS,
    );
    return { scores: marked.scores, topic: marked.topic, raw: marked.raw, issues: marked.issues };
  },

  // Loaded only when a report or a chart is made, so the bot's other replies do not start jsPDF or sharp.
  async pdf(report, reportUrl) {
    const { renderReportPdf } = await import('../reportPdfServer.js');
    return renderReportPdf({ ...report, chartImage: report.chart, reportUrl });
  },
  async chart(fileId) {
    const { toChartDataUrl } = await import('../botChart.js');
    return toChartDataUrl(await botApi('TELEGRAM_STUDENT_BOT_TOKEN').download(fileId));
  },

  // A connected student's report goes into their history on the site.
  saveToAccount: saveBotReport,

  // The report is written after Telegram has its answer, within the same 300 s.
  background: (work) => runInBackground('telegram-check', work),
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
    // A timeout reaching Telegram is passing and the next update tries again:
    // not worth an alert on the admin's phone. Anything else is a real fault.
    if (isNetworkError(e)) console.warn('telegram: could not reach Telegram to check the bot menu:', (e as Error).message);
    else console.error('telegram: could not check the bot menu:', e);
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
