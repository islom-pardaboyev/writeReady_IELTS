import { Reveal, Figure } from "@/components/ui/Reveal";
// The two report cards of the Pilot users page: reports a day (counted or not)
// and the newest reports of the pilot students. Same look as AiReportCards.tsx.
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { LoadError } from "@/components/staff/parts";
import { Tag } from "@/components/staff/kit";
import { localDayKey, timeAgo } from "./format";
import { Card, CardHead, Skeleton } from "./homeParts";
import { isCounted } from "./pilotSignals";
import { MODE_LABEL, type PilotReportItem } from "./pilotUi";
import type { UserReport } from "./userReports";

const DAYS = 14;
const LATEST = 20;

const COUNTED = { label: "Counted", color: "bg-[var(--ad-ok-dot)]" };
const NOT_COUNTED = { label: "Not counted", color: "bg-[var(--border-strong)]" };

export function PilotChartCard({ items, loading, failed, onRetry, className }: {
  items: PilotReportItem[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  className?: string;
}) {
  const bars = useMemo(() => {
    const perDay = new Map<string, { counted: number; other: number }>();
    for (const { report } of items) {
      if (!report.createdAt) continue;
      const key = localDayKey(report.createdAt.toISOString());
      const cell = perDay.get(key) ?? { counted: 0, other: 0 };
      if (isCounted(report)) cell.counted += 1; else cell.other += 1;
      perDay.set(key, cell);
    }
    return Array.from({ length: DAYS }, (_, i) => {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() - (DAYS - 1 - i));
      const key = localDayKey(date.toISOString());
      const c = perDay.get(key) ?? { counted: 0, other: 0 };
      return { key, date, ...c, total: c.counted + c.other };
    });
  }, [items]);
  const counted = bars.reduce((n, b) => n + b.counted, 0);
  const other = bars.reduce((n, b) => n + b.other, 0);
  const max = Math.max(1, ...bars.map((b) => b.total));

  return (
    <Card className={cn("flex flex-col gap-4 p-5", className)}>
      <CardHead title="Pilot reports" sub={failed ? "Could not load" : `Last ${DAYS} days · ${counted + other} total`} />
      {failed ? (
        <LoadError what="the pilot reports" onRetry={onRetry} className="py-6" />
      ) : (
        <>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
            {([[COUNTED, counted], [NOT_COUNTED, other]] as const).map(([k, n]) => (
              <li key={k.label} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("size-2.5 rounded-[3px]", k.color)} />
                <span className="text-[var(--text-secondary)]">{k.label}</span>
                <b className="font-mono font-medium">{<Figure loading={loading}>{n}</Figure>}</b>
              </li>
            ))}
          </ul>
          <div role="img" aria-label={`Pilot reports a day, last ${DAYS} days: ${counted} counted, ${other} not counted`} className="flex h-[150px] items-end gap-1 border-b border-[var(--ad-divider)]">
            {bars.map((b) => (
              <div key={b.key} className="group relative flex h-full flex-1 items-end">
                {loading || b.total === 0 ? (
                  <div className="h-[1.5%] w-full rounded-t-[3px] bg-[var(--ad-soft-2)]" />
                ) : (
                  <div className="flex min-h-[4%] w-full flex-col-reverse overflow-hidden rounded-t-[3px] transition-opacity group-hover:opacity-80" style={{ height: `${(b.total / max) * 100}%` }}>
                    {b.counted > 0 && <div className={cn("w-full", COUNTED.color)} style={{ flexGrow: b.counted }} />}
                    {b.other > 0 && <div className={cn("w-full", NOT_COUNTED.color)} style={{ flexGrow: b.other }} />}
                  </div>
                )}
                <span className="pointer-events-none absolute bottom-full left-1/2 z-[1] mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--text-primary)] px-2 py-1 text-xs text-[var(--bg-card)] group-hover:block">
                  {b.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {b.total} {b.total === 1 ? "report" : "reports"}
                  {b.total > 0 && ` (${b.counted} counted, ${b.other} not)`}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

const COLUMNS = "grid grid-cols-[minmax(0,1fr)_56px_90px_56px_44px_96px] gap-x-2";

const modeLabel = (r: UserReport) => (r.mode ? MODE_LABEL[r.mode] ?? r.mode : r.channel === "bot" ? "Bot" : "—");
const taskLabel = (r: UserReport) => (/1/.test(r.taskType) ? "Task 1" : "Task 2");

export function PilotLatestCard({ items, loading, failed, onRetry, onStudent, className }: {
  items: PilotReportItem[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onStudent: (uid: string) => void;
  className?: string;
}) {
  const latest = items.slice(0, LATEST);
  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="px-5 py-4"><CardHead title="Latest reports" sub={`The ${LATEST} newest from pilot students`} /></div>
      <div className={cn(COLUMNS, "border-y border-[var(--ad-divider)] bg-[var(--ad-surface)] px-5 py-2 text-xs text-[var(--ad-faint)]")}>
        <span>Student</span><span>Task</span><span>Mode</span><span className="text-right">Words</span><span className="text-right">Band</span><span className="text-right">Counted?</span>
      </div>
      <Reveal loading={loading}>{loading ? (
        <Skeleton rows={4} />
      ) : failed ? (
        <LoadError what="the latest reports" onRetry={onRetry} className="py-8" />
      ) : latest.length === 0 ? (
        <p className="px-5 py-8 text-center text-[13.5px] text-[var(--text-secondary)]">No reports from pilot students yet.</p>
      ) : (
        latest.map(({ report: r, user }) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onStudent(user.id)}
            className={cn(COLUMNS, "w-full items-center border-b border-[var(--ad-row)] px-5 py-[11px] text-left text-[13.5px] transition-colors last:border-b-0 hover:bg-[var(--ad-row-hover)] focus-visible:bg-[var(--ad-row-hover)] focus-visible:outline-none")}
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{user.email}</span>
              <span className="text-xs text-[var(--ad-faint)]">{timeAgo(r.createdAt)}</span>
            </span>
            <span className="text-[var(--ad-text-3)]">{taskLabel(r)}</span>
            <span className="text-[var(--ad-text-3)]">{modeLabel(r)}</span>
            <span className="text-right font-mono tabular-nums text-[var(--ad-text-3)]">{typeof r.words === "number" ? r.words : "—"}</span>
            <span className="text-right font-mono font-medium">{r.band === null ? "—" : r.band.toFixed(1)}</span>
            <span className="text-right"><Tag tone={isCounted(r) ? "success" : "neutral"}>{isCounted(r) ? "Counted" : "Not counted"}</Tag></span>
          </button>
        ))
      )}</Reveal>
    </Card>
  );
}
