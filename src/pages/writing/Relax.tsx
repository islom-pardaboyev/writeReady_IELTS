import {
  useState,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useStopwatch } from "@/hooks/useStopwatch";
import type { EssayPdfTask } from "@/lib/essayPdf";
import { loadEssayPdf } from "@/lib/pdfLoad";
import { recordFinishedEssays } from "@/lib/activity";
import { useSingleRun } from "@/hooks/useSingleRun";
import { BusyLabel } from "@/components/ui/BusyLabel";
import { useNavigate, useSearchParams } from "react-router";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/firebase/firebase";
import { Button } from "@/components/ui/Button";
import WritingTask2Preview from "@/components/writingTask2Preview/WritingTask2Preview";
import WritingTask1Preview from "@/components/writingTask1Preview/WritingTask1Preview";
import { encodeReport } from "@/lib/reportEncoding";
import {
  CheckIcon,
  ClockIcon,
  UploadIcon,
  Bot,
  GraduationCap,
  FlaskConical,
} from "lucide-react";
import { ModeBrand } from "@/components/writing/ModeBrand";
import { ModeMenu } from "@/components/writing/ModeMenu";
import { MIN_WORDS } from "@/lib/wordCount";
import { useHumanCheck } from "@/hooks/useHumanCheck";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { useSplitPane } from "@/hooks/useSplitPane";
import { useAuth } from "@/hooks/useAuth";
import { useDraft } from "@/hooks/useDraft";
import { DraftSavedStatus } from "@/components/writing/DraftSavedStatus";
import { ReportAllowance } from "@/components/writing/ReportAllowance";
import { DraftRestoredNotice } from "@/components/ui/DraftRestoredNotice";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { ModalCard, ModalTitle, ModalDescription } from "@/components/ui/ModalCard";
import { HumanCheckDialogs } from "@/components/writing/HumanCheckDialogs";
import { FullscreenButton } from "@/components/ui/FullscreenButton";
import { WritingSettingsButton } from "@/components/appearance/WritingSettingsButton";
import { ScoreTestButton, ScoreTestDialog, type ScoreTestTask } from "@/components/writing/ScoreTestDialog";
import { useScoreTest } from "@/lib/scoreTest";
import { answerTextStyle, useWritingSettings } from "@/lib/writingSettings";
import { isPdfSrc as isPdf } from "@/lib/loadImageForPdf";
import { compressChartFile, LINK_CHART_MAX_BYTES } from "@/lib/task1Chart";
import { hasAccess } from "@/lib/reportAccess";
import { allowFeedbackStart } from "@/lib/feedbackIntent";
import { questionDataPath, type QuestionPageData } from "@/lib/questionData";
import { useWritingTrace } from "@/lib/writingTrace";
import { PlanNotes } from "@/components/writing/PlanNotes";
import { readPlans, type PlanLines } from "@/lib/planNotes";

/**
 * A question to open with, from a sample-answer page whose question a student
 * wrote in Relax: /writing/relax?from=task2/<slug>. Its text and chart come
 * from that page's public data, not the database.
 */
function readFrom(params: URLSearchParams): { task: 1 | 2; slug: string } | null {
  const m = /^task([12])\/([a-z0-9-]{1,80})$/.exec(params.get("from") ?? "");
  return m ? { task: m[1] === "1" ? 1 : 2, slug: m[2] } : null;
}

function Relax() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Read once: the question asked for when the page opened.
  const from = useRef(readFrom(searchParams)).current;
  const [preloading, setPreloading] = useState(from !== null);
  /** The question text filled in from a sample page, so a draft for another question is not put back over it. */
  const preloaded = useRef<string | null>(null);
  const { busy: finishing, run: runFinish } = useSingleRun();
  const [step, setStep] = useState<"select" | "configure" | "write">("select");
  const [activeTask, setActiveTask] = useState<1 | 2 | null>(null);
  const [prompt, setPrompt] = useState("");
  const [task2Prompt, setTask2Prompt] = useState("");
  const [userText, setUserText] = useState("");
  // The student's own notes for the question on screen, kept with the draft.
  const [plan, setPlan] = useState<PlanLines>(["", "", ""]);
  const [planOpen, setPlanOpen] = useState(false);
  // How the answer was written, for the sample-answer review (src/lib/writingTrace.ts).
  const trace = useWritingTrace("relax", 0, userText);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const humanCheck = useHumanCheck("relax");
  const humanCheckEnabled = useFeatureFlag("humanCheck");
  const writing = useWritingSettings();
  // Admin -> Settings -> Score test: a scores-only check for the chosen account.
  const scoreTest = useScoreTest();
  const [scoreTestOpen, setScoreTestOpen] = useState(false);
  const scoreTestTasks: ScoreTestTask[] = !userText.trim()
    ? []
    : activeTask === 1 && prompt.trim()
      ? [{ taskType: "Task 1", question: prompt, essay: userText, chart: { image: imageUrl ?? undefined } }]
      : activeTask === 2 && task2Prompt.trim()
        ? [{ taskType: "Task 2", question: task2Prompt, essay: userText }]
        : [];

  const split = useSplitPane();
  const confirmLeave = useUnsavedWork(
    userText.trim().length > 0 && !checkingAccess,
  );
  const [timerRunning, setTimerRunning] = useState(false);
  const elapsed = useStopwatch(timerRunning);

  const wordCount =
    userText.trim() === "" ? 0 : userText.trim().split(/\s+/).length;
  const minWords = activeTask === 1 ? 150 : 250;
  const meetsMinWords = wordCount >= minWords;
  const currentProgress = Math.min(
    100,
    Math.round((wordCount / minWords) * 100),
  );

  // Start the timer as soon as the writing screen is shown, not on first keystroke
  useEffect(() => {
    if (step === "write") setTimerRunning(true);
  }, [step]);

  // The prompt and essay as they stand, kept in this browser, so a page the
  // browser reloads (a laptop waking from sleep) opens with them
  // (src/hooks/useDraft.ts). The chart is small (compressChartFile), and is
  // the part let go if the browser's storage is full.
  const { user, loading: authLoading } = useAuth();
  const draftValue = useMemo(
    () => ({ step, activeTask, prompt, task2Prompt, userText, imageUrl, plan }),
    [step, activeTask, prompt, task2Prompt, userText, imageUrl, plan],
  );
  const draft = useDraft({
    page: "relax",
    uid: user?.uid,
    db,
    value: draftValue,
    ready: !authLoading && !preloading,
    isEmpty: (d) => !d.userText?.trim() && !d.prompt?.trim() && !d.task2Prompt?.trim(),
    shrink: (d) => ({ ...d, imageUrl: null }),
    restore: (d) => {
      const task = d.activeTask === 1 || d.activeTask === 2 ? d.activeTask : null;
      if (!task) return;
      if (preloaded.current !== null && (task === 1 ? d.prompt : d.task2Prompt) !== preloaded.current) {
        throw new Error("a different question was asked for");
      }
      setActiveTask(task);
      setStep(d.step === "write" ? "write" : "configure");
      setPrompt(typeof d.prompt === "string" ? d.prompt : "");
      setTask2Prompt(typeof d.task2Prompt === "string" ? d.task2Prompt : "");
      setUserText(typeof d.userText === "string" ? d.userText : "");
      setImageUrl(typeof d.imageUrl === "string" && d.imageUrl.startsWith("data:image/") ? d.imageUrl : null);
      const savedPlan = readPlans({ 1: d.plan })[1];
      setPlan(savedPlan);
      // Notes that came back are shown, not left folded away.
      if (savedPlan.some((line) => line.trim())) setPlanOpen(true);
    },
  });

  // Opened from a sample page: fill in its question, and for Task 1 its chart,
  // shrunk like an upload so the report link stays a sane length.
  useEffect(() => {
    if (!from) return;
    let live = true;
    (async () => {
      try {
        const res = await fetch(questionDataPath(from.task === 1 ? "task1" : "task2", from.slug));
        if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) throw new Error(`no question data (${res.status})`);
        const data = (await res.json()) as QuestionPageData;
        let chart: string | null = null;
        if (from.task === 1 && data.image) {
          const blob = await (await fetch(data.image.src)).blob();
          chart = (await compressChartFile(blob, LINK_CHART_MAX_BYTES)).full;
        }
        if (!live) return;
        setActiveTask(from.task);
        if (from.task === 1) setPrompt(data.questionText);
        else setTask2Prompt(data.questionText);
        setImageUrl(chart);
        setUserText("");
        preloaded.current = data.questionText;
        setStep("configure");
      } catch (err) {
        console.warn("Could not open that question in Relax:", err);
      } finally {
        if (live) setPreloading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [from]);

  const handleSelectTask = (task: 1 | 2) => {
    setActiveTask(task);
    setPrompt("");
    setTask2Prompt("");
    setUserText("");
    setImageUrl(null);
    setStep("configure");
  };

  // The student's own chart has nowhere in the database to live, so it rides
  // inside the report link. Shrinking it here keeps that link a sane length —
  // a phone photo straight off the camera would otherwise make a link megabytes
  // long, which browsers refuse to open.
  const handleImageUpload = async (file: File) => {
    setImageLoading(true);
    try {
      const { full } = await compressChartFile(file, LINK_CHART_MAX_BYTES);
      setImageUrl(full);
    } catch (err) {
      console.error("Failed to read image file:", err);
      alert(err instanceof Error ? err.message : "Could not load that image. Please try a different file.");
    } finally {
      setImageLoading(false);
    }
  };

  const confirmReset = () => {
    if (userText.trim() && !window.confirm("Start over? Your answer will be deleted.")) return;
    handleReset();
  };

  const handleReset = () => {
    setStep("select");
    setActiveTask(null);
    setPrompt("");
    setTask2Prompt("");
    setUserText("");
    setPlan(["", "", ""]);
    setImageUrl(null);
    setShowFeedbackModal(false);
  };

  const handleDownloadPDF = () => {
    if (activeTask === null) return;
    return runFinish(async () => {
      const tasks: EssayPdfTask[] = [
        {
          taskNum: activeTask,
          question: activeTask === 1 ? prompt : task2Prompt,
          imageSrc: activeTask === 1 ? imageUrl : null,
          answer: userText,
        },
      ];
      await (await loadEssayPdf()).downloadEssayPdf({ mode: "Relax Mode", fileName: `WriteReady_Relax_Task${activeTask}.pdf`, tasks });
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

      const encoded =
        activeTask === 1
          ? encodeReport({
              task1: { report: prompt, image: imageUrl ?? undefined },
              task2: undefined,
              userText1: userText,
              userText2: "",
              mode: "relax",
            })
          : encodeReport({
              task1: undefined,
              task2: { report: task2Prompt },
              userText1: "",
              userText2: userText,
              mode: "relax",
            });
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
    setShowFeedbackModal(false);
    humanCheck.requestHumanCheck(
      activeTask === 1
        ? {
            task1: userText.trim()
              ? {
                  questionText: prompt,
                  essayText: userText,
                  imageBase64: imageUrl ?? undefined,
                }
              : undefined,
          }
        : {
            task2: userText.trim()
              ? { questionText: task2Prompt, essayText: userText }
              : undefined,
          },
    );
  };

  /* ── Step 1: select ── */
  if (step === "select") {
    return (
      <div className="flex min-h-dvh flex-col bg-slate-100 font-sans text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
        <div className="sticky top-0 z-30 border-b border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center justify-between gap-4 px-5 py-2.5">
            <ModeBrand label="Relax Mode" confirmLeave={confirmLeave} />
            <ModeMenu current="relax" confirmLeave={confirmLeave} />
          </div>
        </div>

        {/* Paper on a desk: one sheet for each task, set before the writing screen. */}
        <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-10 sm:px-6 sm:py-14">
          <h1 className="font-display text-4xl font-extrabold tracking-[-0.03em] sm:text-[2.75rem]">Choose your task</h1>
          <p className="mt-2 max-w-[56ch] text-lg text-slate-600 dark:text-neutral-400">
            No time pressure. Read this first, then pick a task.
          </p>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {([1, 2] as const).map((task) => (
              <section
                key={task}
                aria-labelledby={`relax-task-${task}`}
                className="flex flex-col rounded-md border border-slate-200 bg-white p-7 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_16px_34px_-20px_rgb(20_19_43/0.3)] sm:p-8 dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-none"
              >
                <p className="text-sm font-semibold text-slate-500 dark:text-neutral-400">At least {MIN_WORDS[task]} words</p>
                <h2 id={`relax-task-${task}`} className="mt-1 font-display text-3xl font-extrabold tracking-[-0.02em]">
                  Task {task}
                </h2>
                <p className="mt-2 text-base text-slate-600 dark:text-neutral-400">
                  {task === 1
                    ? "Describe a visual: chart, map or diagram."
                    : "Write an academic essay on a given topic."}
                </p>
                <button
                  type="button"
                  onClick={() => handleSelectTask(task)}
                  className="mt-8 inline-flex h-12 w-fit items-center justify-center rounded-xl bg-brand-600 px-7 text-base font-bold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:bg-brand-400 dark:text-slate-950 dark:hover:bg-brand-300"
                >
                  Write Task {task}
                </button>
              </section>
            ))}
          </div>

          <ul className="mt-8 grid list-none gap-x-10 gap-y-2 p-0 text-[15px] leading-relaxed text-slate-600 md:grid-cols-2 dark:text-neutral-400">
            <li>There is no time limit. The stopwatch counts up so you can see how long you take, and it never stops you.</li>
            <li>You bring the question: type or paste it, and for Task 1 add a chart or diagram if you have one.</li>
            <li>Task 1 needs at least {MIN_WORDS[1]} words and Task 2 at least {MIN_WORDS[2]}. Your draft is kept as you write, so a reload does not lose it.</li>
            <li>When you finish, save a PDF and choose whether to get AI feedback.</li>
          </ul>
        </main>
      </div>
    );
  }

  /* ── Step 2: configure ── */
  if (step === "configure" && activeTask) {
    const field =
      "w-full rounded-md border border-slate-300 bg-white px-4 py-3 text-base text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:placeholder:text-neutral-500";
    const label = "mb-1.5 block text-sm font-bold text-slate-800 dark:text-neutral-200";
    return (
      <div className="flex min-h-screen flex-col bg-slate-100 font-sans dark:bg-neutral-950">
        <div className="sticky top-0 z-30 border-b border-slate-200 bg-white text-slate-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
          <div className="flex items-center justify-between gap-4 px-5 py-2.5">
            <ModeBrand
              label="Relax Mode"
              sub={`Task ${activeTask} setup`}
              confirmLeave={confirmLeave}
            />
            <button
              onClick={handleReset}
              className="px-3 py-1.5 text-xs text-black/60 dark:text-neutral-400 hover:text-black dark:hover:text-white border border-black/20 dark:border-neutral-700 hover:border-black/40 dark:hover:border-neutral-600 rounded-md transition-colors"
            >
              ← Back
            </button>
          </div>
        </div>

        <main className="mx-auto w-full max-w-[680px] flex-1 px-4 py-10 sm:py-14">
          <div className="rounded-md border border-slate-200 bg-white p-7 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_16px_34px_-20px_rgb(20_19_43/0.3)] sm:p-10 dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-none">
            <p className="text-sm font-semibold text-slate-500 dark:text-neutral-400">Task {activeTask}</p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900 dark:text-neutral-100">
              Set up your prompt
            </h1>
            <p className="mt-2 text-base text-slate-600 dark:text-neutral-400">
              {activeTask === 1
                ? "Enter the question and optionally upload a chart or diagram."
                : "Type the essay question you'd like to respond to."}
            </p>

            <div className="mt-8 space-y-6">
              {activeTask === 1 ? (
                <>
                  <div>
                    <label htmlFor="relax-task-1-prompt" className={label}>Task 1 prompt</label>
                    <textarea
                      id="relax-task-1-prompt"
                      name="task-1-prompt"
                      autoComplete="off"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="The chart below shows… Summarise the information by selecting and reporting the main features…"
                      className={`${field} h-32 resize-none`}
                    />
                  </div>

                  <div>
                    <label htmlFor="relax-chart" className={label}>
                      Chart / diagram{" "}
                      <span className="font-normal text-slate-500 dark:text-neutral-400">(optional)</span>
                    </label>
                    <label
                      htmlFor="relax-chart"
                      className={`flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed transition-colors ${imageLoading ? "pointer-events-none opacity-50" : "border-slate-300 hover:border-brand-500 hover:bg-brand-50/50 dark:border-neutral-700 dark:hover:border-brand-400 dark:hover:bg-brand-950/30"}`}
                    >
                      <UploadIcon className="h-5 w-5 text-slate-500 dark:text-neutral-400" />
                      <span className="text-sm text-slate-600 dark:text-neutral-400">
                        {imageLoading ? "Loading…" : "Click to upload an image"}
                      </span>
                      <input
                        id="relax-chart"
                        type="file"
                        accept="image/*,application/pdf"
                        className="sr-only"
                        disabled={imageLoading}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleImageUpload(f);
                        }}
                      />
                    </label>
                    {imageUrl && !imageLoading && (
                      <div className="mt-3 overflow-hidden rounded-md border border-slate-200 dark:border-neutral-800">
                        {isPdf(imageUrl) ? (
                          <object
                            data={imageUrl}
                            type="application/pdf"
                            className="h-64 w-full"
                          >
                            <iframe
                              src={imageUrl}
                              className="h-64 w-full border-0"
                              title="Task 1 chart"
                            />
                          </object>
                        ) : (
                          <img
                            src={imageUrl}
                            alt="Your Task 1 chart"
                            width={1200}
                            height={800}
                            loading="lazy"
                            className="max-h-64 w-full object-cover"
                          />
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div>
                  <label htmlFor="relax-task-2-prompt" className={label}>Task 2 prompt</label>
                  <textarea
                    id="relax-task-2-prompt"
                    name="task-2-prompt"
                    autoComplete="off"
                    value={task2Prompt}
                    onChange={(e) => setTask2Prompt(e.target.value)}
                    placeholder="Some people believe that… To what extent do you agree or disagree?"
                    className={`${field} h-40 resize-none`}
                  />
                </div>
              )}
            </div>

            <div className="mt-8 flex gap-3">
              <button
                onClick={() => setStep("write")}
                disabled={
                  (activeTask === 1 && prompt.trim() === "") ||
                  (activeTask === 2 && task2Prompt.trim() === "")
                }
                className="h-12 flex-1 rounded-xl bg-brand-600 px-5 text-base font-bold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-brand-400 dark:text-slate-950 dark:hover:bg-brand-300"
              >
                Start writing
              </button>
              <button
                onClick={handleReset}
                className="h-12 rounded-xl border border-slate-300 bg-white px-6 text-base font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                Back
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  /* ── Step 3: write ── */
  return (
    <div
      className="flex flex-col min-h-screen bg-slate-50 dark:bg-neutral-950 font-sans md:h-dvh md:min-h-0 md:overflow-hidden"
    >
      {/* Top bar */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white text-slate-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 sm:gap-4">
          <ModeBrand label="Relax Mode" confirmLeave={confirmLeave} />

          {/* Centre: timer */}
          <div className="flex items-center gap-2">
            <ClockIcon aria-hidden="true" className="hidden w-3.5 h-3.5 text-black/60 dark:text-neutral-400 sm:block" />
            <span className="text-sm font-mono font-semibold tabular-nums text-black/90 dark:text-neutral-100">
              {elapsed}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {scoreTest && (
              <ScoreTestButton onClick={() => setScoreTestOpen(true)} disabled={scoreTestTasks.length === 0} />
            )}
            <WritingSettingsButton className="inline-flex items-center justify-center p-1.5 text-black/70 dark:text-neutral-300 hover:text-black dark:hover:text-white border border-black/20 dark:border-neutral-700 hover:border-black/40 dark:hover:border-neutral-600 rounded-md transition-colors" />
            <FullscreenButton className="inline-flex items-center justify-center p-1.5 text-black/70 dark:text-neutral-300 hover:text-black dark:hover:text-white border border-black/20 dark:border-neutral-700 hover:border-black/40 dark:hover:border-neutral-600 rounded-md transition-colors" />
            <button
              onClick={confirmReset}
              className="hidden sm:inline-flex px-3 py-1.5 text-xs text-black/70 dark:text-neutral-300 hover:text-black dark:hover:text-white border border-black/20 dark:border-neutral-700 hover:border-black/40 dark:hover:border-neutral-600 rounded-md transition-colors"
            >
              Start over
            </button>
            <ModeMenu current="relax" confirmLeave={confirmLeave} />
            <button
              onClick={handleDownloadPDF}
              disabled={finishing}
              aria-busy={finishing}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-4 py-1.5 text-xs font-semibold text-white dark:text-neutral-900 bg-slate-900 dark:bg-neutral-100 hover:bg-slate-800 dark:hover:bg-white rounded-md transition-colors disabled:opacity-60"
            >
              <BusyLabel busy={finishing} busyText="Saving PDF…">Save PDF</BusyLabel>
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-0.5 bg-black/10 dark:bg-white/10">
          <div
            className="h-full bg-black/40 dark:bg-white/40 transition-[width] duration-500"
            style={{ width: `${currentProgress}%` }}
          />
        </div>
      </div>

      {/* Task info strip */}
      <div className="flex items-center gap-3 px-5 py-2.5 bg-slate-50 dark:bg-neutral-950 border-b border-slate-200 dark:border-neutral-800">
        <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full bg-brand-blue-600 text-white text-[10px] font-bold">
          {activeTask}
        </span>
        <p className="text-xs text-slate-600 dark:text-neutral-300">
          No time limit. Write at your own pace. At least{" "}
          <strong>{minWords} words</strong>.
        </p>
      </div>

      {/* Split panel */}
      <div
        ref={split.containerRef}
        className="flex flex-col flex-1 overflow-hidden md:flex-row"
        style={split.containerStyle}
      >
        <div className="w-full overflow-y-auto bg-white dark:bg-neutral-900 border-b border-slate-200 dark:border-neutral-800 md:w-[calc(var(--split)*100%)] md:border-b-0 md:border-r max-h-[42vh] md:max-h-none">
          <div className="p-6 w-full">
            {activeTask === 2 && <WritingTask2Preview paper task2={task2Prompt} />}
            {activeTask === 1 && imageUrl && (
              <WritingTask1Preview
                paper
                zoomable
                task1={{ image: imageUrl, report: prompt }}
              />
            )}
            {activeTask === 1 && !imageUrl && prompt && (
              <p className="text-[15px] font-bold leading-relaxed text-gray-900 dark:text-neutral-100">
                {prompt}
              </p>
            )}
            {activeTask && (
              <PlanNotes
                paper
                task={activeTask}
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

        <div
          {...split.handleProps}
          className="relative hidden w-1.5 shrink-0 cursor-col-resize select-none touch-none bg-slate-100 dark:bg-neutral-800 hover:bg-brand-blue-200 dark:hover:bg-brand-blue-900 active:bg-brand-blue-300 dark:active:bg-brand-blue-800 transition-colors md:flex items-center justify-center group"
        >
          <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="w-1 h-1 rounded-full bg-brand-blue-400" />
            <span className="w-1 h-1 rounded-full bg-brand-blue-400" />
            <span className="w-1 h-1 rounded-full bg-brand-blue-400" />
          </div>
        </div>

        <div className="flex flex-col flex-1 bg-slate-50 dark:bg-neutral-950">
          <label htmlFor="relax-answer" className="sr-only">
            Your answer for Task {activeTask}
          </label>
          <textarea name="relax-answer"
            id="relax-answer"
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
            className="flex-1 w-full py-6 pl-6 pr-[max(1.5rem,calc(100%_-_47.5rem))] text-slate-800 dark:text-neutral-200 caret-[var(--ink-blue)] bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 focus-visible:ring-inset resize-none placeholder:text-slate-300 dark:placeholder:text-neutral-600 focus:bg-white dark:focus:bg-neutral-900 transition-colors duration-200 min-h-[300px] [scrollbar-gutter:stable]"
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
                onClick={confirmReset}
                className="text-xs text-slate-400 dark:text-neutral-400 hover:text-slate-700 dark:hover:text-neutral-200 transition-colors"
              >
                Start over
              </button>
              <span className="text-slate-200 dark:text-neutral-700">|</span>
              <button
                onClick={handleDownloadPDF}
                disabled={finishing}
                aria-busy={finishing}
                className="text-xs font-medium text-brand-blue-600 dark:text-brand-blue-400 hover:text-brand-blue-800 dark:hover:text-brand-blue-300 transition-colors disabled:opacity-60"
              >
                <BusyLabel busy={finishing} busyText="Saving PDF…">Save PDF</BusyLabel>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Feedback modal */}
      <ModalCard open={showFeedbackModal} onClose={() => { if (!checkingAccess) setShowFeedbackModal(false); }}>
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl overflow-hidden">
            <div className="h-1.5 bg-linear-to-r from-brand-blue-500 to-brand-500" />
            <div className="p-7">
              <div className="flex items-center justify-center w-11 h-11 mx-auto rounded-full bg-brand-blue-50 dark:bg-brand-blue-950/40">
                <CheckIcon className="w-5 h-5 text-brand-blue-600 dark:text-brand-blue-400" />
              </div>
              <ModalTitle className="mt-4 text-base font-semibold text-center text-slate-900 dark:text-neutral-100">
                Session saved
              </ModalTitle>
              <ModalDescription className="mt-2 text-sm leading-6 text-center text-slate-500 dark:text-neutral-400">
                Would you like in-depth AI feedback on your writing? We'll
                analyse grammar, vocabulary, coherence, and task achievement.
              </ModalDescription>
              <ReportAllowance />
              <div className="flex flex-col gap-2.5 mt-6">
                <Button
                  onClick={handleAcceptFeedback}
                  disabled={checkingAccess}
                  className="w-full bg-brand-blue-600 hover:bg-brand-blue-700 text-white"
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

      <HumanCheckDialogs humanCheck={humanCheck} />
      <DraftRestoredNotice
        savedAt={draft.restoredAt}
        onStartOver={() => {
          draft.clear();
          handleReset();
        }}
        onDismiss={draft.dismiss}
      />
    </div>
  );
}

export default Relax;