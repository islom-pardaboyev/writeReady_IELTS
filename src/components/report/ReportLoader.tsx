import type { CSSProperties } from 'react';
import { Info, TrendingUp } from 'lucide-react';
import { bandLabel } from '@shared/bandScore';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { Meter } from '@/components/profile/parts';
import { REPORT_STEPS, SCORE_ONLY_STEPS, stepWeights, type ReportProgress } from '@/lib/reportStream';
import { CRITERION_LOOK, bandBar } from './criterionLook';
import { FixChecklist } from './ResultSheet';

// What the feedback page shows while the AI writes the report (DESIGN.md,
// "Feedback report (student)", the loader). The report fills in where it will
// stand: the band and the four criteria the moment they are marked, the three
// fixes the moment they are written, while the rest is still coming. The
// layout is the finished report's own (ResultSheet, then FixChecklist), so
// when the last part arrives the page changes in place instead of jumping.
//
// Everything shown here is read from the reply as it streams
// (src/lib/reportStream.ts). Nothing is estimated except the percent, which
// moves with the length of the reply and never claims a part is finished
// before the next one has started.

export interface LoaderCriterion {
  key: string;
  name: string;
}

export function ReportLoader({
  progress,
  criteria,
  fixesStorageKey,
}: {
  progress: ReportProgress;
  criteria: LoaderCriterion[];
  /** The same key the finished report's checklist uses, so a tick made now is still there after. */
  fixesStorageKey: string;
}) {
  const { scores, scoreOnly } = progress;

  return (
    <div>
      <Header progress={progress} />

      <section aria-label="Your result" className="mt-4 grid gap-4 lg:grid-cols-[5fr_7fr]">
        <BandCard overall={scores?.overall ?? null} />
        <div className="flex flex-col overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)]">
          <ul className="m-0 list-none p-0">
            {criteria.map((c, i) => {
              const look = CRITERION_LOOK[c.key] ?? CRITERION_LOOK.taskAchievement;
              const Icon = look.icon;
              const band = scores ? (scores[c.key as keyof typeof scores] as number) : null;
              const bar = band === null
                ? <span className="block h-2 rounded-full bg-[var(--border-color)] dark:bg-[var(--border-strong)]" />
                : <Meter value={band / 9} label={`${c.name}: band ${band.toFixed(1)} of 9`} className={bandBar(band)} />;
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
                    {band === null ? (
                      <span className="ml-auto block h-6 w-9 animate-pulse rounded-[8px] bg-[var(--border-color)] dark:bg-[var(--border-strong)] motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <span className="fp-reveal block" style={{ animationDelay: `${i * 70}ms` }}>{band.toFixed(1)}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>

          {/* What the next band needs: the finished report's foot, here once it is written */}
          {!scoreOnly && (
            <div className="mt-auto flex items-start gap-3 border-t border-[var(--border-color)] bg-[var(--bg-tint)] px-5 py-4 sm:px-6">
              <TrendingUp className="mt-0.5 size-[18px] shrink-0 text-[var(--gold)]" aria-hidden="true" />
              {progress.bandGap ? (
                <p className="fp-reveal m-0 text-base leading-relaxed text-[var(--text-primary)]">{progress.bandGap}</p>
              ) : (
                <span aria-hidden="true" className="min-w-0 flex-1 space-y-2 pt-1.5">
                  <span className="block h-3 animate-pulse rounded-full bg-[var(--border-color)] dark:bg-[var(--border-strong)] motion-reduce:animate-none" />
                  <span className="block h-3 w-3/5 animate-pulse rounded-full bg-[var(--border-color)] dark:bg-[var(--border-strong)] motion-reduce:animate-none" />
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {!scoreOnly && (
        progress.fixesDone && progress.fixes.length > 0 ? (
          <div className="fp-reveal">
            <FixChecklist fixes={progress.fixes} storageKey={fixesStorageKey} />
          </div>
        ) : !progress.fixesDone && (
          <FixesPlaceholder fixes={progress.fixes} />
        )
      )}
    </div>
  );
}

// The indigo field of the page's progress: the step being written, the part of
// the report it is, how far along, and the whole rail of steps.
function Header({ progress }: { progress: ReportProgress }) {
  const steps = progress.scoreOnly ? SCORE_ONLY_STEPS : REPORT_STEPS;
  const step = Math.min(progress.step, steps.length - 1);
  const s = steps[step];
  const R = 46;
  const C = 2 * Math.PI * R;
  const pct = progress.percent;
  // One segment per step, as wide as the step's share of the work: the rail and
  // the percent then agree, and the long sentence-by-sentence step looks long.
  const weights = stepWeights(progress.scoreOnly);

  return (
    <section aria-labelledby="fp-writing" className="rounded-[22px] bg-brand-600 p-5 text-white sm:p-7">
      <div className="flex items-center gap-4 sm:gap-6">
        <div className="relative size-[84px] shrink-0 sm:size-[116px]" aria-hidden="true">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
            <circle cx="50" cy="50" r={R} fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="6" />
            <circle
              cx="50" cy="50" r={R} fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)}
              className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
            />
          </svg>
          {/* A white sheet on the field, as everywhere in the site, holding the logo that swings */}
          <span className="absolute inset-[13px] grid place-items-center rounded-full bg-white sm:inset-[17px]">
            <LogoLoader size={42} label="" />
          </span>
        </div>

        {/* Announced when the step changes, not on every percent */}
        <div className="min-w-0 flex-1" aria-live="polite">
          <h2 id="fp-writing" className="m-0 min-h-[2.2em] font-display text-[1.375rem] font-extrabold leading-[1.1] tracking-[-0.03em] sm:min-h-0 sm:text-4xl">
            {s.label}
          </h2>
          <p className="m-0 mt-1.5 min-h-[2.75rem] text-sm leading-snug text-white/90 sm:min-h-0 sm:text-base">
            Step <span className="font-mono tabular-nums">{step + 1}</span> of <span className="font-mono tabular-nums">{steps.length}</span>. {s.detail}
          </p>
        </div>

        <p aria-hidden="true" className="m-0 hidden shrink-0 font-mono text-6xl font-semibold leading-none tracking-[-0.04em] tabular-nums sm:block">
          {pct}<span className="ml-1 text-3xl text-white/75">%</span>
        </p>
      </div>

      <div aria-hidden="true" className="mt-5 flex items-baseline justify-between text-sm text-white/90 sm:hidden">
        <span>Your report is being written</span>
        <span className="font-mono font-semibold tabular-nums">{pct}%</span>
      </div>
      <div role="progressbar" aria-label="Report progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="sr-only" />

      <ol
        aria-label="Steps"
        className="m-0 mt-2.5 grid list-none grid-cols-[var(--fp-cols)] gap-1.5 p-0 sm:mt-6 sm:grid-cols-[var(--fp-cols-sm)] sm:gap-2"
        style={{
          '--fp-cols': weights.map((w) => `minmax(0,${w}fr)`).join(' '),
          '--fp-cols-sm': weights.map((w) => `minmax(3.75rem,${w}fr)`).join(' '),
        } as CSSProperties}
      >
        {steps.map((st, i) => (
          <li key={st.key} aria-current={i === step ? 'step' : undefined} className="min-w-0">
            <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-white/25">
              <span
                className="block h-full rounded-full bg-white transition-[width] duration-700 ease-out motion-reduce:transition-none"
                style={{ width: i < step ? '100%' : i === step ? `${Math.max(8, Math.round(progress.stepFraction * 100))}%` : '0%' }}
              />
            </span>
            <span className={`mt-2 block truncate text-xs sr-only sm:not-sr-only ${i <= step ? 'font-semibold text-white' : 'text-white/80'}`}>
              {st.short}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// The overall band, in the slot the finished report's indigo band card takes.
function BandCard({ overall }: { overall: number | null }) {
  const floor = overall === null ? 0 : Math.floor(overall);
  const nextWhole = Math.min(9, floor + 1);
  const stepFill = overall === null ? 0 : overall >= 9 ? 1 : overall - floor;

  return (
    <div className="flex flex-col rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-7">
      <p className="m-0 text-sm font-medium text-[var(--text-secondary)]">Estimated overall band</p>
      {overall === null ? (
        <>
          <span aria-hidden="true" className="mt-2.5 block h-[4.5rem] w-44 animate-pulse rounded-[14px] bg-[var(--border-color)] dark:bg-[var(--border-strong)] motion-reduce:animate-none sm:h-[5.5rem]" />
          <span aria-hidden="true" className="mt-3.5 block h-7 w-36 animate-pulse rounded-full bg-[var(--border-color)] dark:bg-[var(--border-strong)] motion-reduce:animate-none" />
          <p className="m-0 mt-auto pt-7 text-sm leading-relaxed text-[var(--text-secondary)]">
            Your band appears here as soon as your essay is marked.
          </p>
        </>
      ) : (
        <>
          {/* The ± sits on the number itself: the band is an estimate, and it must never read as exact. */}
          <p className="fp-reveal m-0 mt-2.5 flex items-baseline gap-2 font-mono tabular-nums text-[var(--text-primary)]">
            <span className="text-[4.5rem] font-semibold leading-none tracking-[-0.05em] sm:text-[5.5rem]">{overall.toFixed(1)}</span>
            <span className="text-2xl font-semibold leading-none text-[var(--text-secondary)]">
              ±0.5<span className="sr-only"> (plus or minus half a band)</span>
            </span>
          </p>
          <p className="fp-reveal m-0 mt-3.5 w-fit rounded-full bg-[var(--accent)] px-3.5 py-1 text-sm font-semibold text-[var(--accent-foreground)]">
            {bandLabel(overall)}
          </p>
          {overall < 9 && (
            <div className="mt-auto pt-7">
              <p className="m-0 mb-2 flex items-baseline justify-between gap-3 text-sm font-medium text-[var(--text-secondary)]">
                <span>Next whole band</span>
                <span className="font-mono tabular-nums">{floor.toFixed(1)} to {nextWhole.toFixed(1)}</span>
              </p>
              <Meter
                value={stepFill}
                label={`Band ${overall.toFixed(1)}, ${(nextWhole - overall).toFixed(1)} below band ${nextWhole}`}
                className="bg-[var(--ink-blue)]"
              />
            </div>
          )}
          <p role="note" className="m-0 mt-4 flex items-start gap-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            AI estimate: your real band can be half a band higher or lower.
          </p>
        </>
      )}
    </div>
  );
}

// "Fix these first" while the fixes are being written: the card's own frame,
// each fix as soon as it is complete, and quiet lines for the ones still coming.
// The finished list (FixChecklist) takes its place when the last one closes.
function FixesPlaceholder({ fixes }: { fixes: string[] }) {
  return (
    <section aria-label="Fix these first" className="mt-4 overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pb-3.5 pt-[1.125rem] sm:px-6">
        <h2 className="m-0 font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">Fix these first</h2>
        <p className="m-0 text-sm text-[var(--text-secondary)]">Writing them…</p>
      </div>
      <ol className="m-0 list-none p-0">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-start gap-4 border-t border-[var(--border-color)] px-5 py-4 sm:px-6">
            {fixes[i] ? (
              <>
                <span aria-hidden="true" className="mt-1 size-[18px] shrink-0 rounded-[4px] border-2 border-[var(--border-strong)]" />
                <span className="fp-reveal min-w-0">
                  {i === 0 && <span className="mb-0.5 block text-xs font-semibold text-[var(--ink-blue)]">Start here</span>}
                  <span className="block text-base leading-relaxed text-[var(--text-primary)]">{fixes[i]}</span>
                </span>
              </>
            ) : (
              <>
                <span aria-hidden="true" className="mt-1 size-[18px] shrink-0 rounded-[4px] bg-[var(--border-color)] dark:bg-[var(--border-strong)]" />
                <span aria-hidden="true" className="min-w-0 flex-1 space-y-2 pt-1">
                  <span className="block h-3 animate-pulse rounded-full bg-[var(--border-color)] dark:bg-[var(--border-strong)] motion-reduce:animate-none" />
                  <span className="block h-3 w-2/3 animate-pulse rounded-full bg-[var(--border-color)] dark:bg-[var(--border-strong)] motion-reduce:animate-none" />
                </span>
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
