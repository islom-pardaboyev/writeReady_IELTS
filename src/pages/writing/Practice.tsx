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
import { useNavigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { useSplitPane } from "@/hooks/useSplitPane";
import { useDraft } from "@/hooks/useDraft";
import { DraftSavedStatus } from "@/components/writing/DraftSavedStatus";
import { ReportAllowance } from "@/components/writing/ReportAllowance";
import { DraftRestoredNotice } from "@/components/ui/DraftRestoredNotice";
import { effectivePlan } from "@/lib/plans";
import { Button } from "@/components/ui/Button";
import WritingTask2Preview from "@/components/writingTask2Preview/WritingTask2Preview";
import { encodeReport } from "@/lib/reportEncoding";
import { CheckIcon, Bot, GraduationCap, FlaskConical } from "lucide-react";
import { ModeBrand } from "@/components/writing/ModeBrand";
import { ModeMenu } from "@/components/writing/ModeMenu";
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
import { allowFeedbackStart } from "@/lib/feedbackIntent";
import { useWritingTrace } from "@/lib/writingTrace";
import { clockText, TARGET_MINUTES, targetShare } from "@/lib/practiceClock";
import { PlanNotes } from "@/components/writing/PlanNotes";
import { emptyPlans, hasPlan, readPlans, type Plans } from "@/lib/planNotes";

interface Task1 {
  id: string;
  report: string;
  createdAt?: number;
}
interface Task2 {
  report: string;
  createdAt?: number;
}

function hasAccess(data: Record<string, unknown>): boolean {
  // AI feedback for exercises requires an active paid plan — no free weekly
  // report or bonus credits here (those still work in the other modes). A
  // learning-center student holds their center's plan until its contract ends.
  return effectivePlan(data) !== "free";
}

function Practice() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth", { replace: true });
  }, [user, authLoading, navigate]);

  const { busy: finishing, run: runFinish } = useSingleRun();
  const [activeTask, setActiveTask] = useState<1 | 2>(1);
  const [userText1, setUserText1] = useState("");
  const [userText2, setUserText2] = useState("");
  // How each answer was written, for the sample-answer review (src/lib/writingTrace.ts).
  const trace1 = useWritingTrace("practice", 1, userText1);
  const trace2 = useWritingTrace("practice", 2, userText2);
  const [task1List, setTask1List] = useState<Task1[]>([]);
  const [task2List, setTask2List] = useState<Task2[]>([]);
  const [task1, setTask1] = useState<Task1 | null>(null);
  const [task2, setTask2] = useState<Task2 | null>(null);
  const [loading, setLoading] = useState(true);
  // The student's own notes for each task, kept with the draft.
  const [plans, setPlans] = useState<Plans>(emptyPlans);
  const [planOpen, setPlanOpen] = useState(false);
  // Seconds with each task on screen, shown against the exam's suggested time.
  const [spent, setSpent] = useState<Record<1 | 2, number>>({ 1: 0, 2: 0 });
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const humanCheck = useHumanCheck("practice");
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
  }, [user]);

  // The clock runs from the moment the writing screen is shown, for the task on
  // screen. It is not saved with the draft: a tick a second is not worth a save.
  useEffect(() => {
    if (loading) return;
    const id = window.setInterval(() => setSpent((p) => ({ ...p, [activeTask]: p[activeTask] + 1 })), 1000);
    return () => window.clearInterval(id);
  }, [loading, activeTask]);

  // The essays as they stand, kept in this browser, so a page the browser
  // reloads (a laptop waking from sleep) opens with them (src/hooks/useDraft.ts).
  const draftValue = useMemo(
    () => ({ task1, task2, userText1, userText2, activeTask, plans }),
    [task1, task2, userText1, userText2, activeTask, plans],
  );
  const draft = useDraft({
    page: "practice",
    uid: user?.uid,
    db,
    value: draftValue,
    ready: Boolean(user) && !loading,
    isEmpty: (d) => !d.userText1?.trim() && !d.userText2?.trim(),
    restore: (d) => {
      if (typeof d.task1?.report === "string") setTask1(d.task1);
      if (typeof d.task2?.report === "string") setTask2(d.task2);
      setUserText1(typeof d.userText1 === "string" ? d.userText1 : "");
      setUserText2(typeof d.userText2 === "string" ? d.userText2 : "");
      setActiveTask(d.activeTask === 2 ? 2 : 1);
      const savedPlans = readPlans(d.plans);
      setPlans(savedPlans);
      // Notes that came back are shown, not left folded away.
      if (hasPlan(savedPlans)) setPlanOpen(true);
    },
  });

  const startOver = () => {
    draft.clear();
    setUserText1("");
    setUserText2("");
    setActiveTask(1);
    setPlans(emptyPlans());
    setSpent({ 1: 0, 2: 0 });
    if (task1List.length) setTask1(task1BagRef.current.next());
    if (task2List.length) setTask2(task2BagRef.current.next());
  };

  const activeText = activeTask === 1 ? userText1 : userText2;

  // Practice has two tasks, and one report marks one essay. If only one was
  // written, say so before the report is spent: an empty task cannot be
  // marked, and there is no timer here, so writing it is still an option.
  // Null when both are written, or when neither is.
  const emptyTask: 1 | 2 | null =
    userText1.trim() && !userText2.trim() ? 2 : !userText1.trim() && userText2.trim() ? 1 : null;
  const writtenTask: 1 | 2 = emptyTask === 1 ? 2 : 1;
  const wordCount =
    activeText.trim() === "" ? 0 : activeText.trim().split(/\s+/).length;
  const minWords = activeTask === 1 ? 150 : 250;

  const meetsMinWords =
    (activeTask === 1 &&
      userText1.trim().split(/\s+/).filter(Boolean).length >= 150) ||
    (activeTask === 2 &&
      userText2.trim().split(/\s+/).filter(Boolean).length >= 250);

  const taskProgress1 = Math.min(
    100,
    Math.round(
      (userText1.trim().split(/\s+/).filter(Boolean).length / 150) * 100,
    ),
  );
  const taskProgress2 = Math.min(
    100,
    Math.round(
      (userText2.trim().split(/\s+/).filter(Boolean).length / 250) * 100,
    ),
  );
  const currentProgress = activeTask === 1 ? taskProgress1 : taskProgress2;
  const overTarget = spent[activeTask] >= TARGET_MINUTES[activeTask] * 60;

  const handleGetAnother = () => {
    // A new question replaces the answer written for the old one.
    if (activeText.trim() && !window.confirm("Get a new question? Your answer to this one will be deleted.")) return;
    if ((activeTask === 1 ? task1List : task2List).length === 0) return;
    if (activeTask === 1) {
      setUserText1("");
      setTask1(task1BagRef.current.next());
    } else {
      setUserText2("");
      setTask2(task2BagRef.current.next());
    }
    // The plan and the clock belonged to the old question.
    setPlans((p) => ({ ...p, [activeTask]: ["", "", ""] }));
    setSpent((p) => ({ ...p, [activeTask]: 0 }));
  };

  const handleDownloadPDF = () => {
    return runFinish(async () => {
      const tasks: EssayPdfTask[] = [
        { taskNum: 1, question: task1?.report, imageSrc: task1Chart, answer: userText1 },
        { taskNum: 2, question: task2?.report, answer: userText2 },
      ];
      await (await loadEssayPdf()).downloadEssayPdf({ mode: "Practice Mode", fileName: "WriteReady_Practice.pdf", tasks });
      recordFinishedEssays(user?.uid, tasks);
      setShowFeedbackModal(true);
    });
  };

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
      // The essay goes with the report from here, and is saved there.
      draft.clear();
      const encoded = encodeReport({ task1, task2, userText1, userText2, mode: "practice" });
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
    setShowFeedbackModal(false);
    humanCheck.requestHumanCheck({
      task1: task1 && userText1.trim() ? { questionText: task1.report, essayText: userText1, imagePromptId: task1.id } : undefined,
      task2: task2 && userText2.trim() ? { questionText: task2.report, essayText: userText2 } : undefined,
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-neutral-950">
        <div className="flex flex-col items-center gap-4">
          <LogoLoader label="Preparing your practice session" />
          <p className="text-sm text-slate-500 dark:text-neutral-400 tracking-wide">
            Preparing your practice session…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col min-h-screen bg-slate-50 dark:bg-neutral-950 font-sans md:h-dvh md:min-h-0 md:overflow-hidden"
    >
      {/* ── Top bar ── */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white text-slate-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 sm:gap-4">
          <ModeBrand label="Practice Mode" confirmLeave={confirmLeave} />

          {/* Centre: time on this task, against the exam's suggestion */}
          <div
            className="flex items-center gap-2.5 text-slate-500 dark:text-neutral-400"
            title={`The exam suggests about ${TARGET_MINUTES[activeTask]} minutes for Task ${activeTask}. Nothing happens when you pass it.`}
          >
            <span className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
              {clockText(spent[activeTask])}
            </span>
            <span aria-hidden="true" className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 sm:block dark:bg-neutral-800">
              <span
                className={`block h-full rounded-full transition-[width] duration-500 ${overTarget ? "bg-amber-500" : "bg-brand-blue-600"}`}
                style={{ width: `${targetShare(spent[activeTask], activeTask) * 100}%` }}
              />
            </span>
            <span className="hidden text-xs md:inline">aim for {TARGET_MINUTES[activeTask]} min</span>
          </div>

          <div id="right-actions" className="flex items-center gap-2">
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
            <ModeMenu current="practice" tone="slate" confirmLeave={confirmLeave} />
            <button
              onClick={handleDownloadPDF}
              disabled={finishing}
              aria-busy={finishing}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-4 py-1.5 text-xs font-semibold text-white bg-brand-blue-600 hover:bg-brand-blue-500 rounded-md transition-colors disabled:opacity-60"
            >
              <BusyLabel busy={finishing} busyText="Saving PDF…">Finish</BusyLabel>
            </button>
          </div>
        </div>

      </div>

      {/* ── Task tabs ── */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-5 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-1">
          {([1, 2] as const).map((t) => {
            const done =
              t === 1 ? taskProgress1 >= 100 : taskProgress2 >= 100;
            return (
              <button
                key={t}
                onClick={() => setActiveTask(t)}
                className={`relative flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-[color,background-color,box-shadow] ${
                  activeTask === t
                    ? "bg-brand-blue-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800"
                }`}
              >
                Task {t}
                {done && (
                  <span
                    className={`flex items-center justify-center w-4 h-4 rounded-full text-[10px] ${activeTask === t ? "bg-white/20 text-white" : "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300"}`}
                  >
                    <CheckIcon aria-hidden="true" className="w-2.5 h-2.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-slate-600 dark:text-neutral-300">
          Write at least <strong>{minWords} words</strong>. The time target is only a guide.
        </p>
      </div>

      {/* ── Split panel ── */}
      <div
        ref={split.containerRef}
        className="flex flex-col flex-1 overflow-hidden md:flex-row"
        style={split.containerStyle}
      >
        <div className="w-full overflow-y-auto bg-white dark:bg-neutral-900 border-b border-slate-200 dark:border-neutral-800 md:w-[calc(var(--split)*100%)] md:border-b-0 md:border-r max-h-[42vh] md:max-h-none">
          <div className="p-6 w-full">
            {activeTask === 1 && task1 ? (
              <WritingTask1Preview zoomable task1={{ image: task1Chart, report: task1.report }} chartStatus={chartStatus} onRetryChart={retryChart} />
            ) : activeTask === 2 && task2 ? (
              <WritingTask2Preview task2={task2.report} />
            ) : (
              <p className="text-sm text-slate-400 dark:text-neutral-400">
                No question available yet.
              </p>
            )}
            {(activeTask === 1 ? task1 : task2) && <PromptSource />}
            {(activeTask === 1 ? task1 : task2) && (
              <PlanNotes
                task={activeTask}
                lines={plans[activeTask]}
                onChange={(index, text) =>
                  setPlans((p) => {
                    const next = [...p[activeTask]] as Plans[1];
                    next[index] = text;
                    return { ...p, [activeTask]: next };
                  })
                }
                open={planOpen}
                onToggle={() => setPlanOpen((o) => !o)}
              />
            )}
          </div>
        </div>

        <div
          {...split.handleProps}
          className="relative hidden w-1.5 shrink-0 cursor-col-resize select-none touch-none bg-slate-100 dark:bg-neutral-800 hover:bg-brand-blue-200 dark:hover:bg-brand-blue-900 active:bg-brand-blue-300 dark:active:bg-brand-blue-800 transition-colors md:flex items-center justify-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500"
        >
          <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="w-1 h-1 rounded-full bg-brand-blue-400" />
            <span className="w-1 h-1 rounded-full bg-brand-blue-400" />
            <span className="w-1 h-1 rounded-full bg-brand-blue-400" />
          </div>
        </div>

        <div className="flex flex-col flex-1 bg-slate-50 dark:bg-neutral-950">
          <label htmlFor={`answer-task-${activeTask}`} className="sr-only">
            Your answer for Task {activeTask}
          </label>
          <textarea
            id={`answer-task-${activeTask}`}
            name="essay"
            value={activeTask === 1 ? userText1 : userText2}
            onPaste={activeTask === 1 ? trace1.onPaste : trace2.onPaste}
            onChange={(e) => {
              if (activeTask === 1) {
                setUserText1(e.target.value);
              } else {
                setUserText2(e.target.value);
              }
            }}
            placeholder="Start writing your response here…"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            style={answerTextStyle(writing)}
            className="flex-1 w-full py-6 pl-6 pr-[max(1.5rem,calc(100%_-_47.5rem))] text-slate-800 dark:text-neutral-200 caret-[var(--ink-blue)] bg-white dark:bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 focus-visible:ring-inset resize-none placeholder:text-slate-300 dark:placeholder:text-neutral-600 focus:bg-white dark:focus:bg-neutral-900 transition-colors duration-200 min-h-[300px] [scrollbar-gutter:stable]"
          />

          <div className="flex items-center justify-between gap-4 px-5 py-3 border-t border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
            <div className="flex items-center gap-3">
              <div className="w-24 h-1.5 bg-slate-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width,background-color] duration-300 ${meetsMinWords ? "bg-emerald-500" : "bg-brand-blue-400"}`}
                  style={{ width: `${currentProgress}%` }}
                />
              </div>
              <span
                className={`text-xs font-medium ${meetsMinWords ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400 dark:text-neutral-400"}`}
              >
                {wordCount} / {minWords} words
                {meetsMinWords && <span className="ml-1.5">✓</span>}
              </span>
              <DraftSavedStatus pending={draft.pending} savedAt={draft.savedAt} />
            </div>

            {/* Phones only: from sm up the same two actions sit in the top bar. */}
            <div className="flex items-center gap-2 sm:hidden">
              <button
                onClick={handleGetAnother}
                className="text-xs text-slate-400 dark:text-neutral-400 hover:text-slate-700 dark:hover:text-neutral-200 transition-colors"
              >
                New question
              </button>
              <span className="text-slate-200 dark:text-neutral-700">|</span>
              <button
                onClick={handleDownloadPDF}
                disabled={finishing}
                aria-busy={finishing}
                className="text-xs font-medium text-brand-blue-600 dark:text-brand-blue-400 hover:text-brand-blue-800 dark:hover:text-brand-blue-300 transition-colors disabled:opacity-60"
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
            <div className="h-1.5 bg-linear-to-r from-brand-blue-500 to-brand-500" />
            <div className="p-7">
              <div className="flex items-center justify-center w-11 h-11 mx-auto rounded-full bg-brand-blue-50 dark:bg-brand-blue-950/40">
                <CheckIcon aria-hidden="true" className="w-5 h-5 text-brand-blue-600 dark:text-brand-blue-400" />
              </div>
              <ModalTitle className="mt-4 text-base font-semibold text-center text-slate-900 dark:text-neutral-100">
                Session saved
              </ModalTitle>
              <ModalDescription className="mt-2 text-sm leading-6 text-center text-slate-500 dark:text-neutral-400">
                {emptyTask ? (
                  <>
                    You left <strong className="text-slate-700 dark:text-neutral-200">Task {emptyTask}</strong> empty,
                    so the report can only mark Task {writtenTask}. It costs one report either way, and there is no
                    timer here.
                  </>
                ) : (
                  <>
                    AI feedback marks your writing for grammar, vocabulary, coherence and task
                    achievement.
                  </>
                )}
              </ModalDescription>
              <ReportAllowance />
              <div className="flex flex-col gap-2.5 mt-6">
                {emptyTask && (
                  <Button
                    onClick={() => { setShowFeedbackModal(false); setActiveTask(emptyTask); }}
                    disabled={checkingAccess}
                    className="w-full bg-brand-blue-600 hover:bg-brand-blue-700 text-white"
                  >
                    Write Task {emptyTask} first
                  </Button>
                )}
                <Button
                  onClick={handleAcceptFeedback}
                  disabled={checkingAccess}
                  variant={emptyTask ? "outline" : undefined}
                  className={emptyTask ? "w-full" : "w-full bg-brand-blue-600 hover:bg-brand-blue-700 text-white"}
                >
                  <Bot aria-hidden="true" className="w-4 h-4 mr-1.5" />
                  {checkingAccess
                    ? "Checking…"
                    : emptyTask
                      ? `Get feedback for Task ${writtenTask} only`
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
                  No thanks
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

export default Practice;
