import type { MouseEvent } from "react";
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
  ArrowRightIcon,
  ChevronLeftIcon,
  CoffeeIcon,
  TimerIcon,
  XIcon,
  CheckIcon,
  ClockIcon,
  UploadIcon,
  Bot,
  FlaskConical,
  Maximize,
  Minimize,
  RotateCcw,
} from "lucide-react";
import { ModeMenu } from "@/components/writing/ModeMenu";
import { ExamHeader, useExamLight, useExamScreenProps } from "@/components/writing/exam/ExamHeader";
import { ExamTour } from "@/components/writing/exam/ExamTour";
import { ExamReview } from "@/components/writing/exam/ExamReview";
import { Highlightable } from "@/components/writing/exam/Highlightable";
import { shouldShowTour } from "@/lib/examTour";
import { useFullscreen } from "@/hooks/useFullscreen";
import { MIN_WORDS } from "@/lib/wordCount";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { useSplitPane } from "@/hooks/useSplitPane";
import { useAuth } from "@/hooks/useAuth";
import { useDraft } from "@/hooks/useDraft";
import { DraftSavedStatus } from "@/components/writing/DraftSavedStatus";
import { ReportAllowance } from "@/components/writing/ReportAllowance";
import { DraftRestoredNotice } from "@/components/ui/DraftRestoredNotice";
import { ModalCard, ModalTitle, ModalDescription } from "@/components/ui/ModalCard";
import { ScoreTestDialog, type ScoreTestTask } from "@/components/writing/ScoreTestDialog";
import { useScoreTest } from "@/lib/scoreTest";
import { useHumanCheck } from "@/hooks/useHumanCheck";
import { HumanCheckDialogs } from "@/components/writing/HumanCheckDialogs";
import { HumanCheckButton } from "@/components/writing/HumanCheckButton";
import { answerTextStyle, useWritingSettings } from "@/lib/writingSettings";
import { detectQuestion } from "@/lib/detectQuestion";
import { compressChartFile, LINK_CHART_MAX_BYTES } from "@/lib/task1Chart";
import { hasAccess } from "@/lib/reportAccess";
import { allowFeedbackStart } from "@/lib/feedbackIntent";
import { questionDataPath, type QuestionPageData } from "@/lib/questionData";
import { useWritingTrace } from "@/lib/writingTrace";
import { PlanNotes } from "@/components/writing/PlanNotes";
import { readPlans, type PlanLines } from "@/lib/planNotes";
import { examUi } from "@/components/writing/exam/examStyles";
import { ExamSplitHandle } from "@/components/writing/exam/ExamSplitHandle";
import { countWords } from "@/lib/wordCount";
import { WordCount } from "@/components/writing/exam/WordCount";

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
  // Setup screen: the question came from the image (until it is edited), the chart's file name, a file dragged over the drop area.
  const [detected, setDetected] = useState(false);
  const [imageName, setImageName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // Counts uploads and removals, so a reading that finishes after the image is gone is thrown away.
  const detectRun = useRef(0);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const writing = useWritingSettings();
  useExamLight();
  const examScreen = useExamScreenProps();
  // First visit: a short guide over the writing screen; the clock waits for it.
  const [tourOpen, setTourOpen] = useState(() => shouldShowTour("relax"));
  const [reviewOpen, setReviewOpen] = useState(false);
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen();
  // Admin -> Settings -> Score test: a scores-only check for the chosen account.
  const scoreTest = useScoreTest();
  const humanCheck = useHumanCheck("relax");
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
  const elapsed = useStopwatch(timerRunning && !tourOpen);

  const wordCount =
    countWords(userText);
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
    removeImage();
    setStep("configure");
  };

  // The student's own chart has nowhere in the database to live, so it rides
  // inside the report link. Shrinking it here keeps that link a sane length —
  // a phone photo straight off the camera would otherwise make a link megabytes
  // long, which browsers refuse to open.
  const handleImageUpload = async (file: File) => {
    if (!/^image\/(png|jpe?g)$/.test(file.type)) {
      setDetectNote("Please choose a PNG or JPG image.");
      return;
    }
    const run = ++detectRun.current;
    setImageLoading(true);
    setDetectNote(null);
    setDetected(false);
    try {
      const { full } = await compressChartFile(file, LINK_CHART_MAX_BYTES);
      if (run !== detectRun.current) return;
      setImageUrl(full);
      setImageName(file.name);
    } catch (err) {
      console.error("Failed to read image file:", err);
      if (run === detectRun.current) setDetectNote(err instanceof Error ? err.message : "Could not load that image. Please try a different file.");
      return;
    } finally {
      if (run === detectRun.current) setImageLoading(false);
    }
    // Never write over a question the student already typed.
    if (!autoDetect || prompt.trim()) return;
    setDetecting(true);
    try {
      const found = await detectQuestion(file);
      if (run !== detectRun.current) return;
      if (!found) {
        setDetectNote("Couldn't read a question. Please type it.");
      } else {
        setPrompt(found);
        setDetected(true);
      }
    } catch (err) {
      console.warn("Question detection failed:", err);
      if (run === detectRun.current) setDetectNote("Couldn't read a question. Please type it.");
    } finally {
      if (run === detectRun.current) setDetecting(false);
    }
  };

  const removeImage = () => {
    detectRun.current++;
    setImageUrl(null);
    setImageName(null);
    setImageLoading(false);
    setDetecting(false);
    setDetected(false);
    setDetectNote(null);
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
    removeImage();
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
    const cards = [
      { task: 1 as const, field: "bg-field-lilac", title: "Describe a visual", meta: "Chart, table, map or process" },
      { task: 2 as const, field: "bg-field-mint", title: "Write an essay", meta: "Opinion, discussion or problem" },
    ];
    const goBack = (e: MouseEvent) => {
      confirmLeave(e);
      if (e.defaultPrevented) return;
      navigate("/dashboard");
    };
    return (
      <div className="flex min-h-dvh flex-col bg-slate-50 font-sans text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
        <div className="sticky top-0 z-30 h-[60px] border-b border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
          <div className="mx-auto flex h-full w-full max-w-[1040px] items-center gap-2 px-6">
            <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={goBack}
                className="inline-flex h-9 items-center gap-1 rounded-[10px] pl-2 pr-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
              >
                <ChevronLeftIcon aria-hidden="true" strokeWidth={2.25} className="size-4" />
                Dashboard
              </button>
              <span aria-hidden="true" className="text-base text-slate-300 dark:text-neutral-700">/</span>
              <span aria-current="page" className="text-sm font-semibold">Relax</span>
            </nav>
            <ModeMenu current="relax" confirmLeave={confirmLeave} />
          </div>
        </div>

        <main className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col gap-9 px-6 pb-16 pt-14">
          <div className="flex items-center gap-4">
            <span className="flex size-[52px] shrink-0 items-center justify-center rounded-[14px] bg-field-lilac text-[#7239d8] dark:text-[#c4b0ff]">
              <CoffeeIcon aria-hidden="true" strokeWidth={2} className="size-6" />
            </span>
            <div>
              <h1 className="font-display text-[clamp(28px,4vw,36px)] font-extrabold leading-[1.1] tracking-[-0.02em]">Which task today?</h1>
              <p className="mt-1 text-[15px] text-slate-600 dark:text-neutral-400">Your own question, no time limit. Your draft saves as you write.</p>
            </div>
          </div>

          <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))]">
            {cards.map(({ task, field, title, meta }) => (
              <button
                key={task}
                type="button"
                onClick={() => handleSelectTask(task)}
                className={`group flex flex-col rounded-[22px] p-2 text-left transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-[3px] hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 motion-reduce:hover:translate-y-0 ${field}`}
              >
                <span className="flex min-h-[136px] items-end justify-between px-5 pb-[22px] pt-5 text-field-ink">
                  <span className="font-mono text-[104px] font-semibold leading-[0.8] tracking-[-0.04em]">{task}</span>
                  {task === 1 ? (
                    <span aria-hidden="true" className="flex h-[88px] w-[168px] rotate-2 items-end rounded-[14px] bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.08)]">
                      <span className="flex h-16 w-full items-end gap-1.5 border-b border-slate-200">
                        {[38, 55, 48, 76, 100, 66].map((h, i) => (
                          <span key={i} style={{ height: `${h}%` }} className={`flex-1 rounded-t ${i === 4 ? "bg-brand-600" : "bg-[#dcd0ff]"}`} />
                        ))}
                      </span>
                    </span>
                  ) : (
                    <span aria-hidden="true" className="flex h-[88px] w-[168px] -rotate-2 flex-col justify-center gap-2 rounded-[14px] bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.08)]">
                      {[
                        ["100%", "bg-brand-600"],
                        ["86%", "bg-[#bdeedb]"],
                        ["94%", "bg-slate-100"],
                        ["78%", "bg-slate-100"],
                        ["52%", "bg-slate-100"],
                      ].map(([w, c], i) => (
                        <span key={i} style={{ width: w }} className={`h-1.5 rounded-full ${c}`} />
                      ))}
                    </span>
                  )}
                </span>
                <span className="flex items-center justify-between gap-4 rounded-[18px] bg-white px-6 py-[22px] dark:bg-neutral-900">
                  <span>
                    <span className="block font-display text-[22px] font-extrabold text-slate-900 dark:text-neutral-100">{title}</span>
                    <span className="mt-1 block text-sm text-slate-600 dark:text-neutral-400">
                      {meta} · <span className="whitespace-nowrap"><span className="font-mono font-semibold text-slate-900 dark:text-neutral-100">{MIN_WORDS[task]}+</span> words</span>
                    </span>
                  </span>
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-colors group-hover:bg-brand-900">
                    <ArrowRightIcon aria-hidden="true" strokeWidth={2.25} className="size-5" />
                  </span>
                </span>
              </button>
            ))}
          </div>

          <p className="text-center text-[13px] text-slate-600 dark:text-neutral-400">When you finish, save a PDF and choose whether to get AI feedback.</p>
        </main>
      </div>
    );
  }

  /* ── Step 2: configure ── */
  if (step === "configure" && activeTask) {
    const n = activeTask;
    const t1 = n === 1;
    const question = t1 ? prompt : task2Prompt;
    const setQuestion = (v: string) => {
      setDetected(false);
      setDetectNote(null);
      if (t1) setPrompt(v);
      else setTask2Prompt(v);
    };
    const busy = imageLoading || detecting;
    const canStart = question.trim().split(/\s+/).filter(Boolean).length >= 5 && !busy;
    const kb = imageUrl ? (imageUrl.length * 0.75) / 1024 : 0;
    const sizeText = kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
    const crumb = "inline-flex h-9 items-center rounded-[10px] px-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100";
    const sep = <span aria-hidden="true" className="text-base text-slate-300 dark:text-neutral-700">/</span>;
    return (
      <div className="flex min-h-dvh flex-col bg-slate-50 font-sans text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
        <div className="sticky top-0 z-30 h-[60px] border-b border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
          <div className="mx-auto flex h-full w-full max-w-[1040px] items-center gap-2 px-6">
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  confirmLeave(e);
                  if (!e.defaultPrevented) navigate("/dashboard");
                }}
                className={`${crumb} gap-1 pl-2 pr-3`}
              >
                <ChevronLeftIcon aria-hidden="true" strokeWidth={2.25} className="size-4" />
                Dashboard
              </button>
              {sep}
              <button type="button" onClick={handleReset} className={crumb}>Relax</button>
              {sep}
              <span aria-current="page" className="text-sm font-semibold">Task {n}</span>
            </nav>
          </div>
        </div>

        <main className="mx-auto w-full max-w-[720px] flex-1 px-6 pb-16 pt-12">
          <div className={`flex flex-col rounded-[22px] p-2 ${t1 ? "bg-field-lilac" : "bg-field-mint"}`}>
            <div className="flex items-center justify-between gap-3 px-3.5 pb-4 pt-3 text-field-ink">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white font-mono text-lg font-semibold text-[#14132b]">{n}</span>
                <span className="text-[15px] font-semibold">{t1 ? "Describe a visual" : "Write an essay"}</span>
              </div>
              <span className="flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 text-[13px] font-medium text-[#14132b]">
                <span className="font-mono font-semibold">{MIN_WORDS[n]}+</span>
                <span>words</span>
              </span>
            </div>

            <div className="flex flex-col gap-7 rounded-[18px] bg-white p-6 sm:p-8 dark:bg-neutral-900">
              <div className="flex flex-col gap-1.5">
                <h1 className="font-display text-[30px] font-extrabold leading-[1.15] tracking-[-0.02em]">Add your question</h1>
                <p className="text-[15px] leading-normal text-slate-600 dark:text-neutral-400">
                  {t1 ? "Add the chart or diagram if you have one, then the question." : "Type the essay question you want to answer."}
                </p>
              </div>

              {t1 && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-sm font-semibold">Chart or diagram</span>
                    <span className="text-[13px] text-slate-600 dark:text-neutral-400">optional</span>
                  </div>
                  <input
                    id="relax-chart"
                    type="file"
                    accept="image/png,image/jpeg"
                    className="sr-only"
                    tabIndex={-1}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) handleImageUpload(f);
                    }}
                  />
                  {!imageUrl && !imageLoading ? (
                    <label
                      htmlFor="relax-chart"
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        const f = e.dataTransfer.files?.[0];
                        if (f) handleImageUpload(f);
                      }}
                      className={`flex w-full cursor-pointer items-center gap-4 rounded-[14px] border-[1.5px] border-dashed p-5 text-left transition-colors hover:border-brand-600 hover:bg-brand-50 dark:hover:bg-brand-950/40 ${dragging ? "border-brand-600 bg-brand-50 dark:bg-brand-950/40" : "border-slate-300 bg-[#f5f5fb] dark:border-neutral-700 dark:bg-neutral-950"}`}
                    >
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-field-lilac text-[#7239d8] dark:text-[#c4b0ff]">
                        <UploadIcon aria-hidden="true" className="size-5" />
                      </span>
                      <span className="flex flex-col gap-0.5">
                        <span className="text-[15px] font-semibold">Upload an image</span>
                        <span className="text-[13px] text-slate-600 dark:text-neutral-400">Drag it here or click to choose. PNG or JPG.</span>
                      </span>
                    </label>
                  ) : (
                    <div className="flex items-center gap-3.5 rounded-[14px] border border-slate-200 p-3 dark:border-neutral-800">
                      {imageUrl ? (
                        <img src={imageUrl} alt="Your chart" className="h-16 w-[88px] shrink-0 rounded-[10px] bg-slate-100 object-cover" />
                      ) : (
                        <div className="h-16 w-[88px] shrink-0 rounded-[10px] bg-slate-100 dark:bg-neutral-800" aria-hidden="true" />
                      )}
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-sm font-semibold">{imageLoading ? "Uploading…" : (imageName ?? "Your chart")}</span>
                        {!imageLoading && <span className="text-[13px] text-slate-600 dark:text-neutral-400">{sizeText}</span>}
                      </div>
                      <label
                        htmlFor="relax-chart"
                        className={`inline-flex h-9 cursor-pointer items-center rounded-[10px] border border-slate-200 px-3 text-[13px] font-medium transition-colors hover:bg-slate-100 dark:border-neutral-700 dark:hover:bg-neutral-800 ${imageLoading ? "pointer-events-none opacity-50" : ""}`}
                      >
                        Replace
                      </label>
                      <button
                        type="button"
                        onClick={removeImage}
                        aria-label="Remove image"
                        className="flex size-9 shrink-0 items-center justify-center rounded-[10px] text-slate-600 transition-colors hover:bg-red-100 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                      >
                        <XIcon aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoDetect}
                    onClick={() => {
                      const next = !autoDetect;
                      setAutoDetect(next);
                      try {
                        localStorage.setItem("relax-auto-detect", next ? "on" : "off");
                      } catch {
                        // Remembering the choice is a convenience only.
                      }
                    }}
                    className="flex items-center gap-3 rounded-md py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                  >
                    <span className={`flex h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors ${autoDetect ? "justify-end bg-brand-600" : "justify-start bg-slate-300 dark:bg-neutral-700"}`}>
                      <span className="size-4 rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,0.25)]" />
                    </span>
                    <span className="text-sm">Read the question from my image</span>
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-2.5">
                <div className="flex min-h-6 items-center justify-between gap-3">
                  <label htmlFor="relax-question" className="text-sm font-semibold">Question</label>
                  <span role="status" aria-live="polite">
                    {detecting && (
                      <span className="flex items-center gap-1.5 text-[13px] text-brand-700 dark:text-brand-300">
                        <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-brand-100 border-t-brand-600 motion-reduce:animate-none dark:border-brand-900 dark:border-t-brand-400" />
                        Reading your image
                      </span>
                    )}
                    {detected && !detecting && (
                      <span className="flex h-6 items-center rounded-full bg-emerald-100 px-2.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        Taken from your image. Check it.
                      </span>
                    )}
                  </span>
                </div>
                <textarea
                  id="relax-question"
                  name={`task-${n}-prompt`}
                  autoComplete="off"
                  rows={5}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={t1 ? "The chart below shows… Summarise the information by selecting and reporting the main features…" : "Some people believe that… To what extent do you agree or disagree?"}
                  className="min-h-[148px] w-full resize-y rounded-[10px] border border-slate-300 bg-white px-4 py-3.5 text-[15px] leading-[1.6] outline-none placeholder:text-slate-400 focus:border-brand-600 focus:ring-[3px] focus:ring-brand-100 dark:border-neutral-700 dark:bg-neutral-950 dark:placeholder:text-neutral-500 dark:focus:ring-brand-900/60"
                />
                {detectNote ? (
                  <span role="status" className="rounded-[10px] bg-amber-100 px-3 py-2 text-[13px] text-amber-900 dark:bg-amber-950 dark:text-amber-200">{detectNote}</span>
                ) : (
                  <span className="text-[13px] text-slate-600 dark:text-neutral-400">Type or paste the full question from your book or test.</span>
                )}
              </div>

              <div className="flex flex-col gap-3 pt-1">
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => setStep("write")}
                  className={`flex h-[52px] w-full items-center justify-center gap-2 rounded-[10px] text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${canStart ? "bg-brand-600 text-white hover:bg-brand-900" : "cursor-not-allowed bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-400"}`}
                >
                  {canStart ? (
                    <>
                      Start writing
                      <ArrowRightIcon aria-hidden="true" strokeWidth={2.25} className="size-4" />
                    </>
                  ) : (
                    "Add your question to start"
                  )}
                </button>
                <span className="flex items-center justify-center gap-1.5 text-[13px] text-slate-600 dark:text-neutral-400">
                  <TimerIcon aria-hidden="true" className="size-3.5" />
                  No time limit. The stopwatch only counts up.
                </span>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  /* ── Step 3: write ── laid out like the Mock Exam screen (src/pages/writing/Mock.tsx) */
  return (
    <div
      className={examUi.screen}
      {...examScreen}
    >
      {/* ── Top bar, as on the real test (IELTS mark, name, ☰ Options) ── */}
      <ExamHeader
        mode="relax"
        onExit={draft.discard}
        confirmLeave={confirmLeave}
        status={
          <span className="inline-flex items-center gap-[0.4em] whitespace-nowrap font-bold">
            <ClockIcon aria-hidden="true" className="size-[1em]" strokeWidth={2.25} />
            <span className="tabular-nums">{elapsed}</span>
          </span>
        }
        submitLabel="Go to submission page"
        onSubmit={() => setReviewOpen(true)}
        submitDisabled={finishing}
        actions={[
          { label: "Start over", icon: RotateCcw, onClick: confirmReset },
          ...(scoreTest ? [{ label: "Scores only (test)", icon: FlaskConical, onClick: () => setScoreTestOpen(true), disabled: scoreTestTasks.length === 0 }] : []),
          { label: isFullscreen ? "Exit full screen" : "Full screen", icon: isFullscreen ? Minimize : Maximize, onClick: toggleFullscreen },
        ]}
      />

      {/* ── Part instructions ── */}
      <div className={examUi.partNote}>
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
        <div data-tour="question" className={examUi.questionPane}>
          <div className="exam-zoom">
          <Highlightable id={(activeTask === 2 ? task2Prompt : prompt) ?? ""}>
          {activeTask === 2 && <WritingTask2Preview paper task2={task2Prompt} />}
          {activeTask === 1 && imageUrl && (
            <WritingTask1Preview
              paper
              zoomable
              task1={{ image: imageUrl, report: prompt }}
            />
          )}
          {activeTask === 1 && !imageUrl && prompt && (
            <p className="text-base font-bold leading-relaxed text-gray-900 dark:text-neutral-100">
              {prompt}
            </p>
          )}
          </Highlightable>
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

        {/* Drag handle */}
        <ExamSplitHandle {...split.handleProps} />

        {/* Answer panel */}
        <div className={examUi.answerPane}>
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
            style={answerTextStyle(writing, true)}
            className={examUi.answer}
          />

          <div className={examUi.answerFooter}>
            <span className="text-slate-600 dark:text-neutral-400">
              {draft.savedAt === false ? <DraftSavedStatus pending={draft.pending} savedAt={draft.savedAt} /> : null}
            </span>
            <WordCount count={wordCount} min={minWords} />
          </div>
          <div className="hidden py-4 md:block" />
        </div>
      </div>

      {/* ── Part and save, along the bottom as on the real test ── */}
      <nav
        aria-label="Exam parts"
        data-tour="parts"
        className={examUi.bottomBar}
      >
        <div
          aria-current="true"
          className="-mt-px flex min-w-0 flex-1 items-center gap-3 border-t-[3px] border-brand-blue-600 px-5 text-left text-base font-bold text-slate-900 dark:border-neutral-100 dark:text-neutral-100"
        >
          Part {activeTask}
        </div>
        <button
          type="button"
          onClick={() => setReviewOpen(true)}
          data-tour="finish"
          disabled={finishing}
          aria-busy={finishing}
          aria-label="Save PDF"
          title="Save PDF"
          className={examUi.finishButton}
        >
          <CheckIcon aria-hidden="true" strokeWidth={3} className="size-5" />
        </button>
      </nav>

      <PdfSendingOverlay show={finishing && !showFeedbackModal} />

      {tourOpen && <ExamTour mode="relax" onDone={() => setTourOpen(false)} />}

      {reviewOpen && (
        <ExamReview
          parts={[{ part: activeTask ?? 2, words: wordCount }]}
          note="Submitting saves your answer as a PDF and offers AI feedback."
          submitLabel="Submit"
          submitting={finishing}
          onGoTo={() => setReviewOpen(false)}
          onBack={() => setReviewOpen(false)}
          onSubmit={() => {
            setReviewOpen(false);
            handleDownloadPDF();
          }}
        />
      )}

      {/* Feedback modal */}
      <ModalCard open={showFeedbackModal} onClose={() => { if (!checkingAccess) setShowFeedbackModal(false); }}>
          <div className={examUi.modalCard}>
            <div className="h-1.5 bg-linear-to-r from-brand-blue-500 to-brand-500" />
            <div className="p-7">
              <div className={examUi.modalIcon}>
                <CheckIcon className="w-5 h-5 text-brand-blue-600 dark:text-brand-blue-400" />
              </div>
              <ModalTitle className={examUi.modalTitle}>
                Session saved
              </ModalTitle>
              <ModalDescription className={examUi.modalText}>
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
                <HumanCheckButton onClick={handleHumanCheck} />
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

      <HumanCheckDialogs humanCheck={humanCheck} />
      <ScoreTestDialog open={scoreTestOpen} onClose={() => setScoreTestOpen(false)} tasks={scoreTestTasks} />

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