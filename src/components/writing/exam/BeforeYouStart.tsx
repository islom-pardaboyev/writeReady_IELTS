import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import type { ModeLock, TwoTaskMode } from "@/lib/modeAccess";
import { ArrowLeft, ArrowRight, Check as CheckIcon, Clock as ClockIcon } from "lucide-react";
import { ModalCard, ModalDescription, ModalTitle } from "@/components/ui/ModalCard";
import WritingTask1Preview from "@/components/writingTask1Preview/WritingTask1Preview";
import WritingTask2Preview from "@/components/writingTask2Preview/WritingTask2Preview";
import { ExamHeader, useExamScreenProps, type WritingMode } from "./ExamHeader";
import { examUi } from "@/components/writing/exam/examStyles";

/*
 * A visitor who is not signed in and opens a writing mode (from the landing
 * page's buttons, the header's "Start for free", a link) sees that mode's real
 * exam screen behind a "Before you start" card, instead of being sent straight
 * to the sign-in page. The screen behind is the same parts the mode itself uses
 * (ExamHeader, the question previews, the answer box), filled with a sample
 * question, and cannot be used. Start goes on to sign up and comes back to the
 * same address; a signed-in student never sees this.
 */

type Part = 1 | 2;

interface ModeCopy {
  title: string;
  accent: string;
  lines: [string, string, string];
  start: string;
  /** The status in the top bar, as the mode shows it when writing starts. */
  status?: ReactNode;
  /** The parts along the bottom, and the one on screen. */
  parts: Part[];
  active: Part;
}

const clock = (text: string, extra?: string) => (
  <span className="inline-flex items-center gap-[0.4em] whitespace-nowrap font-bold">
    <ClockIcon aria-hidden="true" className="size-[1em]" strokeWidth={2.25} />
    <span className="tabular-nums">{text}</span>
    {extra && <span className="font-normal">{extra}</span>}
  </span>
);

const COPY: Record<WritingMode, ModeCopy> = {
  mock: {
    title: "Your mock exam:",
    accent: "60 minutes",
    lines: [
      "Task 1: about 20 minutes, at least 150 words.",
      "Task 2: about 40 minutes, at least 250 words.",
      "Switch tasks any time. Your work saves as you type.",
    ],
    start: "Start the timer",
    status: clock("60:00"),
    parts: [1, 2],
    active: 1,
  },
  practice: {
    title: "Practice:",
    accent: "no countdown",
    lines: [
      "Task 1 and Task 2 at your own pace. A clock shows how long you have spent.",
      "Want a different question? Get a new one any time.",
      "Switch tasks any time. Your work saves as you type.",
    ],
    start: "Start practising",
    status: clock("00:00", "· aim for 20 min"),
    parts: [1, 2],
    active: 1,
  },
  quick: {
    title: "Quick Write:",
    accent: "one task",
    lines: [
      "Pick Task 1 or Task 2: one question, at least 150 or 250 words.",
      "Write with no clock, or turn on a 20 or 40 minute timer.",
      "Your work saves as you type.",
    ],
    start: "Pick a task",
    parts: [2],
    active: 2,
  },
  relax: {
    title: "Relax:",
    accent: "your own question",
    lines: [
      "Paste any Task 1 or Task 2 question, with its chart if it has one.",
      "No countdown. A clock only counts up while you write.",
      "Your work saves as you type.",
    ],
    start: "Start writing",
    status: clock("00:00"),
    parts: [2],
    active: 2,
  },
};

const CHIPS = ["bg-field-amber", "bg-field-mint", "bg-field-lilac"];

const SAMPLE_TASK1 =
  "The chart below shows the percentage of households in owned and rented accommodation in England and Wales between 1918 and 2011.";
const SAMPLE_TASK2: Record<WritingMode, string> = {
  mock: "",
  practice: "",
  quick:
    "Some people think that studying online works just as well as studying in a classroom. To what extent do you agree or disagree?",
  relax:
    "Some people believe that technology has made our lives more complicated, while others think it has made life easier. Discuss both views and give your own opinion.",
};

/** A sample bar chart for the Task 1 question behind the card, drawn here so nothing is fetched. */
const SAMPLE_CHART = (() => {
  const years = ["1918", "1939", "1953", "1961", "1971", "1981", "1991", "2001", "2011"];
  const owned = [23, 32, 32, 42, 50, 58, 68, 69, 64];
  const w = 600;
  const h = 400;
  const left = 50;
  const base = 340;
  const step = (w - left - 20) / years.length;
  const bar = step / 3;
  const y = (v: number) => base - (v / 100) * 280;
  let bars = "";
  years.forEach((yr, i) => {
    const x = left + i * step + bar / 2;
    bars += `<rect x="${x}" y="${y(owned[i])}" width="${bar}" height="${base - y(owned[i])}" fill="#2f5597"/>`;
    bars += `<rect x="${x + bar}" y="${y(100 - owned[i])}" width="${bar}" height="${base - y(100 - owned[i])}" fill="#c55a11"/>`;
    bars += `<text x="${x + bar}" y="${base + 20}" font-size="12" text-anchor="middle" fill="#333">${yr}</text>`;
  });
  let grid = "";
  for (let v = 0; v <= 100; v += 20) {
    grid += `<line x1="${left}" x2="${w - 20}" y1="${y(v)}" y2="${y(v)}" stroke="#ddd"/>`;
    grid += `<text x="${left - 8}" y="${y(v) + 4}" font-size="12" text-anchor="end" fill="#333">${v}%</text>`;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial,sans-serif">` +
    `<rect width="${w}" height="${h}" fill="#fff"/>` +
    `<text x="${w / 2}" y="28" font-size="15" font-weight="bold" text-anchor="middle" fill="#222">Households by type of tenure, England and Wales</text>` +
    grid +
    bars +
    `<rect x="190" y="372" width="12" height="12" fill="#2f5597"/><text x="208" y="382" font-size="12" fill="#333">Owned</text>` +
    `<rect x="300" y="372" width="12" height="12" fill="#c55a11"/><text x="318" y="382" font-size="12" fill="#333">Rented</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
})();

/** The mode's writing screen, laid out as the mode lays it out, with a sample question and nothing to press. */
function ModeBackdrop({ mode }: { mode: WritingMode }) {
  const copy = COPY[mode];
  const examScreen = useExamScreenProps();
  const minWords = copy.active === 1 ? 150 : 250;
  return (
    <div
      inert
      aria-hidden="true"
      className="flex min-h-screen select-none flex-col bg-white md:h-dvh md:min-h-0 md:overflow-hidden dark:bg-neutral-900"
      {...examScreen}
    >
      <ExamHeader mode={mode} status={copy.status} submitLabel="Go to submission page" onSubmit={() => {}} onExit={() => {}} />

      <div className={examUi.partNote}>
        <p className="font-bold">Part {copy.active}</p>
        <p className="mt-1">
          You should spend about {copy.active === 1 ? "20" : "40"} minutes on this task. Write at least {minWords} words.
        </p>
      </div>

      <div className="mt-3 flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden">
        <div className="max-h-[42vh] w-full overflow-hidden border-b border-slate-200 px-3 pb-5 pt-1 text-slate-900 sm:px-5 md:max-h-none md:w-1/2 md:border-b-0 md:pb-6 dark:border-neutral-800 dark:text-neutral-100">
          <div className="exam-zoom">
            {copy.active === 1 ? (
              <WritingTask1Preview paper task1={{ image: SAMPLE_CHART, report: SAMPLE_TASK1 }} />
            ) : (
              <WritingTask2Preview paper task2={SAMPLE_TASK2[mode]} />
            )}
          </div>
        </div>

        <div className="relative hidden w-3 shrink-0 before:absolute before:inset-y-0 before:left-1/2 before:w-[2px] before:-translate-x-1/2 before:bg-[#535353] md:block dark:before:bg-neutral-400" />

        <div className={examUi.answerPane}>
          <div className="exam-answer min-h-[300px] w-full flex-1 rounded-[3px] border border-neutral-400 bg-white dark:border-neutral-600 dark:bg-neutral-900" />
          <div className="flex items-center justify-end gap-4 pt-2 text-sm text-slate-900 dark:text-neutral-100">
            <span>Words: 0</span>
          </div>
          {copy.parts.length > 1 && (
            <div className="hidden justify-end gap-1 py-4 md:flex">
              {[ArrowLeft, ArrowRight].map((Icon, i) => (
                <span
                  key={i}
                  className={`flex h-[55px] w-14 items-center justify-center text-white ${
                    i === 0 ? "bg-[#dddddd] dark:bg-neutral-800 dark:text-neutral-600" : "bg-black dark:bg-neutral-100 dark:text-black"
                  }`}
                >
                  <Icon className="size-7" strokeWidth={3} />
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 mt-3 flex h-[54px] shrink-0 border-t border-neutral-300 bg-white md:mt-0 dark:border-neutral-700 dark:bg-neutral-900">
        {copy.parts.map((part) => (
          <span
            key={part}
            className={`-mt-px flex min-w-0 flex-1 items-center gap-3 border-t-[3px] px-5 text-base ${
              part === copy.active
                ? "border-brand-blue-600 font-bold text-slate-900 dark:border-neutral-100 dark:text-neutral-100"
                : "border-transparent text-slate-600 dark:text-neutral-400"
            }`}
          >
            Part {part}
            {part !== copy.active && <span className="text-[13px] font-normal text-slate-500 dark:text-neutral-400">0 of 1</span>}
          </span>
        ))}
        <span className="flex w-[77px] shrink-0 items-center justify-center border-l border-neutral-300 bg-[#efefef] text-[#535353] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
          <CheckIcon strokeWidth={3} className="size-5" />
        </span>
      </div>
    </div>
  );
}

/** The "Before you start" card over the mode's screen, for a visitor who is not signed in. */
export function BeforeYouStart({ mode }: { mode: WritingMode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const copy = COPY[mode];

  const start = () => {
    const next = location.pathname + location.search;
    // Replace, so after sign-in the history holds the mode once and its WriteReady button needs one press.
    navigate(`/auth?mode=signup&next=${encodeURIComponent(next)}`, { replace: true });
  };
  // Back to the page they came from on this site; opened straight from a link, to the home page.
  const notNow = () => (location.key !== "default" ? navigate(-1) : navigate("/", { replace: true }));

  return (
    <>
      <ModeBackdrop mode={mode} />
      {/* Dimmed and only slightly soft, so the exam screen behind still reads as the real thing. */}
      <ModalCard open onClose={notNow} overlayClassName="bg-[rgb(22_20_46/0.55)] backdrop-blur-[1.5px]">
        <div className="w-full max-w-[480px] rounded-[24px] bg-ds-raised p-6 font-sans text-ds-ink shadow-[0_24px_64px_-24px_rgba(20,20,43,0.45)] sm:p-8 dark:border dark:border-ds-border">
          <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-ds-primary-text">Before you start</p>
          <ModalTitle className="m-0 mb-[18px] mt-[10px] font-display text-[clamp(1.5rem,5vw,1.75rem)] font-extrabold leading-[1.15] tracking-[-0.02em]">
            {copy.title} <em className="font-accent">{copy.accent}</em>
          </ModalTitle>
          <ModalDescription asChild>
            <ol className="m-0 mb-[26px] flex list-none flex-col gap-[12px] p-0">
              {copy.lines.map((line, i) => (
                <li key={line} className="flex gap-[12px] text-[15px] leading-[1.5] text-ds-ink-2">
                  <span
                    aria-hidden="true"
                    className={`grid size-[24px] flex-none place-items-center rounded-[7px] font-mono text-[12px] font-bold text-field-ink ${CHIPS[i]}`}
                  >
                    {i + 1}
                  </span>
                  {line}
                </li>
              ))}
            </ol>
          </ModalDescription>
          <div className="flex flex-wrap gap-[10px]">
            <button
              type="button"
              onClick={start}
              className="min-h-[52px] flex-1 cursor-pointer rounded-[14px] border-0 bg-ds-hero px-[20px] font-[inherit] text-[16px] font-bold text-white transition-colors hover:bg-ds-primary-hover focus-ring-ds focus-visible:ring-offset-2 focus-visible:ring-offset-ds-raised"
            >
              {copy.start}
            </button>
            <button
              type="button"
              onClick={notNow}
              className="min-h-[52px] cursor-pointer rounded-[14px] border border-ds-border bg-transparent px-[20px] font-[inherit] text-[16px] font-semibold text-ds-ink transition-colors hover:border-ds-border-hover hover:bg-ds-chip focus-ring-ds"
            >
              Not now
            </button>
          </div>
          <p className="m-0 mt-[14px] text-[13px] leading-[1.5] text-ds-subtle">
            {mode === "mock"
              ? "Mock exam is on paid plans: it marks both tasks, so it uses 2 reports. A free account starts with Quick write."
              : mode === "practice"
                ? "Practice is on paid plans. A free account starts with Quick write."
                : "You make a free account first, then come straight back to this screen."}
          </p>
        </div>
      </ModalCard>
    </>
  );
}

const LOCKED: Record<TwoTaskMode, Record<ModeLock, { title: string; accent: string; lines: string[] }>> = {
  mock: {
    plan: {
      title: "Mock exam is for",
      accent: "paid plans",
      lines: [
        "A mock exam marks Task 1 and Task 2, so it uses 2 reports.",
        "Your free report marks one task. Write it in Quick write or Relax.",
        "Any paid plan opens the mock exam.",
      ],
    },
    reports: {
      title: "A mock exam needs",
      accent: "2 reports",
      lines: [
        "It marks Task 1 and Task 2, one report each.",
        "You do not have 2 reports left this month, so it would stop before both tasks were marked.",
        "Quick write marks one task with one report.",
      ],
    },
  },
  practice: {
    plan: {
      title: "Practice is for",
      accent: "paid plans",
      lines: [
        "Practice gives you both tasks, with a plan before each one.",
        "Your free report marks one task. Write it in Quick write or Relax.",
        "Any paid plan, or bonus reports from a promo code, opens Practice.",
      ],
    },
    reports: { title: "", accent: "", lines: [] },
  },
};

/**
 * A signed-in student who cannot use this mode (src/lib/modeAccess.ts) sees
 * the same exam screen behind a card that says why, before writing anything,
 * with the way on: Quick write, or the plans.
 */
export function ModeLocked({ mode, lock }: { mode: TwoTaskMode; lock: ModeLock }) {
  const navigate = useNavigate();
  const location = useLocation();
  const copy = LOCKED[mode][lock];
  const back = () => (location.key !== "default" ? navigate(-1) : navigate("/dashboard", { replace: true }));

  return (
    <>
      <ModeBackdrop mode={mode} />
      <ModalCard open onClose={back} overlayClassName="bg-[rgb(22_20_46/0.55)] backdrop-blur-[1.5px]">
        <div className="w-full max-w-[480px] rounded-[24px] bg-ds-raised p-6 font-sans text-ds-ink shadow-[0_24px_64px_-24px_rgba(20,20,43,0.45)] sm:p-8 dark:border dark:border-ds-border">
          <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-ds-primary-text">{lock === "plan" ? "Paid plans" : "Not enough reports"}</p>
          <ModalTitle className="m-0 mb-[18px] mt-[10px] font-display text-[clamp(1.5rem,5vw,1.75rem)] font-extrabold leading-[1.15] tracking-[-0.02em]">
            {copy.title} <em className="font-accent">{copy.accent}</em>
          </ModalTitle>
          <ModalDescription asChild>
            <ul className="m-0 mb-[26px] flex list-none flex-col gap-[12px] p-0">
              {copy.lines.map((line, i) => (
                <li key={line} className="flex gap-[12px] text-[15px] leading-[1.5] text-ds-ink-2">
                  <span aria-hidden="true" className={`mt-[3px] size-[10px] flex-none rounded-full ${CHIPS[i]}`} />
                  {line}
                </li>
              ))}
            </ul>
          </ModalDescription>
          <div className="flex flex-wrap gap-[10px]">
            <Link
              to="/writing/quick"
              replace
              className="inline-flex min-h-[52px] flex-1 items-center justify-center rounded-[14px] bg-ds-hero px-[20px] text-[16px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover hover:text-white hover:no-underline focus-ring-ds"
            >
              Start a Quick write
            </Link>
            <Link
              to="/pricing"
              className="inline-flex min-h-[52px] items-center justify-center rounded-[14px] border border-ds-border px-[20px] text-[16px] font-semibold text-ds-ink no-underline transition-colors hover:border-ds-border-hover hover:bg-ds-chip hover:text-ds-ink hover:no-underline focus-ring-ds"
            >
              {lock === "plan" ? "See plans" : "Get more reports"}
            </Link>
          </div>
          <button
            type="button"
            onClick={back}
            className="mt-[14px] cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-[13px] text-ds-subtle underline-offset-2 hover:underline focus-ring-ds"
          >
            Go back
          </button>
        </div>
      </ModalCard>
    </>
  );
}
