import { useEffect, useId, useRef } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import { MIN_WORDS } from "@/lib/wordCount";

/*
 * "Review your answers", the page the real computer test shows before
 * submitting: each part with whether it is answered, a click on a part goes
 * back to it, and Submit hands the answers in. Shown full screen inside the
 * writing screen, so it takes the chosen contrast and font.
 */

export interface ReviewPart {
  part: 1 | 2;
  words: number;
}

export function ExamReview({
  parts,
  note,
  submitLabel,
  submitting,
  onGoTo,
  onBack,
  onSubmit,
}: {
  parts: ReviewPart[];
  /** One line above the list, e.g. the time left and that answers lock. */
  note?: string;
  submitLabel: string;
  submitting?: boolean;
  onGoTo: (part: 1 | 2) => void;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => titleRef.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[200] overflow-y-auto bg-white text-black dark:bg-neutral-900 dark:text-neutral-100"
    >
      <div className="relative flex h-16 items-start justify-center">
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className="mt-[21px] text-[27.2px] leading-none outline-none">
          Review your answers
        </h2>
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to the test"
          className="absolute right-0 top-0 flex size-16 items-center justify-center bg-black/5 transition-colors hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 dark:bg-white/10 dark:hover:bg-white/15"
        >
          <X aria-hidden="true" className="size-7" strokeWidth={3.5} />
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-[700px] flex-col gap-4 px-4 pb-10 pt-2">
        {note && <p className="text-base leading-relaxed">{note}</p>}

        <ul className="overflow-hidden rounded-[5px] border border-[#c1c1c1] dark:border-neutral-600">
          {parts.map(({ part, words }) => {
            const min = MIN_WORDS[part];
            const answered = words > 0;
            const short = answered && words < min;
            return (
              <li key={part} className="border-b border-[#c1c1c1] last:border-b-0 dark:border-neutral-600">
                <button
                  type="button"
                  onClick={() => onGoTo(part)}
                  className="flex h-[75px] w-full items-center gap-5 bg-white px-8 text-left text-[17.6px] transition-colors hover:bg-[#e6e6e6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 dark:bg-neutral-900 dark:hover:bg-neutral-800"
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-8 shrink-0 items-center justify-center border-2 text-base font-bold ${
                      answered
                        ? "border-black bg-black text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-black"
                        : "border-[#9a9a9a] text-[#6b6b6b] dark:border-neutral-500 dark:text-neutral-400"
                    }`}
                  >
                    {answered ? <Check className="size-4" strokeWidth={4} /> : part}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-bold">Part {part}</span>
                    <span className="block text-[15px] text-neutral-600 dark:text-neutral-400">
                      {!answered
                        ? "Not answered"
                        : `Answered · ${words} words${short ? ` (under ${min})` : ""}`}
                    </span>
                  </span>
                  {short && (
                    <span className="text-[15px] font-semibold text-red-600 dark:text-red-400">Short</span>
                  )}
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0" strokeWidth={3} />
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onBack}
            className="h-12 rounded-[4px] border border-[#595959] px-6 text-base transition-colors hover:bg-[#e6e6e6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 dark:border-neutral-500 dark:hover:bg-neutral-800"
          >
            Back to the test
          </button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={submitting}
            aria-busy={submitting}
            className="h-12 rounded-[4px] bg-[#e31837] px-6 text-base font-semibold text-white transition-colors hover:bg-[#c8102e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e31837] focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
