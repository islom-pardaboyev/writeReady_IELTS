import { useEffect, useState } from 'react';
import { Info, TrendingUp } from 'lucide-react';
import { Meter } from '../profile/parts';
import { CRITERION_LOOK, bandBar } from './criterionLook';

// The top of the feedback report (DESIGN.md, "Feedback report"): the overall
// band on an indigo field beside the four criteria, with what the next band
// needs as the criteria card's foot. The reason behind each band is in the
// report's "By criterion" tab, and the question is opened from the page header.

export interface SheetCriterion {
  key: string;
  name: string;
  band: number;
}

export function ResultSheet({
  criteria,
  overall,
  descriptor,
  bandGap,
}: {
  criteria: SheetCriterion[];
  overall: number;
  descriptor: string;
  bandGap?: string;
}) {
  // Where the band sits inside its whole-band step, so the card says how far
  // the next whole band is without claiming what the AI's note will name.
  const floor = Math.floor(overall);
  const nextWhole = Math.min(9, floor + 1);
  const stepFill = overall >= 9 ? 1 : overall - floor;

  return (
    <section aria-label="Your result" className="grid gap-4 lg:grid-cols-[5fr_7fr]">
      <div className="flex flex-col relative overflow-hidden rounded-[28px] bg-brand-700 p-6 text-white sm:p-8 dark:bg-brand-900">
        <p className="m-0 text-sm font-medium text-white/85">Estimated overall band</p>
        {/* The ± sits on the number itself: the band is an estimate, and it must never read as exact. */}
        <p className="m-0 mt-3 flex items-center gap-4 tabular-nums">
          <span className="orb-pop grid size-[8.5rem] shrink-0 place-items-center rounded-full bg-[#ffdf8a] font-display text-[4rem] font-extrabold leading-none tracking-[-0.05em] text-[#14132b] sm:size-[10rem] sm:text-[4.75rem]">{overall.toFixed(1)}</span>
          <span className="font-mono text-2xl font-semibold leading-none text-white/75">
            ±0.5<span className="sr-only"> (plus or minus half a band)</span>
          </span>
        </p>
        <p className="m-0 mt-3.5 w-fit rounded-full bg-white/15 px-3.5 py-1 text-sm font-semibold">{descriptor}</p>

        {overall < 9 && (
          <div className="mt-auto pt-7">
            <p className="m-0 mb-2 flex items-baseline justify-between gap-3 text-sm font-medium text-white/85">
              <span>Next whole band</span>
              <span className="font-mono tabular-nums">{floor.toFixed(1)} to {nextWhole.toFixed(1)}</span>
            </p>
            <Meter
              value={stepFill}
              label={`Band ${overall.toFixed(1)}, ${(nextWhole - overall).toFixed(1)} below band ${nextWhole}`}
              className="bg-white"
              trackClassName="bg-white/25"
            />
          </div>
        )}
        {/* Right under the number, so a student who reads only the band still sees it. */}
        <p role="note" className="m-0 mt-4 flex items-start gap-2 text-xs leading-relaxed text-white/85">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          AI estimate: your real band can be half a band higher or lower.
        </p>
      </div>

      <div className="flex flex-col overflow-hidden rounded-[28px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <ul className="m-0 list-none p-0">
          {criteria.map((c) => {
            const look = CRITERION_LOOK[c.key] ?? CRITERION_LOOK.taskAchievement;
            const Icon = look.icon;
            const bar = (
              <Meter value={c.band / 9} label={`${c.name}: band ${c.band.toFixed(1)} of 9`} className={bandBar(c.band)} />
            );
            return (
              <li key={c.key} className="flex items-center gap-3.5 border-t border-[var(--border-color)] px-5 py-3.5 first:border-t-0 sm:gap-4 sm:px-6">
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] ${look.well}`}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold leading-snug text-[var(--text-primary)]">{c.name}</span>
                  <span className="mt-2 block sm:hidden">{bar}</span>
                </span>
                <span className="hidden w-36 shrink-0 sm:block">{bar}</span>
                <span className="w-12 shrink-0 text-right font-mono text-2xl font-semibold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
                  {c.band.toFixed(1)}
                </span>
              </li>
            );
          })}
        </ul>

        {bandGap && (
          <div className="mt-auto flex items-start gap-3 border-t border-[var(--border-color)] bg-[var(--bg-tint)] px-5 py-4 sm:px-6">
            <TrendingUp className="mt-0.5 size-[18px] shrink-0 text-[var(--gold)]" aria-hidden="true" />
            <p className="m-0 text-base leading-relaxed text-[var(--text-primary)]">{bandGap}</p>
          </div>
        )}
      </div>
    </section>
  );
}

function readDone(key: string, count: number): boolean[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.from({ length: count }, (_, i) => saved[i] === true);
  } catch {
    return Array.from({ length: count }, () => false);
  }
}

/**
 * The report's three priority fixes as a checklist. Ticks are remembered on
 * this device for this report and task, and nowhere else.
 */
export function FixChecklist({ fixes, storageKey }: { fixes: string[]; storageKey: string }) {
  const [done, setDone] = useState<boolean[]>(() => readDone(storageKey, fixes.length));
  useEffect(() => setDone(readDone(storageKey, fixes.length)), [storageKey, fixes.length]);

  const toggle = (i: number) => {
    setDone((prev) => {
      const next = prev.map((d, j) => (j === i ? !d : d));
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* private window or storage full: the tick lasts for this visit */
      }
      return next;
    });
  };

  if (fixes.length === 0) return null;
  const count = done.filter(Boolean).length;

  return (
    <section aria-labelledby="fp-fixes" className="mt-4 overflow-hidden rounded-[28px] border border-[var(--border-color)] bg-[var(--bg-card)]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pb-3.5 pt-[1.125rem] sm:px-6">
        <h2 id="fp-fixes" className="m-0 font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">Fix these first</h2>
        <p className="text-sm text-[var(--text-secondary)]" aria-live="polite">
          <span className="font-mono tabular-nums">{count}</span> of {fixes.length} done
        </p>
      </div>
      <ol className="m-0 list-none p-0">
        {fixes.map((fix, i) => (
          <li key={i} className="border-t border-[var(--border-color)]">
            <label className="flex cursor-pointer items-start gap-4 px-5 py-4 transition-colors duration-150 hover:bg-[var(--bg-base)] sm:px-6">
              <input
                type="checkbox"
                checked={done[i] ?? false}
                onChange={() => toggle(i)}
                className="mt-1 size-[18px] shrink-0 cursor-pointer accent-[var(--ink-blue)]"
              />
              <span className="min-w-0">
                {i === 0 && <span className="mb-1 inline-block rounded-full bg-[#ffdf8a] px-2.5 py-0.5 text-xs font-bold text-[#14132b]">Start here</span>}
                <span
                  className={`block text-base leading-relaxed transition-colors duration-200 ${
                    done[i] ? 'text-[var(--text-secondary)] line-through decoration-1' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {fix}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ol>
    </section>
  );
}
