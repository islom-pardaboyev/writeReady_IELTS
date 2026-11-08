import type { ReactNode } from 'react';
import { ChevronRight, ClipboardCheck, Flame, Trophy } from 'lucide-react';
import { Link } from 'react-router';
import { Card } from '../ui/Card';
import { Meter } from '../profile/parts';
import { bandDescriptor, isTask1, nextHalfBand, PROGRESS_ID, type DashboardStats } from '../../lib/dashboardStats';

// The right-hand column of the student dashboard: where you stand. The band,
// the three counts and the last 14 days, then whatever the page puts under
// them (allowance, learning center, Telegram). On a laptop it sits beside the
// writing modes and the history; below 1280px it flows between them.

const dayMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const weekdayDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const oneDecimal = (n: number) => n.toFixed(1);

function Skeleton({ className, tone = 'bg-[var(--border-color)]' }: { className: string; tone?: string }) {
  return <span aria-hidden="true" className={`block rounded animate-pulse motion-reduce:animate-none ${tone} ${className}`} />;
}

function BandCard({ stats, loading, className = '' }: { stats: DashboardStats | null; loading: boolean; className?: string }) {
  const band = stats?.currentBand ?? null;
  const next = band === null ? null : nextHalfBand(band);

  return (
    <Card className={`gs-db-stat relative flex flex-col overflow-hidden rounded-3xl border-transparent bg-brand-600 p-6 text-white shadow-none ${className}`}>
      <h2 className="text-sm font-semibold text-white/85">Current band</h2>

      {loading ? (
        <div className="mt-3 space-y-4">
          <Skeleton className="h-12 w-28" tone="bg-white/25" />
          <Skeleton className="h-2 w-full" tone="bg-white/25" />
        </div>
      ) : band === null ? (
        <div className="mt-3 flex flex-1 flex-col">
          <p className="font-mono text-5xl font-semibold tracking-[-0.03em] text-white/40" aria-hidden="true">0.0</p>
          <p className="mt-3 max-w-[38ch] text-sm leading-relaxed text-white/85">
            Your band shows here after your first checked essay.
          </p>
          <Link
            to="/writing/practice"
            className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Start practising
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="font-mono text-6xl font-semibold leading-none tracking-[-0.04em] text-white tabular-nums">
              {oneDecimal(band)}
            </p>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white">{bandDescriptor(band)}</span>
          </div>
          <p className="mt-3 text-sm text-white/85">
            {stats!.currentFrom === 1 ? 'From your first report' : `Your last ${stats!.currentFrom} reports, Task 2 counted double`}
          </p>

          <div className="mt-auto pt-6">
            {next ? (
              <>
                <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-mono text-white tabular-nums">
                    {oneDecimal(band)} <span className="text-white/75">/ {oneDecimal(next.next)}</span>
                  </span>
                  <span className="text-white/85">
                    <span className="font-mono font-medium text-white tabular-nums">{oneDecimal(next.toGo)}</span> to band {oneDecimal(next.next)}
                  </span>
                </div>
                <Meter value={next.progress} label={`Progress to band ${oneDecimal(next.next)}`} className="bg-white" trackClassName="bg-white/25" />
              </>
            ) : (
              <p className="text-sm font-medium text-white">Band 9, the top of the scale.</p>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

function StatRow({
  well,
  icon,
  label,
  hint,
  value,
  loading,
}: {
  well: string;
  icon: ReactNode;
  label: string;
  hint: ReactNode;
  value: ReactNode;
  loading: boolean;
}) {
  return (
    <div className="flex items-center gap-3.5 py-3.5">
      <span className={`grid size-11 shrink-0 place-items-center rounded-2xl text-field-ink ${well}`} aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold leading-tight text-[var(--text-primary)]">{label}</h2>
        {loading ? (
          <Skeleton className="mt-1.5 h-3 w-20" />
        ) : (
          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{hint}</p>
        )}
      </div>
      {loading ? (
        <Skeleton className="h-7 w-10" />
      ) : (
        <p className="font-mono text-2xl font-semibold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">{value}</p>
      )}
    </div>
  );
}

function StatList({ stats, loading, totalReports }: { stats: DashboardStats | null; loading: boolean; totalReports: number }) {
  const best = stats?.bestReport;
  const streak = stats?.streak ?? 0;

  return (
    <Card className="gs-db-stat divide-y divide-[var(--border-color)] rounded-3xl px-5 py-1">
      <StatRow
        well="bg-field-mint"
        icon={<ClipboardCheck className="size-5" />}
        label="Essays checked"
        loading={loading}
        value={totalReports}
        hint={`${stats?.thisMonth ?? 0} this month`}
      />
      <StatRow
        well="bg-field-amber"
        icon={<Flame className={`size-5 ${streak > 0 ? '' : 'opacity-60'}`} />}
        label="Day streak"
        loading={loading}
        value={streak}
        hint={stats?.wroteToday || streak === 0 ? `best ${stats?.bestStreak ?? 0}` : 'write today to keep it'}
      />
      <StatRow
        well="bg-field-lilac"
        icon={<Trophy className="size-5" />}
        label="Best band"
        loading={loading}
        value={stats?.bestBand == null ? <span className="opacity-45">0.0</span> : oneDecimal(stats.bestBand)}
        hint={best?.createdAt ? `${isTask1(best.taskType) ? 'Task 1' : 'Task 2'}, ${dayMonth.format(best.createdAt)}` : 'no reports yet'}
      />
    </Card>
  );
}

function TaskBar({ label, value, className }: { label: string; value: number | null; className: string }) {
  return (
    <div className="grid grid-cols-[3.25rem_minmax(0,1fr)_2.25rem] items-center gap-3">
      <span className="text-xs font-medium text-[var(--text-secondary)]">{label}</span>
      <Meter value={value === null ? 0 : value / 9} label={`${label} average band`} className={className} />
      <span className="text-right font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
        {value === null ? <span className="text-[var(--text-secondary)]">none</span> : oneDecimal(value)}
      </span>
    </div>
  );
}

function dotClass(count: number): string {
  if (count >= 2) return 'bg-brand-600 dark:bg-brand-300';
  if (count === 1) return 'bg-brand-400 dark:bg-brand-500';
  return 'bg-[var(--border-color)] dark:bg-[var(--border-strong)]';
}

function ActivityCard({ stats, loading, showAnalytics }: { stats: DashboardStats | null; loading: boolean; showAnalytics: boolean }) {
  const days = stats?.days ?? [];
  const active = days.filter((d) => d.count > 0).length;

  return (
    <Card className="gs-db-stat rounded-3xl p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Last 14 days
          {!loading && (
            <span className="ml-2 text-xs font-normal text-[var(--text-secondary)]">
              <span className="font-mono tabular-nums">{active}</span> active {active === 1 ? 'day' : 'days'}
            </span>
          )}
        </h2>
        {showAnalytics && (
          <a
            href={`#${PROGRESS_ID}`}
            className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-brand-600 no-underline hover:underline dark:text-brand-400"
          >
            Full analytics
            <ChevronRight className="size-4" aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="mt-4">
        {loading ? (
          <Skeleton className="h-4 w-full" />
        ) : (
          <>
            <ol className="flex items-center justify-between gap-1" aria-label={`You wrote on ${active} of the last 14 days`}>
              {days.map((d) => {
                const text = `${d.isToday ? 'Today' : weekdayDay.format(d.date)}: ${d.count === 0 ? 'no essays' : d.count === 1 ? '1 essay' : `${d.count} essays`}`;
                return (
                  <li key={d.date.getTime()} className="grid place-items-center">
                    <span
                      title={text}
                      className={`block size-3.5 rounded-full ${dotClass(d.count)} ${d.isToday ? 'ring-2 ring-brand-500/50 ring-offset-2 ring-offset-[var(--bg-card)]' : ''}`}
                    />
                    <span className="sr-only">{text}</span>
                  </li>
                );
              })}
            </ol>
            <div aria-hidden="true" className="mt-2 flex justify-between text-[0.6875rem] text-[var(--text-secondary)]">
              <span>{days[0] ? dayMonth.format(days[0].date) : ''}</span>
              <span>Today</span>
            </div>
          </>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-2.5">
        {loading ? (
          <>
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-2 w-full" />
          </>
        ) : (
          <>
            <TaskBar label="Task 1" value={stats?.task1Average ?? null} className="bg-purple-500 dark:bg-purple-400" />
            <TaskBar label="Task 2" value={stats?.task2Average ?? null} className="bg-indigo-500 dark:bg-indigo-400" />
          </>
        )}
      </div>
    </Card>
  );
}

export function StatusRail({
  stats,
  loading,
  totalReports,
  showAnalytics,
  className = '',
  children,
}: {
  stats: DashboardStats | null;
  loading: boolean;
  /** Every report the student has had. */
  totalReports: number;
  showAnalytics: boolean;
  className?: string;
  /** Allowance, learning center and Telegram cards, under the figures. */
  children?: ReactNode;
}) {
  return (
    <aside aria-label="Where you stand" className={`grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1 ${className}`}>
      <BandCard stats={stats} loading={loading} className="sm:col-span-2 xl:col-span-1" />
      <StatList stats={stats} loading={loading} totalReports={totalReports} />
      <ActivityCard stats={stats} loading={loading} showAnalytics={showAnalytics} />
      {children}
    </aside>
  );
}
