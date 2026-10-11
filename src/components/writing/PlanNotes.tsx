import { useId } from "react";
import { ChevronDown } from "lucide-react";
import type { PlanLines } from "@/lib/planNotes";

// The labels and hints have to suit every question of the task: charts, tables,
// maps and processes for Task 1; opinion, discussion, problem-solution and
// advantages-disadvantages essays for Task 2. So they name the job of each
// line, not a chart type or an essay type.
const LINES: Record<1 | 2, { label: string; hint: string }[]> = {
  1: [
    { label: "Overview", hint: "The big picture in one sentence: the main trend, change or overall process" },
    { label: "Key features", hint: "What stands out: the highest, the lowest, the biggest change, the main stages" },
    { label: "Details", hint: "The figures, places or steps to mention, and how you will group them" },
  ],
  2: [
    { label: "Your answer", hint: "Your opinion or direct answer to the question, in one sentence" },
    { label: "Main idea 1", hint: "Your first point, with a reason or an example" },
    { label: "Main idea 2", hint: "Your second point, with a reason or an example" },
  ],
};

/**
 * The planning box under the question in Practice Mode, Quick Write and Relax. The student writes it
 * themselves: nothing here is generated, marked, or sent with the essay. It is
 * folded until asked for, so the chart keeps its room on a small screen.
 */
export function PlanNotes({
  task,
  lines,
  onChange,
  open,
  onToggle,
  paper = false,
}: {
  task: 1 | 2;
  lines: PlanLines;
  onChange: (index: 0 | 1 | 2, text: string) => void;
  open: boolean;
  onToggle: () => void;
  /** Relax: set like the question beside it, a ruled section with no box round it. */
  paper?: boolean;
}) {
  const id = useId();
  const filled = lines.filter((l) => l.trim() !== "").length;

  return (
    <div
      className={
        paper
          ? "mt-6 border-t border-slate-300 pt-2 dark:border-neutral-700"
          : "mt-4 rounded-xl border border-dashed border-slate-300 bg-amber-50/40 dark:border-neutral-700 dark:bg-neutral-950"
      }
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`${id}-lines`}
        className={`flex w-full items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 ${paper ? "rounded py-2" : "rounded-xl px-4 py-2.5"}`}
      >
        <span className={paper ? "text-[15px] font-bold text-slate-900 dark:text-neutral-100" : "text-xs font-semibold text-slate-900 dark:text-neutral-100"}>
          Plan your answer
          {!open && filled > 0 && <span className="ml-2 font-normal text-slate-500 dark:text-neutral-400">{filled} of 3 filled in</span>}
        </span>
        <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-neutral-400">
          <span className="max-sm:hidden">Only for you. It is not marked or sent anywhere.</span>
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <div id={`${id}-lines`} className={paper ? "pb-1" : "px-4 pb-3"}>
          {LINES[task].map((line, i) => (
            <div key={line.label} className={`flex items-center gap-3 border-t py-1.5 dark:border-neutral-800 ${paper ? "border-slate-200" : "border-amber-200/60"}`}>
              <label htmlFor={`${id}-${i}`} className={`w-24 shrink-0 text-xs font-semibold ${paper ? "text-slate-700 dark:text-neutral-300" : "text-amber-800 dark:text-amber-300"}`}>
                {line.label}
              </label>
              <input
                id={`${id}-${i}`}
                type="text"
                value={lines[i]}
                maxLength={300}
                onChange={(e) => onChange(i as 0 | 1 | 2, e.target.value)}
                placeholder={line.hint}
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 rounded bg-transparent px-1 py-1 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-brand-blue-500 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
