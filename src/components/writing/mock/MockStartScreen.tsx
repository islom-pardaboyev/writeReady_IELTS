import { useState, type MouseEvent } from "react";
import { RefreshCw } from "lucide-react";
import { ModeBrand } from "@/components/writing/ModeBrand";
import { ModeMenu } from "@/components/writing/ModeMenu";
import WritingTask1Preview from "@/components/writingTask1Preview/WritingTask1Preview";
import WritingTask2Preview from "@/components/writingTask2Preview/WritingTask2Preview";
import type { ChartStatus } from "@/lib/task1Chart";

/**
 * What a student reads before the Mock Exam clock starts: the rules, and the
 * two questions they are about to get, each with a button to swap it for
 * another (one they have already written, say). The clock and the answer
 * boxes only start with "Start test".
 */
export function MockStartScreen({
  onStart,
  onSwap,
  task1,
  chartStatus,
  onRetryChart,
  task2,
  confirmLeave,
  source,
  feedbackNote,
}: {
  /** `fullscreen` is the student's choice; it is always false on a phone. */
  onStart: (fullscreen: boolean) => void;
  /** Draws another question for that part. Left out when the questions are fixed (a WriteReady Reports exam). */
  onSwap?: (part: 1 | 2) => void;
  task1: { report: string; image: string } | null;
  chartStatus: ChartStatus;
  onRetryChart: () => void;
  task2: string | null;
  confirmLeave: (e: MouseEvent) => void;
  /** Where the questions come from, shown under the heading (a WriteReady Reports exam). */
  source?: string;
  /** Said before they start when this student cannot get the exam marked. */
  feedbackNote?: string;
}) {
  const [fullscreen, setFullscreen] = useState(true);
  // Spoken to a screen reader: the question changes without the page moving.
  const [swapped, setSwapped] = useState("");

  const start = () => onStart(fullscreen && window.matchMedia("(min-width: 768px)").matches);
  const swap = (part: 1 | 2) => {
    onSwap?.(part);
    setSwapped(`A different Part ${part} question is shown.`);
  };

  const swapButton = (part: 1 | 2) => (
    <button
      type="button"
      onClick={() => swap(part)}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 focus-ring-exam dark:border-neutral-600 dark:text-neutral-300 dark:hover:border-neutral-500 dark:hover:text-neutral-100"
    >
      <RefreshCw aria-hidden="true" className="size-3.5" />
      Different Part {part}
    </button>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100 text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
        <ModeBrand label="Mock Exam" confirmLeave={confirmLeave} />
        <ModeMenu current="mock" tone="slate" confirmLeave={confirmLeave} />
      </div>

      <main className="flex flex-1 justify-center p-4 sm:py-8">
        <div className="h-fit w-full max-w-[720px] rounded border border-slate-300 bg-white px-6 py-8 sm:px-10 sm:py-9 dark:border-neutral-700 dark:bg-neutral-900">
          <h1 className="text-2xl font-bold">Academic Writing mock exam</h1>
          <p className="mt-1.5 text-[15px] text-slate-600 dark:text-neutral-400">
            Read this first. The clock starts only when you press Start test.
          </p>
          {source && (
            <p className="mt-3 rounded border border-brand-blue-200 bg-brand-blue-50 px-4 py-2.5 text-[15px] leading-relaxed text-brand-blue-900 dark:border-brand-blue-800 dark:bg-brand-blue-950/40 dark:text-brand-blue-200">
              {source}
            </p>
          )}

          {feedbackNote && (
            <p className="mt-3 rounded border border-amber-300 bg-amber-50 px-4 py-2.5 text-[15px] leading-relaxed text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
              {feedbackNote}
            </p>
          )}

          <ul className="mt-5 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-600 dark:text-neutral-400">
            <li>You have 60 minutes for both parts. Part 2 counts twice as much as Part 1.</li>
            <li>The clock cannot be paused, and the questions cannot be changed once you start.</li>
            <li>You can move between Part 1 and Part 2 at any time.</li>
            <li>At 0 minutes your answers lock and are saved for you.</li>
          </ul>

          {([1, 2] as const).map((part) => (
            <section key={part} aria-labelledby={`start-part-${part}`} className="mt-7 border-t border-slate-300 pt-5 dark:border-neutral-700">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div>
                  <h2 id={`start-part-${part}`} className="text-[15px] font-bold">
                    Part {part}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-neutral-400">
                    About {part === 1 ? 20 : 40} minutes. At least {part === 1 ? 150 : 250} words.
                  </p>
                </div>
                {onSwap && (part === 1 ? task1 : task2) && swapButton(part)}
              </div>
              <div className="mt-4">
                {part === 1 && task1 ? (
                  <WritingTask1Preview
                    paper
                    task1={task1}
                    chartStatus={chartStatus}
                    onRetryChart={onRetryChart}
                  />
                ) : part === 2 && task2 ? (
                  <WritingTask2Preview paper task2={task2} />
                ) : (
                  <p className="text-sm text-slate-500 dark:text-neutral-400">No question available yet.</p>
                )}
              </div>
            </section>
          ))}

          <p className="mt-7 rounded border border-amber-300 bg-amber-50 px-4 py-3 text-[15px] leading-relaxed text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
            <strong>There is no going back once you start.</strong> The questions stay the same, the clock cannot be
            paused, and the mode menu is hidden until you finish.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-x-5 gap-y-4 border-t border-slate-300 pt-6 dark:border-neutral-700">
            <label className="hidden cursor-pointer items-center gap-2 text-sm text-slate-600 md:flex dark:text-neutral-400">
              <input
                type="checkbox"
                checked={fullscreen}
                onChange={(e) => setFullscreen(e.target.checked)}
                className="size-4 accent-[var(--ink-blue)]"
              />
              Open in full screen
            </label>
            <button
              type="button"
              onClick={start}
              className="ml-auto inline-flex h-11 items-center justify-center rounded-md bg-brand-blue-600 px-7 text-sm font-bold text-white transition-colors hover:bg-brand-blue-700 focus-ring-exam focus-visible:ring-offset-2"
            >
              Start test
            </button>
          </div>
          <p role="status" className="sr-only">
            {swapped}
          </p>
        </div>
      </main>
    </div>
  );
}
