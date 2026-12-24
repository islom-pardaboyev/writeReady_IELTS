import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setCors } from './_lib/cors.js';
import { initFirebase, getUid } from './_lib/shared.js';
import { LIMITS, essayKeys, loadSavedReport, type SavedReport } from './_lib/savedReports.js';
import { MAX_SENTENCES, countSentences } from './_lib/essayGuard.js';
import { CreditError, consumeCredit, type Credit } from './_lib/credits.js';
import { FREE_EVERY_DAYS } from './_lib/freeReport.js';
import { withErrorTracking } from './_lib/errorTracking.js';

const dayMonth = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// FeedbackPage.tsx spots this error by its "report limit reached" wording (old builds: "analysis").
function centerLimitMessage(renewsAt: Date | null): string {
  return renewsAt
    ? `Monthly report limit reached. Your learning center has used all the reports it bought for this month, and they renew on ${dayMonth(renewsAt)}. Ask your center for more places.`
    : 'Monthly report limit reached. Your learning center has used all the reports it bought. Ask your center to renew its contract.';
}

function limitReachedMessage(renewsAt: Date | null): string {
  return renewsAt
    ? `Monthly report limit reached. Your reports renew on ${dayMonth(renewsAt)}.`
    : 'Monthly report limit reached. Your plan ends before it renews: renew the plan to get more reports.';
}

// The page spots this error by its "free essay check" wording.
function freeUsedMessage(next: Date | null): string {
  const when = next ? ` The next one is ready on ${dayMonth(next)}.` : '';
  return `You've used your free essay check (one every ${FREE_EVERY_DAYS} days).${when} Upgrade to Basic, Standard, or Premium for more reports.`;
}

// The page shows this text as it is. It must not contain "free essay check" or
// "report limit reached": FeedbackPage.tsx takes those for a used-up allowance and
// hides its Try again button.
const IN_PROGRESS_MESSAGE =
  'A report for this essay was started a moment ago and is not finished yet, so you were not charged again. Wait a minute, then press Try again: a finished report opens for free.';

function savedResponse(saved: SavedReport) {
  return { saved: { raw: saved.raw, tier: saved.tier, reportId: saved.reportId } };
}

async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res, 'POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Checked before any credit is taken, so a missing secret can never charge
  // a student for a report that cannot be signed.
  if (!process.env.NONCE_SECRET) {
    console.error('pre-check: NONCE_SECRET is not set');
    return res.status(500).json({ error: 'AI feedback is not set up correctly. Please contact @writeready_admin on Telegram.' });
  }

  try { initFirebase(); } catch (e: unknown) {
    console.error('pre-check: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }

  let uid: string;
  try { uid = await getUid(req); } catch {
    return res.status(401).json({ error: 'Invalid or missing auth token. Please sign in again.' });
  }

  // A report is saved once it is marked. When the browser says which essay
  // it wants, look for this student's saved report on it first: opening it
  // again never costs a credit, on any device. `lookupOnly` asks without
  // ever charging, for a page that only wants to know. Older browsers send
  // no essay and go straight to charging, as before.
  const { essayText, questionText, taskType, lookupOnly } = req.body ?? {};
  const hasEssay =
    typeof essayText === 'string' && essayText.trim() !== '' && essayText.length <= LIMITS.essayChars &&
    typeof questionText === 'string' && questionText.trim() !== '' && questionText.length <= LIMITS.questionChars &&
    (taskType === 'Task 1' || taskType === 'Task 2');
  if (lookupOnly === true && !hasEssay) return res.status(400).json({ error: 'The essay to look up is missing.' });
  // Refused before anything is charged: a report goes through every sentence,
  // so an essay of hundreds of tiny ones can only be cut off (api/_lib/essayGuard.ts).
  if (hasEssay) {
    const sentences = countSentences(essayText);
    if (sentences > MAX_SENTENCES) {
      return res.status(413).json({ error: `Your essay has ${sentences} sentences. The checker accepts up to ${MAX_SENTENCES}. You were not charged.` });
    }
  }

  // Names the essay on the charge taken below, so a second request for it while
  // its report is still being written is not charged again (IN_PROGRESS).
  const keys = hasEssay ? essayKeys(taskType, questionText, essayText) : null;
  const contentKey = keys?.contentKey;

  let saved: SavedReport | null = null;
  if (keys) {
    try {
      saved = await loadSavedReport(uid, keys.contentKey);
    } catch (e) {
      // Not finding a saved report costs the student at most a fresh marking.
      console.error('pre-check: could not read saved reports:', e);
    }
    if (saved && (saved.tier === 'full' || lookupOnly === true)) return res.status(200).json(savedResponse(saved));
    if (!saved && lookupOnly === true) return res.status(200).json({ saved: null });
  }

  // An old score-only report (`saved` here) is upgraded by buying the full one.
  let credit: Credit;
  try {
    credit = await consumeCredit(uid, contentKey);
  } catch (e: unknown) {
    // The student holds the score-only report and cannot buy the full one
    // right now: give them what they have rather than an error.
    if (saved) return res.status(200).json(savedResponse(saved));
    if (e instanceof CreditError) {
      if (e.code === 'LIMIT_REACHED') return res.status(429).json({ error: limitReachedMessage(e.renewsAt) });
      if (e.code === 'CENTER_LIMIT') return res.status(429).json({ error: centerLimitMessage(e.renewsAt) });
      if (e.code === 'FREE_LIMIT_REACHED') return res.status(429).json({ error: freeUsedMessage(e.renewsAt) });
      if (e.code === 'FREE_BUSY') return res.status(429).json({ error: "Today's free reports are all taken. Yours is still yours: please try again tomorrow." });
      if (e.code === 'IN_PROGRESS') return res.status(409).json({ error: IN_PROGRESS_MESSAGE, inProgress: true });
      if (e.code === 'USER_NOT_FOUND') return res.status(404).json({ error: 'User profile not found.' });
      if (e.code === 'PAUSED') return res.status(429).json({ error: "Several of your reports didn't finish today. You weren't charged for any of them, but new reports are paused until tomorrow. If this keeps happening, message @writeready_admin on Telegram." });
    }
    return res.status(500).json({ error: 'Usage tracking error. Please try again.' });
  }

  // Every report is the full one now. `limited` and `isBonus` are kept for
  // older clients still in a browser tab.
  const { source, token } = credit;
  return res.status(200).json({ token, source, limited: false, isBonus: source !== 'paid', uid });
}

export default withErrorTracking('pre-check', handler);
