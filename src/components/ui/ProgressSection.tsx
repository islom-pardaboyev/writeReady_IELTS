import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useLatestReport } from '../../lib/latestReports';
import { Link } from 'react-router';
import type { FeedbackReport } from '../../firebase/firestore';
import { PROGRESS_ID, isTask1 } from '../../lib/dashboardStats';
import { Card } from './Card';
import { reportBand } from '@shared/bandScore';

const CATEGORY_LABELS: Record<string, string> = {
  taskAchievement: 'Task Achievement',
  coherenceCohesion: 'Coherence and Cohesion',
  lexicalResource: 'Lexical Resource',
  grammaticalRangeAccuracy: 'Grammar and Accuracy',
};

const numberFormatter = new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function formatDate(d: Date | null): string {
  if (!d) return '';
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(d);
}

function bandColor(val: number): string {
  if (val >= 7) return '#10b981';
  if (val >= 6) return '#4F46E5';
  if (val >= 5) return '#f59e0b';
  return '#ef4444';
}

interface TrendChartProps {
  reports: FeedbackReport[];
}

function TrendChart({ reports }: TrendChartProps) {
  const W = 600;
  const H = 140;
  const PAD = { top: 12, right: 16, bottom: 28, left: 28 };

  // Each report's official overall band, the same number the student saw on
  // the report itself. This used to average the stored numbers after dropping
  // every one equal to the overall, so criteria that matched it vanished and a
  // 6.0 report could be drawn as a 6.5. Reports here all have a band: see
  // ProgressSection below.
  const points = reports.map((r) => reportBand(r.scores) ?? 0);

  // One failed or blank essay (a 1.0) must not flatten the rest: the scale
  // follows the usual scores, and a point below it sits on the bottom edge.
  const usual = points.filter((v) => v >= 4);
  const base = usual.length >= 2 ? usual : points;
  const min = Math.max(0, Math.min(...base) - 0.5);
  const max = Math.min(9, Math.max(...base) + 0.5);
  const range = max - min || 1;

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const toX = (i: number) => PAD.left + (i / Math.max(1, points.length - 1)) * innerW;
  const toY = (v: number) => PAD.top + innerH - Math.max(0, Math.min(1, (v - min) / range)) * innerH;

  const pathD = points
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(v).toFixed(1)}`)
    .join(' ');

  const areaD =
    points.length > 1
      ? `${pathD} L ${toX(points.length - 1).toFixed(1)} ${(PAD.top + innerH).toFixed(1)} L ${PAD.left.toFixed(1)} ${(PAD.top + innerH).toFixed(1)} Z`
      : '';

  const lastVal = points[points.length - 1] ?? 0;
  const firstVal = points[0] ?? 0;
  const trend = lastVal - firstVal;
  const average = points.reduce((a, b) => a + b, 0) / Math.max(1, points.length);

  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <h3 className="font-semibold text-[var(--text-primary)] text-sm">Band Score Trend</h3>
        {points.length > 1 && (
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${trend >= 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'}`}>
            {trend >= 0 ? '▲' : '▼'} {numberFormatter.format(average)} average
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 140 }} role="img" aria-label="Band score trend over time">
        {[5, 6, 7, 8].map((band) => {
          if (band < min || band > max) return null;
          const y = toY(band);
          return (
            <g key={band}>
              <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="var(--border-color)" strokeWidth="0.5" strokeDasharray="4 4" />
              <text x={PAD.left - 4} y={y + 4} textAnchor="end" fontSize="9" fill="var(--text-secondary)">{band}</text>
            </g>
          );
        })}
        {areaD && (
          <defs>
            <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#4F46E5" stopOpacity="0" />
            </linearGradient>
          </defs>
        )}
        {areaD && <path d={areaD} fill="url(#areaGrad)" />}
        {points.length > 1 && (
          <path d={pathD} fill="none" stroke="#4F46E5" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        )}
        {points.map((v, i) => (
          <circle key={i} cx={toX(i)} cy={toY(v)} r="3.5" fill={bandColor(v)} stroke="var(--bg-card)" strokeWidth="1.5" />
        ))}
        {reports.map((r, i) => {
          if (points.length > 6 && i % 2 !== 0) return null;
          return (
            <text key={i} x={toX(i)} y={H - 4} textAnchor="middle" fontSize="8" fill="var(--text-secondary)">
              {formatDate(r.createdAt)}
            </text>
          );
        })}
      </svg>
      <LastReportNote reports={reports} points={points} />
    </div>
  );
}

// One line under the chart when the newest report fell back, with a way
// straight into it (the report this device remembers for that task).
function LastReportNote({ reports, points }: { reports: FeedbackReport[]; points: number[] }) {
  const { user } = useAuth();
  const latest = useLatestReport(user?.uid);
  if (points.length < 2) return null;
  const last = reports[reports.length - 1];
  const now = points[points.length - 1];
  const before = points[points.length - 2];
  if (now > before - 0.5) return null;
  const task = isTask1(last.taskType) ? 'task1' : 'task2';
  const link = latest && latest.task === task ? latest : null;
  const days = last.createdAt ? Math.max(0, Math.floor((Date.now() - last.createdAt.getTime()) / 86_400_000)) : null;
  const when = days === null ? '' : days === 0 ? ', today' : days === 1 ? ', yesterday' : `, ${days} days ago`;
  return (
    <p className="m-0 mt-3 text-sm text-[var(--text-secondary)]">
      Your last report dropped to <strong className="font-mono font-bold text-[var(--text-primary)]">{numberFormatter.format(now)}</strong>.{' '}
      {isTask1(last.taskType) ? 'Task 1' : 'Task 2'}{when}.{' '}
      {link && (
        <Link
          to={`/feedback/${link.id}`}
          className="font-semibold text-[var(--ink-blue)] underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          Open it
        </Link>
      )}
    </p>
  );
}

interface CategoryBarsProps {
  reports: FeedbackReport[];
}

function CategoryBars({ reports }: CategoryBarsProps) {
  const categories = Object.keys(CATEGORY_LABELS);
  // A student who has only written Task 2 knows the first criterion as Task Response.
  const labels: Record<string, string> = { ...CATEGORY_LABELS };
  if (reports.every((r) => !isTask1(r.taskType))) labels.taskAchievement = 'Task Response';
  const avgs: Record<string, number> = {};
  for (const cat of categories) {
    const vals = reports.map((r) => r.scores[cat]).filter((v) => typeof v === 'number');
    avgs[cat] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  }

  // Lowest first, so the one to work on leads.
  const sorted = categories.slice().sort((a, b) => avgs[a] - avgs[b]);
  // Named only when one criterion really is lower: with them all level, none is the one to practise.
  const scored = sorted.filter((c) => avgs[c] > 0);
  const lowest = scored.length > 1 && avgs[scored[scored.length - 1]] - avgs[scored[0]] >= 0.05 ? scored[0] : null;

  return (
    <div>
      <h3 className="m-0 mb-3 text-sm font-semibold text-[var(--text-primary)]">Average by criterion</h3>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {sorted.map((cat) => {
          const val = avgs[cat];
          const pct = Math.min(100, (val / 9) * 100);
          return (
            <li key={cat}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="text-sm text-[var(--text-primary)]">{labels[cat]}</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {val > 0 ? numberFormatter.format(val) : '—'}
                </span>
              </div>
              <div
                role="meter"
                aria-label={`${labels[cat]}: average band ${val > 0 ? numberFormatter.format(val) : 'none yet'} of 9`}
                aria-valuemin={0}
                aria-valuemax={9}
                aria-valuenow={val}
                className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]"
              >
                <div className="h-full rounded-full bg-[var(--ink-blue-solid)] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      {lowest && (
        <p className="m-0 mt-4 text-sm text-[var(--text-secondary)]">
          Lowest: <strong className="font-bold text-[var(--text-primary)]">{labels[lowest]}</strong>.{' '}
          <Link
            to="/writing/practice"
            className="font-semibold text-[var(--ink-blue)] underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            Practise it
          </Link>
        </p>
      )}
    </div>
  );
}

// The dashboard loads the reports once (getProgressReports) and shares them
// with its own figures, so this section no longer fetches a second copy.
export function ProgressSection({ reports: all, loading }: { reports: FeedbackReport[]; loading: boolean }) {
  const [open, setOpen] = useState(true);
  // A report with no usable score has nothing to plot.
  const reports = useMemo(() => all.filter((r) => reportBand(r.scores) !== null), [all]);

  if (loading) {
    return (
      <div className="mb-10">
        <h2 className="mb-4 font-display text-[1.375rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">Your progress</h2>
        <div className="h-48 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] animate-pulse motion-reduce:animate-none" />
      </div>
    );
  }

  if (reports.length < 2) return null;

  return (
    <div id={PROGRESS_ID} className="mb-10 scroll-mt-24">
      <h2 className="mb-4 font-display text-[1.375rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="progress-body"
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent p-0 font-[inherit] text-[inherit] tracking-[inherit] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          Your progress
          <ChevronDown className={`size-5 text-[var(--text-secondary)] transition-transform ${open ? '' : '-rotate-90'} motion-reduce:transition-none`} aria-hidden="true" />
        </button>
      </h2>
      <div id="progress-body" hidden={!open} className="grid grid-cols-1 gap-4">
        <Card className="rounded-3xl p-5 sm:p-6">
          <TrendChart reports={reports} />
        </Card>
        <Card className="rounded-3xl p-5 sm:p-6">
          <CategoryBars reports={reports} />
        </Card>
      </div>
    </div>
  );
}
