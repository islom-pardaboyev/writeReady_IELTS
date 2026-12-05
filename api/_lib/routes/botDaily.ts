import type { VercelRequest, VercelResponse } from '@vercel/node';
import { initFirebase } from '../shared.js';
import { deleteExpiredLinks, sendDailyPractice, sendReminders, syncBotProfile, WORD_HOURS } from '../studentBot.js';
import { continueBroadcasts } from '../broadcast.js';
import { cronAllowed } from '../cronAuth.js';

/**
 * The Telegram bot's hourly job: the daily practice question, the "your free report is
 * back" messages, removing links that expired unopened, bringing Telegram's
 * command menu up to date after a deploy (syncBotProfile), and finishing an
 * admin post that paused (continueBroadcasts).
 * vercel.json runs this once a day for every hour a student can pick; the
 * free plan allows one daily job per hour, fired somewhere within that hour.
 * Vercel names the job that fired in x-vercel-cron-schedule (UTC); Tashkent
 * is UTC+5 all year.
 *
 * Only Vercel's scheduler may run it: the request has to carry CRON_SECRET
 * (api/_lib/cronAuth.ts). Run by hand with that secret, it serves the current
 * Tashkent hour, whose students are due their question now anyway, and only
 * reminders already due, so it can never send anything early.
 */
export function tashkentHour(schedule: string | undefined, now = new Date()): number {
  const utcHour = schedule ? Number(schedule.trim().split(/\s+/)[1]) : NaN;
  const hour = Number.isInteger(utcHour) ? utcHour : now.getUTCHours();
  return (hour + 5) % 24;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!cronAllowed(req)) {
    console.error('bot-daily: refused a request without the right CRON_SECRET');
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const schedule = req.headers['x-vercel-cron-schedule'];
  const hour = tashkentHour(typeof schedule === 'string' ? schedule : undefined);
  if (!WORD_HOURS.includes(hour)) return res.status(200).json({ skipped: true, hour });

  const startedAt = Date.now();
  try {
    initFirebase();
    // Housekeeping first and never in the way: the words and reminders go out
    // even when Telegram or the database hiccup here.
    const profileUpdated = await syncBotProfile().catch((e) => {
      console.error('bot-daily: could not check the command menu:', e);
      return false;
    });
    const linksDeleted = await deleteExpiredLinks().catch((e) => {
      console.error('bot-daily: could not delete expired links:', e);
      return 0;
    });
    const practice = await sendDailyPractice(hour);
    const reminders = await sendReminders();
    // Last, with what is left of the function's 300 s.
    const postsFinished = await continueBroadcasts(Math.min(Date.now() + 150_000, startedAt + 270_000)).catch((e) => {
      console.error('bot-daily: could not carry on a post:', e);
      return 0;
    });
    return res.status(200).json({ hour, practice, reminders, linksDeleted, profileUpdated, postsFinished });
  } catch (e) {
    console.error('bot-daily: failed:', e);
    return res.status(500).json({ error: 'Daily practice failed.' });
  }
}
