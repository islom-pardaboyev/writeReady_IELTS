import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { markMockTourSeen } from "@/lib/mockTour";

/**
 * A short guide to the Mock Exam screen, shown over the real screen the first
 * time a student presses Start test (as the real computer test shows its own
 * "how this screen works" before the clock). The clock waits until the student
 * finishes the guide or skips it.
 *
 * Each step points at an element marked `data-tour="<target>"` in Mock.tsx.
 * Shown on wide screens only: on a phone the layout is different and the
 * divider does not exist.
 */

type Place = "below" | "right" | "above" | "above-end" | "center";
interface Step {
  title: string;
  body: string;
  place: Place;
  target?: string;
}

const STEPS: Step[] = [
  {
    title: "Before you start",
    body: "A 30-second look at this screen. The clock waits until you finish the tour or skip it.",
    place: "center",
  },
  {
    title: "Your clock",
    body: "60 minutes for both parts. It can't be paused. It turns amber at 10 minutes left and red at 5.",
    place: "below",
    target: "timer",
  },
  {
    title: "The question",
    body: "Read the task and the chart here. Scroll this side if the question is long.",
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
    body: "Press it when you're done. At 00:00 your answers lock and are saved for you.",
    place: "above-end",
    target: "finish",
  },
];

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

export function MockTour({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  const finish = useCallback(() => {
    markMockTourSeen();
    onDone();
  }, [onDone]);

  // Follow the target while the layout settles (the chart loads, the window is resized).
  useLayoutEffect(() => {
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
  }, [s.target]);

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
    if (s.place === "right") card = { left: clampX(hole.left + hole.width + GAP + 2), top: Math.max(hole.top + 40, 120) };
    if (s.place === "above") card = { left: centreX, top: hole.top - GAP, transform: "translateY(-100%)" };
    if (s.place === "above-end")
      card = { left: clampX(hole.left + hole.width - CARD_W), top: hole.top - GAP, transform: "translateY(-100%)" };
  }

  const shade = "rgba(15, 23, 42, 0.62)";

  return (
    <div className="fixed inset-0 z-[60]">
      {hole ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-md ring-2 ring-brand-blue-500 transition-all duration-200 motion-reduce:transition-none"
          style={{ ...hole, boxShadow: `0 0 0 9999px ${shade}` }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0" style={{ background: shade }} />
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mock-tour-title"
        aria-describedby="mock-tour-body"
        className="absolute rounded-lg border border-slate-200 bg-white p-5 text-slate-900 shadow-xl dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
        style={{ width: CARD_W, ...card }}
      >
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-neutral-400">
          <span>{step === 0 ? "Mock Exam guide" : `${step} of ${STEPS.length - 1}`}</span>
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
        <p id="mock-tour-title" className="mt-2 text-[17px] font-bold">
          {s.title}
        </p>
        <p id="mock-tour-body" className="mt-1 text-[15px] leading-relaxed text-slate-600 dark:text-neutral-300">
          {s.body}
        </p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={finish}
            className="rounded text-sm text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 dark:text-neutral-400 dark:hover:text-neutral-100"
          >
            {step === 0 ? "Skip, start the clock" : "Skip tour"}
          </button>
          <div className="flex gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 dark:border-neutral-600 dark:text-neutral-200 dark:hover:border-neutral-500"
              >
                Back
              </button>
            )}
            <button
              ref={primaryRef}
              type="button"
              onClick={() => (last ? finish() : setStep(step + 1))}
              className="rounded-md bg-brand-blue-600 px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-900"
            >
              {step === 0 ? "Show me" : last ? "Start the clock" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
