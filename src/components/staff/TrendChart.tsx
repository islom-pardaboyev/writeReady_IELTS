import { useId } from "react";

export interface TrendPoint {
  /** The text under the point: a month or a date. */
  label: string;
  /** The band, or null for a gap (a month with no reports). */
  value: number | null;
}

const W = 420;
const H = 190;
const PAD = { top: 24, right: 18, bottom: 30, left: 38 };

/**
 * A band-score line chart for the center portal: one point per report or per
 * month. Gaps (null) break the line instead of being drawn as zero. The
 * vertical range hugs the data, in half-band steps, so a half-band change is
 * visible. `summary` is the sentence a screen reader gets in place of the
 * picture.
 */
export function TrendChart({ points, summary }: { points: TrendPoint[]; summary: string }) {
  const titleId = useId();
  const values = points.map((p) => p.value).filter((v): v is number => v !== null);
  if (values.length === 0) return null;

  let lo = Math.max(0, Math.floor((Math.min(...values) - 0.5) * 2) / 2);
  let hi = Math.min(9, Math.ceil((Math.max(...values) + 0.5) * 2) / 2);
  if (hi - lo < 1.5) {
    // A flat line still needs room: widen to 1.5 bands, inside 0..9.
    hi = Math.min(9, lo + 1.5);
    lo = Math.max(0, hi - 1.5);
  }

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * innerH;

  const ticks: number[] = [];
  for (let t = lo; t <= hi + 1e-9; t += 0.5) ticks.push(Math.round(t * 10) / 10);
  // Whole bands only when the range is tall, so the axis never crowds.
  const shownTicks = ticks.length > 6 ? ticks.filter((t) => Number.isInteger(t)) : ticks;

  // Runs of consecutive points become separate line segments.
  const segments: string[] = [];
  let run: string[] = [];
  points.forEach((p, i) => {
    if (p.value === null) {
      if (run.length > 1) segments.push(run.join(" "));
      run = [];
    } else {
      run.push(`${x(i).toFixed(1)},${y(p.value).toFixed(1)}`);
    }
  });
  if (run.length > 1) segments.push(run.join(" "));

  // Labels under the axis: all of them when there are few, else every other one.
  const every = points.length > 8 ? Math.ceil(points.length / 6) : 1;
  const showValues = points.length <= 8;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-labelledby={titleId}
      className="h-auto w-full max-w-full"
      style={{ overflow: "visible" }}
    >
      <title id={titleId}>{summary}</title>
      {shownTicks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border-color)" strokeWidth={1} />
          <text x={PAD.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={12.5} fill="var(--text-secondary)" className="font-mono tabular-nums">
            {t.toFixed(1)}
          </text>
        </g>
      ))}
      {segments.map((pts) => (
        <polyline key={pts} points={pts} fill="none" stroke="var(--ink-blue)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {points.map((p, i) =>
        p.value === null ? null : (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.value)} r={4.5} fill="var(--bg-card)" stroke="var(--ink-blue)" strokeWidth={2.5} />
            {showValues && (
              <text x={x(i)} y={y(p.value) - 10} textAnchor="middle" fontSize={12.5} fontWeight={600} fill="var(--text-primary)" className="font-mono tabular-nums">
                {p.value.toFixed(1)}
              </text>
            )}
          </g>
        ),
      )}
      {points.map((p, i) =>
        i % every === 0 ? (
          <text key={`l${i}`} x={x(i)} y={H - 8} textAnchor="middle" fontSize={12.5} fill="var(--text-secondary)">
            {p.label}
          </text>
        ) : null,
      )}
    </svg>
  );
}
