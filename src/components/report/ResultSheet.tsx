import { useEffect, useState } from 'react';
import { Check, ChevronDown, Info, TrendingUp } from 'lucide-react';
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

function Row({ onClick, label, children }: { onClick?: () => void; label?: string; children: React.ReactNode }) {
  const cls = 'flex w-full items-center gap-3.5 px-5 py-3.5 text-left sm:gap-4 sm:px-6';
  if (!onClick) return <div className={cls}>{children}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`${cls} cursor-pointer border-0 bg-transparent transition-colors duration-150 hover:bg-[var(--bg-base)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]`}
    >
      {children}
    </button>
  );
}

/** How this report compares with the student's last one of the same task. */
export interface ResultCompare {
  /** "Task 1" or "Task 2": the task both reports are for. */
  task: string;
  /** The overall band now minus the overall band then. */
  delta: number;
  /** The overall band of the earlier report. */
  previous: number;
  /** Each criterion's change, where the earlier report had it. */
  criteria: Record<string, number>;
}

/** "+0.5", "-0.5" or "0.0", with a real minus sign so it reads in a screen reader. */
export function signedBand(delta: number): string {
  if (Math.abs(delta) < 0.01) return '0.0';
  return `${delta > 0 ? '+' : '\u2212'}${Math.abs(delta).toFixed(1)}`;
}

export function ResultSheet({
  criteria,
  overall,
  descriptor,
  bandGap,
  onSelectCriterion,
  compare,
}: {
  criteria: SheetCriterion[];
  overall: number;
  descriptor: string;
  bandGap?: string;
  /** Makes each criterion a button that opens its reason (the By criterion tab). */
  onSelectCriterion?: (key: string) => void;
  compare?: ResultCompare | null;
}) {
  // The one criterion that holds the band back, named only when there is one:
  // when two tie for lowest, or all are level, "fix this first" would be a guess.
  const lowest = Math.min(...criteria.map((c) => c.band));
  const lowestKeys = criteria.filter((c) => c.band === lowest).map((c) => c.key);
  const fixFirst = lowestKeys.length === 1 && lowest < Math.max(...criteria.map((c) => c.band)) ? lowestKeys[0] : null;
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
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <p className="m-0 w-fit rounded-full bg-white/15 px-3.5 py-1 text-sm font-semibold">{descriptor}</p>
          {compare && (
            <p
              className={`m-0 w-fit rounded-full px-3.5 py-1 text-sm font-semibold ${
                compare.delta > 0.01 ? 'bg-[var(--lime)] text-[#0f172a]' : 'bg-white/15 text-white'
              }`}
              title={`Your last ${compare.task} report was band ${compare.previous.toFixed(1)}. The AI's bands are estimates, so half a band can be noise.`}
            >
              {Math.abs(compare.delta) < 0.01 ? (
                <>Same as last {compare.task}</>
              ) : (
                <><span className="font-mono tabular-nums">{signedBand(compare.delta)}</span> vs last {compare.task}</>
              )}
              <span className="sr-only"> (band {compare.previous.toFixed(1)})</span>
            </p>
          )}
        </div>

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
              <li key={c.key} className="border-t border-[var(--border-color)] first:border-t-0">
                <Row
                  onClick={onSelectCriterion ? () => onSelectCriterion(c.key) : undefined}
                  label={onSelectCriterion ? `${c.name}: band ${c.band.toFixed(1)}. Show why.` : undefined}
                >
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] ${look.well}`}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold leading-snug text-[var(--text-primary)]">
                      {c.name}
                      {fixFirst === c.key && <span className="ml-1.5 text-sm font-semibold text-rose-700 dark:text-rose-400">· fix first</span>}
                    </span>
                    <span className="mt-2 block sm:hidden">{bar}</span>
                  </span>
                  <span className="hidden w-36 shrink-0 sm:block">{bar}</span>
                  <span className="w-12 shrink-0 text-right">
                    <span className="block font-mono text-2xl font-semibold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
                      {c.band.toFixed(1)}
                    </span>
                    {compare && c.key in compare.criteria && (
                      <span
                        className={`mt-1 block font-mono text-[0.6875rem] font-semibold leading-none tabular-nums ${
                          compare.criteria[c.key] > 0.01 ? 'text-emerald-700 dark:text-emerald-400'
                          : compare.criteria[c.key] < -0.01 ? 'text-rose-700 dark:text-rose-400'
                          : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {signedBand(compare.criteria[c.key])}
                        <span className="sr-only"> since your last {compare.task}</span>
                      </span>
                    )}
                  </span>
                </Row>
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
 * The report's priority fixes, one at a time: the first one not yet done is
 * the card, with a button that takes the student to where it shows in their
 * essay. The rest wait behind "Then: N more", where every step can be ticked
 * or unticked. Ticks are remembered on this device for this report and task,
 * and nowhere else.
 */
export function FixSteps({ fixes, storageKey, onShow }: { fixes: string[]; storageKey: string; onShow?: () => void }) {
  const [done, setDone] = useState<boolean[]>(() => readDone(storageKey, fixes.length));
  const [listOpen, setListOpen] = useState(false);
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
  const current = done.findIndex((d) => !d);
  const finished = current === -1;
  const rest = fixes.length - 1;

  return (
    <section aria-labelledby="fp-fixes" className="mt-4 rounded-[28px] border-2 border-[var(--ink-blue)] bg-[var(--bg-card)] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="fp-fixes" className="m-0 font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">
          {finished ? 'All fixes done' : 'Fix this first'}
        </h2>
        <p className="m-0 text-sm text-[var(--text-secondary)]" aria-live="polite">
          <span className="font-mono tabular-nums">{count}</span> of {fixes.length} done
        </p>
      </div>

      {finished ? (
        <p className="m-0 mt-3 text-base leading-relaxed text-[var(--text-primary)]">
          You have worked through every fix. Rewrite your essay with them, then check it again to see what moved.
        </p>
      ) : (
        <>
          {current === 0 && <span className="mt-3 inline-block rounded-full bg-[#ffdf8a] px-2.5 py-0.5 text-xs font-bold text-[#14132b]">Start here</span>}
          <p className="m-0 mt-2 font-display text-xl font-extrabold leading-snug tracking-[-0.01em] text-[var(--text-primary)]">{fixes[current]}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {onShow && (
              <button
                type="button"
                onClick={onShow}
                className="inline-flex h-11 cursor-pointer items-center rounded-full border-0 bg-[var(--ink-blue-solid)] px-5 text-[0.9375rem] font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
              >
                Find it in my essay
              </button>
            )}
            <button
              type="button"
              onClick={() => toggle(current)}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <Check className="size-4" aria-hidden="true" /> Mark done
            </button>
          </div>
        </>
      )}

      {(rest > 0 || finished) && (
        <>
          <button
            type="button"
            onClick={() => setListOpen((v) => !v)}
            aria-expanded={listOpen}
            aria-controls="fp-fix-list"
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <ChevronDown className={`size-4 transition-transform ${listOpen ? 'rotate-180' : ''} motion-reduce:transition-none`} aria-hidden="true" />
            {finished ? 'See all steps' : `Then: ${rest} more ${rest === 1 ? 'step' : 'steps'}`}
          </button>
          <ol id="fp-fix-list" hidden={!listOpen} className="m-0 mt-3 flex list-none flex-col gap-1 p-0">
            {fixes.map((fix, i) => (
              <li key={i}>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 hover:bg-[var(--bg-base)]">
                  <input
                    type="checkbox"
                    checked={done[i] ?? false}
                    onChange={() => toggle(i)}
                    className="mt-1 size-[18px] shrink-0 cursor-pointer accent-[var(--ink-blue)]"
                  />
                  <span className={`text-base leading-relaxed ${done[i] ? 'text-[var(--text-secondary)] line-through decoration-1' : 'text-[var(--text-primary)]'} ${i === current ? 'font-semibold' : ''}`}>
                    {fix}
                  </span>
                </label>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
