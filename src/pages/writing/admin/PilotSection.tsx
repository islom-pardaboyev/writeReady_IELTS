import levelArt from "@/assets/people/level.svg";
import { PageHeading } from "@/components/staff/parts";
import { Reveal, Figure } from "@/components/ui/Reveal";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { EmptyState, LoadError, StatStrip } from "@/components/staff/parts";
import { Tag, tableHeadClass, tableRowClass, type TagTone } from "@/components/staff/kit";
import { UserCheck } from "lucide-react";
import { Card, CardHead, Skeleton } from "./homeParts";
import { TONE, pilotReportItems } from "./pilotUi";
import { PilotChartCard, PilotLatestCard } from "./PilotReportsCards";
import { needsAttention, type PilotOverview } from "./pilotOverview";
import type { AdminSection, Intent, RegisterRefresh } from "./types";
import type { UserReport } from "./userReports";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** yyyy-mm-dd as "5 Dec"; "—" when not set. */
const dateLabel = (s: string) => {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}` : "—";
};
const TAG_TONE: Record<"bad" | "warn" | "info", TagTone> = { bad: "danger", warn: "warning", info: "neutral" };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const TABLE = { gridTemplateColumns: "minmax(0,1.4fr) 76px 112px 128px 72px minmax(0,1.6fr)" };

export function PilotSection({ overview, byUid, reportsStatus, usersLoading, usersFailed, go, refresh, registerRefresh }: {
  overview: PilotOverview;
  byUid: Record<string, UserReport[]>;
  reportsStatus: "loading" | "failed" | "ready";
  usersLoading: boolean;
  usersFailed: boolean;
  go: (section: AdminSection, extra?: Omit<Intent, "section">) => void;
  /** Reads the users and the pilot reports again. */
  refresh: () => void;
  registerRefresh: RegisterRefresh;
}) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => registerRefresh("pilot", () => refreshRef.current()), [registerRefresh]);

  const { rows, counts } = overview;
  const waiting = usersLoading && rows.length === 0;
  const reportsWait = waiting || reportsStatus === "loading";
  const reportsFailed = !usersFailed && reportsStatus === "failed" && rows.length > 0;
  const unread = reportsStatus === "ready" ? rows.filter((r) => !r.status).length : 0;
  // What a box that needs reports shows while they are not there.
  const fromReports = (value: number) => (usersFailed || reportsFailed ? "…" : <Figure loading={reportsWait}>{value}</Figure>);
  const reportsNote = usersFailed || reportsFailed ? "Not loaded" : undefined;

  const attention = rows.filter((r) => needsAttention(r.status));
  const items = pilotReportItems(rows.map((r) => r.user), byUid);

  const summary = usersFailed ? "The users could not be loaded."
    : rows.length === 0 ? "No pilot users yet."
    : reportsFailed ? `${counts.active} active, reports could not be loaded.`
    : reportsWait ? `${counts.active} active`
    : `${counts.active} active, ${counts.attention === 0 ? "nobody needs attention" : `${counts.attention} ${counts.attention === 1 ? "needs" : "need"} attention`}${unread ? `, ${unread} not readable` : ""}`;

  return (
    <div className="admin-page">
      <PageHeading tone="amber" art={levelArt} title="Pilot users" description={<Figure loading={waiting}>{summary}</Figure>} />

      <StatStrip
        items={[
          { label: "Active pilots", value: usersFailed ? "…" : <Figure loading={waiting}>{counts.active}</Figure>, hint: usersFailed ? "Not loaded" : undefined, onClick: () => go("users", { filter: "pilot" }) },
          { label: "Need attention", value: fromReports(counts.attention), hint: reportsNote ?? (unread ? `${unread} not readable` : undefined) },
          { label: "Counted this week", value: fromReports(counts.countedThisWeek), hint: reportsNote ?? "reports on different questions" },
          { label: "Exams due", value: fromReports(counts.examsDue), hint: reportsNote ?? "questions or band not received" },
        ]}
      />

      {!waiting && !usersFailed && rows.length === 0 ? (
        <Card>
          <EmptyState icon={UserCheck} title="No pilot users yet" action={<Button variant="outline" size="sm" onClick={() => go("users")}>Open Users</Button>}>
            Open a user and turn Pilot on.
          </EmptyState>
        </Card>
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="px-5 py-4"><CardHead title="Needs attention" /></div>
            <Reveal loading={reportsWait}>{usersFailed ? (
              <LoadError what="the users" onRetry={refresh} className="py-8" />
            ) : reportsFailed ? (
              <LoadError what="the pilot reports" onRetry={refresh} className="py-8" />
            ) : reportsWait ? (
              <Skeleton rows={3} />
            ) : attention.length === 0 ? (
              <p className="border-t border-[var(--ad-row)] px-5 py-8 text-center text-[13.5px] text-[var(--text-secondary)]">Everyone is on track.</p>
            ) : (
              attention.map(({ user, status }) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => go("users", { id: user.id })}
                  className="flex w-full flex-col gap-0.5 border-t border-[var(--ad-row)] px-5 py-2.5 text-left transition-colors hover:bg-[var(--ad-row-hover)] focus-visible:bg-[var(--ad-row-hover)] focus-visible:outline-none"
                >
                  <span className="truncate text-[13.5px]">{user.email}</span>
                  {status!.signals.map((g) => <span key={g.kind} className={cn("text-xs font-medium", TONE[g.tone])}>{g.text}</span>)}
                </button>
              ))
            )}</Reveal>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-4"><CardHead title="All pilot users" /></div>
            <div className={cn(tableHeadClass, "gap-x-3")} style={TABLE}>
              <span>Student</span><span>Days left</span><span>This week</span><span>Last counted</span><span>Exam</span><span>Signals</span>
            </div>
            <Reveal loading={waiting || (usersFailed && rows.length === 0)}>{waiting || (usersFailed && rows.length === 0) ? (
              usersFailed ? <LoadError what="the users" onRetry={refresh} className="py-8" /> : <Skeleton rows={4} />
            ) : (
              rows.map(({ user, status }) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => go("users", { id: user.id })}
                  className={cn(tableRowClass, "w-full gap-x-3 text-left focus-visible:bg-[var(--ad-row-hover)] focus-visible:outline-none")}
                  style={TABLE}
                >
                  <span className="truncate">{user.email}</span>
                  {status ? (
                    <>
                      <span className="tabular-nums">{status.daysLeft}</span>
                      <span className="tabular-nums">{status.weekCounted} of 2{status.relaxThisWeek > 0 && <span className="text-[var(--ad-faint)]"> · {status.relaxThisWeek} Relax</span>}</span>
                      <span className="tabular-nums text-[var(--ad-text-3)]">
                        {status.daysSinceCounted === null ? "none yet" : status.daysSinceCounted === 0 ? "today" : `${plural(status.daysSinceCounted, "day")} ago`}
                      </span>
                      <span className="tabular-nums text-[var(--ad-text-3)]">{dateLabel(user.pilot!.examDate)}</span>
                      <span className="flex flex-wrap gap-1">
                        {status.signals.length === 0 ? <Tag tone="success">On track</Tag> : status.signals.map((g) => <Tag key={g.kind} tone={TAG_TONE[g.tone]} className="whitespace-normal">{g.text}</Tag>)}
                      </span>
                    </>
                  ) : reportsWait ? (
                    <span className="col-span-5 h-3 w-1/2 animate-pulse rounded bg-[var(--bg-subtle)] motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <span className="col-span-5 text-xs font-medium text-red-600 dark:text-red-400">Could not read reports</span>
                  )}
                </button>
              ))
            )}</Reveal>
          </Card>

          <PilotChartCard items={items} loading={reportsWait} failed={reportsFailed} onRetry={refresh} />
          <PilotLatestCard items={items} loading={reportsWait} failed={reportsFailed} onRetry={refresh} onStudent={(id) => go("users", { id })} />
        </>
      )}
    </div>
  );
}
