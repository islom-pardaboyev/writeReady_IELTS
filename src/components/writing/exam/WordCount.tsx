import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "Words: N" under the answer box, with a short bar that fills towards the
 * task's minimum (150 or 250) while the student types. When the minimum is
 * reached the bar turns green and a tick appears, so the goal is visible
 * before they press Finish, not after.
 *
 * Not used in Mock: that mode copies the real test screen, which shows only
 * the number.
 */
export function WordCount({ count, min }: { count: number; min: number }) {
  const met = count >= min;
  const pct = Math.min(1, count / min) * 100;

  return (
    <span data-tour="words" className="inline-flex items-center gap-2" title={`At least ${min} words`}>
      <span
        aria-hidden="true"
        className="relative h-[4px] w-[44px] overflow-hidden rounded-full bg-slate-200 dark:bg-neutral-700"
      >
        <span
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-300 ease-out motion-reduce:transition-none",
            met ? "bg-emerald-600 dark:bg-emerald-400" : "bg-slate-400 dark:bg-neutral-500",
          )}
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="tabular-nums">Words: {count}</span>
      <span
        aria-hidden="true"
        className={cn(
          "grid size-4 place-items-center rounded-full bg-emerald-600 text-white transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none dark:bg-emerald-400 dark:text-neutral-900",
          met ? "scale-100 opacity-100" : "scale-50 opacity-0",
        )}
      >
        <Check className="size-3" strokeWidth={3} />
      </span>
      <span className="sr-only">{met ? `, at least ${min}` : `, ${min} needed`}</span>
    </span>
  );
}
