import { useMemo, useState } from 'react';
import { reportBand } from '@shared/bandScore';
import type { FeedbackReport } from '../../firebase/firestore';
import { PROGRESS_ID } from '../../lib/dashboardStats';
import { dayMonth, DS_CARD, DS_H3, oneDecimal, Segmented } from './ds';

// "Band trend": every scored report as a point, with the target as a dashed
// green line. Points under the target are red. Hover shows the band, the
// question and the date.

type Range = '30d' | 'all';
const DAY = 86_400_000;

export function BandTrendChart({ reports, target }: { reports: FeedbackReport[]; target: { band: number; label: string } | null }) {
  const [range, setRange] = useState<Range>('all');
  const [hover, setHover] = useState<number | null>(null);

  // Oldest first, scored only.
  const scored = useMemo(
    () => reports.flatMap((r) => {
      const band = reportBand(r.scores);
      return band === null ? [] : [{ report: r, band }];
    }),
    [reports],
  );
  const since = Date.now() - 30 * DAY;
  const shown = range === '30d' ? scored.filter((s) => s.report.createdAt && s.report.createdAt.getTime() >= since) : scored;

  // The design's 4-to-8 scale, widened only when a band falls outside it.
  const bands = shown.map((s) => s.band);
  const yMin = Math.min(4, ...bands.map((b) => Math.floor(b)));
  const yMax = Math.max(8, ...bands.map((b) => Math.ceil(b)));
  const yOf = (b: number) => ((yMax - b) / (yMax - yMin)) * 100;
  const ticks = Array.from({ length: yMax - yMin + 1 }, (_, i) => yMax - i);

  const n = shown.length;
  const pts = shown.map((s, i) => ({
    x: n === 1 ? 50 : (i / (n - 1)) * 100,
    y: yOf(s.band),
    band: s.band,
    title: s.report.topic,
    date: s.report.createdAt ? dayMonth.format(s.report.createdAt) : '',
    low: target ? s.band < target.band : s.band < 6,
  }));
  const line = pts.map((p) => `${p.x},${p.y}`).join(' ');
  const avg = n ? bands.reduce((a, b) => a + b, 0) / n : null;
  const best = n ? Math.max(...bands) : null;
  const tip = hover !== null ? pts[hover] : null;

  return (
    <section id={PROGRESS_ID} aria-labelledby="trend-title" className={`gs-db-stat scroll-mt-24 px-[20px] pb-[16px] pt-[20px] ${DS_CARD}`}>
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div className="flex flex-wrap items-baseline gap-[10px]">
          <h2 id="trend-title" className={DS_H3}>Band trend</h2>
          {avg !== null && best !== null && (
            <span className="text-[13px] text-ds-subtle">
              Average <b className="font-mono font-semibold text-ds-ink">{oneDecimal(avg)}</b> · Best <b className="font-mono font-semibold text-ds-ink">{oneDecimal(best)}</b>
            </span>
          )}
        </div>
        <div className="flex items-center gap-[14px]">
          {target && (
            <span className="flex items-center gap-[6px] text-[12px] text-ds-subtle">
              <span aria-hidden="true" className="w-[16px] border-t-2 border-dashed border-ds-success" />
              {target.label} {oneDecimal(target.band)}
            </span>
          )}
          <Segmented<Range>
            size="sm"
            label="Chart range"
            value={range}
            onChange={(v) => { setRange(v); setHover(null); }}
            options={[{ value: '30d', label: '30 days' }, { value: 'all', label: 'All time' }]}
          />
        </div>
      </div>

      <div
        className="relative mt-[16px] h-[220px]"
        role="img"
        aria-label={n ? `Band trend: ${n} reports, average ${oneDecimal(avg!)}, best ${oneDecimal(best!)}` : 'No reports in this range'}
      >
        {ticks.map((t) => (
          <div
            key={t}
            aria-hidden="true"
            className="absolute left-0 right-[12px] flex items-center gap-[8px]"
            style={{ top: `calc(12px + (100% - 40px) * ${(yMax - t) / (yMax - yMin)})` }}
          >
            <span className="w-[24px] -translate-y-1/2 text-right font-mono text-[11px] text-ds-faint-2">{t}</span>
            <span className="flex-1 -translate-y-1/2 border-t border-ds-border-soft" />
          </div>
        ))}
        <div className="absolute bottom-[28px] left-[36px] right-[12px] top-[12px]" onMouseLeave={() => setHover(null)}>
          {target && target.band >= yMin && target.band <= yMax && (
            <div aria-hidden="true" className="absolute inset-x-0 border-t-2 border-dashed border-ds-success opacity-70" style={{ top: `${yOf(target.band)}%` }} />
          )}
          {n === 0 ? (
            <p className="absolute inset-0 m-0 grid place-items-center text-[13px] text-ds-subtle">No reports in the last 30 days.</p>
          ) : (
            <>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
                {n > 1 && <polygon points={`0,100 ${line} 100,100`} fill="var(--ds-primary)" fillOpacity="0.07" />}
                {n > 1 && (
                  <polyline points={line} fill="none" stroke="var(--ds-primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                )}
              </svg>
              {pts.map((p, i) => (
                <div key={i}>
                  <button
                    type="button"
                    aria-label={`Band ${oneDecimal(p.band)}, ${p.title}, ${p.date}`}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    className="absolute flex size-[22px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                    style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  >
                    <span
                      className="block rounded-full border-[2.5px] border-solid bg-ds-surface transition-[width,height] duration-100"
                      style={{ width: hover === i ? 12 : 9, height: hover === i ? 12 : 9, borderColor: p.low ? 'var(--ds-danger)' : 'var(--ds-primary)' }}
                    />
                  </button>
                  <div
                    aria-hidden="true"
                    className="absolute top-[calc(100%+10px)] -translate-x-1/2 whitespace-nowrap text-[11px] text-ds-faint-2"
                    style={{ left: `${p.x}%`, opacity: n > 8 && i % 2 === 1 && i !== n - 1 ? 0 : 1 }}
                  >
                    {p.date}
                  </div>
                </div>
              ))}
              {tip && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute z-10 max-w-[260px] rounded-[8px] bg-ds-tooltip px-[10px] py-[7px] text-[12px] text-white shadow-[0_6px_16px_rgba(20,20,43,0.18)]"
                  style={{ left: `${tip.x}%`, top: `${tip.y}%`, transform: 'translate(-50%, calc(-100% - 14px))' }}
                >
                  <div className="font-mono text-[14px] font-semibold">Band {oneDecimal(tip.band)}</div>
                  <div className="truncate text-ds-tooltip-sub">{tip.title} · {tip.date}</div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
