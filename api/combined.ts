import type { VercelRequest, VercelResponse } from '@vercel/node';
import { withErrorTracking } from './_lib/errorTracking.js';

/**
 * Several small endpoints in one function. Vercel's Hobby plan deploys at
 * most 12 functions and the site already had 12 before the Telegram bot, so
 * these share one. vercel.json rewrites each address here with ?route=, so
 * the addresses themselves (/api/seen, /api/telegram, /api/bot-link,
 * /api/bot-daily, /api/bot-broadcast, /api/email-code, /api/report-pdf, /api/blog-image, /api/site-stats, /api/recent-exams, /api/samples,
 * /api/center-invite, /api/promo, /api/avatar, /api/question-bot, /api/tg-app, /api/vocab, /api/vocab-admin, /api/bot-update-notice, /api/support, /api/support-wall, /api/client-error, /api/health) stay the same for the
 * browser, Telegram and the cron jobs.
 *
 * Each route is loaded only when it is asked for, so a /api/seen stamp does
 * not start the AI client the bot needs. A new small endpoint can join here
 * the same way instead of taking a function of its own.
 */
type Handler = (req: VercelRequest, res: VercelResponse) => unknown;

const ROUTES: Record<string, () => Promise<{ default: Handler }>> = {
  seen: () => import('./_lib/routes/seen.js'),
  telegram: () => import('./_lib/routes/telegram.js'),
  'bot-link': () => import('./_lib/routes/botLink.js'),
  'bot-daily': () => import('./_lib/routes/botDaily.js'),
  'bot-broadcast': () => import('./_lib/routes/botBroadcast.js'),
  'email-code': () => import('./_lib/routes/emailCode.js'),
  'report-pdf': () => import('./_lib/routes/reportPdf.js'),
  'blog-image': () => import('./_lib/routes/blogImage.js'),
  'site-stats': () => import('./_lib/routes/siteStats.js'),
  samples: () => import('./_lib/routes/samples.js'),
  'sample-review': () => import('./_lib/routes/sampleReview.js'),
  'center-invite': () => import('./_lib/routes/centerInvite.js'),
  'latest-report': () => import('./_lib/routes/latestReport.js'),
  'recent-exams': () => import('./_lib/routes/recentExams.js'),
  promo: () => import('./_lib/routes/promo.js'),
  avatar: () => import('./_lib/routes/avatar.js'),
  'question-bot': () => import('./_lib/routes/questionBot.js'),
  'tg-app': () => import('./_lib/routes/tgApp.js'),
  'story-card': () => import('./_lib/routes/storyCard.js'),
  'vocab-admin': () => import('./_lib/routes/vocabAdmin.js'),
  // The website's Vocabulary pages (the Mini App uses tg-app).
  vocab: () => import('./_lib/routes/vocab.js'),
  'bot-update-notice': () => import('./_lib/routes/botUpdateNotice.js'),
  'notify-teacher': () => import('./_lib/routes/notifyTeacher.js'),
  'staff-setup': () => import('./_lib/routes/staffSetup.js'),
  'client-error': () => import('./_lib/routes/clientError.js'),
  health: () => import('./_lib/routes/health.js'),
  // /api/support and /api/support-wall: gifts from /support-the-project.
  support: () => import('./_lib/routes/support.js'),
};

/** One wrapped handler per route, made the first time it is asked for. */
const wrapped = new Map<string, ReturnType<typeof withErrorTracking>>();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const route = typeof req.query.route === 'string' ? req.query.route : '';
  const load = Object.prototype.hasOwnProperty.call(ROUTES, route) ? ROUTES[route] : undefined;
  if (!load) return res.status(404).json({ error: 'Not found' });
  let run = wrapped.get(route);
  if (!run) {
    run = withErrorTracking(route, async (q, r) => (await load()).default(q, r));
    wrapped.set(route, run);
  }
  return run(req, res);
}
