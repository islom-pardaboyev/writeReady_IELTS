import {
  useState,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { auth, db } from "@/firebase/firebase";
import { doc, getDoc } from "firebase/firestore";
import { loadPrompts } from "@/lib/promptCache";
import type { EssayPdfTask } from "@/lib/essayPdf";
import { loadEssayPdf, warmEssayPdf } from "@/lib/pdfLoad";
import { recordFinishedEssays } from "@/lib/activity";
import { useSingleRun } from "@/hooks/useSingleRun";
import { LogoLoader } from "@/components/ui/LogoLoader";
import WritingTask1Preview from "@/components/writingTask1Preview/WritingTask1Preview";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { useSplitPane } from "@/hooks/useSplitPane";
import { useDraft } from "@/hooks/useDraft";
import { DraftSavedStatus } from "@/components/writing/DraftSavedStatus";
import { ReportAllowance } from "@/components/writing/ReportAllowance";
import { DraftRestoredNotice } from "@/components/ui/DraftRestoredNotice";
import { Button } from "@/components/ui/Button";
import WritingTask2Preview from "@/components/writingTask2Preview/WritingTask2Preview";
import { encodeReport } from "@/lib/reportEncoding";
import {
  ArrowLeft,
  ArrowRight,
  CheckIcon,
  ClockIcon,
  Bot,
  GraduationCap,
  FlaskConical,
  MoveHorizontal,
} from "lucide-react";
import { useHumanCheck } from "@/hooks/useHumanCheck";
import { FullscreenButton } from "@/components/ui/FullscreenButton";
import { WritingSettingsButton } from "@/components/appearance/WritingSettingsButton";
import { ScoreTestButton, ScoreTestDialog, type ScoreTestTask } from "@/components/writing/ScoreTestDialog";
import { useScoreTest } from "@/lib/scoreTest";
import { answerTextStyle, useWritingSettings } from "@/lib/writingSettings";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { ShuffleBag } from "@/lib/shuffleBag";
import { useTask1ChartState } from "@/lib/task1Chart";
import { ModalCard, ModalTitle, ModalDescription } from "@/components/ui/ModalCard";
import { HumanCheckDialogs } from "@/components/writing/HumanCheckDialogs";
import { hasAccess } from "@/lib/reportAccess";
import { allowFeedbackStart } from "@/lib/feedbackIntent";
import { ModeBrand } from "@/components/writing/ModeBrand";
import { ModeMenu } from "@/components/writing/ModeMenu";
import { PromptSource } from "@/components/writing/PromptSource";
import { useWritingTrace } from "@/lib/writingTrace";
import { useFullscreen } from "@/hooks/useFullscreen";
import { fullscreenForMock, inTelegram } from "@/lib/telegramWebApp";
import { MockTour } from "@/components/writing/mock/MockTour";
import { shouldShowMockTour } from "@/lib/mockTour";
import { countWords, MIN_WORDS } from "@/lib/wordCount";
import {
  EXAM_SECONDS,
  readSpent,
  splitAdvice,
  splitMinutes,
  timerAlert,
  timerText,
  type PartSeconds,
} from "@/lib/mockExam";
import { MockStartScreen } from "@/components/writing/mock/MockStartScreen";
import { MockFinishConfirm } from "@/components/writing/mock/MockFinishConfirm";
import { fetchReportsExam, REPORTS_SITE_URL, ReportsLoadError, type ReportsExam } from "@/lib/reportsQuestions";

interface Task1 {
  id: string;
  report: string;
  createdAt?: number;
}
interface Task2 {
  /** Set for a WriteReady Reports question ("rq_<id>"); bank Task 2 prompts have none. */
  id?: string;
  report: string;
  createdAt?: number;
}

// "ready" is the start screen: no clock, no questions. "ended" is after the
// student finished or the time ran out: the answers are locked.
/** "tour": the exam screen is up but the clock waits while the first-time guide (MockTour) is open. */
type Phase = "ready" | "tour" | "running" | "ended";

/**
 * Where the two questions come from. "bank" is WriteReady's own question bank
 * (/writing/mock). "reports" is one exam from WriteReady Reports, its Task 1
 * and Task 2 together (/writing/report-mock?report=<id>&ref=reports): the same
 * exam screen with those two questions fixed, no "Different Part" swaps.
 */
export type MockSource = "bank" | "reports";

/** "2026-11-03" -> "3 November 2026". */
function examDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function Mock({ source = "bank" }: { source?: MockSource }) {
  const fromReports = source === "reports";
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  // Read once: the report asked for when the page opened.
  const reportId = useRef(fromReports ? (searchParams.get("report") ?? "") : "").current;
  const [exam, setExam] = useState<ReportsExam | null>(null);
  const [reportsError, setReportsError] = useState<ReportsLoadError["kind"] | null>(null);

  // Not signed in: sign in and come straight back here, to the same exam.
  useEffect(() => {
    if (authLoading || user) return;
    if (fromReports) {
      navigate(`/auth?mode=signup&next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    } else {
      navigate("/auth", { replace: true });
    }
  }, [user, authLoading, navigate, fromReports, location.pathname, location.search]);

  // The exam saves its PDF by itself when time runs out, so the builder is
  // fetched in the background now rather than at that moment.
  useEffect(() => warmEssayPdf(), []);
  // Inside Telegram on Windows or Mac the exam takes the whole screen, and gives it back on leaving.
  useEffect(() => fullscreenForMock(), []);

  const { busy: finishing, run: runFinish } = useSingleRun();
  const [activeTask, setActiveTask] = useState<1 | 2>(1);
  const [userText1, setUserText1] = useState("");
  const [userText2, setUserText2] = useState("");
  // How each answer was written, for the sample-answer review (src/lib/writingTrace.ts).
  const trace1 = useWritingTrace("mock", 1, userText1);
  const trace2 = useWritingTrace("mock", 2, userText2);
  const [task1List, setTask1List] = useState<Task1[]>([]);
  const [task2List, setTask2List] = useState<Task2[]>([]);
  const [task1, setTask1] = useState<Task1 | null>(null);
  const [task2, setTask2] = useState<Task2 | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeLeft, setTimeLeft] = useState(EXAM_SECONDS);
  const [phase, setPhase] = useState<Phase>("ready");
  // Seconds with each part on screen, for the time split shown at the end.
  const [spent, setSpent] = useState<PartSeconds>({ 1: 0, 2: 0 });
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [autoSubmittedByTimer, setAutoSubmittedByTimer] = useState(false);
  const [timerAnnouncement, setTimerAnnouncement] = useState("");
  // The exam ends once, whether the student finishes or the clock does.
  const finishedRef = useRef(false);
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen();
  const humanCheck = useHumanCheck("mock");
  const humanCheckEnabled = useFeatureFlag("humanCheck");
  const writing = useWritingSettings();
  // Admin -> Settings -> Score test: a scores-only check for the chosen account.
  const scoreTest = useScoreTest();
  const [scoreTestOpen, setScoreTestOpen] = useState(false);
  const scoreTestTasks: ScoreTestTask[] = [
    ...(task1 && userText1.trim() ? [{ taskType: "Task 1" as const, question: task1.report, essay: userText1, chart: task1 }] : []),
    ...(task2 && userText2.trim() ? [{ taskType: "Task 2" as const, question: task2.report, essay: userText2 }] : []),
  ];

  const split = useSplitPane();
  const confirmLeave = useUnsavedWork(
    (userText1.trim().length > 0 || userText2.trim().length > 0) && !checkingAccess,
  );
  const task1BagRef = useRef(new ShuffleBag<Task1>((t) => t.createdAt));
  const task2BagRef = useRef(new ShuffleBag<Task2>((t) => t.createdAt));
  // Charts live in their own Firestore documents, so only the one on screen is
  // fetched — the shuffle bag holds prompts, not pictures.
  const { src: task1Chart, status: chartStatus, retry: retryChart } = useTask1ChartState(db, task1);

  useEffect(() => {
    if (!user) return;
    const fetchTasks = async () => {
      setLoading(true);
      if (fromReports) {
        // One exam from WriteReady Reports. The bank is not loaded at all:
        // this page never offers other questions.
        setReportsError(null);
        try {
          const loaded = await fetchReportsExam(reportId);
          setExam(loaded);
          setTask1({ id: loaded.task1.id, report: loaded.task1.text });
          setTask2({ id: loaded.task2.id, report: loaded.task2.text });
        } catch (err) {
          console.error(err);
          setReportsError(err instanceof ReportsLoadError ? err.kind : "network");
        } finally {
          setLoading(false);
        }
        return;
      }
      try {
        // Saved in the browser between visits; see src/lib/promptCache.ts.
        const { task1: t1Docs, task2: t2Docs } = await loadPrompts(db);
        setTask1List(t1Docs);
        task1BagRef.current.setItems(t1Docs);
        setTask1(task1BagRef.current.next());

        setTask2List(t2Docs);
        task2BagRef.current.setItems(t2Docs);
        setTask2(task2BagRef.current.next());
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchTasks();
  }, [user, fromReports, reportId]);

  useEffect(() => {
    if (phase !== "running") return;
    if (timeLeft <= 0) {
      finishExam(true);
      return;
    }
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => Math.max(prev - 1, 0));
      setSpent((prev) => ({ ...prev, [activeTask]: prev[activeTask] + 1 }));
    }, 1000);
    return () => window.clearInterval(interval);
  // finishExam reads current answer/task state via closure and runs once
  // (guarded by finishedRef) when the countdown hits zero.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft, activeTask]);

  // The exam as it stands, kept in this browser, so a page the browser
  // reloads (a laptop waking from sleep) opens with it (src/hooks/useDraft.ts).
  const draftValue = useMemo(
    () => ({ task1, task2, userText1, userText2, activeTask, timeLeft, spent, finished: phase === "ended" }),
    [task1, task2, userText1, userText2, activeTask, timeLeft, spent, phase],
  );
  const draft = useDraft({
    page: fromReports ? "report-mock" : "mock",
    uid: user?.uid,
    db,
    value: draftValue,
    ready: Boolean(user) && !loading && (!fromReports || exam !== null),
    isEmpty: (d) => !d.userText1?.trim() && !d.userText2?.trim(),
    restore: (d) => {
      // Only answers written for this very exam come back.
      if (fromReports && (d.task1?.id !== exam?.task1.id || d.task2?.id !== exam?.task2.id)) {
        throw new Error("a different exam was asked for");
      }
      if (typeof d.task1?.report === "string") setTask1(d.task1);
      if (typeof d.task2?.report === "string") setTask2(d.task2);
      setUserText1(typeof d.userText1 === "string" ? d.userText1 : "");
      setUserText2(typeof d.userText2 === "string" ? d.userText2 : "");
      setActiveTask(d.activeTask === 2 ? 2 : 1);
      const left = typeof d.timeLeft === "number" ? Math.max(0, Math.min(EXAM_SECONDS, Math.floor(d.timeLeft))) : EXAM_SECONDS;
      // It was handed in before, by the student or by the clock: show it
      // ended and locked, without downloading it a second time.
      const over = d.finished === true || left === 0;
      finishedRef.current = over;
      setAutoSubmittedByTimer(left === 0);
      setSpent(readSpent(d.spent));
      setTimeLeft(left);
      // An exam with writing in it was already started, so it skips the start screen.
      setPhase(over ? "ended" : "running");
    },
  });

  /** Another pair of questions, for a new exam. */
  const shuffleQuestions = () => {
    swapQuestion(1);
    swapQuestion(2);
  };

  /** Another question for one part, on the start screen before the clock runs. */
  const swapQuestion = (part: 1 | 2) => {
    // A WriteReady Reports exam keeps its own two questions.
    if (fromReports) return;
    if (part === 1 && task1List.length) setTask1(task1BagRef.current.next());
    if (part === 2 && task2List.length) setTask2(task2BagRef.current.next());
  };

  const startExam = (fullscreen: boolean) => {
    setPhase(shouldShowMockTour() ? "tour" : "running");
    if (fullscreen && !isFullscreen) toggleFullscreen();
  };

  /** Back to the start screen with new questions, empty answers and a full clock. */
  const startOver = () => {
    draft.clear();
    setUserText1("");
    setUserText2("");
    setActiveTask(1);
    shuffleQuestions();
    finishedRef.current = false;
    setAutoSubmittedByTimer(false);
    setShowFeedbackModal(false);
    setSpent({ 1: 0, 2: 0 });
    setTimeLeft(EXAM_SECONDS);
    setPhase("ready");
  };

  const newExam = () => {
    if (window.confirm("Start a new exam? These answers will be cleared.")) startOver();
  };

  const activeText = activeTask === 1 ? userText1 : userText2;

  // A mock has two parts, and one report marks one essay. If a student wrote
  // only one of them, say so before the report is spent: the report costs the
  // same whether it marks one part or the other, and an empty part cannot be
  // marked at all. Null when both are written, or when neither is.
  const emptyTask: 1 | 2 | null =
    userText1.trim() && !userText2.trim() ? 2 : !userText1.trim() && userText2.trim() ? 1 : null;
  const writtenTask: 1 | 2 = emptyTask === 1 ? 2 : 1;
  const words: Record<1 | 2, number> = { 1: countWords(userText1), 2: countWords(userText2) };
  const minWords = MIN_WORDS[activeTask];

  const ended = phase === "ended";
  // Amber from 10 minutes, red from 5, as the real test warns.
  const alert = ended && !autoSubmittedByTimer ? "none" : timerAlert(timeLeft);
  const timerLabel = ended ? (autoSubmittedByTimer ? "Time is up" : "Exam finished") : timerText(timeLeft);

  // Screen-reader-only announcements at key thresholds — announcing every
  // second would be unusable with a screen reader, so we only speak up when
  // it matters.
  useEffect(() => {
    if (timeLeft === 600) setTimerAnnouncement("10 minutes left.");
    else if (timeLeft === 300) setTimerAnnouncement("5 minutes left.");
    else if (timeLeft === 60) setTimerAnnouncement("1 minute left.");
    else if (timeLeft === 0)
      setTimerAnnouncement("Time is up. Your answers are locked and have been saved.");
  }, [timeLeft]);

  /** Locks both answers, saves the PDF and shows the result. Runs once per exam. */
  const finishExam = (byTimer: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setShowFinishConfirm(false);
    setAutoSubmittedByTimer(byTimer);
    setPhase("ended");
    handleDownloadPDF();
  };

  const examTasks = (): EssayPdfTask[] => [
    { taskNum: 1, question: task1?.report, imageSrc: task1Chart, answer: userText1 },
    { taskNum: 2, question: task2?.report, answer: userText2 },
  ];
  const saveExamPdf = async (tasks: EssayPdfTask[]) =>
    (await loadEssayPdf()).downloadEssayPdf({ mode: "Mock Exam", fileName: "WriteReady_Mock.pdf", tasks });

  const handleDownloadPDF = () => {
    return runFinish(async () => {
      const tasks = examTasks();
      await saveExamPdf(tasks);
      recordFinishedEssays(user?.uid, tasks);
      setShowFeedbackModal(true);
    });
  };

  // The PDF saves by itself once; this is for when that did not reach the
  // student (inside Telegram it travels over the network to the bot chat).
  const { busy: savingAgain, run: runSaveAgain } = useSingleRun();
  const savePdfAgain = () => runSaveAgain(() => saveExamPdf(examTasks()));

  const handleAcceptFeedback = async () => {
    setCheckingAccess(true);
    try {
      const user = auth.currentUser;
      if (!user) {
        navigate("/auth");
        return;
      }

      const snap = await getDoc(doc(db, "users", user.uid));
      if (
        !snap.exists() ||
        !hasAccess(snap.data() as Record<string, unknown>)
      ) {
        navigate("/pricing");
        return;
      }

      const encoded = encodeReport({ task1, task2, userText1, userText2, mode: "mock" });
      // The essay goes with the report from here, and is saved there.
      draft.clear();
      allowFeedbackStart(encoded);
      navigate(`/feedback/${encoded}`);
    } catch (err) {
      console.error("Failed to verify account/subscription status:", err);
      navigate("/auth");
    } finally {
      setCheckingAccess(false);
      setShowFeedbackModal(false);
    }
  };

  const handleHumanCheck = () => {
    setShowFeedbackModal(false);
    humanCheck.requestHumanCheck({
      task1:
        task1 && userText1.trim()
          ? {
              questionText: task1.report,
              essayText: userText1,
              imagePromptId: task1.id,
            }
          : undefined,
      task2:
        task2 && userText2.trim()
          ? { questionText: task2.report, essayText: userText2 }
          : undefined,
    });
  };

  /* ── Loading ── */
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-neutral-950">
        <div className="flex flex-col items-center gap-4">
          <LogoLoader label="Setting up your exam" />
          <p className="text-sm text-slate-500 dark:text-neutral-400 tracking-wide">
            Setting up your exam…
          </p>
        </div>
      </div>
    );
  }

  /* ── A reports exam that could not be opened ── */
  if (fromReports && (reportsError || !exam)) {
    const gone = reportsError === "not-found";
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-neutral-950 flex flex-col items-center justify-center p-6">
        <div role="alert" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center dark:border-neutral-800 dark:bg-neutral-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-neutral-100">
            {gone ? "This exam is not available" : "Could not load the exam"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-neutral-400">
            {gone
              ? "It may have been removed from WriteReady Reports, or it has only one task. Pick another exam there, or take a mock exam from our bank."
              : "Check your connection and try again."}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            {gone ? (
              <a href={REPORTS_SITE_URL} className="inline-flex h-11 items-center justify-center rounded-xl bg-brand-blue-600 text-sm font-semibold text-white hover:bg-brand-blue-700">
                Back to WriteReady Reports
              </a>
            ) : (
              <button type="button" onClick={() => window.location.reload()} className="inline-flex h-11 items-center justify-center rounded-xl bg-brand-blue-600 text-sm font-semibold text-white hover:bg-brand-blue-700">
                Try again
              </button>
            )}
            <NavLink to="/writing/mock" className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800">
              Open Mock Exam
            </NavLink>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "ready") {
    return (
      <div className="font-sans" data-exam-look={writing.examLook ? "" : undefined}>
        <MockStartScreen
          onStart={startExam}
          onSwap={fromReports ? undefined : swapQuestion}
          source={
            exam
              ? `Both questions are from the ${examDate(exam.appearedDate)} exam${exam.location ? ` in ${exam.location}` : ""}, reported by students on WriteReady Reports.`
              : undefined
          }
          task1={task1 ? { report: task1.report, image: task1Chart } : null}
          chartStatus={chartStatus}
          onRetryChart={retryChart}
          task2={task2?.report ?? null}
          confirmLeave={confirmLeave}
        />
      </div>
    );
  }

  const iconButton =
    "inline-flex items-center justify-center p-1.5 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-neutral-700 hover:border-slate-300 dark:hover:border-neutral-600 rounded-md transition-colors";
  const [part1Minutes, part2Minutes] = splitMinutes(spent);
  const advice = splitAdvice(spent);

  return (
    <div
      className="flex flex-col min-h-screen bg-white dark:bg-neutral-900 font-sans md:h-dvh md:min-h-0 md:overflow-hidden"
      // Arial and a black-and-white screen; see "Mock Exam: exam look" in index.css.
      data-exam-look={writing.examLook ? "" : undefined}
    >
      <div role="status" aria-live="polite" className="sr-only">
        {timerAnnouncement}
      </div>

      {/* ── Top bar ── */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white text-slate-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 sm:gap-4">
          <ModeBrand label="Mock Exam" confirmLeave={confirmLeave} />

          {/* Centre: the countdown, ticking every second. Tabular digits keep it from jiggling. */}
          <div
            data-tour="timer"
            className={`flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-[15px] font-bold transition-colors duration-500 ${
              alert === "five" || alert === "up"
                ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                : alert === "ten"
                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                  : "text-slate-900 dark:text-neutral-100"
            }`}
          >
            <ClockIcon aria-hidden="true" className="hidden size-4 sm:block" />
            <span className="tabular-nums">{timerLabel}</span>
          </div>

          <div id="right-actions" className="flex items-center gap-2">
            {scoreTest && (
              <ScoreTestButton onClick={() => setScoreTestOpen(true)} disabled={scoreTestTasks.length === 0} />
            )}
            {ended && (
              <button
                type="button"
                onClick={newExam}
                className="inline-flex items-center whitespace-nowrap rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white"
              >
                New exam
              </button>
            )}
            <WritingSettingsButton className={iconButton} examLookSetting />
            <FullscreenButton className={`${iconButton} max-sm:hidden`} />
            {/* Hidden while the clock runs: a started exam is not left from here. */}
            {ended && <ModeMenu current="mock" tone="slate" confirmLeave={confirmLeave} />}
          </div>
        </div>
      </div>

      {/* ── Part instructions ── */}
      <div className="mx-3 mt-3 shrink-0 rounded-[3px] border border-neutral-300 bg-neutral-100 px-4 py-3 text-[15px] leading-snug text-neutral-900 sm:mx-5 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
        <p className="font-bold">Part {activeTask}</p>
        <p className="mt-1">
          You should spend about {activeTask === 1 ? "20" : "40"} minutes on this task. Write at least {minWords} words.
        </p>
      </div>

      {/* ── Main split panel ── */}
      <div
        ref={split.containerRef}
        className="mt-3 flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden"
        style={split.containerStyle}
      >
        {/* Question panel */}
        <div data-tour="question" className="mock-question-scroll max-h-[42vh] w-full overflow-y-auto border-b border-slate-200 px-3 pb-5 pt-1 text-slate-900 sm:px-5 md:max-h-none md:w-[calc(var(--split)*100%)] md:border-b-0 md:pb-6 dark:border-neutral-800 dark:text-neutral-100">
          {activeTask === 1 && task1 ? (
            <WritingTask1Preview paper task1={{ image: task1Chart, report: task1.report }} chartStatus={chartStatus} onRetryChart={retryChart} />
          ) : activeTask === 2 && task2 ? (
            <WritingTask2Preview paper task2={task2.report} />
          ) : (
            <p className="text-sm text-slate-500 dark:text-neutral-400">
              No question available yet.
            </p>
          )}
          {(activeTask === 1 ? task1 : task2) &&
            (fromReports ? (
              <p className="mt-6 text-[11px] italic text-slate-400 dark:text-neutral-500">
                Source from:{" "}
                <a href={REPORTS_SITE_URL} target="_blank" rel="noopener noreferrer" className="hover:underline focus-visible:underline">
                  WriteReady Reports
                </a>{" "}
                (reported by students after their exam)
              </p>
            ) : (
              <PromptSource />
            ))}
        </div>

        {/* Drag handle */}
        <div
          {...split.handleProps}
          data-tour="divider"
          className="group relative z-10 hidden w-2 shrink-0 cursor-col-resize touch-none select-none items-center justify-center bg-neutral-300 transition-colors hover:bg-neutral-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 md:flex dark:bg-neutral-700 dark:hover:bg-neutral-600"
        >
          <span className="absolute flex size-7 items-center justify-center border border-neutral-500 bg-white text-neutral-900 dark:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100">
            <MoveHorizontal aria-hidden="true" className="size-3.5" />
          </span>
        </div>

        {/* Answer panel */}
        <div className="flex min-w-0 flex-1 flex-col px-3 pt-3 sm:px-5 md:pl-7 md:pr-10 md:pt-1">
          <label htmlFor={`answer-task-${activeTask}`} className="sr-only">
            Your answer for Part {activeTask}
          </label>
          <textarea
            id={`answer-task-${activeTask}`}
            name={`answer-task-${activeTask}`}
            value={activeText}
            readOnly={ended}
            onPaste={activeTask === 1 ? trace1.onPaste : trace2.onPaste}
            onChange={(e) =>
              activeTask === 1
                ? setUserText1(e.target.value)
                : setUserText2(e.target.value)
            }
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            style={answerTextStyle(writing, writing.examLook)}
            className="exam-answer min-h-[300px] w-full flex-1 resize-none rounded-[3px] border border-neutral-400 bg-white px-4 py-3.5 text-slate-800 caret-[var(--ink-blue)] outline-none [scrollbar-gutter:stable] focus-visible:border-brand-blue-600 focus-visible:ring-1 focus-visible:ring-brand-blue-600 read-only:bg-slate-50 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200 dark:read-only:bg-neutral-950"
          />

          <div className="flex items-center justify-between gap-4 pt-2 text-sm text-slate-900 dark:text-neutral-100">
            <span className="text-slate-600 dark:text-neutral-400">
              {ended ? (
                "Your answers are locked."
              ) : draft.savedAt === false ? (
                // The real screen shows nothing here, so only a failed save speaks up.
                <DraftSavedStatus pending={draft.pending} savedAt={draft.savedAt} />
              ) : null}
            </span>
            <span data-tour="words">Words: {words[activeTask]}</span>
          </div>

          {/* Previous / next part */}
          <div className="hidden justify-end gap-1 py-4 md:flex">
            {([1, 2] as const).map((part) => {
              const Icon = part === 1 ? ArrowLeft : ArrowRight;
              return (
                <button
                  key={part}
                  type="button"
                  onClick={() => setActiveTask(part)}
                  disabled={activeTask === part}
                  aria-label={part === 1 ? "Previous: Part 1" : "Next: Part 2"}
                  className="flex size-13 items-center justify-center rounded-[3px] bg-brand-blue-600 text-white transition-colors hover:bg-brand-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 focus-visible:ring-offset-2 disabled:bg-neutral-200 disabled:text-white dark:disabled:bg-neutral-800 dark:disabled:text-neutral-600"
                >
                  <Icon aria-hidden="true" className="size-5" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Parts and finish, along the bottom as on the real test ── */}
      <nav
        aria-label="Exam parts"
        className="sticky bottom-0 z-20 mt-3 flex h-13 shrink-0 border-t border-neutral-300 bg-white md:mt-0 dark:border-neutral-700 dark:bg-neutral-900"
      >
        {([1, 2] as const).map((part) => (
          <button
            key={part}
            type="button"
            data-tour="parts"
            onClick={() => setActiveTask(part)}
            aria-current={activeTask === part ? "true" : undefined}
            className={`-mt-px flex min-w-0 flex-1 items-center gap-3 border-t-[3px] px-5 text-left text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 ${
              activeTask === part
                ? "border-brand-blue-600 font-bold text-slate-900 dark:border-neutral-100 dark:text-neutral-100"
                : "border-transparent text-slate-600 hover:bg-slate-50 dark:text-neutral-400 dark:hover:bg-neutral-800"
            }`}
          >
            Part {part}
            {activeTask !== part && (
              <span className="text-[13px] font-normal text-slate-500 dark:text-neutral-400">
                {words[part] > 0 ? 1 : 0} of 1
              </span>
            )}
          </button>
        ))}
        <button
          type="button"
          onClick={() => (ended ? setShowFeedbackModal(true) : setShowFinishConfirm(true))}
          disabled={finishing}
          aria-busy={finishing}
          aria-label={ended ? "Show your result" : "Finish exam"}
          data-tour="finish"
          title={ended ? "Show your result" : "Finish exam"}
          className="flex w-16 shrink-0 items-center justify-center border-l border-neutral-300 bg-neutral-100 text-neutral-900 transition-colors hover:bg-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
        >
          <CheckIcon aria-hidden="true" strokeWidth={3} className="size-5" />
        </button>
      </nav>

      {phase === "tour" && <MockTour onDone={() => setPhase("running")} />}

      <MockFinishConfirm
        open={showFinishConfirm}
        timeLeft={timeLeft}
        words={words}
        onKeepWriting={() => setShowFinishConfirm(false)}
        onFinish={() => finishExam(false)}
      />

      {/* ── Feedback modal ── */}
      <ModalCard open={showFeedbackModal} onClose={() => { if (!checkingAccess) setShowFeedbackModal(false); }}>
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl overflow-hidden">
            {/* Coloured accent top */}
            <div className="h-1.5 bg-linear-to-r from-brand-blue-500 to-brand-500" />

            <div className="p-7">
              <div className="flex items-center justify-center w-11 h-11 mx-auto rounded-full bg-brand-blue-50 dark:bg-brand-blue-950/40">
                {autoSubmittedByTimer ? (
                  <ClockIcon aria-hidden="true" className="w-5 h-5 text-brand-blue-600 dark:text-brand-blue-400" />
                ) : (
                  <CheckIcon aria-hidden="true" className="w-5 h-5 text-brand-blue-600 dark:text-brand-blue-400" />
                )}
              </div>

              <ModalTitle className="mt-4 text-base font-semibold text-center text-slate-900 dark:text-neutral-100">
                {autoSubmittedByTimer ? "Time is up. Exam finished." : "Exam finished"}
              </ModalTitle>
              <ModalDescription className="mt-2 text-sm leading-6 text-center text-slate-500 dark:text-neutral-400">
                {inTelegram() ? "Your answers are locked, and the bot is sending them to your chat as a PDF." : "Your answers are locked and saved as a PDF."}{" "}
                {emptyTask ? (
                  <>
                    You left <strong className="text-slate-700 dark:text-neutral-200">Part {emptyTask}</strong> empty,
                    so the report can only mark Part {writtenTask}. It costs one report either way.
                  </>
                ) : (
                  <>
                    AI feedback marks your writing for grammar, vocabulary, coherence and task
                    achievement.
                  </>
                )}
              </ModalDescription>
              <button
                type="button"
                onClick={savePdfAgain}
                disabled={savingAgain}
                className="mx-auto mt-2 block rounded text-sm font-medium text-brand-blue-600 underline underline-offset-2 hover:no-underline disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 dark:text-brand-blue-400"
              >
                {savingAgain ? "Sending…" : inTelegram() ? "Send the PDF again" : "Download the PDF again"}
              </button>

              {part1Minutes + part2Minutes > 0 && (
                <div className="mt-5 text-left">
                  <div className="flex justify-between text-[13px] text-slate-700 dark:text-neutral-300">
                    <span>Part 1 · <strong>{part1Minutes} min</strong></span>
                    <span>Part 2 · <strong>{part2Minutes} min</strong></span>
                  </div>
                  <div
                    role="img"
                    aria-label={`Part 1 took ${part1Minutes} minutes, Part 2 took ${part2Minutes} minutes`}
                    className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-neutral-800"
                  >
                    <span className="bg-amber-500" style={{ flexGrow: spent[1] }} />
                    <span className="bg-brand-blue-600" style={{ flexGrow: spent[2] }} />
                  </div>
                  {advice && (
                    <p className="mt-2.5 rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      {advice}
                    </p>
                  )}
                </div>
              )}
              <ReportAllowance />

              <div className="flex flex-col gap-2.5 mt-6">
                <Button
                  onClick={handleAcceptFeedback}
                  disabled={checkingAccess}
                  className="w-full bg-brand-blue-600 hover:bg-brand-blue-700 text-white"
                >
                  <Bot aria-hidden="true" className="w-4 h-4 mr-1.5" />
                  {checkingAccess
                    ? "Checking…"
                    : emptyTask
                      ? `Get feedback for Part ${writtenTask} only`
                      : "Get AI feedback"}
                </Button>
                {scoreTest && scoreTestTasks.length > 0 && (
                  <Button
                    onClick={() => { setShowFeedbackModal(false); setScoreTestOpen(true); }}
                    disabled={checkingAccess}
                    variant="outline"
                    className="w-full"
                  >
                    <FlaskConical aria-hidden="true" className="w-4 h-4 mr-1.5" />
                    Scores only (test)
                  </Button>
                )}
                {humanCheckEnabled && (
                  <Button
                    onClick={handleHumanCheck}
                    variant="outline"
                    className="w-full"
                  >
                    <GraduationCap aria-hidden="true" className="w-4 h-4 mr-1.5" />
                    Human Check
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => setShowFeedbackModal(false)}
                  disabled={checkingAccess}
                  className="w-full"
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        </ModalCard>

      <ScoreTestDialog open={scoreTestOpen} onClose={() => setScoreTestOpen(false)} tasks={scoreTestTasks} />

      <HumanCheckDialogs humanCheck={humanCheck} />
      <DraftRestoredNotice savedAt={draft.restoredAt} onStartOver={startOver} onDismiss={draft.dismiss} />
    </div>
  );
}

export default Mock;
