import { Flame, School } from 'lucide-react';
import type { DashboardStats } from '../../lib/dashboardStats';
import { dayMonth, DS_CARD, DS_H3, DsSkeleton } from './ds';
import { SkeletonSwap } from '../ui/SkeletonSwap';
import { InlineState, STATE_ACTION } from '../ui/InlineState';

// The side column of the dashboard: activity, teacher reviews and, for a
// learning-center student, their center.

const weekdayDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

function cellTone(n: number): string {
  if (n >= 2) return 'bg-ds-primary';
  if (n === 1) return 'bg-ds-primary-mid';
  return 'bg-ds-track';
}

function Stat({ value, label, loading, field }: { value: number; label: string; loading: boolean; field: string }) {
  return (
    <div className={`rounded-[14px] px-[12px] py-[10px] text-field-ink ${field}`}>
      <SkeletonSwap loading={loading} skeleton={<DsSkeleton className="h-[26px] w-[28px]" />}>
        <div className="font-mono text-[22px] font-semibold tabular-nums">{value}</div>
      </SkeletonSwap>
      <div className="text-[12px] text-field-ink/75">{label}</div>
    </div>
  );
}

export function ActivityCard({ stats, loading, failed = false, onRetry }: { stats: DashboardStats | null; loading: boolean; failed?: boolean; onRetry?: () => void }) {
  const days = stats?.days ?? [];
  const active = days.filter((d) => d.count > 0).length;
  const essays = days.reduce((n, d) => n + d.count, 0);
  const streak = stats?.streak ?? 0;

  const nudge =
    streak === 0
      ? 'No streak yet. Write today to start one.'
      : stats?.wroteToday
        ? `${streak}-day streak. You wrote today.`
        : `${streak}-day streak. Write today to keep it.`;

  if (failed) {
    return (
      <section data-tour="activity" aria-labelledby="activity-title" className={`gs-db-stat flex flex-col gap-[16px] p-[20px] ${DS_CARD}`}>
        <h2 id="activity-title" className={DS_H3}>Activity</h2>
        <InlineState tone="failed" title="Activity did not load" action={<button type="button" onClick={onRetry} className={STATE_ACTION}>Try again</button>} />
      </section>
    );
  }

  return (
    <section data-tour="activity" aria-labelledby="activity-title" className={`gs-db-stat flex flex-col gap-[16px] p-[20px] ${DS_CARD}`}>
      <div className="flex items-baseline justify-between">
        <h2 id="activity-title" className={DS_H3}>Activity</h2>
        <span className="text-[13px] text-ds-faint">Last 14 days</span>
      </div>
      <div className="grid grid-cols-3 gap-[8px]">
        <Stat field="bg-field-lilac" value={active} label="active days" loading={loading} />
        <Stat field="bg-field-mint" value={essays} label="essays" loading={loading} />
        <Stat field="bg-field-amber" value={stats?.bestStreak ?? 0} label="best streak" loading={loading} />
      </div>
      <div>
        <ol aria-label={`You wrote on ${active} of the last 14 days`} className="m-0 grid list-none grid-cols-[repeat(14,1fr)] gap-[4px] p-0">
          {(loading ? Array.from({ length: 14 }, () => null) : days).map((d, i) => {
            const text = d ? `${d.isToday ? 'Today' : weekdayDay.format(d.date)}: ${d.count === 0 ? 'no essays' : d.count === 1 ? '1 essay' : `${d.count} essays`}` : '';
            return (
              <li
                key={i}
                title={text}
                className={`aspect-square rounded-[4px] ${d ? cellTone(d.count) : 'animate-pulse bg-ds-track motion-reduce:animate-none'} ${d?.isToday ? 'outline-2 outline-offset-1 outline-ds-primary outline-solid' : ''}`}
              >
                <span className="sr-only">{text}</span>
              </li>
            );
          })}
        </ol>
        <div aria-hidden="true" className="mt-[6px] flex justify-between text-[11px] text-ds-faint-2">
          <span>{days[0] ? dayMonth.format(days[0].date) : ''}</span>
          <span>Today</span>
        </div>
      </div>
      {!loading && (
        <div className="flex items-center gap-[10px] rounded-[10px] bg-ds-warning-bg-2 px-[12px] py-[10px] text-[13px] text-ds-warning-ink">
          <Flame className="size-[20px] shrink-0 fill-ds-warning-icon text-ds-warning-icon" aria-hidden="true" />
          <span>{nudge}</span>
        </div>
      )}
    </section>
  );
}

export function CenterCard({
  centerName,
  planName,
  used,
  limit,
  ended,
  expiresAt,
}: {
  centerName: string;
  planName: string;
  used: number;
  limit: number;
  ended: boolean;
  expiresAt: string | null | undefined;
}) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <section aria-labelledby="center-title" className={`gs-db-stat flex flex-col gap-[12px] p-[20px] ${DS_CARD}`}>
      <div className="flex items-center gap-[12px]">
        <span aria-hidden="true" className="grid size-[36px] shrink-0 place-items-center rounded-[10px] bg-ds-mode-practice-bg text-ds-mode-practice-fg">
          <School className="size-[20px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-ds-subtle">Learning center student</div>
          <h2 id="center-title" className="m-0 truncate text-[14px] font-semibold text-ds-ink">{centerName}</h2>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-[20px] font-semibold tabular-nums text-ds-ink">{used}/{limit}</div>
          <div className="text-[12px] text-ds-subtle">used</div>
        </div>
      </div>
      <div className="h-[6px] overflow-hidden rounded-full bg-ds-track" aria-hidden="true">
        <div className={`h-full rounded-full ${pct >= 85 ? 'bg-ds-danger' : 'bg-ds-primary'}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="m-0 text-[12px] leading-[1.5] text-ds-faint">
        {ended ? "Your center's plan has ended. You're on the free plan until it renews." : `${planName} plan · ${Math.max(0, limit - used)} reports left this month`}
        {expiresAt && ` · ${ended ? 'ended' : 'access until'} ${new Date(expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`}
      </p>
    </section>
  );
}
