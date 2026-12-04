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
import { loadWrittenQuestions, recordFinishedEssays } from "@/lib/activity";
import { useSingleRun } from "@/hooks/useSingleRun";
import { PdfAgainButton, PdfSendingOverlay, pdfSentText } from "@/components/writing/PdfDelivery";
import { fullscreenForWriting } from "@/lib/telegramWebApp";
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
import { CheckIcon, ClockIcon, ArrowLeft, ArrowRight, MoveHorizontal, Bot, FlaskConical, Maximize, Minimize, Shuffle } from "lucide-react";
import { ExamHeader, useExamScreenProps } from "@/components/writing/exam/ExamHeader";
import { ExamTour } from "@/components/writing/exam/ExamTour";
import { ExamReview } from "@/components/writing/exam/ExamReview";
import { Highlightable } from "@/components/writing/exam/Highlightable";
import { shouldShowTour } from "@/lib/examTour";
import { countWords } from "@/lib/wordCount";
import { useFullscreen } from "@/hooks/useFullscreen";
import { PromptSource } from "@/components/writing/PromptSource";
import { ModalCard, ModalTitle, ModalDescription } from "@/components/ui/ModalCard";
import { ScoreTestDialog, type ScoreTestTask } from "@/components/writing/ScoreTestDialog";
import { useScoreTest } from "@/lib/scoreTest";
import { answerTextStyle, useWritingSettings } from "@/lib/writingSettings";
import { QuestionPicker, isNewQuestion } from "@/lib/questionPool";
import { NewQuestionLabel } from "@/components/writing/NewQuestionLabel";
import { useTask1ChartState } from "@/lib/task1Chart";
import { allowFeedbackStart } from "@/lib/feedbackIntent";
import { useWritingTrace } from "@/lib/writingTrace";
import { clockText, TARGET_MINUTES } from "@/lib/practiceClock";
import { PlanNotes } from "@/components/writing/PlanNotes";
import { emptyPlans, hasPlan, readPlans, type Plans } from "@/lib/planNotes";

interface Task1 {
  id: string;
  report: string;
  createdAt?: number;
  activatedAt?: number;
}
interface Task2 {
  id: string;
  report: string;
  createdAt?: number;
  activatedAt?: number;
}

function hasAccess(data: Record<string, unknown>): boolean {
  // Practice gives the full report only: an active paid plan, or bonus reports
  // (a promo code, a pack, an admin's gift), which are full reports too. The
  // score-only weekly free report is not enough. A learning-center student
  // holds their center's plan until its contract ends.
  if (effectivePlan(data) !== "free") return true;
  return typeof data.bonusAnalyses === "number" && data.bonusAnalyses > 0;
}

function Practice() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth", { replace: true });
  }, [user, authLoading, navigate]);

  const { busy: finishing, run: runFinish } = useSingleRun();
  // The PDF saves by itself once; this is for when that did not reach the
  // student (inside Telegram it travels over the network to the bot chat).
  const { busy: savingAgain, run: runSaveAgain } = useSingleRun();
  // Inside Telegram on Windows or Mac the mode takes the whole screen, as Mock does.
  useEffect(() => fullscreenForWriting(), []);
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
  const writing = useWritingSettings();
  const examScreen = useExamScreenProps();
  // First visit: a short guide over the writing screen; the clock waits for it.
  const [tourOpen, setTourOpen] = useState(() => shouldShowTour("practice"));
  const [reviewOpen, setReviewOpen] = useState(false);
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen();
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
  const task1BagRef = useRef(new QuestionPicker<Task1>());
  const task2BagRef = useRef(new QuestionPicker<Task2>());
  // Charts live in their own Firestore documents, so only the one on screen is
  // fetched — the picker holds prompts, not pictures.
  const { src: task1Chart, status: chartStatus, retry: retryChart } = useTask1ChartState(db, task1);

  useEffect(() => {
    if (!user) return;
    const fetchTasks = async () => {
      setLoading(true);
      try {
        // Saved in the browser between visits; see src/lib/promptCache.ts.
        // With the questions this student already wrote, which come last.
        const [{ task1: t1Docs, task2: t2Docs }, written] = await Promise.all([loadPrompts(db), loadWrittenQuestions(user.uid)]);
        task1BagRef.current.setWritten(written);
        task2BagRef.current.setWritten(written);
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
    if (loading || tourOpen) return;
    const id = window.setInterval(() => setSpent((p) => ({ ...p, [activeTask]: p[activeTask] + 1 })), 1000);
    return () => window.clearInterval(id);
  }, [loading, activeTask, tourOpen]);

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

  const pdfTasks = (): EssayPdfTask[] => [
    { taskNum: 1, question: task1?.report, imageSrc: task1Chart, answer: userText1 },
    { taskNum: 2, question: task2?.report, answer: userText2 },
  ];
  const savePdf = async (tasks: EssayPdfTask[]) =>
    (await loadEssayPdf()).downloadEssayPdf({ mode: "Practice Mode", fileName: "WriteReady_Practice.pdf", tasks });

  const handleDownloadPDF = () => {
    return runFinish(async () => {
      const tasks = pdfTasks();
      await savePdf(tasks);
      recordFinishedEssays(user?.uid, tasks.map((t) => ({ ...t, questionId: (t.taskNum === 1 ? task1 : task2)?.id })));
      setShowFeedbackModal(true);
    });
  };
  const savePdfAgain = () => runSaveAgain(() => savePdf(pdfTasks()));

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
      className="flex flex-col min-h-screen bg-white dark:bg-neutral-900 md:h-dvh md:min-h-0 md:overflow-hidden"
      {...examScreen}
    >
      {/* ── Top bar, as on the real test (IELTS mark, name, ☰ Options) ── */}
      <ExamHeader
        mode="practice"
        confirmLeave={confirmLeave}
        status={
          // Time on this task, against the exam's suggestion. Nothing happens when it is passed.
          <span
            title={`The exam suggests about ${TARGET_MINUTES[activeTask]} minutes for Part ${activeTask}. Nothing happens when you pass it.`}
            className={`inline-flex items-center gap-[0.4em] whitespace-nowrap font-bold transition-colors duration-500 ${
              overTarget ? "text-amber-700 dark:text-amber-300" : ""
            }`}
          >
            <ClockIcon aria-hidden="true" className="size-[1em]" strokeWidth={2.25} />
            <span className="tabular-nums">{clockText(spent[activeTask])}</span>
            <span className="font-normal">· aim for {TARGET_MINUTES[activeTask]} min</span>
          </span>
        }
        submitLabel="Go to submission page"
        onSubmit={() => setReviewOpen(true)}
        submitDisabled={finishing}
        actions={[
          { label: "New question", icon: Shuffle, onClick: handleGetAnother },
          ...(scoreTest ? [{ label: "Scores only (test)", icon: FlaskConical, onClick: () => setScoreTestOpen(true), disabled: scoreTestTasks.length === 0 }] : []),
          { label: isFullscreen ? "Exit full screen" : "Full screen", icon: isFullscreen ? Minimize : Maximize, onClick: toggleFullscreen },
        ]}
      />

      {/* ── Part instructions ── */}
      <div className="exam-zoom mx-3 mt-4 shrink-0 rounded-[4px] border border-[#d5d5d5] bg-[#f1f2ec] px-4 py-3 text-base leading-snug text-black sm:mx-4 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
        <p className="font-bold">Part {activeTask}{isNewQuestion(activeTask === 1 ? task1 : task2) && <NewQuestionLabel />}</p>
        <p className="mt-1">You should spend about {TARGET_MINUTES[activeTask]} minutes on this task. Write at least {minWords} words.</p>
      </div>

      {/* ── Main split panel ── */}
      <div
        ref={split.containerRef}
        className="mt-3 flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden"
        style={split.containerStyle}
      >
        {/* Question panel */}
        <div data-tour="question" className="mock-question-scroll max-h-[42vh] w-full overflow-y-auto border-b border-slate-200 px-3 pb-5 pt-1 text-slate-900 sm:px-5 md:max-h-none md:w-[calc(var(--split)*100%)] md:border-b-0 md:pb-6 dark:border-neutral-800 dark:text-neutral-100">
          <div className="exam-zoom">
            <Highlightable id={(activeTask === 1 ? task1?.report : task2?.report) ?? ""}>
            {activeTask === 1 && task1 ? (
              <WritingTask1Preview paper zoomable task1={{ image: task1Chart, report: task1.report }} chartStatus={chartStatus} onRetryChart={retryChart} />
            ) : activeTask === 2 && task2 ? (
              <WritingTask2Preview paper task2={task2.report} />
            ) : (
              <p className="text-sm text-slate-400 dark:text-neutral-400">
                No question available yet.
              </p>
            )}
            </Highlightable>
            {(activeTask === 1 ? task1 : task2) && <PromptSource />}
            {(activeTask === 1 ? task1 : task2) && (
              <PlanNotes
                paper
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

        {/* Drag handle */}
        <div
          {...split.handleProps}
          data-tour="divider"
          className="group relative z-10 hidden w-3 shrink-0 cursor-col-resize touch-none select-none items-center justify-center before:absolute before:inset-y-0 before:left-1/2 before:w-[2px] before:-translate-x-1/2 before:bg-[#535353] hover:before:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 md:flex dark:before:bg-neutral-400 dark:hover:before:bg-white"
        >
          <span className="absolute flex size-9 items-center justify-center border-2 border-[#535353] bg-[#f9f9f9] text-[#535353] dark:border-neutral-400 dark:bg-neutral-900 dark:text-neutral-200">
            <MoveHorizontal aria-hidden="true" className="size-4" strokeWidth={2.5} />
          </span>
        </div>

        {/* Answer panel */}
        <div className="flex min-w-0 flex-1 flex-col px-3 pt-3 sm:px-5 md:pl-7 md:pr-10 md:pt-1">
          <label htmlFor={`answer-task-${activeTask}`} className="sr-only">
            Your answer for Part {activeTask}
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
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            style={answerTextStyle(writing, true)}
            className="exam-answer min-h-[300px] w-full flex-1 resize-none rounded-[3px] border border-neutral-400 bg-white px-4 py-3.5 text-slate-800 caret-[var(--ink-blue)] outline-none [scrollbar-gutter:stable] focus-visible:border-brand-blue-600 focus-visible:ring-1 focus-visible:ring-brand-blue-600 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200"
          />

          <div className="flex items-center justify-between gap-4 pt-2 text-sm text-slate-900 dark:text-neutral-100">
            <span className="text-slate-600 dark:text-neutral-400">
              {draft.savedAt === false ? <DraftSavedStatus pending={draft.pending} savedAt={draft.savedAt} /> : null}
            </span>
            <span data-tour="words">Words: {wordCount}</span>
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
                  className="flex h-[55px] w-14 items-center justify-center bg-black text-white transition-colors hover:bg-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 focus-visible:ring-offset-2 disabled:bg-[#dddddd] disabled:text-white dark:bg-neutral-100 dark:text-black dark:hover:bg-white dark:disabled:bg-neutral-800 dark:disabled:text-neutral-600"
                >
                  <Icon aria-hidden="true" className="size-7" strokeWidth={3} />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Parts and finish, along the bottom as on the real test ── */}
      <nav
        aria-label="Exam parts"
        data-tour="parts"
        className="sticky bottom-0 z-20 mt-3 flex h-[54px] shrink-0 border-t border-neutral-300 bg-white md:mt-0 dark:border-neutral-700 dark:bg-neutral-900"
      >
        {([1, 2] as const).map((part) => (
          <button
            key={part}
            type="button"
            onClick={() => setActiveTask(part)}
            aria-current={activeTask === part ? "true" : undefined}
            className={`-mt-px flex min-w-0 flex-1 items-center gap-3 border-t-[3px] px-5 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 ${
              activeTask === part
                ? "border-brand-blue-600 font-bold text-slate-900 dark:border-neutral-100 dark:text-neutral-100"
                : "border-transparent text-slate-600 hover:bg-slate-50 dark:text-neutral-400 dark:hover:bg-neutral-800"
            }`}
          >
            Part {part}
            {activeTask !== part && (
              <span className="text-[13px] font-normal text-slate-500 dark:text-neutral-400">
                {(part === 1 ? userText1 : userText2).trim() ? 1 : 0} of 1
              </span>
            )}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setReviewOpen(true)}
          data-tour="finish"
          disabled={finishing}
          aria-busy={finishing}
          aria-label="Finish and save PDF"
          title="Finish and save PDF"
          className="flex w-[77px] shrink-0 items-center justify-center border-l border-neutral-300 bg-[#efefef] text-[#535353] transition-colors hover:bg-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
        >
          <CheckIcon aria-hidden="true" strokeWidth={3} className="size-5" />
        </button>
      </nav>

      <PdfSendingOverlay show={finishing && !showFeedbackModal} />

      {tourOpen && <ExamTour mode="practice" onDone={() => setTourOpen(false)} />}

      {reviewOpen && (
        <ExamReview
          parts={[{ part: 1, words: countWords(userText1) }, { part: 2, words: countWords(userText2) }]}
          note="Submitting saves both parts as a PDF and offers AI feedback. You can keep practising afterwards."
          submitLabel="Submit"
          submitting={finishing}
          onGoTo={(part) => {
            setActiveTask(part);
            setReviewOpen(false);
          }}
          onBack={() => setReviewOpen(false)}
          onSubmit={() => {
            setReviewOpen(false);
            handleDownloadPDF();
          }}
        />
      )}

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
                {pdfSentText()}{" "}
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
              <PdfAgainButton busy={savingAgain} onClick={savePdfAgain} />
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

      <DraftRestoredNotice savedAt={draft.restoredAt} onStartOver={startOver} onDismiss={draft.dismiss} />
    </div>
  );
}

export default Practice;
