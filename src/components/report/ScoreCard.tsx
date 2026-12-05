import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CARD, FOCUS, H2, LABEL, TextLink } from './ui';
import { bandPct, shortBand, signedBand, type NextStep } from './model';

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

interface Criterion {
  key: string;
  name: string;
  band: number;
}

/**
 * The overall band on an indigo tile, the four criteria as bars on a 4 to 9
 * scale with the target marked, and the biggest win at the foot.
 */
export function ScoreCard({ overall, descriptor, target, criteria, compare, win, onCriteria }: {
  overall: number;
  descriptor: string;
  target: number;
  criteria: Criterion[];
  compare: ResultCompare | null;
  win: string;
  /** Opens the Band scores tab; absent on a score-only report. */
  onCriteria?: () => void;
}) {
  const low = Math.max(0, overall - 0.5);
  const high = Math.min(9, overall + 0.5);
  const toGo = target - overall;
  const rowClass = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-[10px] px-3 py-2.5 -mx-3 text-left';
  return (
    <section aria-label="Your band score" className={`${CARD} flex min-w-0 flex-[1_1_420px] flex-col gap-[18px] p-6`}>
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex size-28 shrink-0 flex-col items-center justify-center gap-1 rounded-[20px] bg-ds-hero text-white">
          <div className="text-[12px] font-medium opacity-85">Overall band</div>
          <div className="font-display text-[48px] font-extrabold leading-none tracking-[-0.03em]">{overall.toFixed(1)}</div>
          <div className="font-mono text-[11px] opacity-85">±0.5</div>
        </div>
        <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-2">
          <div className="font-display text-[20px] font-bold text-ds-ink">{descriptor}</div>
          <div className="text-pretty text-[14px] leading-[1.5] text-ds-muted">
            AI estimate. Your real band is likely between{' '}
            <strong className="text-ds-ink">{low.toFixed(1)} and {high.toFixed(1)}</strong>.
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full bg-ds-inverse px-2.5 py-1 text-[12px] font-semibold text-ds-inverse-text">Target {target.toFixed(1)}</span>
            <span className="rounded-full bg-ds-lime px-2.5 py-1 text-[12px] font-semibold text-[#14142b]">
              {toGo > 0 ? `+${toGo.toFixed(1)} to go` : 'Top band'}
            </span>
            {compare && (
              <span className="rounded-full bg-ds-chip px-2.5 py-1 text-[12px] font-semibold text-ds-ink-2">
                {Math.abs(compare.delta) < 0.01 ? `Same as last ${compare.task}` : `${signedBand(compare.delta)} vs last ${compare.task}`}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col">
        <div className="flex items-center justify-between pb-1 text-[12px] text-ds-faint">
          <span className={LABEL}>By criterion</span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-0.5 rounded-[1px] bg-ds-ink" />Band {shortBand(target)} target
          </span>
        </div>
        {criteria.map((c) => {
          const gap = target - c.band;
          const body = (
            <>
              <span className="text-[14px] leading-[1.35] text-ds-ink-2">{c.name}</span>
              <span className="flex items-center gap-2">
                {gap > 0 ? (
                  <span className="text-[12px] text-ds-subtle">+{gap.toFixed(1)} to {shortBand(target)}</span>
                ) : (
                  <span className="text-[12px] text-ds-success-text">At target</span>
                )}
                <span className="font-mono text-[15px] font-semibold text-ds-ink">{c.band.toFixed(1)}</span>
              </span>
              <span aria-hidden className="relative col-span-full h-2 rounded-[4px] bg-ds-track">
                <span
                  className={`absolute inset-y-0 left-0 rounded-[4px] ${c.band >= 6.5 ? 'bg-ds-primary' : 'bg-ds-warning-icon'}`}
                  style={{ width: bandPct(c.band) }}
                />
                <span className="absolute -top-[3px] -bottom-[3px] w-0.5 rounded-[1px] bg-ds-ink" style={{ left: bandPct(target) }} />
              </span>
            </>
          );
          return onCriteria ? (
            <button
              key={c.key}
              type="button"
              onClick={onCriteria}
              aria-label={`${c.name}: band ${c.band.toFixed(1)}. Open band scores`}
              className={`${rowClass} cursor-pointer border-0 bg-transparent font-[inherit] transition-colors hover:bg-ds-panel ${FOCUS}`}
            >
              {body}
            </button>
          ) : (
            <div key={c.key} className={rowClass}>{body}</div>
          );
        })}
        <div aria-hidden className="flex justify-between pt-0.5 font-mono text-[11px] text-ds-faint">
          {[4, 5, 6, 7, 8, 9].map((n) => <span key={n}>{n}</span>)}
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[12px] bg-ds-primary-tint px-4 py-3.5 text-[14px] leading-[1.55] text-ds-ink-2">
        <span className="flex-[1_1_260px] text-pretty"><strong className="text-ds-primary-deep">Biggest win:</strong> {win}</span>
        {onCriteria && <TextLink size={14} onClick={onCriteria}>Full breakdown →</TextLink>}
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
 * The report's priority fixes as a checklist. Ticks are remembered on this
 * device for this report and task (the same key the loader's checklist uses).
 */
export function NextSteps({ steps, storageKey, onShow }: {
  steps: NextStep[];
  storageKey: string;
  onShow: (step: NextStep) => void;
}) {
  const [done, setDone] = useState<boolean[]>(() => readDone(storageKey, steps.length));
  useEffect(() => setDone(readDone(storageKey, steps.length)), [storageKey, steps.length]);
  const toggle = (i: number) =>
    setDone((prev) => {
      const next = prev.map((d, j) => (j === i ? !d : d));
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* private window or storage full: the tick lasts for this visit */
      }
      return next;
    });
  const count = done.filter(Boolean).length;
  const current = done.findIndex((d) => !d);
  const total = steps.length;

  return (
    <section aria-labelledby="fr-steps" className={`${CARD} flex min-w-0 flex-[1_1_380px] flex-col gap-3.5 p-6`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="fr-steps" className={H2}>Your {total} next step{total === 1 ? '' : 's'}</h2>
        <span className="font-mono text-[13px] text-ds-muted" aria-live="polite">{count}/{total} done</span>
      </div>
      <div className="h-1 overflow-hidden rounded-[2px] bg-ds-track">
        <div className="h-full rounded-[2px] bg-ds-success transition-[width] duration-300" style={{ width: `${total ? (count / total) * 100 : 0}%` }} />
      </div>
      <div className="flex flex-col gap-2.5">
        {steps.map((st, i) => {
          const d = !!done[i];
          const lit = i === current;
          return (
            <div
              key={i}
              className={`flex gap-3 rounded-[12px] border p-3.5 ${
                lit ? 'border-ds-primary-mid bg-ds-primary-tint' : d ? 'border-ds-border-soft bg-ds-thead' : 'border-ds-border-soft bg-ds-surface'
              }`}
            >
              <button
                type="button"
                onClick={() => toggle(i)}
                aria-pressed={d}
                aria-label={d ? 'Mark not done' : 'Mark done'}
                className={`mt-px flex size-[22px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] p-0 text-[13px] font-bold text-white ${FOCUS} ${
                  d ? 'border-0 bg-ds-success' : 'border-[1.5px] border-ds-border-hover bg-ds-surface'
                }`}
              >
                {d ? '✓' : ''}
              </button>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className={`${LABEL} text-ds-faint`}>{st.tag}</div>
                <div className={`text-pretty text-[14px] leading-[1.5] ${d ? 'text-ds-faint line-through' : 'text-ds-ink'}`}>{st.text}</div>
                <TextLink onClick={() => onShow(st)} className="self-start">Show in my essay →</TextLink>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * On an older score-only report (free reports were the bands only until
 * December 2026), what the full report adds sits where the next steps would.
 */
export function FreeReportCard({ onGetFull }: { onGetFull?: () => void }) {
  const items = [
    'Every sentence reviewed and rewritten',
    'Your 3 next steps',
    'Words to upgrade, with Uzbek meanings',
    'Grammar errors and the rules behind them',
    'A Band 8 to 9 model essay',
    'A quiz and practice on your own mistakes',
  ];
  return (
    <section aria-labelledby="fr-free" className={`${CARD} flex min-w-0 flex-[1_1_380px] flex-col gap-3.5 p-6`}>
      <h2 id="fr-free" className={H2}>This older report is the band score only</h2>
      <p className="m-0 text-[14px] leading-[1.55] text-ds-muted">
        Every report is the full one now, the free one too. The full report adds:
      </p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((t) => (
          <li key={t} className="flex items-start gap-2.5 text-[14px] leading-[1.5] text-ds-ink-2">
            <span aria-hidden className="mt-[3px] flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-ds-primary-soft text-[10px] font-bold text-ds-primary-deep">✓</span>
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-auto flex flex-col gap-2">
        {onGetFull ? (
          <>
            <button
              type="button"
              onClick={onGetFull}
              className={`h-[42px] cursor-pointer self-start rounded-[10px] border-0 bg-ds-primary px-4 font-[inherit] text-[14px] font-semibold text-white hover:bg-ds-primary-hover ${FOCUS}`}
            >
              Get the full report
            </button>
            <span className="text-[13px] text-ds-muted">It uses one of your reports, and your bands stay the same.</span>
          </>
        ) : (
          <Link
            to="/pricing"
            className={`inline-flex h-[42px] items-center self-start rounded-[10px] bg-ds-primary px-4 text-[14px] font-semibold text-white no-underline hover:bg-ds-primary-hover hover:text-white ${FOCUS}`}
          >
            See plans
          </Link>
        )}
      </div>
    </section>
  );
}
