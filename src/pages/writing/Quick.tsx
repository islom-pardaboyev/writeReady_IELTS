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
import { BusyLabel } from "@/components/ui/BusyLabel";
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
import { BarChart3, CheckIcon, ChevronRightIcon, ClockIcon, PenLine, ZapIcon, Bot, GraduationCap, FlaskConical } from "lucide-react";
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
 * A question to open with, from a sample-answer page's "Write your own
 * answer" button: /writing/quick?task=2&q=<question id>.
 */
function readPreload(params: URLSearchParams): { task: 1 | 2; id: string } | null {
  const task = params.get("task") === "1" ? 1 : params.get("task") === "2" ? 2 : null;
  const id = params.get("q") ?? "";
  return task && /^[\w-]{1,128}$/.test(id) ? { task, id } : null;
}

function Quick() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  // Read once: the question asked for when the page opened.
  const preload = useRef(readPreload(searchParams)).current;

  // Not signed in: sign in (or, coming from a sample answer, sign up) and come
  // straight back here, to the same question.
  useEffect(() => {
    if (!authLoading && !user) {
      const next = encodeURIComponent(location.pathname + location.search);
      navigate(`/auth?${preload ? "mode=signup&" : ""}next=${next}`, { replace: true });
    }
  }, [user, authLoading, navigate, location.pathname, location.search, preload]);

  const { busy: finishing, run: runFinish } = useSingleRun();

  // Task selection (null = not chosen yet)
  const [selectedTaskType, setSelectedTaskType] = useState<1 | 2 | null>(null);
  const [userText, setUserText] = useState("");
  // How the answer was written, for the sample-answer review (src/lib/writingTrace.ts).
  const trace = useWritingTrace("quick", 0, userText);
  const [task1, setTask1] = useState<Task1 | null>(null);
  const [task2, setTask2] = useState<Task2 | null>(null);
  const [loading, setLoading] = useState(true);
  // Picked on the task cards: write against the exam's time for that task, or without a clock.
  const [timed, setTimed] = useState<Record<1 | 2, boolean>>({ 1: false, 2: false });
  // The countdown for the task being written, in seconds; null means no clock.
  const [limit, setLimit] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  // The student's own notes for the question on screen, kept with the draft.
  const [plan, setPlan] = useState<PlanLines>(["", "", ""]);
  const [planOpen, setPlanOpen] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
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
  const meetsMinWords = wordCount >= minWords;
  const progress = Math.min(100, Math.round((wordCount / minWords) * 100));

  // Load both task lists on mount
  useEffect(() => {
    if (!user) return;
    const fetchTasks = async () => {
      setLoading(true);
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
          let wanted = list.find((p) => p.id === preload.id) ?? null;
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
  }, [user, preload]);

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
    page: "quick",
    uid: user?.uid,
    db,
    value: draftValue,
    ready: Boolean(user) && !loading,
    isEmpty: (d) => !d.userText?.trim(),
    restore: (d) => {
      // Opened for one question from a sample-answer page: an essay saved for
      // another question is not put back over it.
      if (preload) {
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
    if (userText.trim()) {
      if (!window.confirm("Change task? Your answer to this question will be deleted.")) return;
      setUserText("");
    }
    setSelectedTaskType(null);
  };

  const handleFinish = () => {
    if (selectedTaskType === null) return;
    return runFinish(async () => {
      const tasks: EssayPdfTask[] = [
        {
          taskNum: selectedTaskType,
          question: selectedTaskType === 1 ? task1?.report : task2?.report,
          imageSrc: selectedTaskType === 1 ? task1Chart : null,
          answer: userText,
        },
      ];
      await (await loadEssayPdf()).downloadEssayPdf({ mode: "Quick Write", fileName: `WriteReady_Quick_Task${selectedTaskType}.pdf`, tasks });
      recordFinishedEssays(user?.uid, tasks);
      setShowFeedbackModal(true);
    });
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

  /* ── Task picker screen ── */
  if (selectedTaskType === null) {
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
              One task, one question. Pick a task and whether you want the clock.
            </p>
          </div>

          {/* Task cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
            {([1, 2] as const).map((task) => {
              const Icon = task === 1 ? BarChart3 : PenLine;
              return (
                <div
                  key={task}
                  className="flex flex-col rounded-2xl border-2 border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 text-left transition-colors hover:border-brand-violet-300 dark:hover:border-brand-violet-700 focus-within:border-brand-violet-400"
                >
                  <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-brand-violet-50 text-brand-violet-600 dark:bg-brand-violet-950/40 dark:text-brand-violet-300">
                    <Icon aria-hidden="true" className="size-5" />
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-neutral-100 mb-1">Task {task}</h2>
                  <p className="text-sm text-slate-500 dark:text-neutral-400 leading-relaxed">
                    {task === 1
                      ? "Describe a graph, chart, diagram or map."
                      : "Respond to an argument or opinion question."}{" "}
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
          <div className="flex justify-center gap-4 text-sm text-slate-500 dark:text-neutral-400">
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

  /* ── Writing screen ── */
  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-neutral-950 font-sans md:h-dvh md:min-h-0 md:overflow-hidden">

      {/* ── Top bar ── */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white text-slate-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 sm:gap-4">
          {/* Left */}
          <ModeBrand
            label="Quick Write"
            sub={`Task ${selectedTaskType}`}
            confirmLeave={confirmLeave}
          />

          {/* Centre: a countdown when the student asked for one, else time spent */}
          {limit === null ? (
            <div className="flex items-center gap-2 text-slate-600 dark:text-neutral-300">
              <ClockIcon aria-hidden="true" className="hidden w-3.5 h-3.5 sm:block" />
              <span className="text-sm font-mono font-semibold tabular-nums">{clockText(elapsedSec)}</span>
            </div>
          ) : (
            <div
              className={`flex items-center gap-2 whitespace-nowrap rounded-md px-2.5 py-1 transition-colors duration-500 ${
                clock.over
                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                  : "bg-brand-violet-50 text-brand-violet-700 dark:bg-brand-violet-950/40 dark:text-brand-violet-300"
              }`}
            >
              <ClockIcon aria-hidden="true" className="hidden w-3.5 h-3.5 sm:block" />
              <span className="text-sm font-mono font-semibold tabular-nums">{clock.text}</span>
              <span className="text-xs">
                {clock.over ? "over" : <>left<span className="max-md:hidden"> of {limit / 60} min</span></>}
              </span>
              <span role="status" className="sr-only">{clock.over ? "Time is up. You can keep writing." : ""}</span>
            </div>
          )}

          {/* Right: actions */}
          <div className="flex items-center gap-2">
            {scoreTest && (
              <ScoreTestButton onClick={() => setScoreTestOpen(true)} disabled={scoreTestTasks.length === 0} />
            )}
            <WritingSettingsButton className="inline-flex items-center justify-center p-1.5 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-neutral-700 hover:border-slate-300 dark:hover:border-neutral-600 rounded-md transition-colors" />
            <FullscreenButton className="inline-flex items-center justify-center p-1.5 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-neutral-700 hover:border-slate-300 dark:hover:border-neutral-600 rounded-md transition-colors" />
            <button
              onClick={handleGetAnother}
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 text-xs text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-neutral-700 hover:border-slate-300 dark:hover:border-neutral-600 rounded-md transition-colors"
            >
              New question
            </button>
            <button
              onClick={handleChangeTask}
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 text-xs text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-neutral-700 hover:border-slate-300 dark:hover:border-neutral-600 rounded-md transition-colors"
            >
              Change task
            </button>
            <ModeMenu current="quick" tone="slate" confirmLeave={confirmLeave} />
            <button
              onClick={handleFinish}
              disabled={finishing}
              aria-busy={finishing}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-4 py-1.5 text-xs font-semibold text-white bg-brand-violet-600 hover:bg-brand-violet-500 rounded-md transition-colors disabled:opacity-60"
            >
              <BusyLabel busy={finishing} busyText="Saving PDF…">
                Finish
              </BusyLabel>
            </button>
          </div>
        </div>

      </div>

      {/* ── Task line ── */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-5 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
        <p className="text-xs text-slate-600 dark:text-neutral-300">
          <strong className="text-slate-900 dark:text-neutral-100">Task {selectedTaskType}</strong> · at least {minWords} words.
          {limit !== null && " When the clock reaches 0 you can keep writing."}
        </p>
      </div>

      {/* ── Split panel ── */}
      <div
        ref={split.containerRef}
        className="flex flex-col flex-1 overflow-hidden md:flex-row"
        style={split.containerStyle}
      >
        {/* Question panel */}
        <div className="w-full overflow-y-auto bg-white dark:bg-neutral-900 border-b border-slate-200 dark:border-neutral-800 md:w-[calc(var(--split)*100%)] md:border-b-0 md:border-r max-h-[42vh] md:max-h-none">
          <div className="p-6 w-full">
            {selectedTaskType === 1 && task1 ? (
              <WritingTask1Preview zoomable task1={{ image: task1Chart, report: task1.report }} chartStatus={chartStatus} onRetryChart={retryChart} />
            ) : selectedTaskType === 2 && task2 ? (
              <WritingTask2Preview task2={task2.report} />
            ) : (
              <p className="text-sm text-slate-500 dark:text-neutral-400">No question available.</p>
            )}
            {((selectedTaskType === 1 && task1) || (selectedTaskType === 2 && task2)) && <PromptSource />}
            {((selectedTaskType === 1 && task1) || (selectedTaskType === 2 && task2)) && (
              <PlanNotes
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
        </div>

        {/* Drag handle */}
        <div
          {...split.handleProps}
          className="relative hidden w-1.5 shrink-0 cursor-col-resize select-none touch-none bg-slate-100 dark:bg-neutral-800 hover:bg-brand-violet-200 dark:hover:bg-brand-violet-900 active:bg-brand-violet-300 dark:active:bg-brand-violet-800 transition-colors md:flex items-center justify-center group"
        >
          <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="w-1 h-1 rounded-full bg-brand-violet-400" />
            <span className="w-1 h-1 rounded-full bg-brand-violet-400" />
            <span className="w-1 h-1 rounded-full bg-brand-violet-400" />
          </div>
        </div>

        {/* Answer panel */}
        <div className="flex flex-col flex-1 bg-slate-50 dark:bg-neutral-950">
          <label htmlFor="quick-answer" className="sr-only">
            Your answer for Task {selectedTaskType}
          </label>
          <textarea name="quick-answer"
            id="quick-answer"
            value={userText}
            onPaste={trace.onPaste}
            onChange={(e) => setUserText(e.target.value)}
            placeholder="Start writing your response here…"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            style={answerTextStyle(writing)}
            className="flex-1 w-full py-6 pl-6 pr-[max(1.5rem,calc(100%_-_47.5rem))] text-slate-900 dark:text-neutral-100 caret-[var(--ink-blue)] bg-white dark:bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-violet-500 focus-visible:ring-inset resize-none placeholder:text-slate-500/40 dark:placeholder:text-neutral-500 focus:bg-white dark:focus:bg-neutral-900 transition-colors min-h-[300px] [scrollbar-gutter:stable]"
          />

          {/* Status bar */}
          <div className="flex items-center justify-between gap-4 px-5 py-3 border-t border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
            <div className="flex items-center gap-3">
              <div className="w-24 h-1.5 bg-slate-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width,background-color] duration-300 ${meetsMinWords ? "bg-emerald-500" : "bg-brand-violet-500"}`}
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className={`text-xs font-medium ${meetsMinWords ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500 dark:text-neutral-400"}`}>
                {wordCount} / {minWords} words
                {meetsMinWords && <span className="ml-1.5">✓</span>}
              </span>
              <DraftSavedStatus pending={draft.pending} savedAt={draft.savedAt} />
            </div>
            {/* Phones only: from sm up the same two actions sit in the top bar. */}
            <div className="flex items-center gap-2 sm:hidden">
              <button
                onClick={handleGetAnother}
                className="text-xs text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 transition-colors"
              >
                New question
              </button>
              <span className="text-slate-200 dark:text-neutral-700">|</span>
              <button
                onClick={handleFinish}
                disabled={finishing}
                aria-busy={finishing}
                className="text-xs font-medium text-brand-violet-600 dark:text-brand-violet-400 hover:text-brand-violet-800 dark:hover:text-brand-violet-300 transition-colors disabled:opacity-60"
              >
                <BusyLabel busy={finishing} busyText="Saving PDF…">Finish</BusyLabel>
              </button>
            </div>
          </div>
        </div>
      </div>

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
                AI feedback marks your writing for grammar, vocabulary, coherence and task achievement.
              </ModalDescription>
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
