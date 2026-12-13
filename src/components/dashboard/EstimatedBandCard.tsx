import { Link } from 'react-router';
import type { Criterion } from '@shared/bandScore';
import { bandDescriptor, type DashboardStats } from '../../lib/dashboardStats';
import { DS_CARD, DsSkeleton, oneDecimal } from './ds';
import { SkeletonSwap } from '../ui/SkeletonSwap';

// "Estimated band": the band from the last few reports, a 4-to-9 scale with
// the next band marked, and the four criteria with the lowest one flagged.

const SCALE_MIN = 4;
const SCALE_MAX = 9;
const scalePct = (b: number) => `${Math.max(0, Math.min(1, (b - SCALE_MIN) / (SCALE_MAX - SCALE_MIN))) * 100}%`;

/** The criterion's short code and full name. Task 2 alone calls the first one Task Response. */
export function criterionLabel(c: Criterion, anyTask1: boolean): { code: string; name: string } {
  if (c === 'taskAchievement') return anyTask1 ? { code: 'TA', name: 'Task Achievement' } : { code: 'TR', name: 'Task Response' };
  if (c === 'coherenceCohesion') return { code: 'CC', name: 'Coherence & Cohesion' };
  if (c === 'lexicalResource') return { code: 'LR', name: 'Lexical Resource' };
  return { code: 'GRA', name: 'Grammatical Range & Accuracy' };
}

/** The descriptor chip wears the band colour's background and text. */
function chipTone(band: number): string {
  if (band >= 7) return 'bg-ds-success-bg text-ds-success-text';
  if (band >= 6) return 'bg-ds-primary-soft text-ds-primary-text';
  if (band >= 5) return 'bg-ds-warning-bg text-ds-warning-text-2';
  return 'bg-ds-danger-bg text-ds-danger-text';
}

export function EstimatedBandCard({
  stats,
  loading,
  target,
  anyTask1,
}: {
  stats: DashboardStats | null;
  loading: boolean;
  /** The band the student is working towards, marked on the scale. */
  target: { band: number; label: string } | null;
  anyTask1: boolean;
}) {
  const band = stats?.currentBand ?? null;
  const weakest = stats?.weakest?.criterion ?? null;

  return (
    <section data-tour="band" aria-labelledby="band-title" className={`gs-db-stat flex flex-col gap-[20px] p-[24px] ${DS_CARD}`}>
      <div className="flex flex-wrap items-start justify-between gap-[12px]">
        <div>
          <h2 id="band-title" className="m-0 text-[13px] font-semibold text-ds-subtle">Estimated band</h2>
          <SkeletonSwap loading={loading} skeleton={<DsSkeleton className="mt-[4px] h-[48px] w-[120px]" />}>
            <div className="mt-[4px] flex items-center gap-[10px]">
              <span className={`font-mono text-[48px] font-semibold leading-none tracking-[-0.04em] tabular-nums ${band === null ? 'text-ds-faint-2' : 'text-ds-ink'}`}>
                {band === null ? '0.0' : oneDecimal(band)}
              </span>
              {band !== null && (
                <span className={`rounded-full px-[9px] py-[4px] text-[12px] font-bold ${chipTone(band)}`}>{bandDescriptor(band)}</span>
              )}
            </div>
          </SkeletonSwap>
        </div>
        {target && (
          <div className="text-right">
            <div className="text-[13px] font-semibold text-ds-subtle">{target.label}</div>
            <div className="mt-[4px] font-mono text-[22px] font-semibold tabular-nums text-ds-ink">{oneDecimal(target.band)}</div>
          </div>
        )}
      </div>

      <div>
        <div
          role="meter"
          aria-label={band === null ? 'No band yet' : `Band ${oneDecimal(band)} on a scale from 4 to 9`}
          aria-valuemin={SCALE_MIN}
          aria-valuemax={SCALE_MAX}
          aria-valuenow={band ?? SCALE_MIN}
          className="relative h-[8px] rounded-full bg-ds-track"
        >
          {band !== null && <div className="absolute inset-y-0 left-0 rounded-full bg-ds-primary" style={{ width: scalePct(band) }} />}
          {target && <div className="absolute top-[-5px] h-[18px] w-[2px] rounded-[2px] bg-ds-ink" style={{ left: scalePct(target.band) }} />}
        </div>
        <div aria-hidden="true" className="mt-[8px] flex justify-between font-mono text-[11px] text-ds-faint-2">
          <span>4.0</span><span>5.0</span><span>6.0</span><span>7.0</span><span>8.0</span><span>9.0</span>
        </div>
      </div>

      <SkeletonSwap
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-[12px]">
            {[0, 1, 2, 3].map((i) => <DsSkeleton key={i} className="h-[20px] w-full" />)}
          </div>
        }
      >
      {stats && stats.criteria.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-[12px] p-0">
          {stats.criteria.map((c) => {
            const { code, name } = criterionLabel(c.criterion, anyTask1);
            const lowest = c.criterion === weakest;
            return (
              <li key={c.criterion} className="grid grid-cols-[minmax(0,1fr)_120px_36px] items-center gap-[12px] max-[420px]:grid-cols-[minmax(0,1fr)_72px_36px]">
                <div className="flex min-w-0 items-center gap-[8px] text-[14px] font-medium text-ds-ink">
                  <span className="rounded-[5px] bg-ds-chip px-[6px] py-[2px] font-mono text-[11px] font-semibold text-ds-muted">{code}</span>
                  <span className="truncate">{name}</span>
                  {lowest && <span className="shrink-0 rounded-full bg-ds-danger-bg px-[7px] py-[2px] text-[11px] font-bold text-ds-danger-text">Lowest</span>}
                </div>
                <div className="h-[6px] overflow-hidden rounded-full bg-ds-track" aria-hidden="true">
                  <div className={`h-full rounded-full ${lowest ? 'bg-ds-danger' : 'bg-ds-primary'}`} style={{ width: scalePct(c.average) }} />
                </div>
                <span className="text-right font-mono text-[14px] font-semibold tabular-nums text-ds-ink">{oneDecimal(c.average)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 text-[14px] leading-[1.55] text-ds-muted">
          Your band and your four criteria show here after your first checked essay.{' '}
          <Link to="/writing/quick" className="font-semibold text-ds-primary-text no-underline hover:underline">Start a Quick write</Link>
        </p>
      )}
      </SkeletonSwap>

      <div className="border-t border-ds-border-soft pt-[14px] text-[12px] text-ds-faint">
        {stats && stats.currentFrom > 1
          ? `Average of your last ${stats.currentFrom} reports. Task 2 counts double, as in the real exam.`
          : stats && stats.currentFrom === 1
            ? 'From your first report. Task 2 counts double, as in the real exam.'
            : 'Averaged over your last 5 reports. Task 2 counts double, as in the real exam.'}
      </div>
    </section>
  );
}
