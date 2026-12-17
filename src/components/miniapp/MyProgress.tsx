import { useEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { reportBand } from '@shared/bandScore';
import { getProgressReports, type FeedbackReport } from '@/firebase/firestore';
import { SkeletonSwap } from '@/components/ui/SkeletonSwap';

/**
 * "My progress" on the Profile tab: the band of every scored report as a line,
 * with average and best, and the newest reports below it. A tap on a report
 * opens it. Reads the signed-in student's own reports (the same read as the
 * dashboard's band trend) once, when the tab is shown.
 */

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const one = (n: number) => n.toFixed(1);

export function MyProgress({ uid, target, onOpen, onAll }: { uid: string; /** The band the student is aiming for, from their goal (null when none is set). */ target: number | null; onOpen: (id: string) => void; onAll: () => void }) {
  const [reports, setReports] = useState<FeedbackReport[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getProgressReports(uid)
      .then((r) => { if (live) setReports(r); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [uid]);

  // Oldest first, scored only.
  const scored = useMemo(
    () => (reports ?? []).flatMap((r) => {
      const band = reportBand(r.scores);
      return band === null ? [] : [{ report: r, band }];
    }),
    [reports],
  );

  if (failed) return null;

  const bands = scored.map((s) => s.band);
  const avg = bands.length ? bands.reduce((a, b) => a + b, 0) / bands.length : null;
  const best = bands.length ? Math.max(...bands) : null;
  const recent = [...scored].reverse().slice(0, 5);

  return (
    <SkeletonSwap
      loading={reports === null}
      skeleton={<div aria-busy="true" aria-label="Loading progress" className="h-[168px] animate-pulse rounded-[20px] bg-[var(--ma-raised)] motion-reduce:animate-none" />}
    >
    <section aria-labelledby="my-progress" className="flex flex-col gap-2">
      <h2 id="my-progress" className="px-1 text-[15px] font-semibold text-[var(--ma-text)]">My progress</h2>
      <div className="overflow-hidden ma-card">
        {scored.length === 0 ? (
          <p className="px-4 py-5 text-[14px] leading-relaxed text-[var(--ma-muted)]">Your first AI report will show here, with your band over time.</p>
        ) : (
          <>
            <div className="flex items-baseline gap-4 px-4 pt-4">
              <span className="text-[13px] text-[var(--ma-muted)]">Average <b className="mx-mono text-[15px] font-semibold text-[var(--ma-text)]">{one(avg ?? 0)}</b></span>
              <span className="text-[13px] text-[var(--ma-muted)]">Best <b className="mx-mono text-[15px] font-semibold text-[var(--ma-text)]">{one(best ?? 0)}</b></span>
              {target !== null && <span className="text-[13px] text-[var(--ma-muted)]">Target <b className="mx-mono text-[15px] font-semibold text-[var(--ma-text)]">{one(target)}</b></span>}
            </div>
            <Trend bands={bands} target={target} />
          </>
        )}
        {recent.map(({ report, band }, i) => (
          <button
            key={report.id}
            type="button"
            onClick={() => onOpen(report.id)}
            className={`flex w-full items-center gap-3 border-t border-[var(--ma-divide)] px-4 py-3 text-left transition-colors active:bg-[var(--ma-raised)] focus-visible:bg-[var(--ma-raised)] focus-visible:outline-none ${i === 0 && scored.length === 0 ? 'border-t-0' : ''}`}
          >
            <span className="mx-mono w-9 shrink-0 text-[17px] font-semibold text-[var(--ma-text)]">{one(band)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium text-[var(--ma-text)]">{report.topic}</span>
              <span className="block text-[12px] text-[var(--ma-muted)]">{report.taskType === 'task1' ? 'Task 1' : 'Task 2'}{report.createdAt ? ` · ${day.format(report.createdAt)}` : ''}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-[var(--ma-faint)]" aria-hidden />
          </button>
        ))}
        {scored.length > 0 && (
          <button
            type="button"
            onClick={onAll}
            className="flex w-full items-center justify-between border-t border-[var(--ma-divide)] px-4 py-3 text-left text-[14px] font-semibold text-[var(--ma-lilac)] transition-colors active:bg-[var(--ma-raised)] focus-visible:outline-none"
          >
            See all in Dashboard
            <ChevronRight className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </section>
    </SkeletonSwap>
  );
}

/** The bands as a line on the design's 4 to 8 scale (widened when a band falls outside it). */
function Trend({ bands, target }: { bands: number[]; target: number | null }) {
  const all = target === null ? bands : [...bands, target];
  const lo = Math.min(4, ...all.map(Math.floor));
  const hi = Math.max(8, ...all.map(Math.ceil));
  const W = 320;
  const H = 96;
  const pad = 10;
  const n = bands.length;
  const pts = bands.map((b, i) => ({
    x: n === 1 ? W / 2 : pad + (i / (n - 1)) * (W - pad * 2),
    y: pad + ((hi - b) / (hi - lo)) * (H - pad * 2),
  }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-24 w-full px-2 py-2" role="img" aria-label={`Band trend over ${n} reports, latest ${one(bands[n - 1])}${target !== null ? `, target ${one(target)}` : ''}`}>
      {Array.from({ length: hi - lo + 1 }, (_, i) => {
        const y = pad + (i / (hi - lo)) * (H - pad * 2);
        return <line key={i} x1={0} x2={W} y1={y} y2={y} stroke="var(--ma-divide)" strokeWidth={1} />;
      })}
      {target !== null && (() => {
        const y = pad + ((hi - target) / (hi - lo)) * (H - pad * 2);
        return <line x1={0} x2={W} y1={y} y2={y} stroke="var(--ma-ok)" strokeWidth={1.5} strokeDasharray="5 4" />;
      })()}
      {n > 1 && <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="var(--ma-lilac)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={i === n - 1 ? 4.5 : 3} fill="var(--ma-lilac)" />
      ))}
    </svg>
  );
}
