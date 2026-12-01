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
import { loadEssayPdf } from "@/lib/pdfLoad";
import { recordFinishedEssays } from "@/lib/activity";
import { useSingleRun } from "@/hooks/useSingleRun";
import { PdfAgainButton, PdfSendingOverlay, pdfSentText } from "@/components/writing/PdfDelivery";
import { fullscreenForWriting } from "@/lib/telegramWebApp";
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
import { BarChart3, CheckIcon, ChevronRightIcon, ClockIcon, MoveHorizontal, PenLine, ZapIcon, Bot, GraduationCap, FlaskConical } from "lucide-react";
import { ModeBrand } from "@/components/writing/ModeBrand";
import { ModeMenu } from "@/components/writing/ModeMenu";
import { SegmentedControl } from "@/components/appearance/SegmentedControl";
import { clockText, countdown, TARGET_MINUTES } from "@/lib/practiceClock";
import { PlanNotes } from "@/components/writing/PlanNotes";
import { readPlans, type PlanLines } from "@/lib/planNotes";
import { PromptSource } from "@/components/writing/PromptSource";
import { useHumanCheck } from "@/hooks/useHumanCheck";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { ModalCard, ModalTitle, ModalDescription } from "@/components/ui/ModalCard";
import { HumanCheckDialogs } from "@/components/writing/HumanCheckDialogs";
import { ShortAnswerConfirm } from "@/components/writing/ShortAnswerConfirm";
import { FullscreenButton } from "@/components/ui/FullscreenButton";
import { WritingSettingsButton } from "@/components/appearance/WritingSettingsButton";
import { ScoreTestButton, ScoreTestDialog, type ScoreTestTask } from "@/components/writing/ScoreTestDialog";
import { useScoreTest } from "@/lib/scoreTest";
import { answerTextStyle, useWritingSettings } from "@/lib/writingSettings";
import { ShuffleBag } from "@/lib/shuffleBag";
import { useTask1ChartState } from "@/lib/task1Chart";
import { hasAccess } from "@/lib/reportAccess";
import { allowFeedbackStart } from "@/lib/feedbackIntent";
import { useWritingTrace } from "@/lib/writingTrace";
import { fetchReportsQuestion, REPORTS_SITE_URL, ReportsLoadError, reportsDocId, reportsTypeLabel } from "@/lib/reportsQuestions";

interface Task1 {
  id: string;
  report: string;
  createdAt?: number;
}
interface Task2 {
  id?: string;
  report: string;
  createdAt?: number;
}

/**
 * A question to open with:
 * - from a sample-answer page's "Write your own answer" button:
 *   /writing/quick?task=2&q=<question id>.
 * - from the Telegram Mini App's Vocabulary exam questions ("Mock mode"):
 *   /writing/quick?task=2&text=<the question>. It is not in the bank, so it
 *   gets an id made from its text, which keeps a draft with its question.
 */
function readPreload(params: URLSearchParams): { task: 1 | 2; id: string; text?: string } | null {
  const task = params.get("task") === "1" ? 1 : params.get("task") === "2" ? 2 : null;
  const text = (params.get("text") ?? "").trim().slice(0, 2000);
  if (task && text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return { task, id: `vocab-${(h >>> 0).toString(36)}`, text };
  }
  const id = params.get("q") ?? "";
  return task && /^[\w-]{1,128}$/.test(id) ? { task, id } : null;
}

/**
 * Where the question comes from. "bank" is WriteReady's own question bank
 * (/writing/quick). "reports" is one question from WriteReady Reports
 * (/writing/report-quick?q=<id>&ref=reports): the same screen, locked to that
 * one question and its task, with no "New question" or "Change task".
 */
export type QuickSource = "bank" | "reports";

function Quick({ source = "bank" }: { source?: QuickSource }) {
  const fromReports = source === "reports";
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  // Read once: the question asked for when the page opened.
  // A reports link always names the question; its task is read from the question itself.
  const preload = useRef(
    fromReports
      ? (readPreload(searchParams) ?? { task: 2 as const, id: searchParams.get("q") ?? "" })
      : readPreload(searchParams),
  ).current;
  // The reports question on this page ("rq_<id>"), once it has loaded.
  const [reportsQuestion, setReportsQuestion] = useState<{ id: string; task: 1 | 2; type: string; text: string } | null>(null);
  const [reportsError, setReportsError] = useState<ReportsLoadError["kind"] | null>(null);

  // Not signed in: sign in (or, coming from a sample answer, sign up) and come
  // straight back here, to the same question.
  useEffect(() => {
    if (!authLoading && !user) {
      const next = encodeURIComponent(location.pathname + location.search);
      navigate(`/auth?${preload ? "mode=signup&" : ""}next=${next}`, { replace: true });
    }
  }, [user, authLoading, navigate, location.pathname, location.search, preload]);

  const { busy: finishing, run: runFinish } = useSingleRun();
  // The PDF saves by itself once; this is for when that did not reach the
  // student (inside Telegram it travels over the network to the bot chat).
  const { busy: savingAgain, run: runSaveAgain } = useSingleRun();
  // Inside Telegram on Windows or Mac the mode takes the whole screen, as Mock does.
  useEffect(() => fullscreenForWriting(), []);

  // Task selection (null = not chosen yet)
  const [selectedTaskType, setSelectedTaskType] = useState<1 | 2 | null>(null);
  const [userText, setUserText] = useState("");
  // How the answer was written, for the sample-answer review (src/lib/writingTrace.ts).
  const trace = useWritingTrace(fromReports ? "report-quick" : "quick", 0, userText);
  const [task1, setTask1] = useState<Task1 | null>(null);
  const [task2, setTask2] = useState<Task2 | null>(null);
  const [loading, setLoading] = useState(true);
  // Picked on the task cards: write against the exam's time for that task, or without a clock.
  // A reports question is billed as "exam-style with a timer", so the clock starts on there.
  const [timed, setTimed] = useState<Record<1 | 2, boolean>>({ 1: fromReports, 2: fromReports });
  // The countdown for the task being written, in seconds; null means no clock.
  const [limit, setLimit] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  // The student's own notes for the question on screen, kept with the draft.
  const [plan, setPlan] = useState<PlanLines>(["", "", ""]);
  const [planOpen, setPlanOpen] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  // Asked first when the answer is under the word count for its task.
  const [showShortConfirm, setShowShortConfirm] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const humanCheck = useHumanCheck("quick");
  const humanCheckEnabled = useFeatureFlag("humanCheck");
  const writing = useWritingSettings();
  // Admin -> Settings -> Score test: a scores-only check for the chosen account.
  const scoreTest = useScoreTest();
  const [scoreTestOpen, setScoreTestOpen] = useState(false);
  const scoreTestTasks: ScoreTestTask[] = !userText.trim()
    ? []
    : selectedTaskType === 1 && task1
      ? [{ taskType: "Task 1", question: task1.report, essay: userText, chart: task1 }]
      : selectedTaskType === 2 && task2
        ? [{ taskType: "Task 2", question: task2.report, essay: userText }]
        : [];

  const split = useSplitPane();
  const confirmLeave = useUnsavedWork(
    userText.trim().length > 0 && !checkingAccess,
  );
  // Counts "New question" presses: each one starts the clock again from 0:00.
  const [questionRun, setQuestionRun] = useState(0);
  const task1BagRef = useRef(new ShuffleBag<Task1>((t) => t.createdAt));
  const task2BagRef = useRef(new ShuffleBag<Task2>((t) => t.createdAt));
  // Charts live in their own Firestore documents, so only the one on screen is
  // fetched — the shuffle bag holds prompts, not pictures.
  const { src: task1Chart, status: chartStatus, retry: retryChart } = useTask1ChartState(db, task1);

  const minWords = selectedTaskType === 1 ? 150 : 250;
  const wordCount = userText.trim() === "" ? 0 : userText.trim().split(/\s+/).length;

  // Load both task lists on mount
  useEffect(() => {
    if (!user) return;
    const fetchTasks = async () => {
      setLoading(true);
      if (fromReports) {
        // One question from WriteReady Reports. The bank is not loaded at all:
        // this page never offers another question.
        setReportsError(null);
        try {
          const q = await fetchReportsQuestion(preload?.id ?? "");
          setReportsQuestion(q);
          if (q.task === 1) setTask1({ id: q.id, report: q.text });
          else setTask2({ id: q.id, report: q.text });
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
        task1BagRef.current.setItems(t1Docs);
        task2BagRef.current.setItems(t2Docs);
        setTask1(task1BagRef.current.next());
        setTask2(task2BagRef.current.next());
        if (preload) {
          // The question a sample-answer page sent the student here to write.
          // A question added since the browser saved its list is read directly.
          const list = preload.task === 1 ? t1Docs : t2Docs;
          let wanted = preload.text ? { id: preload.id, report: preload.text } : (list.find((p) => p.id === preload.id) ?? null);
          if (!wanted) {
            const snap = await getDoc(doc(db, preload.task === 1 ? "task1_reports" : "task2_reports", preload.id)).catch(() => null);
            const report = snap?.exists() ? snap.data().report : undefined;
            if (typeof report === "string" && report.trim()) wanted = { id: preload.id, report };
          }
          if (wanted) {
            if (preload.task === 1) setTask1(wanted);
            else setTask2(wanted);
            setSelectedTaskType(preload.task);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchTasks();
  }, [user, preload, fromReports]);

  // The clock runs from the moment the writing screen is shown. It is not saved
  // with the draft: a tick a second is not worth a save.
  useEffect(() => {
    if (selectedTaskType === null) return;
    const id = window.setInterval(() => setElapsedSec((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [selectedTaskType, questionRun]);

  const startTask = (task: 1 | 2) => {
    setElapsedSec(0);
    setPlan(["", "", ""]);
    setLimit(timed[task] ? TARGET_MINUTES[task] * 60 : null);
    setSelectedTaskType(task);
  };

  // The essay as it stands, kept in this browser, so a page the browser
  // reloads (a laptop waking from sleep) opens with it (src/hooks/useDraft.ts).
  const draftValue = useMemo(
    () => ({ selectedTaskType, task1, task2, userText, limit, plan }),
    [selectedTaskType, task1, task2, userText, limit, plan],
  );
  const draft = useDraft({
    page: fromReports ? "report-quick" : "quick",
    uid: user?.uid,
    db,
    value: draftValue,
    ready: Boolean(user) && !loading && (!fromReports || reportsQuestion !== null),
    isEmpty: (d) => !d.userText?.trim(),
    restore: (d) => {
      // Opened for one question from a sample-answer page: an essay saved for
      // another question is not put back over it.
      if (fromReports && reportsQuestion) {
        // Only an essay written for this very reports question comes back.
        const saved = reportsQuestion.task === 1 ? d.task1 : d.task2;
        if (d.selectedTaskType !== reportsQuestion.task || saved?.id !== reportsQuestion.id) throw new Error("a different question was asked for");
      } else if (preload) {
        const saved = preload.task === 1 ? d.task1 : d.task2;
        if (d.selectedTaskType !== preload.task || saved?.id !== preload.id) throw new Error("a different question was asked for");
      }
      if (typeof d.task1?.report === "string") setTask1(d.task1);
      if (typeof d.task2?.report === "string") setTask2(d.task2);
      setUserText(typeof d.userText === "string" ? d.userText : "");
      const task = d.selectedTaskType === 1 || d.selectedTaskType === 2 ? d.selectedTaskType : null;
      setSelectedTaskType(task);
      // Only the exam's own time for that task counts as a saved countdown.
      setLimit(task && d.limit === TARGET_MINUTES[task] * 60 ? d.limit : null);
      const savedPlan = readPlans({ 1: d.plan })[1];
      setPlan(savedPlan);
      // Notes that came back are shown, not left folded away.
      if (savedPlan.some((line) => line.trim())) setPlanOpen(true);
    },
  });

  const startOver = () => {
    draft.clear();
    setUserText("");
    setSelectedTaskType(null);
  };

  const handleGetAnother = () => {
    if (fromReports) return;
    // A new question replaces the answer written for the old one.
    if (userText.trim() && !window.confirm("Get a new question? Your answer to this one will be deleted.")) return;
    setUserText("");
    if (selectedTaskType === 1) setTask1(task1BagRef.current.next());
    else if (selectedTaskType === 2) setTask2(task2BagRef.current.next());
    else return;
    // The plan and the clock belonged to the old question.
    setPlan(["", "", ""]);
    setElapsedSec(0);
    setQuestionRun((n) => n + 1);
  };

  // The answer was written for this task's question, so it does not follow
  // the student to the other task.
  const handleChangeTask = () => {
    if (fromReports) return;
    if (userText.trim()) {
      if (!window.confirm("Change task? Your answer to this question will be deleted.")) return;
      setUserText("");
    }
    setSelectedTaskType(null);
  };

  /** The finish button: an answer under the task's word count is checked with the student first. */
  const requestFinish = () => {
    if (selectedTaskType === null) return;
    if (wordCount < minWords) {
      setShowShortConfirm(true);
      return;
    }
    void handleFinish();
  };

  const handleFinish = () => {
    if (selectedTaskType === null) return;
    setShowShortConfirm(false);
    const task = selectedTaskType;
    return runFinish(async () => {
      const tasks = pdfTasks(task);
      await savePdf(task, tasks);
      recordFinishedEssays(user?.uid, tasks);
      setShowFeedbackModal(true);
    });
  };

  const pdfTasks = (task: 1 | 2): EssayPdfTask[] => [
    {
      taskNum: task,
      question: task === 1 ? task1?.report : task2?.report,
      imageSrc: task === 1 ? task1Chart : null,
      answer: userText,
    },
  ];
  const savePdf = async (task: 1 | 2, tasks: EssayPdfTask[]) =>
    (await loadEssayPdf()).downloadEssayPdf({ mode: "Quick Write", fileName: `WriteReady_Quick_Task${task}.pdf`, tasks });
  const savePdfAgain = () => {
    if (selectedTaskType === null) return;
    const task = selectedTaskType;
    void runSaveAgain(() => savePdf(task, pdfTasks(task)));
  };

  const handleAcceptFeedback = async () => {
    if (!selectedTaskType) return;
    setCheckingAccess(true);
    try {
      const user = auth.currentUser;
      if (!user) { navigate("/auth"); return; }

      const snap = await getDoc(doc(db, "users", user.uid));
      if (!snap.exists() || !hasAccess(snap.data() as Record<string, unknown>)) {
        navigate("/pricing"); return;
      }

      const encoded = encodeReport(
        selectedTaskType === 1
          ? { task1, task2: null, userText1: userText, userText2: "", mode: "quickwrite" }
          : { task1: null, task2, userText1: "", userText2: userText, mode: "quickwrite" }
      );
      // The essay goes with the report from here, and is saved there.
      draft.clear();
      allowFeedbackStart(encoded);
      navigate(`/feedback/${encoded}`);
    } catch (err) {
      console.error(err);
      navigate("/auth");
    } finally {
      setCheckingAccess(false);
      setShowFeedbackModal(false);
    }
  };

  const handleHumanCheck = () => {
    if (!selectedTaskType) return;
    setShowFeedbackModal(false);
    humanCheck.requestHumanCheck(
      selectedTaskType === 1
        ? { task1: task1 && userText.trim() ? { questionText: task1.report, essayText: userText, imagePromptId: task1.id } : undefined }
        : { task2: task2 && userText.trim() ? { questionText: task2.report, essayText: userText } : undefined },
    );
  };

  /* ── Loading ── */
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-neutral-950">
        <div className="flex flex-col items-center gap-4">
          <LogoLoader label="Loading questions" />
          <p className="text-sm text-slate-500 dark:text-neutral-400 tracking-wide">Loading questions…</p>
        </div>
      </div>
    );
  }

  /* ── A reports question that could not be opened ── */
  if (fromReports && (reportsError || !reportsQuestion)) {
    const gone = reportsError === "not-found";
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-neutral-950 flex flex-col items-center justify-center p-6">
        <div role="alert" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center dark:border-neutral-800 dark:bg-neutral-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-neutral-100">
            {gone ? "This question is not available" : "Could not load the question"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-neutral-400">
            {gone
              ? "It may have been removed from WriteReady Reports. Pick another one there, or practise with a question from our bank."
              : "Check your connection and try again."}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            {gone ? (
              <a href={REPORTS_SITE_URL} className="inline-flex h-11 items-center justify-center rounded-xl bg-brand-violet-600 text-sm font-semibold text-white hover:bg-brand-violet-700">
                Back to WriteReady Reports
              </a>
            ) : (
              <button type="button" onClick={() => window.location.reload()} className="inline-flex h-11 items-center justify-center rounded-xl bg-brand-violet-600 text-sm font-semibold text-white hover:bg-brand-violet-700">
                Try again
              </button>
            )}
            <NavLink to="/writing/quick" className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800">
              Open Quick Write
            </NavLink>
          </div>
        </div>
      </div>
    );
  }

  /* ── Task picker screen ── */
  if (selectedTaskType === null) {
    // A reports question has one task: only its card is shown.
    const tasks = reportsQuestion ? [reportsQuestion.task] : ([1, 2] as const);
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-neutral-950 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-2xl">
          {/* Header */}
          <div className="text-center mb-10">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-violet-600 mb-4">
              <ZapIcon className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-neutral-100 mb-2">Quick Write</h1>
            <p className="text-slate-500 dark:text-neutral-400 text-base">
              {reportsQuestion
                ? "A question from a recent exam, from WriteReady Reports. Choose whether you want the clock."
                : "One task, one question. Pick a task and whether you want the clock."}
            </p>
          </div>

          {/* Task cards */}
          <div className={`grid grid-cols-1 gap-4 mb-8 ${reportsQuestion ? "mx-auto max-w-md" : "sm:grid-cols-2"}`}>
            {tasks.map((task) => {
              const Icon = task === 1 ? BarChart3 : PenLine;
              return (
                <div
                  key={task}
                  className="flex flex-col rounded-2xl border-2 border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 text-left transition-colors hover:border-brand-violet-300 dark:hover:border-brand-violet-700 focus-within:border-brand-violet-400"
                >
                  <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-brand-violet-50 text-brand-violet-600 dark:bg-brand-violet-950/40 dark:text-brand-violet-300">
                    <Icon aria-hidden="true" className="size-5" />
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-neutral-100 mb-1">
                    Task {task}
                    {reportsQuestion && reportsTypeLabel(reportsQuestion.type) && (
                      <span className="font-medium text-slate-500 dark:text-neutral-400"> · {reportsTypeLabel(reportsQuestion.type)}</span>
                    )}
                  </h2>
                  {reportsQuestion && (
                    <p className="mb-2 line-clamp-4 text-sm leading-relaxed text-slate-700 dark:text-neutral-300">{reportsQuestion.text}</p>
                  )}
                  <p className="text-sm text-slate-500 dark:text-neutral-400 leading-relaxed">
                    {reportsQuestion
                      ? null
                      : task === 1
                        ? "Describe a graph, chart, diagram or map. "
                        : "Respond to an argument or opinion question. "}
                    At least <strong>{task === 1 ? 150 : 250} words</strong>.
                  </p>
                  <p id={`quick-timer-${task}`} className="sr-only">Timer for Task {task}</p>
                  <SegmentedControl<"off" | "on">
                    className="mt-5"
                    labelledBy={`quick-timer-${task}`}
                    value={timed[task] ? "on" : "off"}
                    onChange={(v) => setTimed((t) => ({ ...t, [task]: v === "on" }))}
                    options={[
                      { value: "off", label: "No timer" },
                      { value: "on", label: `${TARGET_MINUTES[task]} minutes` },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => startTask(task)}
                    className="group mt-4 inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-brand-violet-600 text-sm font-semibold text-white transition-colors hover:bg-brand-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet-500 focus-visible:ring-offset-2"
                  >
                    Start Task {task}
                    <ChevronRightIcon aria-hidden="true" className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Nav links */}
          <div className="flex flex-wrap justify-center gap-4 text-sm text-slate-500 dark:text-neutral-400">
            {reportsQuestion && (
              <>
                <a href={`${REPORTS_SITE_URL}/q/${encodeURIComponent(reportsDocId(reportsQuestion.id))}`} className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors">Back to WriteReady Reports</a>
                <span>·</span>
              </>
            )}
            <NavLink onClick={confirmLeave} to="/writing/mock" className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors">Mock Exam</NavLink>
            <span>·</span>
            <NavLink onClick={confirmLeave} to="/writing/practice" className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors">Practice</NavLink>
            <span>·</span>
            <NavLink onClick={confirmLeave} to="/writing/relax" className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors">Relax</NavLink>
            <span>·</span>
            <NavLink onClick={confirmLeave} to="/dashboard" className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors">Dashboard</NavLink>
          </div>
        </div>
      </div>
    );
  }

  const clock = countdown(elapsedSec, limit ?? 0);

  /* ── Writing screen ── laid out like the Mock Exam screen (src/pages/writing/Mock.tsx) */
  const iconButton =
    "inline-flex items-center justify-center p-1.5 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-neutral-700 hover:border-slate-300 dark:hover:border-neutral-600 rounded-md transition-colors";
  return (
    <div
      className="flex flex-col min-h-screen bg-white dark:bg-neutral-900 font-sans md:h-dvh md:min-h-0 md:overflow-hidden"
      data-exam-look={writing.examLook ? "" : undefined}
    >
      {/* ── Top bar ── */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white text-slate-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 sm:gap-4">
          <ModeBrand
            label="Quick Write"
            sub={`Part ${selectedTaskType}`}
            confirmLeave={confirmLeave}
          />

          {/* Centre: a countdown when the student asked for one, else time spent */}
          <div
            className={`flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-[15px] font-bold transition-colors duration-500 ${
              limit !== null && clock.over
                ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                : "text-slate-900 dark:text-neutral-100"
            }`}
          >
            <ClockIcon aria-hidden="true" className="hidden size-4 sm:block" />
            <span className="tabular-nums">{limit === null ? clockText(elapsedSec) : clock.text}</span>
            {limit !== null && (
              <span className="text-xs font-normal">
                {clock.over ? "over" : <>left<span className="max-md:hidden"> of {limit / 60} min</span></>}
              </span>
            )}
            <span role="status" className="sr-only">{limit !== null && clock.over ? "Time is up. You can keep writing." : ""}</span>
          </div>

          <div className="flex items-center gap-2">
            {scoreTest && (
              <ScoreTestButton onClick={() => setScoreTestOpen(true)} disabled={scoreTestTasks.length === 0} />
            )}
            {/* A reports question is the only question on this page: no swapping it or its task. */}
            {!fromReports && (
              <>
                <button type="button" onClick={handleGetAnother} className="inline-flex items-center whitespace-nowrap rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white">
                  New question
                </button>
                <button type="button" onClick={handleChangeTask} className="max-sm:hidden inline-flex items-center whitespace-nowrap rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white">
                  Change task
                </button>
              </>
            )}
            <WritingSettingsButton className={iconButton} examLookSetting />
            <FullscreenButton className={`${iconButton} max-sm:hidden`} />
            <ModeMenu current="quick" tone="slate" confirmLeave={confirmLeave} />
          </div>
        </div>
      </div>

      {/* ── Part instructions ── */}
      <div className="mx-3 mt-3 shrink-0 rounded-[3px] border border-neutral-300 bg-neutral-100 px-4 py-3 text-[15px] leading-snug text-neutral-900 sm:mx-5 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
        <p className="font-bold">Part {selectedTaskType}</p>
        <p className="mt-1">Write at least {minWords} words.{limit !== null && " When the clock reaches 0 you can keep writing."}</p>
      </div>

      {/* ── Main split panel ── */}
      <div
        ref={split.containerRef}
        className="mt-3 flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden"
        style={split.containerStyle}
      >
        {/* Question panel */}
        <div className="mock-question-scroll max-h-[42vh] w-full overflow-y-auto border-b border-slate-200 px-3 pb-5 pt-1 text-slate-900 sm:px-5 md:max-h-none md:w-[calc(var(--split)*100%)] md:border-b-0 md:pb-6 dark:border-neutral-800 dark:text-neutral-100">
            {selectedTaskType === 1 && task1 ? (
              <WritingTask1Preview paper zoomable task1={{ image: task1Chart, report: task1.report }} chartStatus={chartStatus} onRetryChart={retryChart} />
            ) : selectedTaskType === 2 && task2 ? (
              <WritingTask2Preview paper task2={task2.report} />
            ) : (
              <p className="text-sm text-slate-500 dark:text-neutral-400">No question available.</p>
            )}
            {((selectedTaskType === 1 && task1) || (selectedTaskType === 2 && task2)) &&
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
            {((selectedTaskType === 1 && task1) || (selectedTaskType === 2 && task2)) && (
              <PlanNotes
                paper
                task={selectedTaskType}
                lines={plan}
                onChange={(index, text) =>
                  setPlan((lines) => {
                    const next = [...lines] as PlanLines;
                    next[index] = text;
                    return next;
                  })
                }
                open={planOpen}
                onToggle={() => setPlanOpen((o) => !o)}
              />
            )}
        </div>

        {/* Drag handle */}
        <div
          {...split.handleProps}
          className="group relative z-10 hidden w-2 shrink-0 cursor-col-resize touch-none select-none items-center justify-center bg-neutral-300 transition-colors hover:bg-neutral-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 md:flex dark:bg-neutral-700 dark:hover:bg-neutral-600"
        >
          <span className="absolute flex size-7 items-center justify-center border border-neutral-500 bg-white text-neutral-900 dark:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100">
            <MoveHorizontal aria-hidden="true" className="size-3.5" />
          </span>
        </div>

        {/* Answer panel */}
        <div className="flex min-w-0 flex-1 flex-col px-3 pt-3 sm:px-5 md:pl-7 md:pr-10 md:pt-1">
          <label htmlFor="quick-answer" className="sr-only">
            Your answer for Part {selectedTaskType}
          </label>
          <textarea
            name="quick-answer"
            id="quick-answer"
            value={userText}
            onPaste={trace.onPaste}
            onChange={(e) => setUserText(e.target.value)}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            style={answerTextStyle(writing, writing.examLook)}
            className="exam-answer min-h-[300px] w-full flex-1 resize-none rounded-[3px] border border-neutral-400 bg-white px-4 py-3.5 text-slate-800 caret-[var(--ink-blue)] outline-none [scrollbar-gutter:stable] focus-visible:border-brand-blue-600 focus-visible:ring-1 focus-visible:ring-brand-blue-600 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200"
          />

          <div className="flex items-center justify-between gap-4 pt-2 text-sm text-slate-900 dark:text-neutral-100">
            <span className="text-slate-600 dark:text-neutral-400">
              {draft.savedAt === false ? <DraftSavedStatus pending={draft.pending} savedAt={draft.savedAt} /> : null}
            </span>
            <span>Words: {wordCount}</span>
          </div>
          <div className="hidden py-4 md:block" />
        </div>
      </div>

      {/* ── Parts and finish, along the bottom as on the real test ── */}
      <nav
        aria-label="Exam parts"
        className="sticky bottom-0 z-20 mt-3 flex h-13 shrink-0 border-t border-neutral-300 bg-white md:mt-0 dark:border-neutral-700 dark:bg-neutral-900"
      >
        <div
          aria-current="true"
          className="-mt-px flex min-w-0 flex-1 items-center gap-3 border-t-[3px] px-5 text-left text-[15px] border-brand-blue-600 font-bold text-slate-900 dark:border-neutral-100 dark:text-neutral-100"
        >
          Part {selectedTaskType}
        </div>
        <button
          type="button"
          onClick={requestFinish}
          disabled={finishing}
          aria-busy={finishing}
          aria-label="Finish and save PDF"
          title="Finish and save PDF"
          className="flex w-16 shrink-0 items-center justify-center border-l border-neutral-300 bg-neutral-100 text-neutral-900 transition-colors hover:bg-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
        >
          <CheckIcon aria-hidden="true" strokeWidth={3} className="size-5" />
        </button>
      </nav>

      <PdfSendingOverlay show={finishing && !showFeedbackModal} />

      <ShortAnswerConfirm
        open={showShortConfirm}
        task={selectedTaskType}
        words={wordCount}
        onKeepWriting={() => setShowShortConfirm(false)}
        onFinish={() => void handleFinish()}
      />

      {/* ── Feedback modal ── */}
      <ModalCard open={showFeedbackModal} onClose={() => { if (!checkingAccess) setShowFeedbackModal(false); }}>
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl overflow-hidden">
            <div className="h-1.5 bg-linear-to-r from-brand-violet-500 to-brand-violet-600" />
            <div className="p-7">
              <div className="flex items-center justify-center w-11 h-11 mx-auto rounded-full bg-brand-violet-50 dark:bg-brand-violet-950/40">
                <CheckIcon className="w-5 h-5 text-brand-violet-600 dark:text-brand-violet-400" />
              </div>
              <ModalTitle className="mt-4 text-base font-semibold text-center text-slate-900 dark:text-neutral-100">
                Essay saved!
              </ModalTitle>
              <ModalDescription className="mt-2 text-sm leading-6 text-center text-slate-500 dark:text-neutral-400">
                {pdfSentText()}{" "}
                AI feedback marks your writing for grammar, vocabulary, coherence and task achievement.
              </ModalDescription>
              <PdfAgainButton busy={savingAgain} onClick={savePdfAgain} />
              <ReportAllowance />
              <div className="flex flex-col gap-2.5 mt-6">
                <Button
                  onClick={handleAcceptFeedback}
                  disabled={checkingAccess}
                  className="w-full bg-brand-violet-600 hover:bg-brand-violet-700 text-white"
                >
                  <Bot className="w-4 h-4 mr-1.5" />
                  {checkingAccess ? "Checking…" : "Get AI feedback"}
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
                    <GraduationCap className="w-4 h-4 mr-1.5" />
                    Human Check
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => setShowFeedbackModal(false)}
                  disabled={checkingAccess}
                  className="w-full"
                >
                  No thanks
                </Button>
              </div>
            </div>
          </div>
        </ModalCard>

      <ScoreTestDialog open={scoreTestOpen} onClose={() => setScoreTestOpen(false)} tasks={scoreTestTasks} />

      <HumanCheckDialogs humanCheck={humanCheck} accent="violet" />
      <DraftRestoredNotice savedAt={draft.restoredAt} onStartOver={startOver} onDismiss={draft.dismiss} />
    </div>
  );
}

export default Quick;
