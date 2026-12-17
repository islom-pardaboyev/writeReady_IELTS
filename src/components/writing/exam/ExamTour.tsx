import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { markTourSeen, type TourMode } from "@/lib/examTour";

/**
 * A short guide to a writing mode's screen, shown over the real screen the
 * first time a student opens it (as the real computer test shows its own "how
 * this screen works" before the clock). The clock waits until the student
 * finishes the guide or skips it.
 *
 * Each step points at an element marked `data-tour="<target>"` in the mode's
 * page (or, for ☰ Options, in ExamHeader.tsx). Shown on wide screens only: on
 * a phone the layout is different and the divider does not exist.
 */

type Place = "below" | "below-end" | "right" | "above" | "above-end" | "center" | "auto";
export interface TourStep {
  title: string;
  body: string;
  place: Place;
  target?: string;
}

const MOCK_STEPS: TourStep[] = [
  {
    title: "Before you start",
    body: "A 30-second look at this screen. The clock waits until you finish the tour or skip it.",
    place: "center",
  },
  {
    title: "Your clock",
    body: "60 minutes for both parts. It can't be paused. It turns red when 5 minutes are left.",
    place: "below",
    target: "timer",
  },
  {
    title: "Options",
    body: "Open ☰ for the red Go to submission page, contrast (black, white or yellow), text size and font, and to go to another mode.",
    place: "below-end",
    target: "options",
  },
  {
    title: "The question",
    body: "Read the task and the chart here. Select words and right-click to highlight them or add a note, as on the real test. Right-click a highlight to clear it.",
    place: "right",
    target: "question",
  },
  {
    title: "Make room",
    body: "Drag this line to give the question or your answer more space.",
    place: "right",
    target: "divider",
  },
  {
    title: "Word count",
    body: "Counts as you type. Part 1 needs at least 150 words, Part 2 at least 250.",
    place: "above",
    target: "words",
  },
  {
    title: "Part 1 and Part 2",
    body: "Switch between the parts at any time. What you wrote in each one stays.",
    place: "above",
    target: "parts",
  },
  {
    title: "Finish",
    body: "Press it to review your answers and submit. At 00:00 your answers lock and are saved for you.",
    place: "above-end",
    target: "finish",
  },
];

const intro = (screen: string): TourStep => ({
  title: "Before you start",
  body: `A 30-second look at the ${screen} screen. The clock waits until you finish the tour or skip it.`,
  place: "center",
});
const OPTIONS: TourStep = MOCK_STEPS.find((s) => s.target === "options")!;
const DIVIDER: TourStep = MOCK_STEPS.find((s) => s.target === "divider")!;
const question = (body: string): TourStep => ({ title: "The question", body, place: "right", target: "question" });
const words = (body: string): TourStep => ({ title: "Word count", body, place: "above", target: "words" });
const MARKING = "Select words and right-click to highlight them or add a note. Right-click a highlight to clear it.";

const PRACTICE_STEPS: TourStep[] = [
  intro("Practice"),
  {
    title: "Your clock",
    body: "Time on the part you are writing, with the time the exam suggests. Nothing happens when you pass it.",
    place: "below",
    target: "timer",
  },
  OPTIONS,
  question(`Read the task here. ${MARKING} Plan your answer under it.`),
  DIVIDER,
  words("Counts as you type. Part 1 needs at least 150 words, Part 2 at least 250."),
  {
    title: "Part 1 and Part 2",
    body: "Practice both parts here. What you wrote in each one stays.",
    place: "above",
    target: "parts",
  },
  {
    title: "Finish",
    body: "Press it to review your answers, save them as a PDF and get AI feedback.",
    place: "above-end",
    target: "finish",
  },
];

const QUICK_STEPS: TourStep[] = [
  intro("Quick Write"),
  {
    title: "Your clock",
    body: "Counts down if you chose a time limit, and turns red at 5 minutes. At 0 you can keep writing.",
    place: "below",
    target: "timer",
  },
  OPTIONS,
  question(`One question, one part. ${MARKING}`),
  DIVIDER,
  words("Counts as you type. Aim for the minimum shown above the question."),
  {
    title: "Finish",
    body: "Press it to review your answer, save it as a PDF and get AI feedback.",
    place: "above-end",
    target: "finish",
  },
];

const RELAX_STEPS: TourStep[] = [
  intro("Relax"),
  {
    title: "Your clock",
    body: "No time limit. It only shows how long you have been writing.",
    place: "below",
    target: "timer",
  },
  OPTIONS,
  question(`Your own question. ${MARKING}`),
  DIVIDER,
  words("Counts as you type. Aim for the minimum shown above the question."),
  {
    title: "Finish",
    body: "Press it to review your answer, save it as a PDF and get AI feedback.",
    place: "above-end",
    target: "finish",
  },
];

// The dashboard's first-visit guide. Steps whose part is not on screen (a phone
// hides the sidebar, a new student has no trend chart yet) are dropped when it opens.
const DASHBOARD_STEPS: TourStep[] = [
  {
    title: "Welcome to WriteReady",
    body: "A 30-second look at your dashboard, so you know where everything is.",
    place: "center",
  },
  {
    title: "Menu",
    body: "Every page is here: the four writing modes, your results, vocabulary, the level test and your account.",
    place: "right",
    target: "sidebar",
  },
  {
    title: "Write an essay",
    body: "New essay opens Practice, the quickest way to start. Ask AI answers questions about IELTS writing.",
    place: "below-end",
    target: "new-essay",
  },
  {
    title: "Your band",
    body: "Your estimated band, worked out from your recent AI reports, with your weakest criterion.",
    place: "auto",
    target: "band",
  },
  {
    title: "Your next step",
    body: "The one thing to practise next, picked from your reports. It updates after every essay.",
    place: "auto",
    target: "next",
  },
  {
    title: "Four ways to write",
    body: "Mock Exam is the full 60 minutes. Practice, Quick Write and Relax are lighter. Not sure where to begin? Take the level test.",
    place: "auto",
    target: "modes",
  },
  {
    title: "Your reports",
    body: "Your AI feedback reports are listed here. Open one to see your band for each criterion and your sentences marked.",
    place: "auto",
    target: "reports",
  },
  {
    title: "Your streak",
    body: "Finish one essay a day to keep your week going.",
    place: "auto",
    target: "activity",
  },
  {
    title: "Band trend",
    body: "Your band over time, against your target. It appears after your first report.",
    place: "auto",
    target: "trend",
  },
];

const STEPS_BY_MODE: Record<TourMode, { label: string; steps: TourStep[] }> = {
  dashboard: { label: "Dashboard guide", steps: DASHBOARD_STEPS },
  mock: { label: "Mock Exam guide", steps: MOCK_STEPS },
  practice: { label: "Practice guide", steps: PRACTICE_STEPS },
  quick: { label: "Quick Write guide", steps: QUICK_STEPS },
  relax: { label: "Relax guide", steps: RELAX_STEPS },
};

const CARD_W = 340;
const GAP = 14;
const EDGE = 16;
const PAD = 6;

function measure(target: string | undefined): DOMRect | null {
  if (!target) return null;
  const els = [...document.querySelectorAll(`[data-tour="${target}"]`)];
  const rects = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
  if (!rects.length) return null;
  const l = Math.min(...rects.map((r) => r.left));
  const t = Math.min(...rects.map((r) => r.top));
  const r = Math.max(...rects.map((x) => x.right));
  const b = Math.max(...rects.map((x) => x.bottom));
  return new DOMRect(l, t, r - l, b - t);
}

const sameRect = (a: DOMRect | null, b: DOMRect | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

export function ExamTour({ mode, onDone }: { mode: TourMode; onDone: () => void }) {
  const { label, steps: ALL_STEPS } = STEPS_BY_MODE[mode];
  const isDashboard = mode === "dashboard";
  // Fixed when the guide opens: the dashboard drops the parts it cannot show.
  const [STEPS] = useState(() => (isDashboard ? ALL_STEPS.filter((x) => !x.target || measure(x.target)) : ALL_STEPS));
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  const finish = useCallback(() => {
    markTourSeen(mode);
    onDone();
  }, [mode, onDone]);

  // Follow the target while the layout settles (the chart loads, the window is resized).
  useLayoutEffect(() => {
    // A part below the fold (the dashboard is a long page) is scrolled into view first.
    if (isDashboard && s.target) {
      const el = document.querySelector(`[data-tour="${s.target}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top < 60 || r.bottom > window.innerHeight - 20) {
          const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
        }
      }
    }
    let frame = 0;
    const update = () => {
      const next = measure(s.target);
      setRect((prev) => (sameRect(prev, next) ? prev : next));
    };
    update();
    const loop = () => {
      update();
      frame = window.setTimeout(loop, 250);
    };
    frame = window.setTimeout(loop, 250);
    window.addEventListener("resize", update);
    return () => {
      window.clearTimeout(frame);
      window.removeEventListener("resize", update);
    };
  }, [s.target, isDashboard]);

  useEffect(() => {
    primaryRef.current?.focus();
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish]);

  const hole = rect && {
    left: rect.left - PAD,
    top: rect.top - PAD,
    width: rect.width + PAD * 2,
    height: rect.height + PAD * 2,
  };

  const vw = window.innerWidth;
  const clampX = (x: number) => Math.min(vw - CARD_W - EDGE, Math.max(EDGE, x));
  let card: CSSProperties = { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  if (hole) {
    const centreX = clampX(hole.left + hole.width / 2 - CARD_W / 2);
    if (s.place === "below") card = { left: centreX, top: hole.top + hole.height + GAP };
    if (s.place === "below-end") card = { left: clampX(hole.left + hole.width - CARD_W), top: hole.top + hole.height + GAP };
    if (s.place === "right") card = { left: clampX(hole.left + hole.width + GAP + 2), top: Math.max(hole.top + 40, 120) };
    if (s.place === "above") card = { left: centreX, top: hole.top - GAP, transform: "translateY(-100%)" };
    if (s.place === "auto") {
      // Below the part if the card fits there, else above it, else pinned to the bottom of the window.
      const CARD_H = 230;
      const vh = window.innerHeight;
      if (hole.top + hole.height + GAP + CARD_H <= vh) card = { left: centreX, top: hole.top + hole.height + GAP };
      else if (hole.top - GAP - CARD_H >= 0) card = { left: centreX, top: hole.top - GAP, transform: "translateY(-100%)" };
      else card = { left: centreX, bottom: EDGE };
    }
    if (s.place === "above-end")
      card = { left: clampX(hole.left + hole.width - CARD_W), top: hole.top - GAP, transform: "translateY(-100%)" };
  }

  const shade = "rgba(2, 6, 23, 0.72)";

  return (
    <div className="fixed inset-0 z-[60]">
      {hole ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-md ring-2 ring-brand-blue-500 dark:ring-brand-blue-400 dark:outline dark:outline-2 dark:outline-offset-2 dark:outline-white/40 transition-[top,left,width,height] duration-200 motion-reduce:transition-none"
          style={{ ...hole, boxShadow: `0 0 0 9999px ${shade}` }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0" style={{ background: shade }} />
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="exam-tour-title"
        aria-describedby="exam-tour-body"
        className="absolute rounded-lg border border-slate-200 bg-white p-5 text-slate-900 shadow-xl dark:border-white/30 dark:bg-neutral-800 dark:text-neutral-100 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_20px_50px_rgba(0,0,0,0.6)]"
        style={{ width: CARD_W, ...card }}
      >
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-neutral-400">
          <span>{step === 0 ? label : `${step} of ${STEPS.length - 1}`}</span>
          <span aria-hidden="true" className="flex gap-1.5">
            {STEPS.slice(1).map((_, i) => (
              <span
                key={i}
                className={`size-1.5 rounded-full ${
                  i + 1 === step ? "bg-brand-blue-600 dark:bg-brand-blue-400" : "bg-slate-300 dark:bg-neutral-600"
                }`}
              />
            ))}
          </span>
        </div>
        <p id="exam-tour-title" className="mt-2 text-[17px] font-bold">
          {s.title}
        </p>
        <p id="exam-tour-body" className="mt-1 text-[15px] leading-relaxed text-slate-600 dark:text-neutral-300">
          {s.body}
        </p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={finish}
            className="rounded text-sm text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline focus-ring-exam dark:text-neutral-400 dark:hover:text-neutral-100"
          >
            {step === 0 && !isDashboard ? "Skip, start the clock" : "Skip tour"}
          </button>
          <div className="flex gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 focus-ring-exam dark:border-neutral-600 dark:text-neutral-200 dark:hover:border-neutral-500"
              >
                Back
              </button>
            )}
            <button
              ref={primaryRef}
              type="button"
              onClick={() => (last ? finish() : setStep(step + 1))}
              className="rounded-md bg-brand-blue-600 px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-700 focus-ring-exam focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-900"
            >
              {step === 0 ? "Show me" : last ? (isDashboard ? "Got it" : "Start the clock") : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
