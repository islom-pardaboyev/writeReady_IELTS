import { useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router';
import {
  ArrowLeft, Download, ChevronLeft, ChevronRight, Loader2, Lock, AlertTriangle,
  PenLine, BookOpen, SpellCheck2, Brain, FileText,
  Repeat2, Check, RotateCcw, CheckCircle2, XCircle, ChevronDown, ChevronUp, Sparkles, Award, Info,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/layout/AppShell';
import { Button } from '../components/ui/Button';
import { decodeReport } from '../lib/reportEncoding';
import { mayStartFeedback } from '../lib/feedbackIntent';
import type { ReportData } from '../lib/reportEncoding';
import { getFeedbackReportHistory, getProgressReports } from '../firebase/firestore';
import { forgetProgressCache, readProgressCache } from '../lib/progressCache';
import { isTask1 } from '../lib/dashboardStats';
import { hasLatestReport, rememberLatestReport } from '../lib/latestReports';
import { ReportStreamReader, emptyProgress, type ReportProgress } from '../lib/reportStream';
import { db } from '../firebase/config';
import { loadTask1Chart, useTask1Chart } from '../lib/task1Chart';
import type { EnhancedFeedbackResult, GrammarPoint, ReadabilityTip, SentenceAnalysis } from '../types';
import { CRITERIA, bandLabel, extractJson, reportBand } from '@shared/bandScore';
import { looseText, toFeedbackResult, withRealQuotes } from '../lib/feedbackResult';
import { hasFreeReportThisWeek } from '../lib/weeklyFree';
import { isPaidPlan } from '../lib/plans';
import { isEditableTarget } from '../lib/shortcuts';
import { loadFeedbackPdf } from '../lib/pdfLoad';
import { useSingleRun } from '../hooks/useSingleRun';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { FeedbackRating } from '@/components/ui/FeedbackRating';
import { ScoreCardDialog } from '@/components/ui/ScoreCardDialog';
import { FixSteps, ResultSheet, type ResultCompare } from '@/components/report/ResultSheet';
import { ReportLoader } from '@/components/report/ReportLoader';
import { CRITERION_LOOK } from '@/components/report/criterionLook';
import { WordsToUpgrade } from '@/components/report/WordsToUpgrade';
import { SampleConsentCard } from '@/components/feedback/SampleConsentCard';

type TaskKey = 'task1' | 'task2';
// The bands and the three fixes sit above the tabs, on the result sheet, so
// the tabs hold the detail. "readability" is the old Priority tab's second half.
type Tab = 'essay' | 'detailed' | 'readability' | 'sample' | 'vocabulary' | 'grammar' | 'spelling' | 'quiz';

const TABS: { id: Tab; label: string }[] = [
  { id: 'essay', label: 'Your essay' },
  { id: 'detailed', label: 'By criterion' },
  { id: 'readability', label: 'Readability' },
  { id: 'sample', label: 'Sample answer' },
  { id: 'vocabulary', label: 'Vocabulary' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'spelling', label: 'Spelling' },
  { id: 'quiz', label: 'Practice' },
];

// One plain line under the tab bar saying what the open tab is for.
const TAB_HINT: Record<Tab, string> = {
  essay: 'Your essay, sentence by sentence. Tap a marked sentence to see what to change.',
  detailed: 'Why each of the four bands is what it is, and how to raise it.',
  readability: 'How easy your essay is to read, and how to make it sound like you.',
  sample: 'The same question answered at a higher band, to learn from.',
  vocabulary: 'Better words for your essay, with Uzbek meanings.',
  grammar: 'The grammar points that cost you marks, with examples.',
  spelling: 'Spelling and punctuation slips, all in one list.',
  quiz: 'A short practice on your own mistakes.',
};

// The four criteria, in report order. Each one's icon and field colour live in
// ResultSheet's CRITERION_LOOK, so the result sheet and the By criterion tab
// always show a criterion the same way.
const CATEGORY_META: { key: string }[] = [
  { key: 'taskAchievement' },
  { key: 'coherenceCohesion' },
  { key: 'lexicalResource' },
  { key: 'grammaticalRangeAccuracy' },
];

// ── LanguageTool spelling checker ──────────────────────────────────────────
interface LTMatch {
  message: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  rule: { issueType: string; category: { name: string } };
}
function ltColor(issueType: string) {
  if (issueType === 'misspelling') return '#ef4444';
  if (issueType === 'grammar') return '#f59e0b';
  return '#4F46E5';
}
function buildSegments(text: string, matches: LTMatch[]) {
  const sorted = [...matches].sort((a, b) => a.offset - b.offset);
  const segs: { text: string; match?: LTMatch }[] = [];
  let cur = 0;
  for (const m of sorted) {
    if (m.offset > cur) segs.push({ text: text.slice(cur, m.offset) });
    segs.push({ text: text.slice(m.offset, m.offset + m.length), match: m });
    cur = m.offset + m.length;
  }
  if (cur < text.length) segs.push({ text: text.slice(cur) });
  return segs;
}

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

type PracticeCheck = {
  score: number;
  correct: boolean;
  feedback: string;
  improved: string;
  /** The check did not run (limit reached, server or network problem), so there is no verdict to show. */
  system?: boolean;
};

function PracticeResult({ result, accentClass }: {
  result: PracticeCheck;
  accentClass?: string;
}) {
  // Set by checkPracticeSentence, not guessed from the wording: a daily-limit
  // message used to be shown as "Error found, 0/100", as if the student's
  // sentence had been marked wrong.
  if (result.system) {
    return (
      <div className="mt-3 rounded-xl px-3.5 py-3 border bg-amber-50 border-amber-200 dark:bg-amber-900/20 dark:border-amber-800 flex gap-2.5 items-start">
        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
        <div>
          <p className="text-xs font-bold text-amber-700 dark:text-amber-300 mb-1">Could not check</p>
          <p className="text-xs text-amber-800 dark:text-amber-200 m-0">{result.feedback}</p>
        </div>
      </div>
    );
  }

  const improved = result.improved?.trim();
  return (
    <div className={`mt-3 rounded-xl px-3.5 py-3 border ${result.correct ? 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800' : 'bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-800'}`}>
      <div className="flex items-center gap-2 mb-2">
        {result.correct ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-green-700 dark:text-green-400">
            <CheckCircle2 className="w-3.5 h-3.5" /> Correct
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-400">
            <XCircle className="w-3.5 h-3.5" /> Error found
          </span>
        )}
        <span className="ml-auto text-xs font-mono font-bold text-gray-500 dark:text-neutral-400">{result.score}/100</span>
      </div>
      {result.feedback && (
        <p className="text-sm text-gray-800 dark:text-neutral-200 leading-relaxed m-0 mb-2">{result.feedback}</p>
      )}
      {improved && (
        <div className={`bg-white/80 dark:bg-black/20 rounded-lg px-3 py-2.5 border ${result.correct ? 'border-green-200 dark:border-green-800' : 'border-red-200 dark:border-red-800'}`}>
          <p className={`flex items-center gap-1.5 text-xs font-semibold mb-1 ${accentClass ?? 'text-[var(--ink-blue)]'}`}>
            <Sparkles className="w-3 h-3" aria-hidden /> Better version
          </p>
          <p className={`text-sm leading-relaxed m-0 italic ${accentClass?.replace('text-', 'text-') ?? 'text-[var(--ink-blue)]'}`}>
            {improved}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * The free plan gives one AI report a week. A mock exam gives the student two
 * essays. This is where those two facts meet, so it does two jobs: before
 * anything is spent it asks which essay to mark, and afterwards it says where
 * the report went instead of leaving an empty panel behind.
 */
function FreeTaskGate({
  hasCredit,
  markedTask,
  onChoose,
}: {
  hasCredit: boolean;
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
          You wrote two essays, and the free plan includes <strong className="text-[var(--text-primary)]">one AI
          report a week</strong>. Pick the essay you want marked. The other one stays saved and unmarked, and your
          next free report arrives on Monday.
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
        The free plan includes one AI report a week
        {markedTask ? <>, and this week&rsquo;s went to <strong className="text-[var(--text-primary)]">{label(markedTask)}</strong></> : null}
        . Your essay is saved, so you can mark it once your next free report arrives on Monday.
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

/** What sits under the score on a free report: the bands, then what a paid plan adds. */
/**
 * `onGetFull` is set when the student can now get the full report (they
 * upgraded, or hold a bonus report) on an essay whose score-only report they
 * already have. The bands stay: the full report is written for them.
 */
function FreeReportNotice({ onGetFull }: { onGetFull?: () => void }) {
  return (
    <div className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-7">
      <p className="m-0 flex items-center gap-3 font-display text-lg font-extrabold text-[var(--text-primary)]">
        <span className="inline-flex size-10 items-center justify-center rounded-[14px] bg-field-lilac text-field-ink">
          <Lock className="size-5" aria-hidden />
        </span>
        Your free report is the band score
      </p>
      <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
        The four bands above are marked against the official IELTS band descriptors, the same way a
        paid report is marked. The greyed-out sections below are what a paid plan adds:
      </p>
      <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-base text-[var(--text-secondary)] list-none p-0">
        {['Every sentence reviewed and rewritten', 'Priority fixes and band gap analysis',
          'Up to 15 words with Uzbek meanings', 'Up to 10 grammar points from your own mistakes',
          'A band 8 to 9 sample answer', 'Spelling check and practice exercises'].map((item) => (
          <li key={item} className="flex items-start gap-2">
            <Check className="mt-1 w-3.5 h-3.5 shrink-0 text-[var(--ink-blue)]" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
      {onGetFull ? (
        <div className="mt-5">
          <Button onClick={onGetFull}>Get the full report</Button>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Your plan now includes it. It uses one report, and your bands stay the same.
          </p>
        </div>
      ) : (
        <Link
          to="/pricing"
          className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[var(--ink-blue-solid)] px-6 py-3 text-sm font-bold text-white no-underline transition-opacity hover:opacity-90"
        >
          See plans <ChevronRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}

function UpgradePrompt() {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
      <div className="mb-5 flex size-16 items-center justify-center rounded-[18px] bg-field-lilac text-field-ink">
        <Lock className="size-7" aria-hidden />
      </div>
      <h3 className="mb-2 font-display text-xl font-extrabold text-[var(--text-primary)]">This section is locked</h3>
      <p className="text-[var(--text-secondary)] text-sm max-w-xs mb-6 leading-relaxed">
        Your free report shows the full estimated band scores. Upgrade to
        Basic, Standard, or Premium to unlock the detailed analysis, corrections,
        vocabulary, grammar, and a sample essay.
      </p>
      <a
        href="/pricing"
        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ink-blue-solid)] px-6 py-3 text-sm font-bold text-white no-underline transition-opacity hover:opacity-90"
      >
        View plans <ChevronRight className="w-4 h-4" />
      </a>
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

/**
 * Pins each readability tip to the essay sentence it quotes, so the Essay tab
 * can show it on that sentence. A quote can be part of a sentence or run over
 * several, so it is matched on its opening words. Tips that match nothing stay
 * in the Priority fixes list only.
 */
function readabilityBySentence(sentences: SentenceAnalysis[], tips: ReadabilityTip[]): Map<number, ReadabilityTip[]> {
  const found = new Map<number, ReadabilityTip[]>();
  const loose = sentences.map((s) => looseText(s?.sentence));
  for (const tip of tips) {
    const i = findSentence(loose, tip.original ?? '');
    if (i >= 0) found.set(i, [...(found.get(i) ?? []), tip]);
  }
  return found;
}

/**
 * The essay sentence a quote comes from, as an index into `loose` (the
 * sentences already passed through looseText), or -1. A quote can be part of
 * a sentence or run over several, so it is matched on its opening words.
 */
function findSentence(loose: string[], quote: string): number {
  const q = looseText(quote);
  if (!q) return -1;
  const opening = q.slice(0, 40);
  return loose.findIndex((l) => l && (l.includes(opening) || q.includes(l)));
}

/** The student's sentence a grammar point fixes or rewrites, when it really differs from the fix. */
function grammarSentence(g: GrammarPoint): string {
  return g.yours && g.example && looseText(g.yours) !== looseText(g.example) ? g.yours : '';
}

const GRAMMAR_LABELS = {
  mistake: { yours: 'Your version', fixed: 'Fixed' },
  add: { yours: 'Your sentence', fixed: 'With this structure' },
  other: { yours: 'Your sentence', fixed: 'Improved' },
} as const;

/**
 * One point on the Grammar tab. Newer reports pair the student's own sentence
 * with the fix, the same way the readability tips do; older ones only carry
 * an example sentence, and keep the old look.
 */
function GrammarCard({ g, onShowInEssay }: { g: GrammarPoint; onShowInEssay?: () => void }) {
  const yours = grammarSentence(g);
  const labels = GRAMMAR_LABELS[g.kind ?? 'other'];
  const isAdd = g.kind === 'add';
  return (
    <div className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-5 sm:px-6">
      <div className="flex items-start gap-4">
        {/* A field groups, it never says wrong or right: mistakes sit on amber, structures to add on ink wash. */}
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] ${isAdd ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'bg-field-amber text-field-ink'}`}>
          {isAdd ? <Sparkles className="size-5" aria-hidden /> : <SpellCheck2 className="size-5" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 mb-1.5 font-display text-base font-extrabold text-[var(--text-primary)]">{g.point}</p>
          {g.explanation && <p className="m-0 mb-3 text-sm leading-relaxed text-[var(--text-secondary)]">{g.explanation}</p>}
          {yours ? (
            <>
              <blockquote className="m-0 rounded-[10px] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-base leading-relaxed text-[var(--text-secondary)]">
                <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">{labels.yours}</span>
                &ldquo;{yours}&rdquo;
              </blockquote>
              <div className="mt-2.5">
                <CorrectionSheet label={labels.fixed}>{g.example}</CorrectionSheet>
              </div>
              {onShowInEssay && (
                <button
                  type="button"
                  onClick={onShowInEssay}
                  className="mt-3 inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-sm font-semibold text-[var(--ink-blue)] underline-offset-4 hover:underline"
                >
                  See it in your essay <ChevronRight className="w-4 h-4" aria-hidden />
                </button>
              )}
            </>
          ) : g.example ? (
            <CorrectionSheet label="Example">{g.example}</CorrectionSheet>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * A corrected or better version of the student's own words: one white sheet
 * on an amber field, the way the home page shows a corrected sentence. Used
 * wherever the report rewrites something (essay, readability, grammar,
 * practice), so a rewrite always looks the same.
 */
function CorrectionSheet({ label, icon: Icon = Sparkles, children }: { label: string; icon?: typeof Sparkles; children: ReactNode }) {
  return (
    <div className="rounded-[18px] bg-field-amber p-3.5">
      <div className="rounded-[14px] bg-[var(--bg-card)] px-4 py-3.5 shadow-[0_8px_20px_-6px_rgba(20,19,43,0.16)]">
        <p className="m-0 mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-blue)]">
          <Icon className="size-3" aria-hidden /> {label}
        </p>
        <div className="text-base leading-relaxed text-[var(--text-primary)]">{children}</div>
      </div>
    </div>
  );
}

/** The fields sessionStorage keeps beside the report itself. */
function withStoredMeta(result: EnhancedFeedbackResult, stored: EnhancedFeedbackResult): EnhancedFeedbackResult {
  return { ...result, reportId: stored.reportId, basis: stored.basis };
}





export function FeedbackPage() {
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
  const [activeTab, setActiveTab] = useState<Tab>('essay');

  const loading = loadings[selectedTask] ?? false;
  const storedFeedback = feedbacks[selectedTask] ?? null;
  const essayForTask = (selectedTask === 'task1' ? reportData?.userText1 : reportData?.userText2) ?? '';
  // What the page shows and the PDF exports. The stored copy stays as the AI wrote it.
  const feedback = useMemo(
    () => storedFeedback && withRealQuotes(storedFeedback, essayForTask),
    [storedFeedback, essayForTask],
  );
  const feedbackError = feedbackErrors[selectedTask] ?? null;

  // The tab a report is allowed to show. Every panel renders off this rather
  // than activeTab: a free report shows no panel at all (its bands are on the
  // result sheet), even if activeTab was left on a tab by a paid report in the
  // same session. Nothing else can mount, so nothing else can start a request.
  const shownTab: Tab | null = feedback?.limited ? null : activeTab;

  // The tabs the report shows, in order. Number keys 1 to 8 open them, so a
  // student can move through the report without the mouse.
  // Opened from the dashboard sidebar's "Latest report" (?latest=1): no Practice tab.
  const [searchParams] = useSearchParams();
  const fromLatest = searchParams.get('latest') === '1';
  const visibleTabs = useMemo(
    () => TABS.filter((tab) =>
      (tab.id !== 'quiz' || !fromLatest) &&
      (tab.id !== 'readability' || (feedback?.readability?.tips?.length ?? 0) > 0)),
    [feedback, fromLatest],
  );
  const canUseTabKeys = !!feedback && !feedback.limited;
  useEffect(() => {
    if (!canUseTabKeys) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || isEditableTarget(e.target)) return;
      if (!/^[1-9]$/.test(e.key)) return;
      const tab = visibleTabs[Number(e.key) - 1];
      if (!tab) return;
      e.preventDefault();
      setActiveTab(tab.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canUseTabKeys, visibleTabs]);

  // This report against the student's last one of the same task, so a Task 2
  // is read next to the Task 2 before it, never the Task 1 written in between.
  const [compare, setCompare] = useState<ResultCompare | null>(null);
  const compareUid = user?.uid;
  const compareReportId = feedback?.reportId;
  const compareOverall = feedback?.scores.overall;
  const compareScores = feedback?.scores;
  useEffect(() => {
    setCompare(null);
    if (!compareUid || !compareReportId || compareOverall === undefined || !compareScores) return;
    let off = false;
    (async () => {
      const cached = readProgressCache(compareUid);
      const list = cached?.reports.some((r) => r.id === compareReportId) ? cached.reports : await getProgressReports(compareUid, 20);
      const at = list.findIndex((r) => r.id === compareReportId);
      if (at < 0) return; // older than the newest 20: nothing near it to compare with
      const now = list[at];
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

  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  // Each category accordion opens/closes independently — opening one must never close another.
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set(['taskAchievement']));
  const toggleCat = (key: string) =>
    setExpandedCats((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });


  // Writing practice quiz
  const [practiceInputs, setPracticeInputs] = useState<Record<string, string>>({});
  const [practiceRevealed, setPracticeRevealed] = useState<Record<string, boolean>>({});
  const [practiceChecked, setPracticeChecked] = useState<Record<string, PracticeCheck>>({});
  const [practiceChecking, setPracticeChecking] = useState<Record<string, boolean>>({});

  // Essay sentence analysis — Set so multiple can be open simultaneously
  const [openSentences, setOpenSentences] = useState<Set<number>>(new Set());
  // Sentences whose better version the student has taken. Only this page and
  // this visit know: nothing is saved, and the essay itself is never changed.
  const [appliedFixes, setAppliedFixes] = useState<Set<number>>(new Set());
  const [essayCopied, setEssayCopied] = useState(false);
  // The sentence J and K have moved to, outlined; Enter opens it and A uses its fix.
  const [cursor, setCursor] = useState<number | null>(null);
  // The sentence a "See it in your essay" link just jumped to, outlined for a moment.
  const [flashSentence, setFlashSentence] = useState<number | null>(null);
  // Which kind of sentence the Essay tab lists: 'all', a sentence type, or 'hard'.
  const [essayFilter, setEssayFilter] = useState('all');
  // The question is folded away: the student has just written it.
  const [questionOpen, setQuestionOpen] = useState(false);
  const showInEssay = (index: number) => {
    // A jump must land on a sentence that is listed.
    setEssayFilter('all');
    setActiveTab('essay');
    setOpenSentences((prev) => new Set(prev).add(index));
    setFlashSentence(index);
    // Once the Essay tab is on screen: bring the sentence into view and move
    // keyboard focus to it, so the jump works without a mouse too.
    requestAnimationFrame(() => {
      const row = document.getElementById(`fp-sentence-${index}`);
      row?.scrollIntoView({ block: 'center' });
      row?.focus({ preventScroll: true });
    });
  };
  // Sentence numbers and card numbers belong to one task's report: forget
  // which were opened or flipped when the student switches to the other task.
  const resetTaskView = () => {
    setOpenSentences(new Set());
    setAppliedFixes(new Set());
    setEssayCopied(false);
    setCursor(null);
    setFlipped({});
    setFlashSentence(null);
    setEssayFilter('all');
  };
  const toggleApplied = (i: number) => {
    setEssayCopied(false);
    setAppliedFixes((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };
  const toggleSentence = (i: number) =>
    setOpenSentences((prev) => {
      const next = new Set(prev);
      if (next.has(i)) {
        next.delete(i);
      } else {
        next.add(i);
      }
      return next;
    });

  // J and K walk the sentences the Essay tab lists, Enter opens the one they
  // are on and A takes its better version. The list is read from the page, so
  // it always matches the filter the student has chosen.
  const essayKeys = shownTab === 'essay' && !!feedback && !feedback.limited;
  const essaySentences = feedback?.sentenceAnalysis;
  useEffect(() => {
    if (!essayKeys) return;
    const listed = () =>
      [...document.querySelectorAll<HTMLElement>('[id^="fp-sentence-"]')]
        .map((el) => /^fp-sentence-(\d+)$/.exec(el.id)?.[1])
        .filter((n): n is string => !!n)
        .map(Number);
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || isEditableTarget(e.target)) return;
      const onControl = e.target instanceof Element && !!e.target.closest('button, a, summary, [role="tab"]');
      const k = e.key.toLowerCase();
      if (k === 'j' || k === 'k') {
        const rows = listed();
        if (rows.length === 0) return;
        e.preventDefault();
        const at = cursor === null ? -1 : rows.indexOf(cursor);
        const next = rows[Math.max(0, Math.min(rows.length - 1, at === -1 ? 0 : at + (k === 'j' ? 1 : -1)))];
        setCursor(next);
        document.getElementById(`fp-sentence-${next}`)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && cursor !== null && !onControl) {
        e.preventDefault();
        toggleSentence(cursor);
      } else if (k === 'a' && cursor !== null && !onControl) {
        const sa = essaySentences?.[cursor];
        if (sa && sa.type !== 'ok' && sa.improved) {
          e.preventDefault();
          toggleApplied(cursor);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  // toggleSentence and toggleApplied only set state, so a render-old copy is safe.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [essayKeys, cursor, essaySentences]);

  // Spelling checker (auto-filled from user's essay)
  const [ltMatches, setLtMatches] = useState<LTMatch[]>([]);
  const [ltCorrected, setLtCorrected] = useState('');
  const [ltChecked, setLtChecked] = useState(false);
  const [ltLoading, setLtLoading] = useState(false);
  const [ltError, setLtError] = useState<string | null>(null);
  const [ltPopover, setLtPopover] = useState<{ match: LTMatch; x: number; y: number } | null>(null);
  const [ltLang, setLtLang] = useState<'en-GB' | 'en-US'>('en-GB');
  const ltOverlayRef = useRef<HTMLDivElement>(null);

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
  // than the gate below, and so markedTask knows which essay a free weekly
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
    const count = essay.trim().split(/\s+/).filter(Boolean).length;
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
  // Free-plan users get 1 AI feedback report per week (or an admin-granted
  // bonus report) — they can request feedback just like paid users as long
  // as they haven't used it yet. pre-check.ts is the source of truth for
  // whether the attempt actually succeeds.
  const hasFreeCredit = (profile?.bonusAnalyses ?? 0) > 0 || hasFreeReportThisWeek(profile?.freeUsage);
  const canGetFeedback = isPro || hasFreeCredit;

  // A mock exam is two essays; a free plan is one report a week. Loading
  // automatically would spend that report on whichever task happened to be
  // selected, so free plans choose the essay themselves and the other one
  // stays unmarked. Paid plans have reports to spare, so they load straight in.
  const markedTask: TaskKey | null =
    (['task1', 'task2'] as const).find((t) => feedbacks[t]) ?? null;
  const hasAnyFeedback = markedTask !== null;
  const mustChooseTask = !isPro && hasBothTasks;

  // `task` is passed explicitly when the student chooses which essay to spend
  // their free weekly report on: setSelectedTask would not have applied yet,
  // so reading selectedTask here would mark the wrong essay.
  // `fresh` asks the server again instead of reusing this tab's copy: used to
  // turn a score-only report into the full one once the student can get it.
  const loadFeedback = useCallback(async (task?: TaskKey, { fresh = false }: { fresh?: boolean } = {}) => {
    if (!reportData || !user) return;
    const taskKey = task ?? selectedTask;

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
    setLoadings((p) => ({ ...p, [taskKey]: true }));
    setAnalysis((p) => ({ ...p, [taskKey]: emptyProgress() }));
    setFeedbackErrors((p) => { const n = { ...p }; delete n[taskKey]; return n; });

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
      const preRes = await fetch('/api/pre-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
        body: JSON.stringify({ essayText: essay, questionText: question, taskType }),
      });
      if (!preRes.ok) {
        const errText = await preRes.text();
        let errData: { error?: string } = {};
        try { errData = JSON.parse(errText); } catch { /* ignore */ }
        throw new Error(errData.error ?? `Server error (${preRes.status})`);
      }
      const { token: preCheckToken, limited: limitedReport, saved } = await preRes.json() as {
        token?: string;
        /** True only for the automatic weekly free report. An admin-granted
         *  bonus is a reward and buys the same full report a paid plan does. */
        limited?: boolean;
        saved?: SavedReport | null;
      };
      if (saved) {
        // Asked for the full report but handed the score-only one back: the
        // server had no full report it could charge for.
        if (fresh && saved.tier === 'limited') {
          throw new Error('You have no full reports left right now, so this essay keeps its score-only report. Your allowance renews when your plan starts its next month.');
        }
        const reopened = fromSaved(saved, taskType);
        if (!reopened) throw new Error('Your saved report could not be opened. Please try again.');
        setFeedbacks((p) => ({ ...p, [taskKey]: reopened }));
        sessionStorage.setItem(cacheKey, JSON.stringify(reopened));
        return;
      }

      // The free weekly report is the bands only: its loader has two steps, not seven.
      if (limitedReport === true) setAnalysis((p) => ({ ...p, [taskKey]: emptyProgress(true) }));

      // Step 2: feedback — token check + Claude stream
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          essayText: essay,
          questionText: question,
          taskType,
          preCheckToken,
          chartImage: chart || undefined,
          // Lets the dashboard's PDF of this report fetch the same chart later.
          chartId: taskKey === 'task1' ? reportData.task1?.id || undefined : undefined,
        }),
      });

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
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          raw += decoder.decode(value, { stream: true });
          // The bands and the fixes show the moment they are written (ReportLoader).
          const seen = progress.update(raw);
          if (seen) setAnalysis((p) => ({ ...p, [taskKey]: seen }));
        }
        raw += decoder.decode(); // flush
      } else {
        raw = await res.text();
      }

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
        throw new Error('Feedback incomplete — you were not charged. Please try again.');
      }
      const finished = feedbackWithLimit;
      setFeedbacks((p) => ({ ...p, [taskKey]: finished }));
      sessionStorage.setItem(cacheKey, JSON.stringify(finished));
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

  // Auto-load feedback when ready (per task)
  useEffect(() => {
    if (reportData && user && savedChecked && canGetFeedback && !mustChooseTask && startOk && !feedback && !loading && !feedbackError) {
      loadFeedback();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportData, user, savedChecked, canGetFeedback, mustChooseTask, startOk, selectedTask]);

  const runSpellCheck = async (text: string) => {
    if (!text.trim()) return;
    setLtLoading(true);
    setLtError(null);
    setLtPopover(null);
    try {
      const params = new URLSearchParams({ text, language: ltLang, disabledRules: 'WHITESPACE_RULE' });
      const res = await fetch('https://api.languagetool.org/v2/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      if (!res.ok) throw new Error('LanguageTool API error');
      const data = await res.json() as { matches: LTMatch[] };
      setLtMatches(data.matches);
      setLtCorrected(text);
      setLtChecked(true);
    } catch {
      setLtError('Could not reach spelling checker. Please try again.');
    } finally {
      setLtLoading(false);
    }
  };

  const checkPracticeSentence = async (
    key: string,
    text: string,
    targetItem: string,
    targetType: 'vocab' | 'grammar',
    example?: string,
  ) => {
    if (!text.trim() || !user) return;
    setPracticeChecking((p) => ({ ...p, [key]: true }));
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/check-practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        // api/check-practice.ts refuses a reference over 600 characters; the
        // check works without one, so a very long sentence leaves it out.
        body: JSON.stringify({ userSentence: text, targetItem, targetType, example: example && example.length <= 600 ? example : undefined }),
      });
      const data = await res.json() as { score?: number; correct?: boolean; feedback?: string; improved?: string; error?: string };
      if (!res.ok || data.error) {
        setPracticeChecked((p) => ({ ...p, [key]: {
          score: 0,
          correct: false,
          feedback: data.error ?? 'Could not check it. Please try again.',
          improved: '',
          system: true,
        }}));
        return;
      }
      setPracticeChecked((p) => ({ ...p, [key]: {
        score: Number(data.score) || 0,
        correct: Boolean(data.correct),
        feedback: data.feedback ?? '',
        improved: data.improved ?? '',
      }}));
    } catch (err) {
      console.error('Practice check failed:', err);
      setPracticeChecked((p) => ({ ...p, [key]: {
        score: 0,
        correct: false,
        feedback: 'Could not reach the checker. Check your connection and try again.',
        improved: '',
        system: true,
      }}));
    } finally {
      setPracticeChecking((p) => ({ ...p, [key]: false }));
    }
  };

  const applyLtFix = (match: LTMatch, replacement: string) => {
    setLtCorrected((prev) => prev.slice(0, match.offset) + replacement + prev.slice(match.offset + match.length));
    // Every other match's offset was computed against the pre-edit text. If the
    // replacement is a different length than the original (the normal case),
    // matches after this one now point at the wrong characters unless shifted.
    const delta = replacement.length - match.length;
    setLtMatches((prev) =>
      prev
        .filter((m) => m !== match)
        .map((m) => (m.offset > match.offset ? { ...m, offset: m.offset + delta } : m))
    );
    setLtPopover(null);
  };

  const exportPDF = () => {
    if (!feedback || !reportData) return;
    const isTask1 = selectedTask === 'task1';
    return runExport(async () =>
      (await loadFeedbackPdf()).downloadFeedbackPdf({
        feedback,
        taskNum: isTask1 ? 1 : 2,
        question: isTask1 ? reportData.task1?.report : reportData.task2?.report,
        imageSrc: isTask1 ? task1Chart : null,
        essay: (isTask1 ? reportData.userText1 : reportData.userText2) ?? '',
        fileName: `WriteReady_Feedback_Task${isTask1 ? 1 : 2}_${new Date().toISOString().slice(0, 10)}.pdf`,
      }),
    );
  };

  // ── Guards ─────────────────────────────────────────────────────────────────

  if (decodeError) {
    return (
      <AppShell minimal>
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <p className="text-[var(--text-muted)]">Invalid feedback link.</p>
          <Link to="/dashboard"><Button>Back to Dashboard</Button></Link>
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
    return (
      <AppShell minimal>
        <div className="bg-[var(--bg-base)] min-h-[calc(100vh-56px)] py-10 flex items-center">
          <div className="container mx-auto max-w-xl px-4">
            <div className="bg-[var(--ink-blue-solid)] rounded-2xl p-10 text-center text-white">
              <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center mx-auto mb-5">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-2xl font-bold mb-3">
                You&rsquo;ve used your free report this week
              </h2>
              <p className="text-white/70 mb-7 leading-relaxed">
                Your essay has been saved. The free plan gives 1 AI feedback report per week, and
                that report covers one essay. Come back on Monday for another free check, or upgrade
                to Basic, Standard or Premium for more reports each month, with band scores,
                corrections, vocabulary and grammar.
              </p>
              <div className="flex gap-3 justify-center flex-wrap">
                <Link to="/pricing">
                  <Button variant="gold" size="lg">Upgrade to Pro</Button>
                </Link>
                <Link to="/dashboard">
                  <Button variant="secondary">Back to Dashboard</Button>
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
  const essayWords = essayForTask.trim().split(/\s+/).filter(Boolean).length;
  const questionBlock = (
    <>
      <p className="m-0 text-xs font-medium text-[var(--text-secondary)]">{taskName} question</p>
      {selectedTask === 'task1' && task1Chart && (
        (() => {
          const src = task1Chart;
          const pdf = src.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(src);
          return pdf ? (
            <object data={src} type="application/pdf" className="mt-3 w-full h-[400px] rounded-lg border border-[var(--border-color)]">
              <iframe src={src} className="w-full h-[400px] border-0 rounded-lg" title="Task 1 chart" />
            </object>
          ) : (
            <img
              src={src}
              alt="Task 1 chart"
              width={1200}
              height={800}
              className="mt-3 w-full max-h-72 object-contain rounded-lg border border-[var(--border-color)] bg-white"
            />
          );
        })()
      )}
      <p className="m-0 mt-1.5 max-w-[75ch] text-base font-medium leading-relaxed text-[var(--text-primary)]">
        {selectedTask === 'task1' ? reportData.task1?.report : reportData.task2?.report}
      </p>
    </>
  );

  return (
    <AppShell minimal>
      <style>{`
        .fp-flip-card { perspective: 1000px; cursor: pointer; }
        /* Both faces share one grid cell, so a card grows to fit its longer side
           instead of spilling text out of a fixed height. */
        .fp-flip-inner { display: grid; width: 100%; height: 100%; transition: transform 0.55s cubic-bezier(.4,0,.2,1); transform-style: preserve-3d; }
        .fp-flip-inner.is-flipped { transform: rotateY(180deg); }
        .fp-flip-face { grid-area: 1 / 1; min-height: 185px; backface-visibility: hidden; -webkit-backface-visibility: hidden; border-radius: 18px; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 1.25rem; box-sizing: border-box; text-align: center; }
        .fp-flip-back { transform: rotateY(180deg); }
        @keyframes fpFadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        @keyframes fpFlash { 0%, 100% { outline-color: transparent; } 25%, 60% { outline-color: var(--ink-blue); } }
        .fp-flash { outline: 3px solid transparent; outline-offset: 3px; animation: fpFlash 1.6s ease; }
        .fp-tab-panel { animation: fpFadeIn 0.35s ease; }
        @media (prefers-reduced-motion: reduce) {
          .fp-tab-panel { animation: none; }
          .fp-flip-inner { transition: none; }
        }
      `}</style>

      <div className="bg-[var(--bg-base)] min-h-[calc(100vh-56px)] pb-16">
        {/* ── Page header ── */}
        <div>
          <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
            <Link
              to="/dashboard"
              className="group inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden />
              Dashboard
            </Link>
            {/* A white card header, as the criteria card below it: a lilac icon, the title and meta line, and the actions at the right. */}
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-4 rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-5 shadow-[var(--shadow-sm)] sm:px-6">
              <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-field-lilac text-field-ink">
                <FileText className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-2xl font-extrabold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">Your feedback report</h1>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {taskName} · <span className="font-mono tabular-nums">{essayWords}</span> words · <span className="whitespace-nowrap">marked by AI</span>
                  {feedback && (
                    // The dot travels with the link, so it never ends a line.
                    <span className="whitespace-nowrap">
                      {' · '}
                      <button
                        type="button"
                        aria-expanded={questionOpen}
                        aria-controls="fp-question"
                        onClick={() => setQuestionOpen((o) => !o)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border-0 bg-transparent p-0 text-sm font-semibold text-[var(--ink-blue)] hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      >
                        {questionOpen ? 'Hide the question' : 'Show the question'}
                        <ChevronDown className={`size-3.5 transition-transform duration-150 motion-reduce:transition-none ${questionOpen ? 'rotate-180' : ''}`} aria-hidden />
                      </button>
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Task switch, when one mock produced both essays */}
                {hasBothTasks && (
                  <div role="group" aria-label="Task" className="inline-flex rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] p-1">
                    {(['task1', 'task2'] as const).map((t) => {
                      const hasFb = !!feedbacks[t];
                      const isLoading = loadings[t];
                      const on = selectedTask === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          aria-pressed={on}
                          onClick={() => { setSelectedTask(t); setActiveTab('essay'); resetTaskView(); }}
                          className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-md border-0 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)] ${
                            on
                              ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                              : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {t === 'task1' ? 'Task 1' : 'Task 2'}
                          {isLoading ? (
                            <Loader2 className="w-3 h-3 animate-spin opacity-70" aria-label="marking" />
                          ) : hasFb ? (
                            <CheckCircle2 className="w-3 h-3 opacity-80" aria-label="marked" />
                          ) : mustChooseTask ? (
                            <Lock className="w-3 h-3 opacity-60" aria-label="not marked" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
                {feedback && (
                  <>
                    <Button onClick={() => setScoreCardOpen(true)} size="sm">
                      <Award aria-hidden /> {hasBothTasks ? 'Score report' : 'Score card'}
                    </Button>
                    <Button onClick={exportPDF} loading={exporting} variant="outline" size="sm">
                      {!exporting && <Download aria-hidden />} {exporting ? 'Saving PDF…' : 'Full feedback PDF'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">

          {/* ── Word count warning ── */}
          {wordCountWarning && (
            <p role="status" className="mb-5 flex items-start gap-2.5 rounded-[10px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden /> {wordCountWarning}
            </p>
          )}

          {/* ── The question, on its own until the report arrives (then it tops the result sheet) ── */}
          {!feedback && (
            <div className="mb-6 rounded-[18px] border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-5 shadow-[var(--shadow-sm)] sm:px-6">
              {questionBlock}
            </div>
          )}

          {!savedChecked && !feedback && !loading && (
            <div className="flex items-center justify-center gap-3 py-16 text-[var(--text-secondary)]">
              <LogoLoader size={40} />
              <span className="text-sm">Opening your report…</span>
            </div>
          )}

          {/* ── A link from outside this writing session: the student starts it ── */}
          {savedChecked && canGetFeedback && !mustChooseTask && !startOk && !feedback && !loading && !feedbackError && (
            <StartGate
              taskName={taskName}
              question={(selectedTask === 'task1' ? reportData?.task1?.report : reportData?.task2?.report) ?? ''}
              essay={essayForTask}
              words={essayWords}
              onStart={() => setStartConfirmed(true)}
            />
          )}

          {/* ── Free plan: one report a week, two essays in this exam ── */}
          {savedChecked && mustChooseTask && !feedback && !loading && !feedbackError && (
            <FreeTaskGate
              hasCredit={canGetFeedback}
              markedTask={markedTask}
              onChoose={(t) => {
                setSelectedTask(t);
                setActiveTab('essay');
                resetTaskView();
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
              fixesStorageKey={`writeready.fixes.${id ?? 'report'}.${selectedTask}`}
            />
          )}

          {/* ── Error ── */}
          {feedbackError && (() => {
            const isQuotaError = /free essay check|analysis limit reached/i.test(feedbackError);
            return (
              <div className="bg-red-50 border border-red-200 dark:bg-red-900/20 dark:border-red-800 rounded-2xl px-6 py-5 mb-6" role="alert" aria-live="polite">
                <p className="font-semibold text-red-700 dark:text-red-300 mb-1">Error: {feedbackError}</p>
                {!isQuotaError && (
                  <p className="text-sm text-red-600/80 dark:text-red-400/80 mb-4">
                    If this keeps happening, contact us on Telegram and we'll sort it out quickly.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2.5 mt-1">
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
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#229ED9] hover:bg-[#1c8dc2] rounded-lg transition-colors no-underline"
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

          {/* ── Main feedback UI ── */}
          {feedback && (
            <div>
              {/* ── The result sheet: the overall band, the four bands, the next band, the question ── */}
              {questionOpen && (
                <div id="fp-question" className="mb-4 rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-5 sm:px-6">
                  {questionBlock}
                </div>
              )}
              <ResultSheet
                overall={feedback.scores.overall}
                descriptor={bandLabel(feedback.scores.overall)}
                bandGap={feedback.limited ? undefined : feedback.bandGapAnalysis || undefined}
                compare={compare}
                onSelectCriterion={feedback.limited ? undefined : () => {
                  setActiveTab('detailed');
                  requestAnimationFrame(() => document.getElementById('fp-panel-detailed')?.scrollIntoView({ block: 'start' }));
                }}
                criteria={CATEGORY_META.map((cat) => ({
                  key: cat.key,
                  name: cat.key === 'taskAchievement' ? (selectedTask === 'task1' ? 'Task Achievement' : 'Task Response') : CAT_LABELS[cat.key],
                  band: feedback.scores[cat.key as keyof typeof feedback.scores] as number,
                }))}
              />

              {/* Band 7+ on a bank question: may it be shown as a sample answer? */}
              <SampleConsentCard
                reportData={reportData}
                feedbacks={feedbacks}
                loadings={loadings}
                onAnswered={() => { refreshProfile().catch(() => {}); }}
              />

              {/* Why the bands are what they are, when that is not obvious */}
              {(feedback.basis === 'locked' || feedback.basis === 'anchored') && (
                <p role="status" className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3.5 py-2.5 text-sm text-[var(--text-secondary)]">
                  <Info className="w-4 h-4 mt-0.5 shrink-0 text-[var(--ink-blue)]" aria-hidden />
                  {feedback.basis === 'locked'
                    ? 'This exact essay was marked before, so it keeps the same bands. The same essay always gets the same score.'
                    : 'This is nearly the same as an essay you had marked before, so a band only moves where your changes earn it.'}
                </p>
              )}

              {/* The three fixes as a checklist, or on a free report, what a paid one adds */}
              {feedback.limited ? (
                <div className="mt-6">
                  <FreeReportNotice
                    onGetFull={isPro || (profile?.bonusAnalyses ?? 0) > 0
                      ? () => loadFeedback(selectedTask, { fresh: true })
                      : undefined}
                  />
                </div>
              ) : (
                <FixSteps
                  fixes={feedback.priorityFixes ?? []}
                  storageKey={`writeready.fixes.${id ?? 'report'}.${selectedTask}`}
                  onShow={() => {
                    setEssayFilter('all');
                    setActiveTab('essay');
                    requestAnimationFrame(() => document.getElementById('fp-panel-essay')?.scrollIntoView({ block: 'start' }));
                  }}
                />
              )}

              {/* Recurring issues */}
              {!feedback.limited && recurringIssues.length > 0 && (
                <div role="status" className="mt-4 flex items-start gap-3 rounded-[10px] border border-amber-200 bg-amber-50 px-3.5 py-3 dark:border-amber-900/60 dark:bg-amber-950/40">
                  <Repeat2 className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" aria-hidden />
                  <div>
                    <p className="m-0 text-sm font-semibold text-amber-800 dark:text-amber-300">
                      These keep coming up in your recent essays
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {recurringIssues.map((issue) => (
                        <span
                          key={issue}
                          className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                        >
                          {issue}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab bar: the detail behind the sheet */}
              <div className="sticky top-14 z-10 -mx-4 mt-8 mb-2 bg-[var(--bg-base)]/95 py-2 backdrop-blur-md sm:-mx-6">
                <div role="tablist" aria-label="Report sections" className="mock-question-scroll flex gap-2 overflow-x-auto px-4 sm:px-6">
                  {visibleTabs.map((tab) => {
                    const active = shownTab === tab.id;
                    // A free report buys the score. The tabs stay on screen so the
                    // student can see what a paid plan adds, but they are real
                    // disabled buttons: not clickable, not reachable by keyboard,
                    // and they never mount a panel that would fetch anything.
                    const locked = !!feedback.limited;
                    const count =
                      tab.id === 'essay' ? (feedback.sentenceAnalysis ?? []).filter((s) => s.type !== 'ok').length
                      : tab.id === 'readability' ? feedback.readability?.tips?.length ?? 0
                      : tab.id === 'vocabulary' ? (feedback.vocabulary?.length ?? 0) + (feedback.topicCollocations?.length ?? 0)
                      : tab.id === 'grammar' ? feedback.grammar?.length ?? 0
                      : 0;
                    return (
                      <button
                        key={tab.id}
                        id={`fp-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-controls={`fp-panel-${tab.id}`}
                        disabled={locked}
                        tabIndex={locked ? -1 : undefined}
                        title={locked ? 'Included in a paid plan' : undefined}
                        onClick={locked ? undefined : () => setActiveTab(tab.id)}
                        className={`relative flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-0 px-4 text-sm font-semibold transition-[background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                          locked
                            ? 'cursor-not-allowed bg-[var(--bg-subtle)] text-[var(--text-secondary)] opacity-45'
                            : active
                              ? 'cursor-pointer bg-[var(--ink-blue-solid)] text-white'
                              : 'cursor-pointer bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--accent)]'
                        }`}
                      >
                        {tab.label}
                        {!locked && count > 0 && (
                          <span className={`rounded-full px-1.5 font-mono text-xs font-medium tabular-nums ${active ? 'bg-white/25 text-white' : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'}`}>
                            {count}
                          </span>
                        )}
                        {locked && <Lock className="w-3 h-3 shrink-0" aria-label="paid plan only" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              {shownTab && (
                <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <p className="m-0 text-[0.9375rem] leading-relaxed text-[var(--text-secondary)]">{TAB_HINT[shownTab]}</p>
                  {!feedback.limited && (
                    <p className="m-0 hidden text-xs text-[var(--text-secondary)] lg:block">
                      Keys <kbd className="font-mono font-semibold">1</kbd> to <kbd className="font-mono font-semibold">{visibleTabs.length}</kbd> switch tabs
                      {shownTab === 'essay' && (
                        <> · <kbd className="font-mono font-semibold">J</kbd> <kbd className="font-mono font-semibold">K</kbd> move · <kbd className="font-mono font-semibold">Enter</kbd> open · <kbd className="font-mono font-semibold">A</kbd> use fix</>
                      )}
                    </p>
                  )}
                </div>
              )}

              {/* ── READABILITY ── */}
              {shownTab === 'readability' && feedback.readability && (
                <section id="fp-panel-readability" role="tabpanel" aria-labelledby="fp-tab-readability" className="fp-tab-panel">
                  <p className="m-0 max-w-prose text-base leading-relaxed text-[var(--text-secondary)]">
                    {feedback.readability.summary || 'Places where an examiner has to slow down, and how to make them easier to follow.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('essay');
                      // The link sits low on a long list: start the essay at its top.
                      requestAnimationFrame(() => document.getElementById('fp-panel-essay')?.scrollIntoView({ block: 'start' }));
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--ink-blue)] hover:underline underline-offset-4 cursor-pointer bg-transparent border-0 p-0"
                  >
                    See them marked in your essay <ChevronRight className="w-4 h-4" aria-hidden />
                  </button>
                  <ol className="mt-4 flex flex-col gap-3 list-none p-0">
                    {feedback.readability.tips.map((tip, i) => (
                      <li key={i} className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-5 sm:px-6">
                        <p className="m-0 font-semibold text-[var(--text-primary)]">{tip.problem}</p>
                        {tip.original && (
                          <blockquote className="mt-3 mb-0 rounded-[10px] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-base leading-relaxed text-[var(--text-secondary)]">
                            <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Your version</span>
                            &ldquo;{tip.original}&rdquo;
                          </blockquote>
                        )}
                        <div className="mt-2.5">
                          <CorrectionSheet label="Easier to read" icon={BookOpen}>{tip.clearer}</CorrectionSheet>
                        </div>
                      </li>
                    ))}
                  </ol>
                  {(feedback.ownVoice ?? []).length > 0 && (
                    <div className="mt-10">
                      <h3 className="m-0 font-display text-lg font-extrabold text-[var(--text-primary)]">Make it sound like you</h3>
                      <p className="m-0 mt-1 max-w-prose text-sm leading-relaxed text-[var(--text-secondary)]">
                        Examiners reward ideas that are specific and personal. These passages could open any essay, so they earn less than they could.
                      </p>
                      <ol className="mt-4 flex flex-col gap-3 list-none p-0">
                        {(feedback.ownVoice ?? []).map((tip, i) => (
                          <li key={i} className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-5 sm:px-6">
                            <p className="m-0 font-semibold text-[var(--text-primary)]">{tip.signal}</p>
                            {tip.quote && (
                              <blockquote className="mt-3 mb-0 rounded-[10px] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-base leading-relaxed text-[var(--text-secondary)]">
                                <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Your version</span>
                                &ldquo;{tip.quote}&rdquo;
                              </blockquote>
                            )}
                            {tip.why && <p className="m-0 mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">{tip.why}</p>}
                            <div className="mt-2.5">
                              <CorrectionSheet label="More personal" icon={BookOpen}>{tip.makeItYours}</CorrectionSheet>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </section>
              )}

              {/* ── DETAILED FEEDBACK ── */}
              {shownTab === 'detailed' && (feedback.limited ? <UpgradePrompt /> :(
                <div id="fp-panel-detailed" role="tabpanel" aria-labelledby="fp-tab-detailed" className="fp-tab-panel flex flex-col gap-3">
                  {(Object.entries(feedback.feedback ?? {}) as [string, { strengths: string[]; issues: string[] }][]).map(
                    ([key, cat]) => {
                      const isOpen = expandedCats.has(key);
                      // The same icon and field the result sheet gives this criterion.
                      const look = CRITERION_LOOK[key] ?? CRITERION_LOOK.taskAchievement;
                      const Icon = look.icon;
                      const band = feedback.scores[key as keyof typeof feedback.scores];
                      return (
                        <div key={key} className="overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)]">
                          <button
                            type="button"
                            onClick={() => toggleCat(key)}
                            className="flex w-full cursor-pointer items-center gap-3.5 border-0 bg-transparent px-5 py-4 text-left transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)] sm:px-6"
                            aria-expanded={isOpen}
                          >
                            <span className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] ${look.well}`}>
                              <Icon className="size-5" aria-hidden />
                            </span>
                            <span className="flex-1 font-display text-base font-extrabold text-[var(--text-primary)]">
                              {key === 'taskAchievement' && selectedTask === 'task2' ? 'Task Response' : CAT_LABELS[key] ?? key}
                            </span>
                            <span className="hidden items-center gap-3 text-xs text-[var(--text-secondary)] sm:flex">
                              {cat.strengths.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                  <Check className="size-3.5" aria-hidden /> <span className="font-mono tabular-nums">{cat.strengths.length}</span> went well
                                </span>
                              )}
                              {cat.issues.length > 0 && (
                                <span className="inline-flex items-center gap-1.5">
                                  <span aria-hidden className="size-[7px] rounded-full bg-[var(--ink-blue)]" /> <span className="font-mono tabular-nums">{cat.issues.length}</span> to improve
                                </span>
                              )}
                            </span>
                            {typeof band === 'number' && (
                              <span className="w-12 shrink-0 text-right font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{band.toFixed(1)}</span>
                            )}
                            {isOpen ? (
                              <ChevronUp className="size-4 shrink-0 text-[var(--text-secondary)]" aria-hidden />
                            ) : (
                              <ChevronDown className="size-4 shrink-0 text-[var(--text-secondary)]" aria-hidden />
                            )}
                          </button>
                          <div className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                            <div className="overflow-hidden">
                              <div className="flex flex-col gap-4 border-t border-[var(--border-color)] px-5 pb-5 pt-4 sm:px-6">
                                {cat.strengths.length > 0 && (
                                  <div>
                                    <p className="m-0 mb-2 text-xs font-semibold text-[var(--text-secondary)]">What went well</p>
                                    {cat.strengths.map((s, i) => (
                                      <div key={i} className="mb-1.5 flex items-start gap-2.5">
                                        <Check className="mt-1 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                                        <p className="m-0 max-w-[75ch] text-base leading-relaxed text-[var(--text-primary)]">{s}</p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {cat.issues.length > 0 && (
                                  <div>
                                    <p className="m-0 mb-2 text-xs font-semibold text-[var(--text-secondary)]">What to improve</p>
                                    {cat.issues.map((s, i) => (
                                      <div key={i} className="mb-1.5 flex items-start gap-2.5">
                                        <span aria-hidden className="mx-1.5 mt-2.5 size-[7px] shrink-0 rounded-full bg-[var(--ink-blue)]" />
                                        <p className="m-0 max-w-[75ch] text-base leading-relaxed text-[var(--text-primary)]">{s}</p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              ))}

              {/* ── VOCABULARY ── */}
              {shownTab === 'vocabulary' && (feedback.limited ? <UpgradePrompt /> :(
                <div id="fp-panel-vocabulary" role="tabpanel" aria-labelledby="fp-tab-vocabulary" className="fp-tab-panel">
                  <WordsToUpgrade essay={essayForTask} question={(selectedTask === 'task1' ? reportData?.task1?.report : reportData?.task2?.report) ?? ''} />
                  <h3 className="m-0 mt-10 font-display text-lg font-extrabold text-[var(--text-primary)]">Words to learn</h3>
                  <p className="m-0 mt-1 mb-5 text-sm text-[var(--text-secondary)]">
                    Tap a card to see its Uzbek and English meaning, and the sentence from your essay it fits.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {(feedback.vocabulary ?? []).map((v, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-pressed={!!flipped[i]}
                        aria-label={`${v.word}, tap to ${flipped[i] ? 'hide' : 'show'} translation`}
                        className="fp-flip-card text-left bg-transparent border-0 p-0 cursor-pointer transition-transform duration-200 hover:scale-[1.03] motion-reduce:transition-none motion-reduce:hover:scale-100"
                        onClick={() => setFlipped((prev) => ({ ...prev, [i]: !prev[i] }))}
                      >
                        <div className={`fp-flip-inner h-full${flipped[i] ? ' is-flipped' : ''}`}>
                          <div className="fp-flip-face border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)]">
                            <p className="m-0 mb-3 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                              {i + 1} / {(feedback.vocabulary ?? []).length}
                            </p>
                            <p className="m-0 font-display text-xl font-extrabold leading-snug text-[var(--text-primary)]">
                              {v.word}
                            </p>
                            <p className="m-0 mt-auto inline-flex items-center gap-1 pt-3 text-xs text-[var(--text-secondary)]"><RotateCcw className="w-3 h-3" aria-hidden /> Tap to see the meaning</p>
                          </div>
                          {/* The better word on mint, like the home page's word card. */}
                          <div className="fp-flip-face fp-flip-back bg-field-mint text-field-ink">
                            <div className="w-full">
                              <p className="m-0 mb-1 text-xs font-semibold text-field-ink/75">Uzbek</p>
                              <p className="m-0 mb-1 font-display text-lg font-extrabold leading-snug">{v.uzbek}</p>
                              <p className="m-0 mb-2.5 text-xs leading-snug text-field-ink/80">{v.english}</p>
                              <p className="m-0 rounded-[10px] bg-[var(--bg-card)] px-2.5 py-2 text-xs leading-snug text-[var(--text-primary)]">
                                &ldquo;{v.exampleFromEssay}&rdquo;
                              </p>
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  {(feedback.topicCollocations ?? []).length > 0 && (
                    <section aria-labelledby="fp-topic-collocations" className="mt-10">
                      <h3 id="fp-topic-collocations" className="m-0 flex items-center gap-2 font-display text-lg font-extrabold text-[var(--text-primary)]">
                        <Sparkles className="w-[18px] h-[18px] text-[var(--ink-blue)]" aria-hidden /> Topic collocations
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-[var(--text-secondary)]">{(feedback.topicCollocations ?? []).length}</span>
                      </h3>
                      <p className="m-0 mt-1 mb-4 text-sm text-[var(--text-secondary)]">
                        High-level collocations for your topic, mostly noun collocations. Examiners reward them as precise, natural vocabulary.
                      </p>
                      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
                        {(feedback.topicCollocations ?? []).map((c, i) => (
                          <li key={i} className="rounded-[18px] border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-3.5">
                            <p className="m-0 font-display text-base font-extrabold leading-snug text-[var(--text-primary)]">{c.collocation}</p>
                            <p className="m-0 mt-0.5 text-sm font-semibold text-[var(--ink-blue)]">{c.uzbek}</p>
                            <p className="m-0 mt-1 text-xs leading-snug text-[var(--text-secondary)]">{c.english}</p>
                            <p className="m-0 mt-2 rounded-[10px] bg-[var(--bg-subtle)] px-2.5 py-2 text-xs leading-snug text-[var(--text-primary)]">&ldquo;{c.example}&rdquo;</p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              ))}

              {/* ── GRAMMAR ── */}
              {shownTab === 'grammar' && (feedback.limited ? <UpgradePrompt /> : (() => {
                const points = feedback.grammar ?? [];
                const essaySentences = (feedback.sentenceAnalysis ?? []).map((s) => looseText(s?.sentence));
                // Newer reports say which points are the student's own mistakes
                // and which are structures to add. Older ones do not, and stay
                // one plain list.
                const groups = points.some((g) => g.kind)
                  ? [
                      { key: 'mistake', title: 'Mistakes to fix', hint: 'Grammar mistakes from your essay, most important first.', Icon: SpellCheck2, tone: 'text-[var(--ink-blue)]', items: points.filter((g) => g.kind === 'mistake') },
                      { key: 'add', title: 'Structures to add', hint: 'Structures your essay does not use yet. Using them well raises your grammar score.', Icon: Sparkles, tone: 'text-[var(--ink-blue)]', items: points.filter((g) => g.kind === 'add') },
                      { key: 'other', title: 'More grammar points', hint: '', Icon: SpellCheck2, tone: 'text-[var(--text-secondary)]', items: points.filter((g) => !g.kind) },
                    ].filter((group) => group.items.length > 0)
                  : [{ key: 'all', title: '', hint: '', Icon: SpellCheck2, tone: '', items: points }];
                return (
                  <div id="fp-panel-grammar" role="tabpanel" aria-labelledby="fp-tab-grammar" className="fp-tab-panel flex flex-col gap-8">
                    {groups.map(({ key, title, hint, Icon, tone, items }) => (
                      <section key={key} aria-labelledby={title ? `fp-grammar-${key}` : undefined} className="flex flex-col gap-3">
                        {title && (
                          <div>
                            <h3 id={`fp-grammar-${key}`} className="m-0 flex items-center gap-2 font-display text-lg font-extrabold text-[var(--text-primary)]">
                              <Icon className={`w-[18px] h-[18px] ${tone}`} aria-hidden /> {title}
                              <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-[var(--text-secondary)]">{items.length}</span>
                            </h3>
                            {hint && <p className="mt-1 mb-0 max-w-prose text-base leading-relaxed text-[var(--text-secondary)]">{hint}</p>}
                          </div>
                        )}
                        {items.map((g, i) => {
                          const at = grammarSentence(g) ? findSentence(essaySentences, g.yours ?? '') : -1;
                          return <GrammarCard key={i} g={g} onShowInEssay={at >= 0 ? () => showInEssay(at) : undefined} />;
                        })}
                      </section>
                    ))}
                  </div>
                );
              })())}

              {/* ── ESSAY ANALYSIS ── */}
              {shownTab === 'essay' && (feedback.limited ? <UpgradePrompt /> : (() => {
                const sentences = feedback.sentenceAnalysis ?? [];
                const hardToRead = readabilityBySentence(sentences, feedback.readability?.tips ?? []);
                // The kind is a small label and a dot: only "Good" speaks in a state
                // colour, and the rows themselves stay white (DESIGN.md, State-Only Rule).
                const typeStyle: Record<string, { label: string; dot: string }> = {
                  word_choice: { label: 'Word choice', dot: 'bg-purple-500' },
                  grammar:     { label: 'Grammar',     dot: 'bg-indigo-500' },
                  coherence:   { label: 'Coherence',   dot: 'bg-sky-500' },
                  structure:   { label: 'Structure',   dot: 'bg-slate-500' },
                  ok:          { label: 'Good',        dot: 'bg-emerald-500' },
                };
                const typeCount: Record<string, number> = {};
                sentences.forEach((s) => { typeCount[s.type] = (typeCount[s.type] ?? 0) + 1; });
                const filter =
                  essayFilter === 'all' ? 'all'
                  : essayFilter === 'hard' ? (hardToRead.size > 0 ? 'hard' : 'all')
                  : (typeCount[essayFilter] ? essayFilter : 'all');
                const chips: { id: string; label: string; count: number }[] = [
                  { id: 'all', label: 'All', count: sentences.length },
                  ...Object.entries(typeStyle)
                    .filter(([type]) => typeCount[type])
                    .map(([type, st]) => ({ id: type, label: st.label, count: typeCount[type] })),
                  ...(hardToRead.size > 0 ? [{ id: 'hard', label: 'Hard to read', count: hardToRead.size }] : []),
                ];
                const visible = sentences
                  .map((s, i) => ({ s, i }))
                  .filter(({ s, i }) => (filter === 'all' ? true : filter === 'hard' ? hardToRead.has(i) : s.type === filter));
                return (
                  <div id="fp-panel-essay" role="tabpanel" aria-labelledby="fp-tab-essay" className="fp-tab-panel scroll-mt-28">
                    <div role="group" aria-label="Show sentences" className="flex flex-wrap gap-2">
                      {chips.map((chip) => {
                        const on = filter === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setEssayFilter(chip.id)}
                            className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                              on
                                ? 'border-transparent bg-[var(--accent)] font-semibold text-[var(--accent-foreground)]'
                                : 'border-[var(--border-color)] bg-[var(--bg-card)] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {typeStyle[chip.id] && chip.id !== 'ok' && <span aria-hidden className={`size-[7px] rounded-full ${typeStyle[chip.id].dot}`} />}
                            {chip.id === 'hard' && <BookOpen className="size-3" aria-hidden />}
                            {chip.label}
                            <span className="font-mono tabular-nums opacity-80">{chip.count}</span>
                          </button>
                        );
                      })}
                    </div>
                    {hardToRead.size > 0 && (
                      <p className="m-0 mt-4 flex max-w-[68ch] items-start gap-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                        <BookOpen className="mt-0.5 size-[18px] shrink-0 text-[var(--ink-blue)]" aria-hidden />
                        <span>
                          {feedback.readability?.summary ? `${feedback.readability.summary} ` : ''}
                          {hardToRead.size === 1 ? 'One sentence is' : `${hardToRead.size} sentences are`} marked &ldquo;Hard to read&rdquo; below. Tap one to see an easier version.
                        </span>
                      </p>
                    )}
                    {sentences.length === 0 ? (
                      <p className="mt-4 text-[var(--text-muted)] text-sm">No sentence analysis available.</p>
                    ) : (
                      <div className="mt-4 flex flex-col gap-2">
                        {visible.map(({ s, i }) => {
                          const style = typeStyle[s.type] ?? typeStyle.ok;
                          const isGood = s.type === 'ok';
                          const isOpen = openSentences.has(i);
                          const readTips = hardToRead.get(i) ?? [];
                          const canApply = !isGood && !!s.improved;
                          const applied = canApply && appliedFixes.has(i);
                          return (
                            <div
                              key={i}
                              id={`fp-sentence-${i}`}
                              tabIndex={-1}
                              className={`rounded-[14px] border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${cursor === i ? 'ring-2 ring-[var(--ink-blue)] ' : ''}${
                                applied ? 'border-emerald-300 dark:border-emerald-800' : 'border-[var(--border-color)] hover:border-[var(--border-strong)]'
                              } ${isGood ? 'bg-transparent' : 'bg-[var(--bg-card)]'}${flashSentence === i ? ' fp-flash' : ''}`}
                              onAnimationEnd={() => setFlashSentence((f) => (f === i ? null : f))}
                            >
                              <button
                                type="button"
                                className="flex w-full cursor-pointer items-start gap-3 rounded-[14px] border-0 bg-transparent px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]"
                                onClick={() => toggleSentence(i)}
                                aria-expanded={isOpen}
                              >
                                <span aria-hidden className="w-6 shrink-0 pt-0.5 text-right font-mono text-xs leading-6 tabular-nums text-[var(--text-secondary)]">{i + 1}</span>
                                <span className="min-w-0 flex-1">
                                  <span className={`block max-w-[78ch] text-base leading-relaxed ${isGood ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'}`}>
                                    {applied ? s.improved : s.sentence}
                                  </span>
                                  {readTips.length > 0 && !applied && (
                                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-foreground)]">
                                      <BookOpen className="w-3 h-3" aria-hidden /> Hard to read
                                    </span>
                                  )}
                                </span>
                                {applied ? (
                                  <span className="inline-flex h-6 shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                    <Check className="size-3.5" aria-hidden /> Fixed
                                  </span>
                                ) : isGood ? (
                                  <span className="inline-flex h-6 shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                    <Check className="size-3.5" aria-hidden /> {style.label}
                                  </span>
                                ) : (
                                  <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-2.5 text-xs font-semibold text-[var(--text-primary)]">
                                    <span aria-hidden className={`size-[7px] rounded-full ${style.dot}`} /> {style.label}
                                  </span>
                                )}
                                {isOpen ? (
                                  <ChevronUp className="mt-1 size-4 shrink-0 text-[var(--text-secondary)]" aria-hidden />
                                ) : (
                                  <ChevronDown className="mt-1 size-4 shrink-0 text-[var(--text-secondary)]" aria-hidden />
                                )}
                              </button>
                              <div className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                                <div className="overflow-hidden">
                                  {isOpen && (
                                    <div className="flex flex-col gap-2.5 px-4 pb-4 pl-[3.25rem]">
                                      {s.feedback && (
                                        <p className="m-0 max-w-[62ch] text-sm leading-relaxed text-[var(--text-secondary)]">{s.feedback}</p>
                                      )}
                                      {s.improved && !isGood && (
                                        <CorrectionSheet label="Better version">{s.improved}</CorrectionSheet>
                                      )}
                                      {readTips.map((tip, k) => (
                                        <div key={k} className="rounded-[10px] bg-[var(--bg-subtle)] px-3.5 py-3">
                                          <p className="m-0 mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-blue)]">
                                            <BookOpen className="w-3 h-3" aria-hidden /> Easier to read
                                          </p>
                                          <p className="m-0 text-sm leading-relaxed text-[var(--text-secondary)]">{tip.problem}</p>
                                          {/* Often the same rewrite as the improved version above: then say it once. */}
                                          {(isGood || looseText(tip.clearer) !== looseText(s.improved ?? '')) && (
                                            <p className="m-0 mt-1.5 text-sm leading-relaxed text-[var(--text-primary)]">{tip.clearer}</p>
                                          )}
                                        </div>
                                      ))}
                                      {canApply && (
                                        <div>
                                          <button
                                            type="button"
                                            onClick={() => toggleApplied(i)}
                                            aria-pressed={applied}
                                            className={`inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-sm font-bold transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                                              applied
                                                ? 'border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                                                : 'border-0 bg-[var(--ink-blue-solid)] text-white'
                                            }`}
                                          >
                                            {applied ? 'Undo fix' : 'Use this version'}
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {sentences.length > 0 && (
                      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[18px] border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-3.5">
                        <p className="m-0 mr-auto text-sm text-[var(--text-secondary)]" aria-live="polite">
                          <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">{appliedFixes.size}</span> of{' '}
                          <span className="font-mono tabular-nums">{sentences.filter((x) => x.type !== 'ok' && x.improved).length}</span> fixes used
                        </p>
                        {!fromLatest && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('quiz')}
                            className="inline-flex h-10 cursor-pointer items-center rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                          >
                            Practise my mistakes
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={appliedFixes.size === 0 || !essayForTask}
                          onClick={async () => {
                            let text = essayForTask;
                            appliedFixes.forEach((i) => {
                              const sa = sentences[i];
                              if (sa?.improved && sa.sentence && text.includes(sa.sentence)) text = text.replace(sa.sentence, () => sa.improved);
                            });
                            try {
                              await navigator.clipboard.writeText(text);
                              setEssayCopied(true);
                            } catch {
                              setEssayCopied(false);
                            }
                          }}
                          className="inline-flex h-10 cursor-pointer items-center rounded-full border-0 bg-[var(--ink-blue-solid)] px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {essayCopied ? 'Copied' : 'Copy my essay with these fixes'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })())}

              {/* ── SAMPLE RESPONSE ── */}
              {/* A band 8 to 9 answer on lilac, the same card the home page shows it on. */}
              {shownTab === 'sample' && (feedback.limited ? <UpgradePrompt /> : (
                <div id="fp-panel-sample" role="tabpanel" aria-labelledby="fp-tab-sample" className="fp-tab-panel rounded-[22px] bg-field-lilac p-3 sm:p-4">
                  <div className="rounded-[18px] bg-[var(--bg-card)] px-6 py-6 shadow-[0_8px_20px_-6px_rgba(20,19,43,0.16)] sm:px-8 sm:py-7">
                    <h2 className="m-0 flex items-center gap-2 font-display text-lg font-extrabold text-[var(--text-primary)]">
                      <PenLine className="w-[18px] h-[18px] text-[var(--gold)]" aria-hidden />
                      A band 8 to 9 answer to the same question
                    </h2>
                    <p className="mt-1 mb-5 text-sm text-[var(--text-secondary)]">Read it next to your own essay: compare how each paragraph opens and how the ideas link.</p>
                    {(() => {
                      const sample = feedback.sampleResponse;
                      if (!sample) return <p className="m-0 text-base text-[var(--text-secondary)]">Sample response not available for this analysis.</p>;
                      const paragraphs = (t: string) => t.split(/\n+/).map((x) => x.trim()).filter(Boolean);
                      const mine = paragraphs(essayForTask);
                      const model = paragraphs(sample);
                      // Without the student's essay there is nothing to put beside it.
                      if (mine.length === 0) {
                        return <p className="m-0 max-w-[70ch] text-[var(--text-primary)] leading-[1.9] text-base whitespace-pre-wrap">{sample}</p>;
                      }
                      const para = 'm-0 text-base leading-[1.8] text-[var(--text-primary)]';
                      const same = mine.length === model.length;
                      return (
                        <div className="flex flex-col gap-4">
                          <div className="hidden grid-cols-2 gap-6 text-xs font-bold text-[var(--text-secondary)] lg:grid">
                            <span>Your essay</span>
                            <span className="text-[var(--ink-blue)]">Band 8 to 9 answer</span>
                          </div>
                          {same ? (
                            // Same number of paragraphs: each one sits beside its match.
                            model.map((m, k) => (
                              <div key={k} className="grid gap-3 lg:grid-cols-2 lg:gap-6">
                                <div>
                                  <p className="m-0 mb-1 text-xs font-bold text-[var(--text-secondary)] lg:hidden">Your paragraph {k + 1}</p>
                                  <p className={`${para} text-[var(--text-secondary)]`}>{mine[k]}</p>
                                </div>
                                <div className="border-l-2 border-[var(--ink-blue)] pl-4">
                                  <p className="m-0 mb-1 text-xs font-bold text-[var(--ink-blue)] lg:hidden">Band 8 to 9, paragraph {k + 1}</p>
                                  <p className={para}>{m}</p>
                                </div>
                              </div>
                            ))
                          ) : (
                            // Different counts: two columns, so nothing is paired that does not belong together.
                            <div className="grid gap-6 lg:grid-cols-2">
                              <div className="flex flex-col gap-3">
                                <p className="m-0 text-xs font-bold text-[var(--text-secondary)] lg:hidden">Your essay</p>
                                {mine.map((x, k) => <p key={k} className={`${para} text-[var(--text-secondary)]`}>{x}</p>)}
                              </div>
                              <div className="flex flex-col gap-3 border-l-2 border-[var(--ink-blue)] pl-4">
                                <p className="m-0 text-xs font-bold text-[var(--ink-blue)] lg:hidden">Band 8 to 9 answer</p>
                                {model.map((x, k) => <p key={k} className={para}>{x}</p>)}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ))}

              {/* ── SPELLING CHECKER ── */}
              {shownTab === 'spelling' && (() => {
                const essayText = selectedTask === 'task1' ? reportData.userText1 : reportData.userText2;
                return (
                <div id="fp-panel-spelling" role="tabpanel" aria-labelledby="fp-tab-spelling" className="fp-tab-panel">
                  {!ltChecked ? (
                    <div className="overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)]">
                      <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border-color)] bg-[var(--bg-subtle)]">
                        <div className="flex gap-1">
                          {(['en-GB', 'en-US'] as const).map((lang) => (
                            <button
                              key={lang}
                              onClick={() => setLtLang(lang)}
                              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                ltLang === lang
                                  ? 'border-transparent bg-[var(--accent)] text-[var(--accent-foreground)]'
                                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]'
                              }`}
                            >
                              {lang === 'en-GB' ? 'British English' : 'American English'}
                            </button>
                          ))}
                        </div>
                        <Button size="sm" onClick={() => runSpellCheck(essayText)} disabled={ltLoading || !essayText.trim()}>
                          {ltLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          {ltLoading ? 'Checking…' : 'Check my essay'}
                        </Button>
                      </div>
                      <div className="px-5 py-4 text-base leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap min-h-[200px]">
                        {essayText || <span className="italic">No essay text available.</span>}
                      </div>
                      {ltError && <p className="px-5 pb-3 text-sm text-red-600 dark:text-red-400">{ltError}</p>}
                    </div>
                  ) : (
                    <div className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)]">
                      <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border-color)] bg-[var(--bg-subtle)] rounded-t-[22px]">
                        <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${ltMatches.length === 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                          {ltMatches.length === 0 ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                          {ltMatches.length === 0 ? 'No issues found' : `${ltMatches.length} issue${ltMatches.length !== 1 ? 's' : ''} found`}
                        </span>
                        <button
                          onClick={() => { setLtChecked(false); setLtMatches([]); setLtPopover(null); }}
                          className="text-sm text-[var(--text-muted)] underline cursor-pointer bg-transparent border-none"
                        >
                          Reset
                        </button>
                      </div>
                      <div
                        className="relative px-5 py-4 text-base leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap min-h-[200px] cursor-default"
                        ref={ltOverlayRef}
                        onClick={() => setLtPopover(null)}
                      >
                        {buildSegments(ltCorrected, ltMatches).map((seg, i) => {
                          if (!seg.match) return <span key={i}>{seg.text}</span>;
                          const openPopover = (target: HTMLElement) => {
                            const r = target.getBoundingClientRect();
                            const cr = ltOverlayRef.current!.getBoundingClientRect();
                            // Keep the popover inside the container so it isn't cut off at the edges
                            const POP_W = 290;
                            const x = Math.max(8, Math.min(r.left - cr.left, cr.width - POP_W));
                            setLtPopover({ match: seg.match!, x, y: r.bottom - cr.top + 6 });
                          };
                          return (
                            <mark
                              key={i}
                              tabIndex={0}
                              role="button"
                              aria-label={`Spelling/grammar issue: ${seg.text}`}
                              style={{ background: 'transparent', borderBottom: `2px solid ${ltColor(seg.match.rule.issueType)}`, cursor: 'pointer' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                openPopover(e.target as HTMLElement);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  openPopover(e.target as HTMLElement);
                                }
                              }}
                            >{seg.text}</mark>
                          );
                        })}
                        {ltPopover && (
                          <div
                            className="absolute z-30 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-3.5 max-w-[280px] shadow-xl"
                            style={{ left: ltPopover.x, top: ltPopover.y }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <p className="text-sm text-neutral-300 mb-2.5 leading-snug">{ltPopover.match.message}</p>
                            {ltPopover.match.replacements.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {ltPopover.match.replacements.slice(0, 5).map((r, i) => (
                                  <button
                                    key={i}
                                    onClick={() => applyLtFix(ltPopover.match, r.value)}
                                    className="px-2.5 py-1 bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold rounded cursor-pointer border-none"
                                  >{r.value}</button>
                                ))}
                              </div>
                            )}
                            <p className="text-xs text-neutral-400 mt-2">
                              {ltPopover.match.rule.category.name}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {ltChecked && ltMatches.length > 0 && (
                    <div className="mt-4 flex flex-col gap-2">
                      <h2 className="m-0 mb-1 font-display text-base font-extrabold text-[var(--text-primary)]">Every issue in the essay</h2>
                      {ltMatches.map((m, i) => (
                        <div key={i} className="flex items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-3">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: ltColor(m.rule.issueType) }} />
                          <div className="flex-1 min-w-0">
                            <span className="font-semibold text-sm text-[var(--text-primary)] block">"{ltCorrected.slice(m.offset, m.offset + m.length)}"</span>
                            <span className="text-xs text-[var(--text-muted)]">{m.message}</span>
                          </div>
                          {m.replacements.length > 0 && (
                            <button
                              onClick={() => applyLtFix(m, m.replacements[0].value)}
                              className="px-3 py-1 bg-[var(--ink-blue-solid)] text-white text-xs font-semibold rounded cursor-pointer border-none shrink-0"
                            >{m.replacements[0].value}</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                );
              })()}

              {/* ── WRITING PRACTICE ── */}
              {shownTab === 'quiz' && (feedback.limited ? <UpgradePrompt /> : (
                <div id="fp-panel-quiz" role="tabpanel" aria-labelledby="fp-tab-quiz" className="fp-tab-panel">
                  <p className="m-0 mb-5 text-sm text-[var(--text-secondary)]">
                    {(feedback.grammar ?? []).some((g) => g.kind && grammarSentence(g))
                      ? <>Write a sentence with each new word, and fix or rewrite your own sentences for grammar. Tap <strong>Show example</strong> or <strong>Show answer</strong> to compare.</>
                      : <>Write a sentence using each word or grammar rule. Tap <strong>Show example</strong> to check.</>}
                  </p>
                  <div className="flex flex-col gap-4">
                    {(feedback.vocabulary ?? []).map((v, i) => {
                      // Keyed by task too: Task 1 and Task 2 each keep their own answers.
                      const key = `${selectedTask}_vocab_${i}`;
                      return (
                        <div key={key} className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-4 sm:px-6">
                          <div className="flex items-center gap-3 mb-3">
                            <span className="shrink-0 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-primary)]">New word</span>
                            <span className="font-display text-base font-extrabold text-[var(--text-primary)]">{v.word}</span>
                            <span className="text-xs text-[var(--text-secondary)]">{v.uzbek}</span>
                          </div>
                          <textarea autoComplete="off"
                            className="w-full resize-none rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] outline-hidden transition-colors focus:border-[var(--ink-blue)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                            rows={2}
                            name={`practice-${key}`}
                            aria-label={`Sentence using ${v.word}`}
                            placeholder={`Write a sentence using "${v.word}"…`}
                            value={practiceInputs[key] ?? ''}
                            onChange={(e) => setPracticeInputs((p) => ({ ...p, [key]: e.target.value }))}
                          />
                          <div className="mt-2 flex items-center gap-3 flex-wrap">
                            <button
                              onClick={() => checkPracticeSentence(key, practiceInputs[key] ?? '', v.word, 'vocab', v.exampleFromEssay)}
                              disabled={practiceChecking[key] || !(practiceInputs[key] ?? '').trim()}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {practiceChecking[key] ? <Loader2 className="w-3 h-3 animate-spin" /> : <Brain className="w-3 h-3" />}
                              {practiceChecking[key] ? 'Checking…' : 'Check with AI'}
                            </button>
                            <button
                              onClick={() => setPracticeRevealed((p) => ({ ...p, [key]: !p[key] }))}
                              className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-[var(--ink-blue)] underline-offset-4 hover:underline"
                            >
                              {practiceRevealed[key] ? 'Hide' : 'Show example'}
                            </button>
                          </div>
                          {practiceChecked[key] && (
                            <PracticeResult result={practiceChecked[key]} />
                          )}
                          {practiceRevealed[key] && (
                            <div className="mt-2.5">
                              <CorrectionSheet label="Example">&ldquo;{v.exampleFromEssay}&rdquo;</CorrectionSheet>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {(feedback.grammar ?? []).map((g, i) => {
                      const key = `${selectedTask}_grammar_${i}`;
                      const yours = grammarSentence(g);
                      // A mistake: correct your own sentence. A structure to add:
                      // rewrite your sentence with it. Older reports: write any example.
                      const task = yours && g.kind === 'mistake' ? 'fix' : yours && g.kind === 'add' ? 'rewrite' : 'write';
                      const input = practiceInputs[key] ?? (task === 'fix' ? yours : '');
                      const unchanged = task === 'fix' && looseText(input) === looseText(yours);
                      const matches = task !== 'write' && looseText(input) !== '' && looseText(input) === looseText(g.example);
                      // The whole sentence must be visible to be corrected. The box grows
                      // with its text where the browser can (field-sizing); elsewhere,
                      // enough rows for a phone-width line of about 40 characters.
                      const rows = task === 'write' ? 2 : Math.min(10, Math.max(3, Math.ceil(Math.max(input.length, yours.length) / 40)));
                      return (
                        <div key={key} className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-4 sm:px-6">
                          <div className="flex items-center gap-3 mb-1">
                            <span className="shrink-0 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                              {task === 'fix' ? 'Fix it' : task === 'rewrite' ? 'Rewrite' : 'Grammar'}
                            </span>
                            <span className="font-display text-sm font-extrabold text-[var(--text-primary)]">{g.point}</span>
                          </div>
                          <p className="m-0 mb-3 text-xs text-[var(--text-secondary)]">{g.explanation}</p>
                          {task === 'rewrite' && (
                            <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-2">
                              <span className="font-semibold text-[var(--text-primary)]">Your sentence:</span> &ldquo;{yours}&rdquo;
                            </p>
                          )}
                          <textarea autoComplete="off"
                            className={`w-full resize-none rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] outline-hidden transition-colors focus:border-[var(--ink-blue)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]${task === 'write' ? '' : ' field-sizing-content min-h-16'}`}
                            rows={rows}
                            name={`practice-${key}`}
                            aria-label={task === 'fix' ? `Correct your sentence: ${g.point}` : task === 'rewrite' ? `Rewrite your sentence using: ${g.point}` : `Example for ${g.point}`}
                            placeholder={task === 'fix' ? 'Correct your sentence…' : task === 'rewrite' ? 'Rewrite it using this structure…' : 'Write an example using this rule…'}
                            value={input}
                            onChange={(e) => setPracticeInputs((p) => ({ ...p, [key]: e.target.value }))}
                          />
                          {unchanged && (
                            <p className="mt-1 mb-0 text-xs text-[var(--text-muted)]">This is your sentence as you wrote it. Correct it, then check.</p>
                          )}
                          <div className="mt-2 flex items-center gap-3 flex-wrap">
                            <button
                              type="button"
                              onClick={() => checkPracticeSentence(key, input, g.point, 'grammar', g.example)}
                              disabled={practiceChecking[key] || !input.trim() || unchanged}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {practiceChecking[key] ? <Loader2 className="w-3 h-3 animate-spin" /> : <Brain className="w-3 h-3" />}
                              {practiceChecking[key] ? 'Checking…' : 'Check with AI'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPracticeRevealed((p) => ({ ...p, [key]: !p[key] }))}
                              className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-[var(--ink-blue)] underline-offset-4 hover:underline"
                            >
                              {task === 'write'
                                ? (practiceRevealed[key] ? 'Hide' : 'Show example')
                                : (practiceRevealed[key] ? 'Hide answer' : 'Show answer')}
                            </button>
                            {task === 'fix' && !unchanged && (
                              <button
                                type="button"
                                onClick={() => setPracticeInputs((p) => ({ ...p, [key]: yours }))}
                                className="cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                              >
                                Start again
                              </button>
                            )}
                          </div>
                          {practiceChecked[key] && (
                            <PracticeResult result={practiceChecked[key]} />
                          )}
                          {practiceRevealed[key] && (
                            <div className="mt-2.5">
                              <CorrectionSheet label={task !== 'write' ? 'One correct version' : 'Example'}>
                                &ldquo;{g.example}&rdquo;
                                {matches && (
                                  <span className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden /> Yours matches it.
                                  </span>
                                )}
                              </CorrectionSheet>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {feedback && (
            <div className="mt-10 pt-5 border-t border-[var(--border-color)] flex justify-center">
              <FeedbackRating reportId={id ?? 'report'} />
            </div>
          )}

          <div className="text-center mt-6">
            <Link to="/dashboard">
              <Button variant="secondary"><ChevronLeft className="w-4 h-4" /> Try another question</Button>
            </Link>
          </div>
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
