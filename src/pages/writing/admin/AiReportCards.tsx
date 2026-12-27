import { Reveal, Figure } from "@/components/ui/Reveal";
// The two AI report cards on the admin Overview: reports a day, split into
// paid, free and bonus, and the newest reports with where each was written.
// They take their data as props; AdminHome.tsx reads it.
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { LoadError } from "@/components/staff/parts";
import { Segmented, Tag, type TagTone } from "@/components/staff/kit";
import { isPaying, localDayKey, planLabel, timeAgo } from "./format";
import { countReports, type ReportLite } from "./aiReports";
import type { UserRow } from "./types";
import { Card, CardHead, Skeleton, linkClass } from "./homeParts";

type Range = 7 | 14 | 30;

const KINDS = [
  { id: "paid", label: "Paid", color: "bg-[var(--ink-blue-solid)]" },
  { id: "free", label: "Free", color: "bg-[var(--ad-ok-dot)]" },
  { id: "bonus", label: "Bonus", color: "bg-[var(--ad-warn-dot)]" },
] as const;

/** `reports` covers at least the last 30 days; the range switch only slices them. */
export function ReportsChartCard({ reports, loading, failed, onRetry, className }: {
  reports: ReportLite[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  className?: string;
}) {
  const [range, setRange] = useState<Range>(14);
  // One bar a day, newest last.
  const bars = useMemo(() => {
    const perDay = new Map<string, ReportLite[]>();
    for (const r of reports) {
      if (!r.createdAt) continue;
      const key = localDayKey(r.createdAt.toISOString());
      perDay.set(key, [...(perDay.get(key) ?? []), r]);
    }
    return Array.from({ length: range }, (_, i) => {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() - (range - 1 - i));
      const key = localDayKey(date.toISOString());
      const list = perDay.get(key) ?? [];
      return { key, date, list, counts: countReports(list) };
    });
  }, [reports, range]);
  const totals = useMemo(() => countReports(bars.flatMap((b) => b.list)), [bars]);
  const max = Math.max(1, ...bars.map((b) => b.counts.total));
  const kinds = KINDS.filter((k) => k.id !== "bonus" || totals.bonus > 0);

  return (
    <Card className={cn("flex flex-col gap-4 p-5", className)}>
      <CardHead
        title="AI reports"
        sub={failed ? "Could not load" : `Last ${range} days · ${totals.total} total`}
        action={
          <Segmented<`${Range}`>
            size="sm"
            label="Days shown"
            value={`${range}`}
            onChange={(v) => setRange(Number(v) as Range)}
            options={[{ value: "7", label: "7 days" }, { value: "14", label: "14 days" }, { value: "30", label: "30 days" }]}
          />
        }
      />
      {failed ? (
        <LoadError what="the report counts" onRetry={onRetry} className="py-6" />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px]">
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {kinds.map((k) => (
                <li key={k.id} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn("size-2.5 rounded-[3px]", k.color)} />
                  <span className="text-[var(--text-secondary)]">{k.label}</span>
                  <b className="font-mono font-medium">{<Figure loading={loading}>{totals[k.id]}</Figure>}</b>
                </li>
              ))}
            </ul>
            <p className="text-[var(--text-secondary)]">
              Website <b className="font-mono font-medium text-[var(--text-primary)]">{<Figure loading={loading}>{totals.site}</Figure>}</b>
              {" · "}Telegram <b className="font-mono font-medium text-[var(--text-primary)]">{<Figure loading={loading}>{totals.telegram}</Figure>}</b>
            </p>
          </div>
          <div role="img" aria-label={`AI reports a day, last ${range} days: ${totals.total} in total, ${totals.paid} paid, ${totals.free} free, ${totals.bonus} bonus`} className="flex h-[150px] items-end gap-1 border-b border-[var(--ad-divider)]">
            {bars.map((b) => (
              <div key={b.key} className="group relative flex h-full flex-1 items-end">
                {loading || b.counts.total === 0 ? (
                  <div className="h-[1.5%] w-full rounded-t-[3px] bg-[var(--ad-soft-2)]" />
                ) : (
                  <div
                    className="flex min-h-[4%] w-full flex-col-reverse overflow-hidden rounded-t-[3px] transition-opacity group-hover:opacity-80"
                    style={{ height: `${(b.counts.total / max) * 100}%` }}
                  >
                    {KINDS.map((k) => (b.counts[k.id] ? <div key={k.id} className={cn("w-full", k.color)} style={{ flexGrow: b.counts[k.id] }} /> : null))}
                  </div>
                )}
                <span className="pointer-events-none absolute bottom-full left-1/2 z-[1] mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--text-primary)] px-2 py-1 text-xs text-[var(--bg-card)] group-hover:block">
                  {b.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {b.counts.total} {b.counts.total === 1 ? "report" : "reports"}
                  {b.counts.total > 0 && ` (${KINDS.filter((k) => b.counts[k.id]).map((k) => `${b.counts[k.id]} ${k.label.toLowerCase()}`).join(", ")})`}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

/** The plan tag of a report: which allowance paid for it, else the student's plan. */
function reportPlan(r: ReportLite, user: UserRow | undefined): { label: string; tone: TagTone } {
  if (r.source === "free") return { label: "Free", tone: "neutral" };
  if (r.source === "bonus") return { label: "Bonus", tone: "warning" };
  if (user && isPaying(user)) return { label: planLabel(user), tone: "plan" };
  // A plan report by a student whose plan has since gone.
  return { label: "Paid", tone: "plan" };
}

const bandTone = (band: string) => {
  const n = Number(band);
  return n >= 7 ? "text-[var(--ad-ok)]" : n > 0 && n < 4 ? "text-[var(--ad-danger-strong)]" : "text-[var(--text-primary)]";
};

// A phone has no room for Mode and From beside the student, so it leaves them out.
const COLUMNS = "grid grid-cols-[minmax(0,1fr)_48px_84px_32px] gap-x-2 sm:grid-cols-[minmax(0,1fr)_56px_70px_76px_90px_40px]";

export function LatestReportsCard({ reports, users, loading, failed, onRetry, onStudent, onTelegram, onViewAll, className }: {
  reports: ReportLite[];
  users: Map<string, UserRow>;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onStudent: (uid: string) => void;
  /** A report by a Telegram account with no site account. */
  onTelegram: () => void;
  onViewAll: () => void;
  className?: string;
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="flex items-center justify-between px-5 py-4">
        <h2 className="font-display text-base font-extrabold tracking-[-0.01em]">Latest AI reports</h2>
        <button type="button" onClick={onViewAll} className={linkClass}>View all →</button>
      </div>
      <div className={cn(COLUMNS, "border-y border-[var(--ad-divider)] bg-[var(--ad-surface)] px-5 py-2 text-xs text-[var(--ad-faint)]")}>
        <span>Student</span><span>Task</span><span className="hidden sm:block">Mode</span><span className="hidden sm:block">From</span><span>Plan</span><span className="text-right">Band</span>
      </div>
      <Reveal loading={loading}>{loading ? (
        <Skeleton rows={4} />
      ) : failed ? (
        <LoadError what="the latest reports" onRetry={onRetry} className="py-8" />
      ) : reports.length === 0 ? (
        <p className="px-5 py-8 text-center text-[13.5px] text-[var(--text-secondary)]">No reports yet.</p>
      ) : (
        reports.map((r) => {
          const user = r.uid ? users.get(r.uid) : undefined;
          const plan = reportPlan(r, user);
          // An account made with "Continue with Telegram" has no email.
          const who = user?.email || r.telegramName || "Unknown student";
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => (r.uid ? onStudent(r.uid) : onTelegram())}
              className={cn(COLUMNS, "w-full items-center border-b border-[var(--ad-row)] px-5 py-[11px] text-left text-[13.5px] transition-colors last:border-b-0 hover:bg-[var(--ad-row-hover)] focus-visible:bg-[var(--ad-row-hover)] focus-visible:outline-none")}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{who}</span>
                <span className="text-xs text-[var(--ad-faint)]">{timeAgo(r.createdAt)}{r.uid ? "" : " · no site account"}</span>
              </span>
              <span className="text-[var(--ad-text-3)]">{r.taskType}</span>
              <span className="hidden text-[var(--ad-text-3)] sm:block">{r.mode || "—"}</span>
              <span className="hidden text-[var(--ad-text-3)] sm:block">{r.channel === "telegram" ? "Telegram" : "Website"}</span>
              <span><Tag tone={plan.tone}>{plan.label}</Tag></span>
              <span className={cn("text-right font-mono font-medium", bandTone(r.band))}>{r.band || "—"}</span>
            </button>
          );
        })
      )}</Reveal>
    </Card>
  );
}
