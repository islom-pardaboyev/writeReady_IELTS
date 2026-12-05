import { getFirestore } from 'firebase-admin/firestore';
import { essayKeys, essaySignature, loadSavedReport } from './savedReports.js';
import { archiveReport, pdfHistoryLimit } from './reportArchive.js';
import { saveReportMistakes } from './miniAppExtras.js';
import { resolvePaidStatus } from './shared.js';
import { extractJson } from './bandScore.js';
import type { BotReport } from './studentBot.js';
import type { CreditSource } from './charges.js';
import { storeReport } from '../feedback.js';

/**
 * Puts a report written in the bot into a connected student's history on the
 * site, exactly as a report written there: the history entry, the saved copy
 * (so opening the essay shows it again for free), the PDF kept for download
 * and the sentences to practise. Used for a connected student's checks
 * (api/_lib/routes/telegram.ts) and when a report's link opens
 * (api/_lib/routes/botLink.ts). Returns the history entry's id.
 */
export async function saveBotReport(uid: string, report: BotReport, source: CreditSource): Promise<string> {
  const { taskType, question, essay, chart } = report;
  const keys = essayKeys(taskType, question, essay);
  const saved = await loadSavedReport(uid, keys.contentKey);
  if (saved?.tier === 'full') return saved.reportId;
  const db = getFirestore();
  // An older score-only report on this essay becomes the full one.
  const reportRef = saved ? db.collection('feedback_reports').doc(saved.reportId) : db.collection('feedback_reports').doc();
  // The saved copy shows the bands the student was shown, which for a text
  // marked before are its locked ones.
  const raw = JSON.stringify({ ...(extractJson(report.raw) as Record<string, unknown>), scores: report.scores });
  await storeReport({
    uid, source, taskType, keys,
    channel: 'bot',
    signature: essaySignature(essay),
    tier: 'full',
    raw,
    scores: report.scores,
    topic: report.topic,
    issues: report.issues ?? [],
    reportRef,
    upgrade: saved !== null,
    newLock: false,
  });
  const extras = await Promise.allSettled([
    (async () => {
      const user = await db.collection('users').doc(uid).get();
      const limit = pdfHistoryLimit(resolvePaidStatus(user.data() ?? {}).plan);
      await archiveReport(uid, reportRef.id, taskType, limit, { raw, essay, question, chartImage: chart });
    })(),
    saveReportMistakes(uid, reportRef.id, JSON.parse(raw) as Record<string, unknown>),
  ]);
  for (const r of extras) if (r.status === 'rejected') console.error('bot: could not keep the report extras:', r.reason);
  return reportRef.id;
}
