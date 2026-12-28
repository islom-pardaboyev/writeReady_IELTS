import { Link } from 'react-router';
import { useState } from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import { CRITERIA, reportBand, type Criterion } from '@shared/bandScore';
import type { FeedbackReport } from '../../firebase/firestore';
import { isTask1 } from '../../lib/dashboardStats';
import { bandTone, dayMonth, DS_CARD, DS_H3, DsSkeleton, Segmented } from './ds';
import { SkeletonSwap } from '../ui/SkeletonSwap';
import { STATE_ACTION } from '../ui/InlineState';

// "Recent reports": the newest five AI reports, filtered by task, with each
// criterion, the overall band and the PDF when it is still kept.

type Filter = 'all' | '1' | '2';
const PREVIEW = 5;
const COLS = 'grid grid-cols-[64px_minmax(0,1fr)_52px_36px] gap-[16px] max-[480px]:grid-cols-[56px_minmax(0,1fr)_44px_32px] max-[480px]:gap-[10px]';

const CODES: Record<Criterion, string> = {
  taskAchievement: 'TA',
  coherenceCohesion: 'CC',
  lexicalResource: 'LR',
  grammaticalRangeAccuracy: 'GRA',
};

/** The four criteria in the examiner's order; Task 2 calls the first one TR. */
function chips(r: FeedbackReport) {
  const task1 = isTask1(r.taskType);
  return CRITERIA.filter((c) => typeof r.scores[c] === 'number').map((c) => ({
    key: c,
    code: c === 'taskAchievement' && !task1 ? 'TR' : CODES[c],
    value: r.scores[c],
  }));
}

export function ReportsTable({
  reports,
  total,
  loading,
  pdfLimit,
  downloadable,
  downloadingId,
  downloadError,
  onDownload,
}: {
  /** Newest first. */
  reports: FeedbackReport[];
  total: number;
  loading: boolean;
  pdfLimit: number;
  downloadable: Set<string>;
  downloadingId: string | null;
  downloadError: string | null;
  onDownload: (id: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [showAll, setShowAll] = useState(false);
  const filtered = reports.filter((r) => filter === 'all' || (filter === '1') === isTask1(r.taskType));
  const rows = showAll ? filtered : filtered.slice(0, PREVIEW);

  return (
    <section data-tour="reports" aria-labelledby="recent-title" className={`gs-db-stat min-w-0 flex-[2_1_560px] overflow-hidden ${DS_CARD}`}>
      <div className="flex flex-wrap items-center justify-between gap-[12px] px-[20px] pb-[14px] pt-[20px]">
        <div className="flex items-baseline gap-[8px]">
          <h2 id="recent-title" className={DS_H3}>Recent reports</h2>
          {!loading && <span className="text-[13px] text-ds-faint">{total} total</span>}
        </div>
        <Segmented<Filter>
          label="Show reports for"
          value={filter}
          onChange={(v) => { setFilter(v); setShowAll(false); }}
          options={[{ value: 'all', label: 'All' }, { value: '1', label: 'Task 1' }, { value: '2', label: 'Task 2' }]}
        />
      </div>

      <div aria-hidden="true" className={`${COLS} border-y border-ds-border-soft bg-ds-thead px-[20px] py-[8px] text-[11px] font-bold uppercase tracking-[0.05em] text-ds-faint`}>
        <span>Task</span><span>Question &amp; criteria</span><span className="text-right">Band</span><span />
      </div>

      {downloadError && <p role="alert" className="m-0 border-b border-ds-border-soft px-[20px] py-[10px] text-[12px] text-ds-danger-text">{downloadError}</p>}

      <SkeletonSwap
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-[1px]">
            {[0, 1, 2].map((i) => (
              <div key={i} className="border-b border-ds-border-soft px-[20px] py-[14px]"><DsSkeleton className="h-[52px] w-full" /></div>
            ))}
          </div>
        }
      >
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-[6px] border-b border-ds-border-soft px-[20px] py-[36px] text-center">
          <FileText className="size-[22px] text-ds-faint" aria-hidden="true" />
          <p className="m-0 text-[14px] font-semibold text-ds-ink">{reports.length === 0 ? 'No reports yet' : `No Task ${filter} reports yet`}</p>
          <p className="m-0 text-[13px] text-ds-subtle">Submit an essay for AI feedback and it shows here.</p>
          <Link to="/writing/quick" className={`mt-[8px] ${STATE_ACTION}`}>Write an essay</Link>
        </div>
      ) : (
        <ul className="m-0 list-none p-0">
          {rows.map((r) => {
            const band = reportBand(r.scores);
            const tone = band === null ? null : bandTone(band);
            const task1 = isTask1(r.taskType);
            const canDownload = downloadable.has(r.id);
            const busy = downloadingId === r.id;
            return (
              <li key={r.id} className={`${COLS} items-center border-b border-ds-border-soft px-[20px] py-[14px] transition-colors hover:bg-ds-row-hover`}>
                <span className={`justify-self-start rounded-[6px] px-[8px] py-[3px] text-[12px] font-bold ${task1 ? 'bg-ds-task1-bg text-ds-task1-text' : 'bg-ds-primary-soft text-ds-primary-text'}`}>
                  Task {task1 ? 1 : 2}
                </span>
                <div className="min-w-0">
                  <div className="text-pretty text-[14px] font-semibold text-ds-ink [overflow-wrap:anywhere]">{r.topic || 'Untitled question'}</div>
                  {r.createdAt && <div className="mt-[2px] text-[12px] text-ds-faint">{dayMonth.format(r.createdAt)}</div>}
                  {chips(r).length > 0 && (
                    <ul aria-label="Criteria scores" className="m-0 mt-[8px] flex list-none flex-wrap gap-[4px] p-0">
                      {chips(r).map((c) => (
                        <li key={c.key} className="whitespace-nowrap rounded-[5px] bg-ds-chip-2 px-[6px] py-[3px] font-mono text-[11px] text-ds-muted">
                          {c.code} <b className="font-semibold text-ds-ink">{c.value.toFixed(1)}</b>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <span
                  aria-label={band === null ? 'No band' : `Overall band ${band.toFixed(1)}`}
                  className={`justify-self-end rounded-[7px] px-[8px] py-[3px] font-mono text-[15px] font-semibold tabular-nums ${tone ? `${tone.bg} ${tone.fg}` : 'text-ds-faint'}`}
                >
                  {band === null ? '—' : band.toFixed(1)}
                </span>
                {canDownload ? (
                  <button
                    type="button"
                    title="Download PDF"
                    aria-label={`Download PDF: ${r.topic}`}
                    disabled={downloadingId !== null}
                    onClick={() => onDownload(r.id)}
                    className="grid size-[32px] cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-ds-subtle transition-colors hover:bg-ds-primary-soft hover:text-ds-primary-text focus-ring-ds disabled:cursor-default disabled:opacity-60"
                  >
                    {busy ? <Loader2 className="size-[19px] animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download className="size-[19px]" aria-hidden="true" />}
                  </button>
                ) : <span />}
              </li>
            );
          })}
        </ul>
      )}
      </SkeletonSwap>

      <div className="flex flex-wrap items-center justify-between gap-[8px] px-[20px] py-[14px] text-[12px] text-ds-faint">
        <span>{pdfLimit > 0 ? `PDFs are kept for your last ${pdfLimit} reports.` : ''}</span>
        {filtered.length > PREVIEW && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            aria-expanded={showAll}
            className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-[13px] font-semibold text-ds-primary-text hover:underline focus-ring-ds"
          >
            {showAll ? 'Show the newest 5' : `View all ${filtered.length} reports →`}
          </button>
        )}
      </div>
    </section>
  );
}
