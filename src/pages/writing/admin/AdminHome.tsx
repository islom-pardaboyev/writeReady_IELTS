import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { collection, getDocs, limit, orderBy, query, Timestamp, where } from "firebase/firestore";
import { adminDb as db } from "@/firebase/adminConfig";
import { getFeatureFlag, getMaintenanceStatus, type MaintenanceStatus } from "@/hooks/useFeatureFlag";
import { getScoreTestSettings } from "@/lib/scoreTest";
import { formatDuration } from "@/lib/duration";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { LoadError, StatStrip } from "@/components/staff/parts";
import { Segmented, Tag, type TagTone } from "@/components/staff/kit";
import { daysUntil, isExpiredPaid, isPaying, localDayKey, planLabel, timeAgo } from "./format";
import type { AdminSection, Intent, PendingReview, RegisterRefresh, UserRow } from "./types";
import { reportBand } from "@shared/bandScore";

interface CenterLite { id: string; name: string; expiresAt: string }
/** `source` says which allowance paid for the report. Reports written before
 *  it was recorded have none, which reads as an ordinary plan report. */
type ReportSource = "paid" | "bonus" | "free";
interface ReportLite { id: string; uid: string; taskType: string; band: string; source: ReportSource | null; createdAt: Date | null }

const ENDING_SOON_DAYS = 14;
const CHART_DAYS = 30;
type Range = 7 | 14 | 30;

// The report's official overall band, the same number the student saw.
function overallBand(scores: Record<string, unknown>): string {
  const band = reportBand(scores);
  return band === null ? "" : band.toFixed(1);
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** "Wednesday, 2 December 2026". */
function longDate(d: Date): string {
  const weekday = d.toLocaleDateString("en-GB", { weekday: "long" });
  const rest = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return `${weekday}, ${rest}`;
}

/** The plan tag of a report: which allowance paid for it, else the student's plan. */
function reportPlan(r: ReportLite, user: UserRow | undefined): { label: string; tone: TagTone } {
  if (r.source === "free") return { label: "Free weekly", tone: "neutral" };
  if (r.source === "bonus") return { label: "Bonus", tone: "warning" };
  if (user) return { label: planLabel(user), tone: isPaying(user) ? "plan" : "neutral" };
  return { label: "Plan", tone: "plan" };
}

const bandTone = (band: string) => {
  const n = Number(band);
  return n >= 7 ? "text-[var(--ad-ok)]" : n > 0 && n < 4 ? "text-[var(--ad-danger-strong)]" : "text-[var(--text-primary)]";
};

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]", className)}>{children}</section>;
}

function CardHead({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="font-display text-base font-extrabold tracking-[-0.01em]">{title}</h2>
        {sub && <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

const linkClass = "text-[13px] text-[var(--ink-blue)] hover:underline focus-visible:underline focus-visible:outline-none";

function Skeleton({ rows, height = "h-9" }: { rows: number; height?: string }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 p-4">
      {Array.from({ length: rows }, (_, i) => <div key={i} className={cn(height, "animate-pulse rounded-lg bg-[var(--bg-subtle)] motion-reduce:animate-none")} />)}
    </div>
  );
}

export function AdminHome({
  users,
  usersLoading,
  task1Count,
  task2Count,
  pending,
  failed,
  go,
  refresh,
  registerRefresh,
}: {
  users: UserRow[];
  usersLoading: boolean;
  /** null until the totals arrive. */
  task1Count: number | null;
  task2Count: number | null;
  pending: PendingReview[];
  failed: { users: boolean; prompts: boolean; pending: boolean };
  go: (section: AdminSection, extra?: Omit<Intent, "section">) => void;
  refresh: () => void;
  registerRefresh: RegisterRefresh;
}) {
  const [centers, setCenters] = useState<CenterLite[]>([]);
  const [reports, setReports] = useState<ReportLite[]>([]);
  const [daily, setDaily] = useState<Date[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceStatus | null>(null);
  const [botChecksOn, setBotChecksOn] = useState<boolean | null>(null);
  const [scoreTest, setScoreTest] = useState<{ enabled: boolean; uid: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [own, setOwn] = useState({ centers: false, reports: false, chart: false, maintenance: false, flags: false });
  const [range, setRange] = useState<Range>(14);

  const load = useCallback(async () => {
    setLoading(true);
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (CHART_DAYS - 1));
    const [c, r, chart, m, bot, score] = await Promise.allSettled([
      getDocs(collection(db, "learningCenters")),
      getDocs(query(collection(db, "feedback_reports"), orderBy("createdAt", "desc"), limit(5))),
      getDocs(query(collection(db, "feedback_reports"), where("createdAt", ">=", Timestamp.fromDate(since)), orderBy("createdAt", "desc"), limit(1000))),
      getMaintenanceStatus({ fresh: true, strict: true }),
      getFeatureFlag("botChecksPaused", db),
      getScoreTestSettings(db),
    ]);
    setOwn({
      centers: c.status === "rejected",
      reports: r.status === "rejected",
      chart: chart.status === "rejected",
      maintenance: m.status === "rejected",
      flags: bot.status === "rejected" || score.status === "rejected",
    });
    if (c.status === "fulfilled") {
      setCenters(c.value.docs.map((d) => ({ id: d.id, name: d.data().name ?? "Unnamed center", expiresAt: d.data().expiresAt ?? "" })));
    }
    if (r.status === "fulfilled") {
      setReports(r.value.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: data.uid ?? "",
          taskType: String(data.taskType ?? "").toLowerCase().includes("1") ? "Task 1" : "Task 2",
          band: overallBand(data.scores ?? {}),
          source: data.source === "bonus" || data.source === "free" || data.source === "paid" ? data.source : null,
          createdAt: data.createdAt?.toDate?.() ?? null,
        };
      }));
    }
    if (chart.status === "fulfilled") {
      setDaily(chart.value.docs.map((d) => d.data().createdAt?.toDate?.() as Date | undefined).filter((d): d is Date => !!d));
    }
    if (m.status === "fulfilled") setMaintenance(m.value);
    if (bot.status === "fulfilled") setBotChecksOn(!bot.value);
    if (score.status === "fulfilled") setScoreTest(score.value);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  // The top bar's Refresh reloads this page's own reads and the panel's.
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => registerRefresh("home", () => { void load(); refreshRef.current(); }), [registerRefresh, load]);

  const userOf = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const renewals = useMemo(
    () => centers.map((c) => ({ ...c, days: daysUntil(c.expiresAt) })).filter((c) => c.days !== null && c.days <= ENDING_SOON_DAYS),
    [centers],
  );
  const expired = useMemo(() => users.filter(isExpiredPaid).length, [users]);

  // One bar a day, newest last; the range switch only slices the same 30 days.
  const bars = useMemo(() => {
    const perDay = new Map<string, number>();
    daily.forEach((d) => { const k = localDayKey(d.toISOString()); perDay.set(k, (perDay.get(k) ?? 0) + 1); });
    const days: { key: string; date: Date; n: number }[] = [];
    for (let i = CHART_DAYS - 1; i >= 0; i--) {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() - i);
      const key = localDayKey(date.toISOString());
      days.push({ key, date, n: perDay.get(key) ?? 0 });
    }
    return days.slice(-range);
  }, [daily, range]);
  const barMax = Math.max(1, ...bars.map((b) => b.n));
  const barTotal = bars.reduce((t, b) => t + b.n, 0);

  const issues = pending.length + renewals.length;
  const today = new Date();

  const weekAgo = Date.now() - 7 * 86_400_000;
  const joinedWeek = users.filter((u) => u.createdAt && Date.parse(u.createdAt) >= weekAgo).length;
  const todayKey = localDayKey(today.toISOString());
  const yesterdayKey = localDayKey(new Date(today.getTime() - 86_400_000).toISOString());
  const joinedToday = users.filter((u) => localDayKey(u.createdAt) === todayKey).length;
  const joinedYesterday = users.filter((u) => localDayKey(u.createdAt) === yesterdayKey).length;
  const paying = users.filter(isPaying).length;
  const usersNote = failed.users ? "Not loaded" : undefined;
  const dash = (v: number) => (failed.users ? "…" : v);

  const newest = useMemo(
    () => [...users].filter((u) => u.createdAt).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")).slice(0, 5),
    [users],
  );

  type Row = { key: string; label: string; value: string; dot: string; onClick?: () => void };
  const dotOk = "var(--ad-ok-dot)";
  const dotWarn = "var(--ad-warn-dot)";
  const rows: Row[] = [
    { key: "reviews", label: "Reviews waiting", value: failed.pending ? "Not loaded" : String(pending.length), dot: failed.pending || pending.length ? dotWarn : dotOk, onClick: () => go("teachers") },
    { key: "contracts", label: "Contracts to renew", value: own.centers ? "Not loaded" : String(renewals.length), dot: own.centers || renewals.length ? dotWarn : dotOk, onClick: () => go("centers") },
    { key: "bot", label: "Essay checks in bot", value: botChecksOn === null ? (own.flags ? "Not loaded" : "…") : botChecksOn ? "On" : "Paused", dot: botChecksOn === true ? dotOk : dotWarn, onClick: () => go("telegram") },
    { key: "score", label: "Score test", value: scoreTest === null ? (own.flags ? "Not loaded" : "…") : scoreTest.enabled ? "1 account" : "Off", dot: scoreTest?.enabled ? dotWarn : "var(--border-strong)", onClick: () => go("settings") },
  ];
  if (maintenance?.enabled) {
    const left = maintenance.endsAt ? maintenance.endsAt - Date.now() : null;
    rows.unshift({ key: "maintenance", label: "Maintenance mode", value: left !== null && left > 0 ? `Reopens in ${formatDuration(left)}` : "On", dot: "var(--ad-danger)", onClick: () => go("settings") });
  }
  if (expired > 0) rows.push({ key: "expired", label: "Paid plans expired", value: String(expired), dot: "var(--border-strong)", onClick: () => go("users", { filter: "expired" }) });
  if (own.maintenance) rows.push({ key: "f-maintenance", label: "Maintenance status", value: "Not loaded", dot: dotWarn, onClick: () => void load() });
  if (failed.users) rows.push({ key: "f-users", label: "Users and paid plans", value: "Not loaded", dot: dotWarn, onClick: refresh });

  const open = maintenance && !maintenance.enabled;
  const allClear = issues === 0 && !failed.users && !failed.pending && !own.centers && !own.maintenance && maintenance && !maintenance.enabled;

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-4 py-7 min-[900px]:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em]">{greeting(today)}</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {longDate(today)} · {loading ? "Checking…" : allClear ? "All clear, nothing needs review." : issues > 0 ? `${issues} ${issues === 1 ? "thing needs" : "things need"} review.` : "Some figures could not be loaded."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => go("task1", { action: "new" })}>+ Task 1 prompt</Button>
          <Button variant="outline" onClick={() => go("task2", { action: "new" })}>+ Task 2 prompt</Button>
          <Button onClick={() => go("telegram", { action: "new" })}>Send a bot post</Button>
        </div>
      </div>

      <StatStrip
        items={[
          { label: "All users", value: usersLoading && !users.length ? "…" : dash(users.length), delta: !failed.users && joinedWeek ? `+${joinedWeek}` : undefined, deltaTone: "up", hint: usersNote ?? "this week", onClick: () => go("users") },
          { label: "Paying users", value: usersLoading && !users.length ? "…" : dash(paying), delta: !failed.users && users.length ? `${Math.round((paying / users.length) * 100)}%` : undefined, hint: usersNote ?? "of all users", onClick: () => go("users", { filter: "paying" }) },
          { label: "New today", value: usersLoading && !users.length ? "…" : dash(joinedToday), hint: usersNote ?? `${joinedYesterday} yesterday`, onClick: () => go("users", { filter: "today" }) },
          {
            label: "Prompts",
            value: failed.prompts || task1Count === null || task2Count === null ? "…" : task1Count + task2Count,
            hint: failed.prompts ? "Not loaded" : task1Count === null || task2Count === null ? undefined : `${task1Count} Task 1 · ${task2Count} Task 2`,
            onClick: () => go("task1"),
          },
        ]}
      />

      <div className="grid gap-5 min-[1000px]:grid-cols-3">
        <Card className="flex flex-col gap-4 p-5 min-[1000px]:col-span-2">
          <CardHead
            title="AI reports"
            sub={own.chart ? "Could not load" : `Last ${range} days · ${barTotal} total`}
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
          {own.chart ? (
            <LoadError what="the report counts" onRetry={() => void load()} className="py-6" />
          ) : (
            <div role="img" aria-label={`AI reports a day, last ${range} days: ${barTotal} in total`} className="flex h-[150px] items-end gap-1 border-b border-[var(--ad-divider)]">
              {bars.map((b, i) => (
                <div key={b.key} className="group relative flex h-full flex-1 items-end">
                  <div
                    className={cn("w-full rounded-t-[3px] transition-opacity group-hover:opacity-80", i === bars.length - 1 ? "bg-[var(--ink-blue-solid)]" : "bg-[var(--ad-soft-2)]")}
                    style={{ height: loading ? "4%" : `${Math.max(b.n ? 4 : 1.5, (b.n / barMax) * 100)}%` }}
                  />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-[1] mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--text-primary)] px-2 py-1 text-xs text-[var(--bg-card)] group-hover:block">
                    {b.n} {b.n === 1 ? "report" : "reports"} · {b.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-display text-base font-extrabold tracking-[-0.01em]">Needs attention</h2>
          <ul>
            {rows.map((r) => (
              <li key={r.key} className="border-b border-[var(--ad-row)] last:border-b-0">
                <button
                  type="button"
                  onClick={r.onClick}
                  className="flex w-full items-center gap-2.5 py-[9px] text-left transition-colors hover:bg-[var(--ad-row-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: r.dot }} />
                  <span className="flex-1 text-[13.5px]">{r.label}</span>
                  <span className={cn("text-[12.5px]", r.value === "Paused" || r.value === "1 account" || r.value === "Not loaded" ? "text-[var(--ad-warn-text)]" : "text-[var(--text-secondary)]")}>{r.value}</span>
                </button>
              </li>
            ))}
          </ul>
          {maintenance?.enabled ? (
            <div className="mt-auto rounded-lg bg-[var(--ad-danger-bg)] px-3 py-2.5 text-[12.5px] text-[var(--ad-danger-strong)]">Site is closed to visitors · maintenance mode is on</div>
          ) : open ? (
            <div className="mt-auto rounded-lg bg-[var(--ad-ok-bg)] px-3 py-2.5 text-[12.5px] text-[var(--ad-ok)]">Site is open · {pending.length} {pending.length === 1 ? "review" : "reviews"} waiting</div>
          ) : null}
        </Card>
      </div>

      <div className="grid gap-5 min-[1000px]:grid-cols-3">
        <Card className="overflow-hidden min-[1000px]:col-span-2">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="font-display text-base font-extrabold tracking-[-0.01em]">Latest AI reports</h2>
            <button type="button" onClick={() => go("usage")} className={linkClass}>View all →</button>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_70px_110px_60px] border-y border-[var(--ad-divider)] bg-[var(--ad-surface)] px-5 py-2 text-xs text-[var(--ad-faint)]">
            <span>Student</span><span>Task</span><span>Plan</span><span className="text-right">Band</span>
          </div>
          {loading ? (
            <Skeleton rows={4} />
          ) : own.reports ? (
            <LoadError what="the latest reports" onRetry={() => void load()} className="py-8" />
          ) : reports.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-[var(--text-secondary)]">No reports yet.</p>
          ) : (
            reports.map((r) => {
              const plan = reportPlan(r, userOf.get(r.uid));
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => go("users", { id: r.uid })}
                  className="grid w-full grid-cols-[minmax(0,1fr)_70px_110px_60px] items-center border-b border-[var(--ad-row)] px-5 py-[11px] text-left text-[13.5px] transition-colors last:border-b-0 hover:bg-[var(--ad-row-hover)] focus-visible:bg-[var(--ad-row-hover)] focus-visible:outline-none"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{userOf.get(r.uid)?.email ?? "Unknown student"}</span>
                    <span className="text-xs text-[var(--ad-faint)]">{timeAgo(r.createdAt)}</span>
                  </span>
                  <span className="text-[var(--ad-text-3)]">{r.taskType}</span>
                  <span><Tag tone={plan.tone}>{plan.label}</Tag></span>
                  <span className={cn("text-right font-mono font-medium", bandTone(r.band))}>{r.band || "—"}</span>
                </button>
              );
            })
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="font-display text-base font-extrabold tracking-[-0.01em]">Newest sign-ups</h2>
            <button type="button" onClick={() => go("users")} className={linkClass}>All users →</button>
          </div>
          {usersLoading && users.length === 0 ? (
            <Skeleton rows={4} />
          ) : failed.users && users.length === 0 ? (
            <LoadError what="users" onRetry={refresh} className="py-8" />
          ) : newest.length === 0 ? (
            <p className="border-t border-[var(--ad-row)] px-5 py-8 text-center text-[13.5px] text-[var(--text-secondary)]">No sign-ups yet.</p>
          ) : (
            newest.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => go("users", { id: u.id })}
                className="flex w-full items-center gap-2.5 border-t border-[var(--ad-row)] px-5 py-2.5 text-left transition-colors hover:bg-[var(--ad-row-hover)] focus-visible:bg-[var(--ad-row-hover)] focus-visible:outline-none"
              >
                <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--ad-divider)] text-xs font-semibold text-[var(--ad-text-3)]">
                  {(u.email[0] ?? "?").toUpperCase()}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[13.5px]">{u.email}</span>
                  <span className="text-xs text-[var(--ad-faint)]">{timeAgo(u.createdAt)}</span>
                </span>
                <Tag tone={isPaying(u) ? "plan" : "neutral"}>{planLabel(u)}</Tag>
              </button>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}
