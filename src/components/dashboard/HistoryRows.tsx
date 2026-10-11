import { Link } from 'react-router';
import { Clock, Download, Loader2 } from 'lucide-react';
import { Badge } from '../ui/badge';
import { CRITERIA, reportBand, type Criterion } from '@shared/bandScore';
import type { FeedbackReport } from '../../firebase/firestore';
import type { HumanReview } from '../../types';

// One line each for a past AI report and a teacher review on the dashboard.
// A row scans faster than a card, and a list of ten fits where three cards did.

const relativeTimeFormat = new Intl.RelativeTimeFormat(navigator.language, { numeric: 'auto' });

function timeAgo(date: Date | null): string {
  if (!date) return '';
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return relativeTimeFormat.format(-mins, 'minute');
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return relativeTimeFormat.format(-hrs, 'hour');
  const days = Math.floor(hrs / 24);
  if (days < 7) return relativeTimeFormat.format(-days, 'day');
  return new Intl.DateTimeFormat(navigator.language, { day: 'numeric', month: 'short' }).format(date);
}

/** The report's official overall band, the same number the report showed. */
function overallBand(scores: Record<string, number>): string {
  const band = reportBand(scores);
  return band === null ? '—' : band.toFixed(1);
}

function bandColor(band: string): string {
  const n = parseFloat(band);
  if (isNaN(n)) return 'text-[var(--text-secondary)]';
  if (n >= 7) return 'text-emerald-600 dark:text-emerald-400';
  if (n >= 6) return 'text-blue-600 dark:text-blue-400';
  if (n >= 5) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-500 dark:text-red-400';
}

const SCORE_LABELS: Record<Criterion, string> = {
  taskAchievement: 'TA',
  coherenceCohesion: 'CC',
  lexicalResource: 'LR',
  grammaticalRangeAccuracy: 'GRA',
};

/**
 * The four criteria in the examiner's order. The stored scores also hold the
 * overall band (shown large on the row already), and a stored map keeps no
 * fixed key order, so the chips came out shuffled from row to row.
 */
function criterionRows(scores: Record<string, number>, taskType: string) {
  const task2 = !taskType.toLowerCase().includes('1');
  return CRITERIA.filter((c) => typeof scores[c] === 'number').map((c) => ({
    key: c,
    // Task 2 calls the first criterion Task Response.
    label: c === 'taskAchievement' && task2 ? 'TR' : SCORE_LABELS[c],
    value: scores[c],
  }));
}

export function ReportRow({
  report,
  canDownload,
  downloading,
  downloadsBusy,
  onDownload,
}: {
  report: FeedbackReport;
  canDownload: boolean;
  /** This row's PDF is being prepared. */
  downloading: boolean;
  /** Some row's PDF is being prepared, so no other can start. */
  downloadsBusy: boolean;
  onDownload: (id: string) => void;
}) {
  const band = overallBand(report.scores);
  const task1 = report.taskType?.toLowerCase().includes('1');
  const chips = criterionRows(report.scores, report.taskType ?? '');

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2.5 px-5 py-4 sm:grid-cols-[4.75rem_minmax(0,1fr)_3.25rem_8.5rem] sm:items-center sm:gap-y-0">
      <div className="sm:col-start-1 sm:row-start-1">
        <Badge variant={task1 ? 'purple' : 'info'}>{task1 ? 'Task 1' : 'Task 2'}</Badge>
      </div>

      <div className="min-w-0 sm:col-start-2 sm:row-start-1">
        <p className="text-sm font-semibold leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]">{report.topic}</p>
        {chips.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Criteria scores">
            {chips.map((c) => (
              <li
                key={c.key}
                className="rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[var(--text-secondary)]"
              >
                {c.label} <span className="ml-0.5 font-mono tabular-nums text-[var(--text-primary)]">{c.value.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p
        className={`col-start-2 row-start-1 row-span-2 self-start text-right font-mono text-[1.625rem] font-semibold leading-none tracking-[-0.03em] tabular-nums sm:col-start-3 sm:row-span-1 sm:self-center ${bandColor(band)}`}
        aria-label={`Overall band ${band}`}
      >
        {band}
      </p>

      <div className="col-span-2 flex items-center justify-between gap-3 text-xs text-[var(--text-secondary)] sm:col-span-1 sm:col-start-4 sm:row-start-1 sm:flex-col sm:items-end sm:gap-1.5">
        <span>{timeAgo(report.createdAt)}</span>
        {canDownload && (
          <button
            type="button"
            onClick={() => onDownload(report.id)}
            disabled={downloadsBusy}
            aria-label={`Download PDF: ${report.topic}`}
            className="inline-flex cursor-pointer items-center gap-1 rounded border-0 bg-transparent p-0 font-semibold text-brand-blue-600 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-default disabled:opacity-60 dark:text-brand-blue-400"
          >
            {downloading ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download className="size-3.5" aria-hidden="true" />}
            {downloading ? 'Preparing…' : 'PDF'}
          </button>
        )}
      </div>
    </li>
  );
}

export function HumanReviewRow({ review }: { review: HumanReview }) {
  const taskLabel = [review.task1 && 'Task 1', review.task2 && 'Task 2'].filter(Boolean).join(' & ');
  const checked = review.status === 'checked';

  return (
    <li>
      <Link
        to={`/human-review/${review.id}`}
        className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-[var(--text-primary)] no-underline transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]"
      >
        <Badge variant="purple">{taskLabel || review.mode}</Badge>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{review.teacherName}</span>
          <span className="block text-xs text-[var(--text-secondary)]">{timeAgo(review.requestedAt)}</span>
        </span>
        {checked ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <Download className="size-3.5" aria-hidden="true" /> Feedback ready
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
            <Clock className="size-3.5" aria-hidden="true" /> Awaiting review
          </span>
        )}
      </Link>
    </li>
  );
}
