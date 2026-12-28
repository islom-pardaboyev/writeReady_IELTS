import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router';
import { Loader2, Lock, AlertTriangle, CheckCircle2, Sparkles, Info, Repeat2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/layout/AppShell';
import { Button } from '../components/ui/Button';
import { decodeReport } from '../lib/reportEncoding';
import { CharacterNote } from '../components/ui/CharacterNote';
import concernedArt from '../assets/people/concerned.svg';
import { mayStartFeedback } from '../lib/feedbackIntent';
import type { ReportData } from '../lib/reportEncoding';
import { getFeedbackReportHistory, getProgressReports } from '../firebase/firestore';
import { forgetProgressCache, readProgressCache } from '../lib/progressCache';
import { isTask1 } from '../lib/dashboardStats';
import { hasLatestReport, rememberLatestReport } from '../lib/latestReports';
import { ReportStreamReader, emptyProgress, type ReportProgress } from '../lib/reportStream';
import { db } from '../firebase/config';
import { loadTask1Chart, useTask1Chart } from '../lib/task1Chart';
import type { EnhancedFeedbackResult } from '../types';
import { CRITERIA, extractJson, reportBand } from '@shared/bandScore';
import { layoutTask2 } from '@shared/questionLayout';
import { toFeedbackResult, withRealQuotes } from '../lib/feedbackResult';
import { FREE_EVERY_DAYS, freeReportBackOn, hasFreeReport } from '../lib/freeAllowance';
import { canCheckPractice } from '../lib/reportAccess';
import { isPaidPlan } from '../lib/plans';
import { reportsLeft } from '../lib/modeAccess';
import { loadFeedbackPdf } from '../lib/pdfLoad';
import { autoSendPdf } from '../lib/autoSendPdf';
import { inTelegram } from '../lib/telegramWebApp';
import { useSingleRun } from '../hooks/useSingleRun';
import {
  COULD_NOT_REACH_MESSAGE, CONNECTION_LOST_MESSAGE, FIRST_WORDS_TIMEOUT_MS, PRE_CHECK_TIMEOUT_MS, STREAM_SILENCE_MS, stallGuard,
} from '../lib/reportRequest';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { ScoreCardDialog } from '@/components/ui/ScoreCardDialog';
import { ReportLoader } from '@/components/report/ReportLoader';
import { FeedbackReport } from '@/components/report/FeedbackReport';
import { ReportHeader } from '@/components/report/ReportHeader';
import { FreeReportCard, type ResultCompare } from '@/components/report/ScoreCard';
import type { WordCheck } from '@/components/report/PracticeTab';
import { FOCUS, OUTLINE_BTN } from '@/components/report/ui';
import { SampleConsentCard } from '@/components/feedback/SampleConsentCard';
import { countWords } from '@/lib/wordCount';

type TaskKey = 'task1' | 'task2';

const MARKED_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// The four criteria, in report order, for the loader that stands in for the report.
const CATEGORY_META: { key: string }[] = [
  { key: 'taskAchievement' },
  { key: 'coherenceCohesion' },
  { key: 'lexicalResource' },
  { key: 'grammaticalRangeAccuracy' },
];


const CAT_LABELS: Record<string, string> = {
  taskAchievement: 'Task Achievement',
  coherenceCohesion: 'Coherence & Cohesion',
  lexicalResource: 'Lexical Resource',
  grammaticalRangeAccuracy: 'Grammatical Range & Accuracy',
};

function categorizeIssue(issue: string): string | null {
  const lower = issue.toLowerCase();
  if (/article|a\/an|\bthe\b/.test(lower)) return 'Article usage';
  if (/subject.verb|agreement/.test(lower)) return 'Subject-verb agreement';
  if (/tense|past|present|future/.test(lower)) return 'Verb tense';
  if (/coher|cohes|connect|transition|discourse/.test(lower)) return 'Coherence & transitions';
  if (/vocab|word choice|lexical|synonym/.test(lower)) return 'Vocabulary range';
  if (/structur|organ|paragraph/.test(lower)) return 'Essay structure';
  if (/complex|clause|sentence variet/.test(lower)) return 'Sentence variety';
  if (/punctuat|comma|period/.test(lower)) return 'Punctuation';
  return null;
}


/**
 * The free plan gives one AI report every 30 days. A mock exam gives the
 * student two essays. This is where those two facts meet, so it does two jobs: before
 * anything is spent it asks which essay to mark, and afterwards it says where
 * the report went instead of leaving an empty panel behind.
 */
function FreeTaskGate({
  hasCredit,
  backOn,
  markedTask,
  onChoose,
}: {
  hasCredit: boolean;
  /** The day the next free report is ready, "" when it is ready now. */
  backOn: string;
  markedTask: TaskKey | null;
  onChoose: (task: TaskKey) => void;
}) {
  const label = (t: TaskKey) => (t === 'task1' ? 'Task 1' : 'Task 2');

  if (hasCredit && !markedTask) {
    return (
      <div className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-8">
        <span className="mb-4 flex size-11 items-center justify-center rounded-[14px] bg-[var(--accent)] text-[var(--accent-foreground)]">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">Which essay should we mark?</h2>
        <p className="mt-2 max-w-prose text-base leading-relaxed text-[var(--text-secondary)]">
          You wrote two essays, and the free plan includes <strong className="text-[var(--text-primary)]">one full AI
          report every {FREE_EVERY_DAYS} days</strong>. Pick the essay you want marked. The other one stays saved and
          unmarked until your next free report.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {(['task1', 'task2'] as const).map((t) => (
            <Button key={t} onClick={() => onChoose(t)}>
              Mark {label(t)}
            </Button>
          ))}
        </div>
        <p className="mt-4 text-sm text-[var(--text-secondary)]">
          Need both marked?{' '}
          <Link to="/pricing" className="font-semibold text-[var(--ink-blue)]">
            A paid plan
          </Link>{' '}
          has enough reports for every essay you write.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-8">
      <span className="mb-4 flex size-11 items-center justify-center rounded-[14px] bg-[var(--accent)] text-[var(--accent-foreground)]">
        <Lock className="size-5" aria-hidden />
      </span>
      <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">This essay is not marked</h2>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-[var(--text-secondary)]">
        The free plan includes one full AI report every {FREE_EVERY_DAYS} days
        {markedTask ? <>, and this one went to <strong className="text-[var(--text-primary)]">{label(markedTask)}</strong></> : null}
        . Your essay is saved, so you can mark it once your next free report {backOn ? `is ready on ${backOn}` : 'arrives'}.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/pricing">
          <Button>See paid plans</Button>
        </Link>
        <Link to="/dashboard">
          <Button variant="secondary">Back to dashboard</Button>
        </Link>
      </div>
    </div>
  );
}

/**
 * Shown when a report link was not made by this tab's own writing page (see
 * src/lib/feedbackIntent.ts). The address carries the whole essay, so anyone can
 * make a link with any essay in it, and opening it must not spend the student's
 * report by itself. It shows what is in the link and waits for a button.
 */
function StartGate({
  taskName, question, essay, words, onStart,
}: {
  taskName: string;
  question: string;
  essay: string;
  words: number;
  onStart: () => void;
}) {
  return (
    <div className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-8">
      <span className="mb-4 flex size-11 items-center justify-center rounded-[14px] bg-[var(--accent)] text-[var(--accent-foreground)]">
        <Sparkles className="size-5" aria-hidden />
      </span>
      <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">Get AI feedback on this essay?</h2>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-[var(--text-secondary)]">
        You opened this report from a link, so nothing has been marked yet. Marking uses{' '}
        <strong className="text-[var(--text-primary)]">one report</strong> from your plan. Check that the essay below is yours first.
      </p>
      <div className="mt-4 rounded-[14px] bg-[var(--bg-subtle)] p-4 text-sm">
        <p className="m-0 font-semibold text-[var(--text-primary)]">{taskName} · {words} words</p>
        {question && <p className="mt-2 mb-0 line-clamp-2 text-[var(--text-secondary)]">{question}</p>}
        <p className="mt-2 mb-0 line-clamp-4 whitespace-pre-line break-words text-[var(--text-primary)]">{essay}</p>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={onStart}>Get AI feedback</Button>
        <Link to="/dashboard">
          <Button variant="secondary">Not now</Button>
        </Link>
      </div>
    </div>
  );
}


/** A report the server kept for this student (api/pre-check.ts), as this page shows it. */
interface SavedReport { raw: string; tier: 'full' | 'limited'; reportId: string }

function fromSaved(saved: SavedReport, taskType: 'Task 1' | 'Task 2'): EnhancedFeedbackResult | null {
  try {
    const result = toFeedbackResult(extractJson(saved.raw), saved.tier === 'limited', taskType);
    return result && { ...result, reportId: saved.reportId, basis: 'saved' };
  } catch {
    return null;
  }
}

/** What the PDF of one essay's report is made from. */
function pdfOptions(taskKey: TaskKey, feedback: EnhancedFeedbackResult, data: ReportData, chart: string) {
  const first = taskKey === 'task1';
  return {
    feedback,
    taskNum: first ? 1 as const : 2 as const,
    question: first ? data.task1?.report : data.task2?.report,
    imageSrc: first ? chart : null,
    essay: (first ? data.userText1 : data.userText2) ?? '',
    fileName: `WriteReady_Feedback_Task${first ? 1 : 2}_${new Date().toISOString().slice(0, 10)}.pdf`,
    reportUrl: `${window.location.origin}${window.location.pathname}`,
  };
}

/** The fields sessionStorage keeps beside the report itself. */
function withStoredMeta(result: EnhancedFeedbackResult, stored: EnhancedFeedbackResult): EnhancedFeedbackResult {
  return { ...result, reportId: stored.reportId, basis: stored.basis };
}





/**
 * One report page per report: moving from one /feedback/:id to another (the
 * sidebar's latest report, the browser's back button) starts a fresh page, so
 * nothing of the report before (its feedback, a report still being written)
 * can show up under the new address.
 */
export function FeedbackPage() {
  const { id } = useParams<{ id: string }>();
  return <ReportForAddress key={id} />;
}

function ReportForAddress() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile, refreshProfile, loading: authLoading } = useAuth();

  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [selectedTask, setSelectedTask] = useState<TaskKey>('task2');
  const [wordCountWarning, setWordCountWarning] = useState<string | null>(null);
  const [decodeError, setDecodeError] = useState(false);
  const [hasBothTasks, setHasBothTasks] = useState(false);

  const [loadings, setLoadings] = useState<Record<string, boolean>>({});
  // What the report loader shows per task: the step, the percent, and the bands
  // and fixes as soon as they are written (src/lib/reportStream.ts).
  const [analysis, setAnalysis] = useState<Record<string, ReportProgress>>({});
  const [feedbacks, setFeedbacks] = useState<Record<string, EnhancedFeedbackResult>>({});
  const [feedbackErrors, setFeedbackErrors] = useState<Record<string, string>>({});

  const loading = loadings[selectedTask] ?? false;
  const storedFeedback = feedbacks[selectedTask] ?? null;
  const essayForTask = (selectedTask === 'task1' ? reportData?.userText1 : reportData?.userText2) ?? '';
  // What the page shows and the PDF exports. The stored copy stays as the AI wrote it.
  const feedback = useMemo(
    () => storedFeedback && withRealQuotes(storedFeedback, essayForTask),
    [storedFeedback, essayForTask],
  );
  const feedbackError = feedbackErrors[selectedTask] ?? null;

  // This report against the student's last one of the same task, so a Task 2
  // is read next to the Task 2 before it, never the Task 1 written in between.
  const [compare, setCompare] = useState<ResultCompare | null>(null);
  // "3 Dec 2026" on the title block: the date the saved report was made.
  const [markedAt, setMarkedAt] = useState<string | null>(null);
  const compareUid = user?.uid;
  const compareReportId = feedback?.reportId;
  const compareOverall = feedback?.scores.overall;
  const compareScores = feedback?.scores;
  useEffect(() => {
    setCompare(null);
    setMarkedAt(null);
    if (!compareUid || !compareReportId || compareOverall === undefined || !compareScores) return;
    let off = false;
    (async () => {
      const cached = readProgressCache(compareUid);
      const list = cached?.reports.some((r) => r.id === compareReportId) ? cached.reports : await getProgressReports(compareUid, 20);
      const at = list.findIndex((r) => r.id === compareReportId);
      if (at < 0) return; // older than the newest 20: nothing near it to compare with
      const now = list[at];
      if (!off && now.createdAt) setMarkedAt(MARKED_DATE.format(now.createdAt));
      const before = list.slice(0, at).reverse().find((r) => isTask1(r.taskType) === isTask1(now.taskType) && reportBand(r.scores) !== null);
      const previous = before && reportBand(before.scores);
      if (off || !before || previous === null || previous === undefined) return;
      const criteria: Record<string, number> = {};
      for (const c of CRITERIA) {
        const was = before.scores[c];
        const is = (compareScores as unknown as Record<string, number>)[c];
        if (typeof was === 'number' && typeof is === 'number') criteria[c] = is - was;
      }
      setCompare({ task: isTask1(now.taskType) ? 'Task 1' : 'Task 2', delta: compareOverall - previous, previous, criteria });
    })().catch(() => { /* the comparison is a bonus: no chip when it cannot be worked out */ });
    return () => { off = true; };
  }, [compareUid, compareReportId, compareOverall, compareScores]);

  // The question is folded away: the student has just written it.
  const [questionOpen, setQuestionOpen] = useState(false);

  const [recurringIssues, setRecurringIssues] = useState<string[]>([]);
  const { busy: exporting, run: runExport } = useSingleRun();
  const [scoreCardOpen, setScoreCardOpen] = useState(false);
  const storedChart = useTask1Chart(db, reportData?.task1 ?? null);
  // Quick Write lets a student upload their own chart, which rides along in
  // the link rather than living in the database.
  const task1Chart = storedChart || (reportData?.task1?.image ?? '');

  // Decode report from URL
  useEffect(() => {
    if (!id) return;
    try {
      const data = decodeReport(id);
      setReportData(data);
      const hasT1 = !!(data.task1?.report && data.userText1);
      const hasT2 = !!(data.task2?.report && data.userText2);
      setHasBothTasks(hasT1 && hasT2);
      if (hasT2) setSelectedTask('task2');
      else if (hasT1) setSelectedTask('task1');
    } catch {
      setDecodeError(true);
    }
  }, [id]);

  // Reports generated earlier in this browser session are in sessionStorage.
  // Restore them on mount, so reloading the page shows the report again rather
  // than the gate below, and so markedTask knows which essay a free
  // report was already spent on.
  useEffect(() => {
    if (!id) return;
    const restored: Record<string, EnhancedFeedbackResult> = {};
    for (const t of ['task1', 'task2'] as const) {
      const raw = sessionStorage.getItem(`feedback_${id}_${t}`);
      if (!raw) continue;
      try {
        const stored = JSON.parse(raw) as EnhancedFeedbackResult;
        // Entries cached before `limited` was set correctly claim to be full
        // reports while carrying none of the data a full report has. A report
        // with no sentence analysis and no vocabulary is a score-only one.
        const looksLimited = stored.limited === true || (!stored.sentenceAnalysis?.length && !stored.vocabulary?.length);
        const parsed = toFeedbackResult(stored, looksLimited, t === 'task1' ? 'Task 1' : 'Task 2');
        if (!parsed) continue;
        // Same staleness check loadFeedback uses: drop pre-`improved` reports.
        const hasImproved = parsed.sentenceAnalysis.some((sa) => 'improved' in sa);
        if (!hasImproved && parsed.sentenceAnalysis.length) continue;
        restored[t] = withStoredMeta(parsed, stored);
      } catch { /* ignore a corrupt entry */ }
    }
    if (Object.keys(restored).length) setFeedbacks((prev) => ({ ...restored, ...prev }));
  }, [id]);

  // Word count check
  useEffect(() => {
    if (!reportData) return;
    const essay = selectedTask === 'task1' ? reportData.userText1 : reportData.userText2;
    const count = countWords(essay);
    const min = selectedTask === 'task1' ? 150 : 250;
    if (count > 0 && count < min) {
      setWordCountWarning(
        `Your essay is ${count} words, below the IELTS minimum of ${min} words for ${
          selectedTask === 'task1' ? 'Task 1' : 'Task 2'
        }. A short essay loses marks for ${selectedTask === 'task1' ? 'Task Achievement' : 'Task Response'}.`
      );
    } else {
      setWordCountWarning(null);
    }
  }, [reportData, selectedTask]);

  // Redirect if not logged in — wait for Firebase Auth to finish rehydrating
  // the session first, otherwise a hard refresh on this page (a shared report
  // link is exactly that) bounces a signed-in user to /auth before their
  // session has a chance to load.
  useEffect(() => {
    if (!authLoading && user === null) navigate('/auth');
  }, [user, authLoading, navigate]);

  const isPro = isPaidPlan(profile?.plan);
  // Read when a report arrives, by which time the profile may be newer than the
  // one loadFeedback was made with.
  const isProRef = useRef(isPro);
  isProRef.current = isPro;
  // Reports on their way to the bot chat by themselves.
  const [autoSending, setAutoSending] = useState(0);
  // The PDF did not reach the bot chat: said on the page, so the student knows to use the PDF button.
  const [autoSendFailed, setAutoSendFailed] = useState(false);
  // Free-plan users get 1 AI feedback report every 30 days (or an admin-granted
  // bonus report) — they can request feedback just like paid users as long
  // as they haven't used it yet. pre-check.ts is the source of truth for
  // whether the attempt actually succeeds.
  const hasFreeCredit = (profile?.bonusAnalyses ?? 0) > 0 || hasFreeReport(profile?.freeUsage);
  const canGetFeedback = isPro || hasFreeCredit;

  // Two essays are both marked for a paid plan, or for a student who came with
  // 2 or more bonus reports. Read once: the number drops as the first one is
  // marked. Anyone else has one report, so they choose the essay themselves and
  // the other one stays unmarked.
  const reportsAtStart = useRef<number | null>(null);
  if (profile && reportsAtStart.current === null) reportsAtStart.current = reportsLeft(profile);
  const marksBoth = isPro || (reportsAtStart.current ?? 0) >= 2;
  const markedTask: TaskKey | null =
    (['task1', 'task2'] as const).find((t) => feedbacks[t]) ?? null;
  const hasAnyFeedback = markedTask !== null;
  const mustChooseTask = !marksBoth && hasBothTasks;

  // Inside the Telegram Mini App a paid student's full report goes to their bot
  // chat as a PDF by itself, without the Download PDF button.
  const sendPdfToTelegram = (taskKey: TaskKey, result: EnhancedFeedbackResult, data: ReportData, chart: string) => {
    if (!inTelegram() || !isProRef.current || result.limited) return;
    const essay = (taskKey === 'task1' ? data.userText1 : data.userText2) ?? '';
    // The report's own address: the student may have left the page while it was being written.
    const options = { ...pdfOptions(taskKey, withRealQuotes(result, essay), data, chart), reportUrl: `${window.location.origin}/feedback/${id}` };
    setAutoSending((n) => n + 1);
    setAutoSendFailed(false);
    void autoSendPdf(result.reportId ?? `${id}_${taskKey}`, async () =>
      (await loadFeedbackPdf()).downloadFeedbackPdf(options),
    )
      .then((r) => setAutoSendFailed(r === 'failed'))
      .finally(() => setAutoSending((n) => n - 1));
  };

  // Essays whose report is being asked for right now. A second call for the same
  // essay (a double click, or an effect that fires twice) is dropped in
  // loadFeedback, before it can take a second credit. `loadings` is state, which
  // a second call made in the same moment still reads as false.
  const asking = useRef<Partial<Record<TaskKey, boolean>>>({});

  // `task` is passed explicitly when the student chooses which essay to spend
  // their free report on: setSelectedTask would not have applied yet,
  // so reading selectedTask here would mark the wrong essay.
  // `fresh` asks the server again instead of reusing this tab's copy: used to
  // turn a score-only report into the full one once the student can get it.
  const loadFeedback = useCallback(async (task?: TaskKey, { fresh = false }: { fresh?: boolean } = {}) => {
    if (!reportData || !user) return;
    const taskKey = task ?? selectedTask;
    if (asking.current[taskKey]) return;

    const essay = taskKey === 'task1' ? reportData.userText1 : reportData.userText2;
    const question =
      taskKey === 'task1' ? (reportData.task1?.report ?? '') : (reportData.task2?.report ?? '');

    const cacheKey = `feedback_${id}_${taskKey}`;
    const cached = fresh ? null : sessionStorage.getItem(cacheKey);
    if (cached) {
      try {
        const stored = JSON.parse(cached) as EnhancedFeedbackResult;
        const parsed = toFeedbackResult(stored, stored.limited === true, taskKey === 'task1' ? 'Task 1' : 'Task 2');
        // Invalidate cache if it's missing the improved field (old format)
        const hasImproved = parsed?.sentenceAnalysis.some(s => 'improved' in s);
        if (parsed && (hasImproved || !parsed.sentenceAnalysis.length)) {
          setFeedbacks((p) => ({ ...p, [taskKey]: withStoredMeta(parsed, stored) }));
          return;
        }
        sessionStorage.removeItem(cacheKey);
      } catch { /* ignore */ }
    }

    // While the full report is written, the page shows its progress rather
    // than the score-only report; if it fails, the score-only one comes back.
    let previous: EnhancedFeedbackResult | undefined;
    if (fresh) {
      setFeedbacks((p) => {
        previous = p[taskKey];
        const next = { ...p };
        delete next[taskKey];
        return next;
      });
    }
    asking.current[taskKey] = true;
    setLoadings((p) => ({ ...p, [taskKey]: true }));
    setAnalysis((p) => ({ ...p, [taskKey]: emptyProgress() }));
    setFeedbackErrors((p) => { const n = { ...p }; delete n[taskKey]; return n; });

    // Ends the report request if it goes quiet (src/lib/reportRequest.ts).
    const stall = stallGuard();
    try {
      // The AI marks Task 1 against the chart itself, on free and paid reports
      // alike, so it can check the student's figures. Mock, Practice and Quick Write keep the chart in
      // Firestore (usually fetched already for this page, so no extra read);
      // a chart the student uploaded in Relax travels in the link. Fetched
      // before pre-check, so it never eats into the token's 3 minutes.
      const chart = taskKey === 'task1' && reportData.task1
        ? (await loadTask1Chart(db, reportData.task1)) || (reportData.task1.image ?? '')
        : '';

      const idToken = await user.getIdToken();

      const taskType = taskKey === 'task1' ? 'Task 1' : 'Task 2';

      // Step 1: pre-check — Firebase auth + credit deduction (runs fast, separate timeout).
      // It gets the essay so it can hand back this student's saved report on
      // it instead of charging: reopening a report is free, on any device.
      let preRes: Response;
      try {
        preRes = await fetch('/api/pre-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
          body: JSON.stringify({ essayText: essay, questionText: question, taskType }),
          signal: AbortSignal.timeout(PRE_CHECK_TIMEOUT_MS),
        });
      } catch {
        // Only the request itself is caught here, so a bug in this page is never
        // passed off as a bad connection.
        throw new Error(COULD_NOT_REACH_MESSAGE);
      }
      if (!preRes.ok) {
        const errText = await preRes.text();
        let errData: { error?: string } = {};
        try { errData = JSON.parse(errText); } catch { /* ignore */ }
        throw new Error(errData.error ?? `Server error (${preRes.status})`);
      }
      const { token: preCheckToken, limited: limitedReport, saved } = await preRes.json() as {
        token?: string;
        /** Always false now: every report is full. Older servers sent true
         *  for the free score-only report. */
        limited?: boolean;
        saved?: SavedReport | null;
      };
      if (saved) {
        // Asked for the full report but handed the score-only one back: the
        // server had no full report it could charge for.
        if (fresh && saved.tier === 'limited') {
          throw new Error('You have no reports left right now, so this essay keeps its score-only report. Try again when your next report is ready.');
        }
        const reopened = fromSaved(saved, taskType);
        if (!reopened) throw new Error('Your saved report could not be opened. Please try again.');
        setFeedbacks((p) => ({ ...p, [taskKey]: reopened }));
        sessionStorage.setItem(cacheKey, JSON.stringify(reopened));
        sendPdfToTelegram(taskKey, reopened, reportData, chart);
        return;
      }

      // A score-only report has a two-step loader, not seven.
      if (limitedReport === true) setAnalysis((p) => ({ ...p, [taskKey]: emptyProgress(true) }));

      // Step 2: feedback — token check + Claude stream
      // The server sends its first words after the AI's, so a long silence from
      // here on means the connection is dead (src/lib/reportRequest.ts).
      stall.watch(FIRST_WORDS_TIMEOUT_MS);
      let res: Response;
      try {
        res = await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: stall.signal,
          body: JSON.stringify({
            essayText: essay,
            questionText: question,
            taskType,
            preCheckToken,
            mode: reportData.mode,
            chartImage: chart || undefined,
            // Lets the dashboard's PDF of this report fetch the same chart later.
            chartId: taskKey === 'task1' ? reportData.task1?.id || undefined : undefined,
          }),
        });
      } catch {
        // The credit was taken by pre-check: the server gives it back when the
        // report does not finish, or the sweep does (api/_lib/charges.ts).
        throw new Error(CONNECTION_LOST_MESSAGE);
      }
      stall.watch(STREAM_SILENCE_MS);

      if (!res.ok) {
        const errText = await res.text();
        let errData: { error?: string } = {};
        try { errData = JSON.parse(errText); } catch { /* ignore */ }
        throw new Error(errData.error ?? `Server error (${res.status})`);
      }

      // Read streaming response chunk by chunk
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let raw = '';
      // The same call the report makes below about which kind it is, taken as
      // soon as the reply starts, so the loader shows the right number of steps.
      const tierEarly = res.headers.get('X-Report-Tier');
      const progress = new ReportStreamReader({ scoreOnly: tierEarly ? tierEarly === 'limited' : limitedReport === true });
      try {
        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            stall.watch(STREAM_SILENCE_MS);
            raw += decoder.decode(value, { stream: true });
            // The bands and the fixes show the moment they are written (ReportLoader).
            const seen = progress.update(raw);
            if (seen) setAnalysis((p) => ({ ...p, [taskKey]: seen }));
          }
          raw += decoder.decode(); // flush
        } else {
          raw = await res.text();
        }
      } catch {
        // Only the reading is caught: the report text is not parsed in here.
        throw new Error(CONNECTION_LOST_MESSAGE);
      }
      stall.stop();

      // pre-check decides which prompt runs, so it is the authority on whether
      // this report is the free score-only one. The model is never asked to
      // return a `limited` field, so reading it off the response always gave
      // false: every free report then rendered as a full one and the tabs it
      // has no data for crashed on undefined.
      // The server says which report it sent: a student's own saved full
      // report can come back even on a score-only credit. Older servers send
      // no header, and then pre-check's answer stands.
      const tierHeader = res.headers.get('X-Report-Tier');
      const limited = tierHeader ? tierHeader === 'limited' : limitedReport === true;
      const basisHeader = res.headers.get('X-Score-Basis');
      const basis = basisHeader === 'fresh' || basisHeader === 'anchored' || basisHeader === 'locked' || basisHeader === 'saved'
        ? basisHeader : undefined;
      let feedbackWithLimit: EnhancedFeedbackResult | null = null;
      try {
        const parsed = toFeedbackResult(extractJson(raw), limited, taskType);
        feedbackWithLimit = parsed && { ...parsed, reportId: res.headers.get('X-Report-Id') ?? undefined, basis };
      } catch { /* handled below */ }
      if (!feedbackWithLimit) {
        // The server applies the same test and has already given the report back.
        throw new Error('Feedback incomplete, so you were not charged. Please try again.');
      }
      const finished = feedbackWithLimit;
      setFeedbacks((p) => ({ ...p, [taskKey]: finished }));
      sessionStorage.setItem(cacheKey, JSON.stringify(finished));
      sendPdfToTelegram(taskKey, finished, reportData, chart);
      // The dashboard chart has a new (or upgraded) report to show.
      forgetProgressCache();
      // And the sidebar's "Latest report" opens this one. A report made earlier
      // that only opens again here (basis 'saved') is not newer than the latest,
      // but it fills an empty slot: reports made before this shortcut existed
      // would otherwise never appear in the sidebar.
      if (id && (basis !== 'saved' || !hasLatestReport(user.uid))) {
        rememberLatestReport(user.uid, {
          id,
          task: taskKey,
          topic: finished.topic,
          band: finished.scores.overall,
          at: Date.now(),
        });
      }
      refreshProfile().catch(() => {});

      getFeedbackReportHistory(user.uid, 5)
        .then((history) => {
          const counts: Record<string, number> = {};
          history.flat().forEach((issue) => {
            const key = categorizeIssue(issue);
            if (key) counts[key] = (counts[key] ?? 0) + 1;
          });
          const recurring = Object.entries(counts)
            .filter(([, c]) => c >= 2)
            .sort(([, a], [, b]) => b - a)
            .map(([k]) => k);
          setRecurringIssues(recurring);
        })
        .catch(() => {/* non-critical */});
    } catch (err) {
      setFeedbackErrors((p) => ({ ...p, [taskKey]: err instanceof Error ? err.message : 'Something went wrong.' }));
      // The server has given the credit back by now; show the count it left.
      refreshProfile().catch(() => {});
      const restore = previous;
      if (restore) setFeedbacks((p) => (p[taskKey] ? p : { ...p, [taskKey]: restore }));
    } finally {
      stall.stop();
      asking.current[taskKey] = false;
      setLoadings((p) => ({ ...p, [taskKey]: false }));
    }
  // refreshProfile isn't memoized in AuthContext; including it would recreate
  // this callback (and re-trigger the auto-load effect below) on every auth re-render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportData, selectedTask, user, id]);

  // Every marked essay is saved on the server (api/_lib/savedReports.ts), so
  // before this page offers to mark anything, it asks for the student's saved
  // reports on these essays. The lookup never charges. It is what lets a
  // report reopen on another device, and lets a free student who has used
  // this week's report still see the one they got.
  const [savedChecked, setSavedChecked] = useState(false);
  // A report link this tab's writing page did not just open starts only after
  // the student presses the button (StartGate).
  const [startConfirmed, setStartConfirmed] = useState(false);
  const startOk = mayStartFeedback(id) || startConfirmed;
  useEffect(() => {
    if (!reportData || !user || savedChecked) return;
    let cancelled = false;
    const tasks = (['task1', 'task2'] as const).filter((t) =>
      t === 'task1' ? reportData.task1?.report && reportData.userText1 : reportData.task2?.report && reportData.userText2);
    (async () => {
      try {
        const idToken = await user.getIdToken();
        await Promise.all(tasks.map(async (t) => {
          const taskType = t === 'task1' ? 'Task 1' : 'Task 2';
          const res = await fetch('/api/pre-check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
            body: JSON.stringify({
              lookupOnly: true,
              essayText: t === 'task1' ? reportData.userText1 : reportData.userText2,
              questionText: t === 'task1' ? reportData.task1?.report : reportData.task2?.report,
              taskType,
            }),
          });
          if (!res.ok) return;
          const { saved } = await res.json() as { saved?: SavedReport | null };
          const reopened = saved ? fromSaved(saved, taskType) : null;
          if (cancelled || !reopened) return;
          // A report restored from this tab's session, or one the student
          // is already loading, wins over the saved copy.
          setFeedbacks((p) => (p[t] ? p : { ...p, [t]: reopened }));
          sessionStorage.setItem(`feedback_${id}_${t}`, JSON.stringify(reopened));
        }));
      } catch { /* the lookup is a shortcut; without it the page works as before */ }
      if (!cancelled) setSavedChecked(true);
    })();
    return () => { cancelled = true; };
  }, [reportData, user, savedChecked, id]);

  // A two-task report (Mock exam, Practice) marks both essays, one
  // report each: the second starts once the first is in, so the student never
  // has to find the other tab to get it marked.
  useEffect(() => {
    if (!marksBoth || !hasBothTasks || !reportData || !user || !savedChecked || !startOk) return;
    const other: TaskKey = selectedTask === 'task1' ? 'task2' : 'task1';
    if (!feedbacks[selectedTask] || feedbacks[other] || loadings[other] || feedbackErrors[other]) return;
    loadFeedback(other);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marksBoth, hasBothTasks, reportData, user, savedChecked, startOk, selectedTask, feedbacks, loadings, feedbackErrors]);

  // Auto-load feedback when ready (per task)
  useEffect(() => {
    if (reportData && user && savedChecked && canGetFeedback && !mustChooseTask && startOk && !feedback && !loading && !feedbackError) {
      loadFeedback();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportData, user, savedChecked, canGetFeedback, mustChooseTask, startOk, selectedTask]);

  // Practice, part B: the student's own sentence with a new word, checked by
  // api/check-practice.ts. The page has already checked the word is in it.
  const checkWord = async (word: string, sentence: string, example: string): Promise<WordCheck> => {
    if (!user) return { ok: false, msg: 'Sign in to check your sentence.' };
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/check-practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        // api/check-practice.ts refuses a reference over 600 characters; the
        // check works without one, so a very long example is left out.
        body: JSON.stringify({ userSentence: sentence, targetItem: word, targetType: 'vocab', example: example && example.length <= 600 ? example : undefined }),
      });
      const data = await res.json() as { correct?: boolean; feedback?: string; improved?: string; error?: string };
      // A limit or server problem is not a verdict on the sentence.
      if (!res.ok || data.error) return { ok: false, msg: data.error ?? 'Could not check it. Please try again.' };
      const ok = Boolean(data.correct);
      const better = data.improved?.trim();
      const msg = `${data.feedback?.trim() ?? ''}${!ok && better ? ` Try: "${better}"` : ''}`.trim();
      return { ok, msg: msg || (ok ? `Good. You used "${word}" in a full sentence.` : 'Not quite. Try again.') };
    } catch {
      return { ok: false, msg: 'Could not reach the checker. Check your connection and try again.' };
    }
  };
  const exportPDF = () => {
    if (!feedback || !reportData) return;
    return runExport(async () => {
      await (await loadFeedbackPdf()).downloadFeedbackPdf(pdfOptions(selectedTask, feedback, reportData, task1Chart));
    });
  };

  // ── Guards ─────────────────────────────────────────────────────────────────

  if (decodeError) {
    return (
      <AppShell minimal>
        <div className="px-4 py-12">
          <CharacterNote as="h1" art={concernedArt} title="This report link is broken" action={<Link to="/dashboard"><Button>Back to dashboard</Button></Link>}>
            Part of the address is missing or changed. Your reports are still safe: open them from your dashboard.
          </CharacterNote>
        </div>
      </AppShell>
    );
  }

  if (!reportData) {
    return (
      <AppShell minimal>
        <div className="flex flex-col items-center justify-center py-24 text-[var(--text-muted)] gap-3">
          <LogoLoader size={56} />
          <span>Loading…</span>
        </div>
      </AppShell>
    );
  }

  if (profile && !canGetFeedback && !hasAnyFeedback && !savedChecked) {
    return (
      <AppShell minimal>
        <div className="flex flex-col items-center justify-center py-24 text-[var(--text-muted)] gap-3">
          <LogoLoader size={56} />
          <span>Opening your report…</span>
        </div>
      </AppShell>
    );
  }

  if (profile && !canGetFeedback && !hasAnyFeedback) {
    const backOn = freeReportBackOn(profile?.freeUsage);
    return (
      <AppShell minimal>
        <div className="flex min-h-[calc(100vh-56px)] items-center bg-[var(--bg-base)] py-10">
          <div className="container mx-auto max-w-xl px-4">
            <div className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-8">
              <span className="mb-4 flex size-11 items-center justify-center rounded-[14px] bg-[var(--accent)] text-[var(--accent-foreground)]">
                <Lock className="size-5" aria-hidden />
              </span>
              <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">You&rsquo;ve used your free report</h1>
              <p className="mt-2 max-w-prose text-base leading-relaxed text-[var(--text-secondary)]">
                Your essay is saved. The free plan gives one full AI report every {FREE_EVERY_DAYS} days, and that
                report covers one essay.
              </p>
              {backOn && (
                <p className="mt-4 rounded-[14px] bg-[var(--bg-subtle)] px-4 py-3 text-sm text-[var(--text-primary)]">
                  Your next free report is ready on <strong>{backOn}</strong>.
                </p>
              )}
              <p className="mt-4 text-sm text-[var(--text-secondary)]">
                Basic, Standard and Premium give you more reports each month.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/pricing">
                  <Button>See paid plans</Button>
                </Link>
                <Link to="/dashboard">
                  <Button variant="secondary">Back to dashboard</Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  // ── Main render ────────────────────────────────────────────────────────────

  const taskName = selectedTask === 'task1' ? 'Task 1' : 'Task 2';
  // Counted the same way as the writing screens and the word warning, so the
  // page never shows two different numbers for one essay.
  const essayWords = countWords(essayForTask);
  const questionText = (selectedTask === 'task1' ? reportData.task1?.report : reportData.task2?.report) ?? '';
  const shownQuestion = selectedTask === 'task2' ? layoutTask2(questionText) : questionText;
  const reportKey = `${id ?? 'report'}.${selectedTask}`;
  const chip = 'rounded-[6px] bg-ds-chip px-2 py-[3px]';
  const chart = selectedTask === 'task1' && task1Chart ? (() => {
    const src = task1Chart;
    const pdf = src.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(src);
    return pdf ? (
      <object data={src} type="application/pdf" className="mb-3 h-[400px] w-full rounded-[10px] border border-ds-border">
        <iframe src={src} className="h-[400px] w-full rounded-[10px] border-0" title="Task 1 chart" />
      </object>
    ) : (
      <img src={src} alt="Task 1 chart" width={1200} height={800} className="mb-3 max-h-72 w-full rounded-[10px] border border-ds-border bg-white object-contain" />
    );
  })() : null;

  const notices = feedback && (
    <>
      {/* Band 7+ on a bank question: may it be shown as a sample answer? */}
      <SampleConsentCard
        reportData={reportData}
        feedbacks={feedbacks}
        loadings={loadings}
        onAnswered={() => { refreshProfile().catch(() => {}); }}
      />
      {/* Why the bands are what they are, when that is not obvious */}
      {(feedback.basis === 'locked' || feedback.basis === 'anchored') && (
        <p role="status" className="m-0 flex items-start gap-2.5 rounded-[12px] border border-ds-border bg-ds-surface px-4 py-3 text-[14px] leading-[1.5] text-ds-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-ds-primary" aria-hidden />
          {feedback.basis === 'locked'
            ? 'This exact essay was marked before, so it keeps the same bands. The same essay always gets the same score.'
            : 'This is nearly the same as an essay you had marked before, so a band only moves where your changes earn it.'}
        </p>
      )}
      {!feedback.limited && recurringIssues.length > 0 && (
        <div role="status" className="flex items-start gap-2.5 rounded-[12px] bg-ds-warning-bg px-4 py-3">
          <Repeat2 className="mt-0.5 size-4 shrink-0 text-ds-warning-text" aria-hidden />
          <div>
            <p className="m-0 text-[14px] font-semibold text-ds-warning-text">These keep coming up in your recent essays</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {recurringIssues.map((issue) => (
                <span key={issue} className="rounded-full bg-ds-surface px-2.5 py-0.5 text-[12px] font-semibold text-ds-warning-text">{issue}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );

  return (
    <AppShell
      minimal
      topBar={
        <ReportHeader
          questionOpen={questionOpen}
          onToggleQuestion={feedback ? () => setQuestionOpen((o) => !o) : undefined}
          onDownload={feedback ? exportPDF : undefined}
          downloading={exporting || autoSending > 0}
        />
      }
    >
      <div className="bg-ds-bg leading-normal text-ds-ink">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-6 pt-7 pb-16">
          {autoSendFailed && (
            <p role="alert" className="m-0 rounded-[12px] border border-ds-danger/40 bg-ds-danger-bg px-4 py-3 text-[14px] text-ds-danger-text">
              The PDF could not be sent to your bot chat. Press the PDF button at the top to send it again.
            </p>
          )}
          {/* ── Title block ── */}
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap gap-2 text-[13px] text-ds-muted">
                <span className="rounded-[6px] bg-ds-primary-soft px-2 py-[3px] font-semibold text-ds-primary">{taskName}</span>
                <span className={chip}><span className="font-mono">{essayWords}</span> words</span>
                {feedback && <span className={chip}>Marked by AI{markedAt ? ` · ${markedAt}` : ''}</span>}
              </div>
              <h1 className="m-0 mt-1.5 font-display text-[30px] font-extrabold leading-[1.15] tracking-[-0.02em] text-ds-ink">Your feedback report</h1>
            </div>
            {(hasBothTasks || feedback) && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Task switch, when one mock produced both essays */}
                {hasBothTasks && (
                  <div role="group" aria-label="Task" className="flex gap-1 rounded-[10px] bg-ds-track p-1">
                    {(['task1', 'task2'] as const).map((t) => {
                      const on = selectedTask === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          aria-pressed={on}
                          onClick={() => { setSelectedTask(t); setQuestionOpen(false); }}
                          className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border-0 px-3.5 font-[inherit] text-[13px] font-semibold transition-colors ${FOCUS} ${
                            on ? 'bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]' : 'bg-transparent text-ds-muted hover:text-ds-ink'
                          }`}
                        >
                          {t === 'task1' ? 'Task 1' : 'Task 2'}
                          {loadings[t] ? (
                            <Loader2 className="size-3 animate-spin opacity-70" aria-label="marking" />
                          ) : feedbacks[t] ? (
                            <CheckCircle2 className="size-3 text-ds-success" aria-label="marked" />
                          ) : mustChooseTask ? (
                            <Lock className="size-3 opacity-60" aria-label="not marked" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
                {feedback && (
                  <button type="button" onClick={() => setScoreCardOpen(true)} className={`${OUTLINE_BTN} h-9`}>
                    {hasBothTasks ? 'Score report' : 'Score card'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* ── Word count warning ── */}
          {wordCountWarning && (
            <p role="status" className="m-0 flex items-start gap-2.5 rounded-[12px] bg-ds-warning-bg px-4 py-3 text-[14px] leading-[1.5] text-ds-warning-ink">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {wordCountWarning}
            </p>
          )}

          {/* ── The question: always shown until the report arrives, then from the header ── */}
          {(!feedback || questionOpen) && (
            <div id="fr-question" className="rounded-[14px] border border-ds-border bg-ds-surface px-5 py-[18px] text-[15px] leading-[1.6] text-ds-ink-2">
              <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-ds-faint">Question</div>
              {chart}
              <div className="whitespace-pre-line">{shownQuestion}</div>
            </div>
          )}

          {!savedChecked && !feedback && !loading && (
            <div className="flex items-center justify-center gap-3 py-16 text-ds-muted">
              <LogoLoader size={40} />
              <span className="text-sm">Opening your report…</span>
            </div>
          )}

          {/* ── A link from outside this writing session: the student starts it ── */}
          {savedChecked && canGetFeedback && !mustChooseTask && !startOk && !feedback && !loading && !feedbackError && (
            <StartGate
              taskName={taskName}
              question={questionText}
              essay={essayForTask}
              words={essayWords}
              onStart={() => setStartConfirmed(true)}
            />
          )}

          {/* ── Free plan: one report a month, two essays in this exam ── */}
          {savedChecked && mustChooseTask && !feedback && !loading && !feedbackError && (
            <FreeTaskGate
              hasCredit={canGetFeedback}
              backOn={freeReportBackOn(profile?.freeUsage)}
              markedTask={markedTask}
              onChoose={(t) => {
                setSelectedTask(t);
                loadFeedback(t);
              }}
            />
          )}

          {/* ── Loading: the report fills in where it will stand, as the AI writes it ── */}
          {loading && (
            <ReportLoader
              progress={analysis[selectedTask] ?? emptyProgress()}
              criteria={CATEGORY_META.map((cat) => ({
                key: cat.key,
                name: cat.key === 'taskAchievement' ? (selectedTask === 'task1' ? 'Task Achievement' : 'Task Response') : CAT_LABELS[cat.key],
              }))}
              fixesStorageKey={`writeready.fixes.${reportKey}`}
            />
          )}

          {/* ── Error ── */}
          {feedbackError && (() => {
            const isQuotaError = /free essay check|(analysis|report) limit reached/i.test(feedbackError);
            return (
              <div className="rounded-[16px] border border-ds-danger/40 bg-ds-danger-bg px-6 py-5" role="alert" aria-live="polite">
                <p className="m-0 mb-1 font-semibold text-ds-danger-text">Error: {feedbackError}</p>
                {!isQuotaError && (
                  <p className="m-0 mb-4 text-[14px] text-ds-danger-text/80">
                    If this keeps happening, contact us on Telegram and we'll sort it out quickly.
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-2.5">
                  {isQuotaError ? (
                    <Link to="/pricing">
                      <Button size="sm">Upgrade plan</Button>
                    </Link>
                  ) : (
                    <>
                      <Button size="sm" onClick={() => loadFeedback()}>Try again</Button>
                      <a
                        href="https://t.me/writeready_admin"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#229ED9] px-4 py-2 text-sm font-semibold text-white no-underline transition-colors hover:bg-[#1c8dc2]"
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                          <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                        </svg>
                        Contact @writeready_admin
                      </a>
                    </>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── The report ── */}
          {feedback && (
            <FeedbackReport
              key={reportKey}
              feedback={feedback}
              essay={essayForTask}
              question={questionText}
              task1={selectedTask === 'task1'}
              fixesKey={`writeready.fixes.${reportKey}`}
              stateKey={`writeready.report.${reportKey}`}
              compare={compare}
              ratingId={id ?? 'report'}
              notices={notices}
              onCheckWord={checkWord}
              canCheckWords={canCheckPractice(profile)}
              freeCard={
                <FreeReportCard
                  onGetFull={canGetFeedback
                    ? () => loadFeedback(selectedTask, { fresh: true })
                    : undefined}
                />
              }
            />
          )}

          {!feedback && (
            <div className="text-center">
              <Link to="/dashboard">
                <Button variant="secondary">Try another question</Button>
              </Link>
            </div>
          )}
        </div>
      </div>

      {scoreCardOpen && feedback && (
        <ScoreCardDialog
          onClose={() => setScoreCardOpen(false)}
          defaultName={user?.displayName?.trim() ?? ''}
          source={hasBothTasks
            ? {
                kind: 'full',
                task1: feedbacks.task1 ? { scores: feedbacks.task1.scores, reportId: feedbacks.task1.reportId } : null,
                task2: feedbacks.task2 ? { scores: feedbacks.task2.scores, reportId: feedbacks.task2.reportId } : null,
              }
            : { kind: 'task', taskType: feedback.taskType, report: { scores: feedback.scores, reportId: feedback.reportId } }}
        />
      )}
    </AppShell>
  );
}
