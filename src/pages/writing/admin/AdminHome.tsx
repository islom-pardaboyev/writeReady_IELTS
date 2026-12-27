import crewArt from "@/assets/people/crew.svg";
import { PageBanner } from "@/components/ui/PageBanner";
import { Reveal, Figure } from "@/components/ui/Reveal";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, getDocs, limit, orderBy, query, Timestamp, where, type QueryConstraint } from "firebase/firestore";
import { adminAuth, adminDb as db } from "@/firebase/adminConfig";
import { getFeatureFlag, getMaintenanceStatus, type MaintenanceStatus } from "@/hooks/useFeatureFlag";
import { getScoreTestSettings } from "@/lib/scoreTest";
import { formatDuration } from "@/lib/duration";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { LoadError, StatStrip } from "@/components/staff/parts";
import { Tag } from "@/components/staff/kit";
import { daysUntil, isExpiredPaid, isPaying, localDayKey, planLabel, timeAgo } from "./format";
import { newestReports, reportFromDoc, type ReportLite } from "./aiReports";
import { LatestReportsCard, ReportsChartCard } from "./AiReportCards";
import { Card, Skeleton, linkClass } from "./homeParts";
import type { AdminSection, Intent, PendingReview, RegisterRefresh, UserRow } from "./types";

interface CenterLite { id: string; name: string; expiresAt: string }
const ENDING_SOON_DAYS = 14;
const CHART_DAYS = 30;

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

/** The same query on both places a report can be (aiReports.ts). */
async function readReports(...constraints: QueryConstraint[]): Promise<ReportLite[]> {
  const lists = await Promise.all((["feedback_reports", "bot_reports"] as const).map(async (name) =>
    (await getDocs(query(collection(db, name), ...constraints))).docs.map((d) => reportFromDoc(name, d.id, d.data()))));
  return lists.flat();
}

/** Bot students with no site account: only the server can count them (bot_users is closed to the browser). */
async function readBotOnly(): Promise<number> {
  const idToken = await adminAuth.currentUser?.getIdToken();
  if (!idToken) throw new Error("not signed in");
  const res = await fetch("/api/bot-broadcast", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ action: "counts" }),
  });
  const data = (await res.json().catch(() => ({}))) as { botOnly?: unknown };
  if (!res.ok || typeof data.botOnly !== "number") throw new Error(`counts failed (${res.status})`);
  return data.botOnly;
}

export function AdminHome({
  users,
  usersLoading,
  task1Count,
  task2Count,
  pending,
  failed,
  pilotActive,
  pilotAttention,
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
  /** Active pilot users, from the users list. */
  pilotActive: number;
  /** How many of them need attention; "loading" or "failed" while their reports are not there. */
  pilotAttention: number | "loading" | "failed";
  go: (section: AdminSection, extra?: Omit<Intent, "section">) => void;
  refresh: () => void;
  registerRefresh: RegisterRefresh;
}) {
  const [centers, setCenters] = useState<CenterLite[]>([]);
  const [reports, setReports] = useState<ReportLite[]>([]);
  const [daily, setDaily] = useState<ReportLite[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceStatus | null>(null);
  const [botChecksOn, setBotChecksOn] = useState<boolean | null>(null);
  const [scoreTest, setScoreTest] = useState<{ enabled: boolean; uid: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  /** Telegram bot students without a site account; null until counted, "failed" if the count did not load. */
  const [botOnly, setBotOnly] = useState<number | null | "failed">(null);
  const [own, setOwn] = useState({ centers: false, reports: false, chart: false, maintenance: false, flags: false });

  const load = useCallback(async () => {
    setLoading(true);
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (CHART_DAYS - 1));
    const [c, r, chart, m, bot, score, botCount] = await Promise.allSettled([
      getDocs(collection(db, "learningCenters")),
      readReports(orderBy("createdAt", "desc"), limit(5)),
      readReports(where("createdAt", ">=", Timestamp.fromDate(since)), orderBy("createdAt", "desc"), limit(1000)),
      getMaintenanceStatus({ fresh: true, strict: true }),
      getFeatureFlag("botChecksPaused", db),
      getScoreTestSettings(db),
      readBotOnly(),
    ]);
    setBotOnly(botCount.status === "fulfilled" ? botCount.value : "failed");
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
    if (r.status === "fulfilled") setReports(newestReports(r.value, 5));
    if (chart.status === "fulfilled") setDaily(chart.value);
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

  const issues = pending.length + renewals.length;
  const today = new Date();

  const weekAgo = Date.now() - 7 * 86_400_000;
  const joinedWeek = users.filter((u) => u.createdAt && Date.parse(u.createdAt) >= weekAgo).length;
  const todayKey = localDayKey(today.toISOString());
  const yesterdayKey = localDayKey(new Date(today.getTime() - 86_400_000).toISOString());
  const joinedToday = users.filter((u) => localDayKey(u.createdAt) === todayKey).length;
  const joinedYesterday = users.filter((u) => localDayKey(u.createdAt) === yesterdayKey).length;
  const paying = users.filter(isPaying).length;
  // Everyone, wherever they joined: the site's accounts (email, or "Continue with Telegram" = tg_<id>)
  // plus the bot students who never made a site account.
  const telegramAccounts = users.filter((u) => u.id.startsWith("tg_")).length;
  const websiteUsers = users.length - telegramAccounts;
  const botOnlyCount = typeof botOnly === "number" ? botOnly : 0;
  const totalUsers = users.length + botOnlyCount;
  const sourceHint = botOnly === null ? undefined
    : botOnly === "failed" ? `Website ${websiteUsers} · Telegram ${telegramAccounts}+ (bot count not loaded)`
    : `Website ${websiteUsers} · Telegram ${telegramAccounts + botOnlyCount}`;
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
    <div className="admin-page">
      <PageBanner
        compact
        art={crewArt}
        title={greeting(today)}
        actions={
          <>
            <Button variant="outline" onClick={() => go("task1", { action: "new" })}>+ Task 1 prompt</Button>
            <Button variant="outline" onClick={() => go("task2", { action: "new" })}>+ Task 2 prompt</Button>
            <Button variant="outline" className="!border-transparent !bg-[var(--lime)] !text-[#14132b] hover:!bg-[var(--lime-hover)]" onClick={() => go("telegram", { action: "new" })}>Send a bot post</Button>
          </>
        }
      >
        {longDate(today)} · {loading ? <Figure loading>{null}</Figure> : allClear ? "All clear, nothing needs review." : issues > 0 ? `${issues} ${issues === 1 ? "thing needs" : "things need"} review.` : "Some figures could not be loaded."}
      </PageBanner>

      <StatStrip
        items={[
          { label: "All users", value: <Figure loading={(usersLoading && !users.length) || botOnly === null}>{dash(totalUsers)}</Figure>, delta: !failed.users && joinedWeek ? `+${joinedWeek} this week` : undefined, deltaTone: "up", hint: usersNote ?? sourceHint, onClick: () => go("users") },
          { label: "Paying users", value: <Figure loading={usersLoading && !users.length}>{dash(paying)}</Figure>, delta: !failed.users && totalUsers ? `${Math.round((paying / totalUsers) * 100)}%` : undefined, hint: usersNote ?? "of all users", onClick: () => go("users", { filter: "paying" }) },
          { label: "New today", value: <Figure loading={usersLoading && !users.length}>{dash(joinedToday)}</Figure>, hint: usersNote ?? `${joinedYesterday} yesterday`, onClick: () => go("users", { filter: "today" }) },
          {
            label: "Prompts",
            value: failed.prompts ? "…" : <Figure loading={task1Count === null || task2Count === null}>{(task1Count ?? 0) + (task2Count ?? 0)}</Figure>,
            hint: failed.prompts ? "Not loaded" : task1Count === null || task2Count === null ? undefined : `${task1Count} Task 1 · ${task2Count} Task 2`,
            onClick: () => go("task1"),
          },
          {
            label: "Pilot users",
            value: <Figure loading={usersLoading && !users.length}>{dash(pilotActive)}</Figure>,
            hint: usersNote ?? (pilotActive === 0 ? "none yet" : pilotAttention === "failed" ? "Not loaded" : pilotAttention === "loading" ? undefined : pilotAttention > 0 ? `${pilotAttention} need attention` : "all on track"),
            onClick: () => go("pilot"),
          },
        ]}
      />

      <div className="grid gap-5 min-[1000px]:grid-cols-3">
        <ReportsChartCard reports={daily} loading={loading} failed={own.chart} onRetry={() => void load()} className="min-[1000px]:col-span-2" />

        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-display text-base font-extrabold tracking-[-0.01em]">Needs attention</h2>
          <ul>
            {rows.map((r) => (
              <li key={r.key} className="border-b border-[var(--ad-row)] last:border-b-0">
                <button
                  type="button"
                  onClick={r.onClick}
                  className="flex w-full items-center gap-2.5 py-[9px] text-left transition-colors hover:bg-[var(--ad-row-hover)] focus-ring"
                >
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: r.dot }} />
                  <span className="flex-1 text-[13.5px]">{r.label}</span>
                  <span className={cn("text-[12.5px]", r.value === "Paused" || r.value === "1 account" || r.value === "Not loaded" ? "text-[var(--ad-warn-text)]" : "text-[var(--text-secondary)]")}><Figure loading={r.value === "…"}>{r.value}</Figure></span>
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
        <LatestReportsCard
          reports={reports}
          users={userOf}
          loading={loading}
          failed={own.reports}
          onRetry={() => void load()}
          onStudent={(id) => go("users", { id })}
          onTelegram={() => go("telegram")}
          onViewAll={() => go("usage")}
          className="min-[1000px]:col-span-2"
        />

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="font-display text-base font-extrabold tracking-[-0.01em]">Newest sign-ups</h2>
            <button type="button" onClick={() => go("users")} className={linkClass}>All users →</button>
          </div>
          <Reveal loading={usersLoading && users.length === 0}>{usersLoading && users.length === 0 ? (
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
          )}</Reveal>
        </Card>
      </div>
    </div>
  );
}
