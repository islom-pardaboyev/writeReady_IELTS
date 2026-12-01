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
import { PdfAgainButton, PdfSendingOverlay, pdfSentText } from "@/components/writing/PdfDelivery";
import { fullscreenForWriting } from "@/lib/telegramWebApp";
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
  MoveHorizontal,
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
import { detectQuestion } from "@/lib/detectQuestion";
import { compressChartFile, LINK_CHART_MAX_BYTES } from "@/lib/task1Chart";
import { hasAccess } from "@/lib/reportAccess";
import { allowFeedbackStart } from "@/lib/feedbackIntent";
import { questionDataPath, type QuestionPageData } from "@/lib/questionData";
import { useWritingTrace } from "@/lib/writingTrace";
import { PlanNotes } from "@/components/writing/PlanNotes";
import { readPlans, type PlanLines } from "@/lib/planNotes";

/**
 * A question to open with:
 * - from a sample-answer page whose question a student wrote in Relax:
 *   /writing/relax?from=task2/<slug>. Its text and chart come from that
 *   page's public data, not the database.
 * - from the Telegram Mini App's Vocabulary exam questions ("Practice mode"):
 *   /writing/relax?task=2&text=<the question>.
 */
type OpenWith = { task: 1 | 2; slug: string; text?: undefined } | { task: 1 | 2; text: string; slug?: undefined };

/** The longest question text taken from the address. */
const MAX_TEXT = 2000;

function readFrom(params: URLSearchParams): OpenWith | null {
  const m = /^task([12])\/([a-z0-9-]{1,80})$/.exec(params.get("from") ?? "");
  if (m) return { task: m[1] === "1" ? 1 : 2, slug: m[2] };
  const task = params.get("task") === "1" ? 1 : params.get("task") === "2" ? 2 : null;
  const text = (params.get("text") ?? "").trim().slice(0, MAX_TEXT);
  return task && text ? { task, text } : null;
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
  // The PDF saves by itself once; this is for when that did not reach the
  // student (inside Telegram it travels over the network to the bot chat).
  const { busy: savingAgain, run: runSaveAgain } = useSingleRun();
  // Inside Telegram on Windows or Mac the mode takes the whole screen, as Mock does.
  useEffect(() => fullscreenForWriting(), []);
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
  // Read the question out of an uploaded report image, on by default.
  const [autoDetect, setAutoDetect] = useState(() => {
    try {
      return localStorage.getItem("relax-auto-detect") !== "off";
    } catch {
      return true;
    }
  });
  const [detecting, setDetecting] = useState(false);
  const [detectNote, setDetectNote] = useState<string | null>(null);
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
    // A chart on its own is worth keeping too, not only words.
    isEmpty: (d) => !d.userText?.trim() && !d.prompt?.trim() && !d.task2Prompt?.trim() && !d.imageUrl,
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
        let data: { questionText: string };
        let chart: string | null = null;
        if (from.text !== undefined) {
          data = { questionText: from.text };
        } else {
          const res = await fetch(questionDataPath(from.task === 1 ? "task1" : "task2", from.slug ?? ""));
          if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) throw new Error(`no question data (${res.status})`);
          const page = (await res.json()) as QuestionPageData;
          data = page;
          if (from.task === 1 && page.image) {
            const blob = await (await fetch(page.image.src)).blob();
            chart = (await compressChartFile(blob, LINK_CHART_MAX_BYTES)).full;
          }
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
    if (!file.type.startsWith("image/")) {
      alert("Please upload an image (PNG or JPG).");
      return;
    }
    setImageLoading(true);
    setDetectNote(null);
    try {
      const { full } = await compressChartFile(file, LINK_CHART_MAX_BYTES);
      setImageUrl(full);
    } catch (err) {
      console.error("Failed to read image file:", err);
      alert(err instanceof Error ? err.message : "Could not load that image. Please try a different file.");
      return;
    } finally {
      setImageLoading(false);
    }
    if (!autoDetect) return;
    setDetecting(true);
    try {
      const found = await detectQuestion(file);
      if (!found) {
        setDetectNote("Could not find the question in that image. Type it in instead.");
      } else {
        setPrompt(found);
        setDetectNote("Question detected from your image. Check it before you start.");
      }
    } catch (err) {
      console.warn("Question detection failed:", err);
      setDetectNote("Could not read the image. Type the question in instead.");
    } finally {
      setDetecting(false);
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

  const pdfTasks = (task: 1 | 2): EssayPdfTask[] => [
    {
      taskNum: task,
      question: task === 1 ? prompt : task2Prompt,
      imageSrc: task === 1 ? imageUrl : null,
      answer: userText,
    },
  ];
  const savePdf = async (task: 1 | 2, tasks: EssayPdfTask[]) =>
    (await loadEssayPdf()).downloadEssayPdf({ mode: "Relax Mode", fileName: `WriteReady_Relax_Task${task}.pdf`, tasks });

  const handleDownloadPDF = () => {
    if (activeTask === null) return;
    const task = activeTask;
    return runFinish(async () => {
      const tasks = pdfTasks(task);
      await savePdf(task, tasks);
      recordFinishedEssays(user?.uid, tasks);
      setShowFeedbackModal(true);
    });
  };
  const savePdfAgain = () => {
    if (activeTask === null) return;
    const task = activeTask;
    void runSaveAgain(() => savePdf(task, pdfTasks(task)));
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

        {/* One colour field for each task, as on the dashboard: lilac is Relax, indigo is the strong one. */}
        <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-10 sm:px-6 sm:py-14">
          <h1 className="font-display text-5xl font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-6xl">Choose your task</h1>
          <p className="mt-3 max-w-[56ch] text-lg text-slate-600 dark:text-neutral-400">
            No time pressure. Read this first, then pick a task.
          </p>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {([1, 2] as const).map((task) => {
              const strong = task === 2;
              return (
                <section
                  key={task}
                  aria-labelledby={`relax-task-${task}`}
                  className={`relative flex flex-col overflow-hidden rounded-3xl p-7 sm:p-9 ${strong ? "bg-brand-600 text-white" : "bg-field-lilac text-field-ink"}`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-10 -right-2 select-none font-display text-[11rem] font-extrabold leading-none tracking-[-0.06em] opacity-[0.12]"
                  >
                    {task}
                  </span>
                  <p className={`text-sm font-bold ${strong ? "text-white/80" : "text-field-ink/70"}`}>At least {MIN_WORDS[task]} words</p>
                  <h2 id={`relax-task-${task}`} className="mt-1 font-display text-5xl font-extrabold tracking-[-0.035em]">
                    Task {task}
                  </h2>
                  <p className={`mt-3 max-w-[30ch] text-lg ${strong ? "text-white/85" : "text-field-ink/80"}`}>
                    {task === 1
                      ? "Describe a visual: chart, map or diagram."
                      : "Write an academic essay on a given topic."}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectTask(task)}
                    className={`relative mt-10 inline-flex h-12 w-fit items-center justify-center rounded-2xl px-7 text-base font-bold transition-[transform,background-color] duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0 ${strong ? "bg-white text-brand-700 hover:bg-brand-50 focus-visible:ring-white focus-visible:ring-offset-brand-600" : "bg-field-ink text-white hover:opacity-90 focus-visible:ring-field-ink focus-visible:ring-offset-field-lilac dark:text-slate-950"}`}
                  >
                    Write Task {task}
                  </button>
                </section>
              );
            })}
          </div>

          <ul className="mt-10 grid list-none gap-x-10 gap-y-3 p-0 text-[15px] leading-relaxed text-slate-600 md:grid-cols-2 dark:text-neutral-400">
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
      "w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-base text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:placeholder:text-neutral-500";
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
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              ← Back
            </button>
          </div>
        </div>

        <main className="mx-auto w-full max-w-[680px] flex-1 px-4 py-10 sm:py-14">
          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_16px_34px_-20px_rgb(20_19_43/0.3)] sm:p-10 dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-none">
            <span className="grid size-12 place-items-center rounded-2xl bg-field-lilac font-display text-xl font-extrabold text-field-ink" aria-hidden="true">{activeTask}</span>
            <h1 className="mt-5 font-display text-4xl font-extrabold tracking-[-0.035em] text-slate-900 dark:text-neutral-100">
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
                      aria-busy={imageLoading || detecting}
                      className={`flex h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed transition-colors ${imageLoading || detecting ? "pointer-events-none border-brand-400 bg-field-lilac/40 dark:border-brand-400 dark:bg-brand-950/30" : "border-slate-300 hover:border-brand-500 hover:bg-field-lilac/40 dark:border-neutral-700 dark:hover:border-brand-400 dark:hover:bg-brand-950/30"}`}
                    >
                      {imageLoading || detecting ? (
                        <span className="size-6 animate-spin rounded-full border-[3px] border-brand-200 border-t-brand-600 motion-reduce:animate-none dark:border-brand-900 dark:border-t-brand-400" aria-hidden="true" />
                      ) : (
                        <UploadIcon className="h-5 w-5 text-slate-500 dark:text-neutral-400" />
                      )}
                      <span className="text-sm text-slate-600 dark:text-neutral-400" role="status" aria-live="polite">
                        {imageLoading
                          ? "Uploading your image…"
                          : detecting
                            ? "Image uploaded. Reading the question…"
                            : imageUrl
                              ? "Image added. Click to replace it"
                              : "Click to upload an image (PNG or JPG)"}
                      </span>
                      <input
                        id="relax-chart"
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={imageLoading || detecting}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) handleImageUpload(f);
                        }}
                      />
                    </label>
                    <label className="group mt-3 flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 select-none dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={autoDetect}
                        onChange={(e) => {
                          setAutoDetect(e.target.checked);
                          try {
                            localStorage.setItem("relax-auto-detect", e.target.checked ? "on" : "off");
                          } catch {
                            // Remembering the choice is a convenience only.
                          }
                        }}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className="grid size-5 shrink-0 place-items-center rounded-md border-2 border-slate-300 bg-white text-transparent transition-colors group-hover:border-brand-500 peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 peer-focus-visible:ring-offset-2 dark:border-neutral-600 dark:bg-neutral-900 dark:peer-checked:border-brand-500 dark:peer-checked:bg-brand-500"
                      >
                        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3.5 8.5l3 3 6-7" />
                        </svg>
                      </span>
                      <span>Detect the question from my image automatically</span>
                    </label>
                    <p className="mt-1 min-h-5 text-sm text-slate-500 dark:text-neutral-400" role="status" aria-live="polite">
                      {detectNote}
                    </p>
                    {imageUrl && !imageLoading && (
                      <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 dark:border-neutral-800">
                        <img
                          src={imageUrl}
                          alt="Your Task 1 chart"
                          width={1200}
                          height={800}
                          loading="lazy"
                          className="max-h-64 w-full object-cover"
                        />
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
                className="h-12 flex-1 rounded-2xl bg-brand-600 px-5 text-base font-bold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-brand-400 dark:text-slate-950 dark:hover:bg-brand-300"
              >
                Start writing
              </button>
              <button
                onClick={handleReset}
                className="h-12 rounded-2xl border border-slate-300 bg-white px-6 text-base font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                Back
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  /* ── Step 3: write ── laid out like the Mock Exam screen (src/pages/writing/Mock.tsx) */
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
          <ModeBrand label="Relax Mode" confirmLeave={confirmLeave} />

          {/* Centre: time spent so far. Tabular digits keep it from jiggling. */}
          <div className="flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-[15px] font-bold text-slate-900 dark:text-neutral-100">
            <ClockIcon aria-hidden="true" className="hidden size-4 sm:block" />
            <span className="tabular-nums">{elapsed}</span>
          </div>

          <div className="flex items-center gap-2">
            {scoreTest && (
              <ScoreTestButton onClick={() => setScoreTestOpen(true)} disabled={scoreTestTasks.length === 0} />
            )}
            <button
              type="button"
              onClick={confirmReset}
              className="inline-flex items-center whitespace-nowrap rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white"
            >
              Start over
            </button>
            <WritingSettingsButton className={iconButton} examLookSetting />
            <FullscreenButton className={`${iconButton} max-sm:hidden`} />
            <ModeMenu current="relax" tone="slate" confirmLeave={confirmLeave} />
          </div>
        </div>
      </div>

      {/* ── Part instructions ── */}
      <div className="mx-3 mt-3 shrink-0 rounded-[3px] border border-neutral-300 bg-neutral-100 px-4 py-3 text-[15px] leading-snug text-neutral-900 sm:mx-5 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
        <p className="font-bold">Part {activeTask}</p>
        <p className="mt-1">No time limit. Write at your own pace. Write at least {minWords} words.</p>
      </div>

      {/* ── Main split panel ── */}
      <div
        ref={split.containerRef}
        className="mt-3 flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden"
        style={split.containerStyle}
      >
        {/* Question panel */}
        <div className="mock-question-scroll max-h-[42vh] w-full overflow-y-auto border-b border-slate-200 px-3 pb-5 pt-1 text-slate-900 sm:px-5 md:max-h-none md:w-[calc(var(--split)*100%)] md:border-b-0 md:pb-6 dark:border-neutral-800 dark:text-neutral-100">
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
          <label htmlFor="relax-answer" className="sr-only">
            Your answer for Part {activeTask}
          </label>
          <textarea
            name="relax-answer"
            id="relax-answer"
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

      {/* ── Part and save, along the bottom as on the real test ── */}
      <nav
        aria-label="Exam parts"
        className="sticky bottom-0 z-20 mt-3 flex h-13 shrink-0 border-t border-neutral-300 bg-white md:mt-0 dark:border-neutral-700 dark:bg-neutral-900"
      >
        <div
          aria-current="true"
          className="-mt-px flex min-w-0 flex-1 items-center gap-3 border-t-[3px] border-brand-blue-600 px-5 text-left text-[15px] font-bold text-slate-900 dark:border-neutral-100 dark:text-neutral-100"
        >
          Part {activeTask}
        </div>
        <button
          type="button"
          onClick={handleDownloadPDF}
          disabled={finishing}
          aria-busy={finishing}
          aria-label="Save PDF"
          title="Save PDF"
          className="flex w-16 shrink-0 items-center justify-center border-l border-neutral-300 bg-neutral-100 text-neutral-900 transition-colors hover:bg-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
        >
          <CheckIcon aria-hidden="true" strokeWidth={3} className="size-5" />
        </button>
      </nav>

      <PdfSendingOverlay show={finishing && !showFeedbackModal} />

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
                {pdfSentText()}{" "}
                Would you like in-depth AI feedback on your writing? We'll
                analyse grammar, vocabulary, coherence, and task achievement.
              </ModalDescription>
              <PdfAgainButton busy={savingAgain} onClick={savePdfAgain} />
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