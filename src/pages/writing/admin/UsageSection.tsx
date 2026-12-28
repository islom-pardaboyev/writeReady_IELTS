import compareArt from "@/assets/people/compare.svg";
import { Reveal } from "@/components/ui/Reveal";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, documentId, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { Activity, RefreshCw } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { EmptyState, FilterChips, LoadError, Panel, PageHeading, StatStrip, RowSkeletons } from "@/components/staff/parts";
import {
  cacheHitRate,
  callFromDoc,
  costUsd,
  dayFromDoc,
  mergeDays,
  perCall,
  recentDays,
  sumBuckets,
  totalCostUsd,
  type AiCall,
  type AiUsageBucket,
  type AiUsageDay,
} from "./aiUsage";

const WINDOW_DAYS = 30;
const DAILY_ROWS = 14;
const RECENT_CALLS = 100;

const LABELS: Record<string, string> = {
  report_free_task1: "Free report, Task 1",
  report_free_task2: "Free report, Task 2",
  report_paid_task1: "Paid report, Task 1",
  report_paid_task2: "Paid report, Task 2",
  report_task1: "Report, Task 1 (before free/paid split)",
  report_task2: "Report, Task 2 (before free/paid split)",
  report_bot_task1: "Telegram bot report, Task 1",
  report_bot_task2: "Telegram bot report, Task 2",
  score_test_task1: "Score test, Task 1",
  score_test_task2: "Score test, Task 2",
  assistant: "Ask AI (assistant)",
};

/** The kinds the totals and the call list are split by, with the bucket prefix of each. */
const KINDS = [
  { id: "report_free", label: "Free reports", prefix: "report_free_" },
  { id: "report_paid", label: "Paid reports", prefix: "report_paid_" },
  { id: "report_bot", label: "Bot reports", prefix: "report_bot_" },
  { id: "assistant", label: "Ask AI", prefix: "assistant" },
] as const;

type CallFilter = "all" | (typeof KINDS)[number]["id"] | "other";

const MODEL_NAMES: Record<string, string> = {
  "claude-sonnet-5": "Sonnet 5",
  "claude-sonnet-5-5": "Sonnet 5.5",
  "claude-haiku-5-5": "Haiku 5.5",
};

function callLabel(c: AiCall): string {
  const task = c.task === "task1" ? ", Task 1" : c.task === "task2" ? ", Task 2" : "";
  if (c.feature === "report_free") return `Free report${task}`;
  if (c.feature === "report_paid") return `Paid report${task}`;
  if (c.feature === "report_bot") return `Bot report${task}`;
  if (c.feature === "score_test") return `Score test${task}`;
  if (c.feature === "assistant") return "Ask AI";
  return c.feature || "Unknown";
}

const when = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const whole = new Intl.NumberFormat();
const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);
const usd = (n: number | null) => (n === null ? "—" : `$${n.toFixed(n < 0.1 ? 4 : 3)}`);
const avg = (n: number | null) => (n === null ? "—" : whole.format(Math.round(n)));

export function UsageSection() {
  const [days, setDays] = useState<AiUsageDay[]>([]);
  const [calls, setCalls] = useState<AiCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      // Day keys are YYYY-MM-DD, so a range on the document ID is a date range.
      // Each day's counts are spread over its shard documents (api/_lib/aiUsage.ts);
      // a day before sharding kept them on the day's own document.
      const dayIds = recentDays(WINDOW_DAYS);
      const [parents, shards, recent] = await Promise.all([
        getDocs(query(collection(db, "ai_usage"), where(documentId(), ">=", dayIds.at(-1) ?? ""))),
        Promise.all(dayIds.map((day) => getDocs(collection(db, "ai_usage", day, "shards")))),
        // One document per call (api/_lib/aiUsage.ts), newest first.
        getDocs(query(collection(db, "ai_calls"), orderBy("at", "desc"), limit(RECENT_CALLS))),
      ]);
      setCalls(recent.docs.map((d) => callFromDoc(d.id, d.data())));
      const parentByDay = new Map(parents.docs.map((d) => [d.id, dayFromDoc(d.id, d.data())]));
      setDays(dayIds.map((day, i) => mergeDays(day, [
        parentByDay.get(day) ?? { day, buckets: {} },
        ...shards[i].docs.map((s) => dayFromDoc(day, s.data())),
      ])));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return <UsageView days={days} calls={calls} loading={loading} failed={failed} onRefresh={load} />;
}

/** The usage figures for the days given. Pure, so the layout can be seen without Firestore. */
function UsageView({ days, calls, loading, failed, onRefresh }: { days: AiUsageDay[]; calls: AiCall[]; loading: boolean; failed: boolean; onRefresh: () => void }) {
  const [callFilter, setCallFilter] = useState<CallFilter>("all");
  const kinds = useMemo(
    () => KINDS.map((k) => ({ ...k, total: sumBuckets(days, k.prefix), cost: totalCostUsd(days, k.prefix) })),
    [days],
  );
  const allCost = useMemo(() => totalCostUsd(days), [days]);
  const allCalls = useMemo(() => sumBuckets(days).calls, [days]);
  const kindOf = (c: AiCall): CallFilter => (KINDS.some((k) => k.id === c.feature) ? (c.feature as CallFilter) : "other");
  const shownCalls = callFilter === "all" ? calls : calls.filter((c) => kindOf(c) === callFilter);
  const callCounts = useMemo(() => {
    const out: Record<CallFilter, number> = { all: calls.length, report_free: 0, report_paid: 0, report_bot: 0, assistant: 0, other: 0 };
    for (const c of calls) out[kindOf(c)] += 1;
    return out;
  }, [calls]);
  const reports = useMemo(() => sumBuckets(days, "report_"), [days]);
  const byBucket = useMemo(
    () => Object.keys(LABELS).map((key) => ({ key, total: sumBuckets(days, key) })),
    [days],
  );
  const daily = useMemo(() => {
    const byDay = new Map(days.map((d) => [d.day, d]));
    return recentDays(DAILY_ROWS).map((day) => ({
      day,
      reports: sumBuckets([byDay.get(day) ?? { day, buckets: {} }], "report_"),
    }));
  }, [days]);

  const hasData = reports.calls > 0 || byBucket.some((b) => b.total.calls > 0) || calls.length > 0;

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
        tone="lilac"
        art={compareArt}
        title="AI usage"
        description={`What the Claude calls cost in tokens over the last ${WINDOW_DAYS} days. Counted per call, from the server.`}
        actions={
          <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
            <RefreshCw aria-hidden="true" className={loading ? "animate-spin" : undefined} />
            Refresh
          </Button>
        }
      />

      {failed && <LoadError what="AI usage" onRetry={onRefresh} className="mb-4" />}

      <Reveal loading={loading && days.length === 0}>{loading && days.length === 0 ? (
        <RowSkeletons rows={4} />
      ) : !hasData ? (
        !failed && <EmptyState icon={Activity} title="No AI calls recorded yet">Numbers appear here after the first report runs on the new logging.</EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          <StatStrip
            items={[
              ...kinds.map((k) => ({
                label: k.label,
                value: usd(k.cost),
                hint: `${whole.format(k.total.calls)} calls · ${usd(perCall(k.cost, k.total.calls))} each`,
              })),
              { label: "All AI calls", value: usd(allCost), hint: `${whole.format(allCalls)} calls in ${WINDOW_DAYS} days, score test included` },
            ]}
          />

          <StatStrip
            items={[
              { label: "Reports", value: whole.format(reports.calls), hint: `last ${WINDOW_DAYS} days` },
              { label: "Cache hit rate", value: pct(cacheHitRate(reports)), hint: "share of prompt tokens read from cache" },
              { label: "Output per report", value: avg(perCall(reports.output, reports.calls)), hint: "tokens written by the AI" },
              { label: "Cost per report", value: usd(perCall(costUsd(reports), reports.calls)), hint: `${usd(costUsd(reports))} in ${WINDOW_DAYS} days, Sonnet 5 prices` },
            ]}
          />

          <Panel title="By kind" description={`Each feature and task type, last ${WINDOW_DAYS} days.`}>
            <Table
              head={["Kind", "Calls", "Cache hit", "Fresh input", "Cached read", "Cache write", "Output", "Cost / call", "Total cost"]}
              rows={byBucket.map(({ key, total }) => ({ key, label: LABELS[key], total }))}
            />
          </Panel>

          <Panel
            title="Recent calls"
            description={`The last ${RECENT_CALLS} AI calls one by one: tokens and what each cost, priced on the server when it ran.`}
          >
            <div className="mb-3">
              <FilterChips<CallFilter>
                label="Filter calls by kind"
                value={callFilter}
                onChange={setCallFilter}
                options={[
                  { id: "all", label: "All", count: callCounts.all },
                  ...KINDS.map((k) => ({ id: k.id as CallFilter, label: k.label, count: callCounts[k.id] })),
                  ...(callCounts.other > 0 ? [{ id: "other" as CallFilter, label: "Score test", count: callCounts.other }] : []),
                ]}
              />
            </div>
            {shownCalls.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                {calls.length === 0 ? "No calls listed yet. Calls are listed one by one from this update on." : "No calls of this kind among the recent ones."}
              </p>
            ) : (
              <CallsTable calls={shownCalls} />
            )}
          </Panel>

          <Panel title="Last 14 days" description="Student reports per day. A dash in a rate means no reports that day.">
            <Table
              head={["Day", "Reports", "Cache hit", "Fresh input", "Cached read", "Cache write", "Output", "Cost / call", "Total cost"]}
              rows={daily.map(({ day, reports: r }) => ({ key: day, label: day, total: r }))}
            />
          </Panel>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Cost is worked out from the token counts at each model's prices per million tokens. Reports and the score
            test run on Sonnet 5 ($2 input, $0.20 cache read, $2.50 cache write, $10 output); Ask AI runs on Haiku 5.5
            ($0.10 input, $0.01 cache read, $0.125 cache write, $0.50 output). Ask AI is counted from this update on.
            "Fresh input" is the part of the prompt not read from the cache. Rows marked "before free/paid split" are older calls counted
            together. The cache keeps the rules for about 5 minutes after each report. A low hit rate on a quiet day
            usually means reports were too far apart for the cache to be reused, not that it is broken.
          </p>
        </div>
      )}</Reveal>
    </div>
  );
}

function Table({
  head,
  rows,
}: {
  head: string[];
  rows: { key: string; label: string; total: AiUsageBucket }[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
            {head.map((h, i) => (
              <th key={i} scope="col" className={`px-3 py-2 font-medium ${i === 0 ? "" : "text-right"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, total }) => (
            <tr key={key} className="border-b border-[var(--border-color)] last:border-0">
              <th scope="row" className="px-3 py-2.5 text-left font-medium text-[var(--text-primary)]">{label}</th>
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{whole.format(total.calls)}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{pct(cacheHitRate(total))}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{avg(perCall(total.input, total.calls))}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{avg(perCall(total.cacheRead, total.calls))}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{avg(perCall(total.cacheWrite, total.calls))}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{avg(perCall(total.output, total.calls))}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{usd(perCall(costUsd(total, key), total.calls))}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{total.calls > 0 ? usd(costUsd(total, key)) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CallsTable({ calls }: { calls: AiCall[] }) {
  const cell = "px-3 py-2 text-right font-mono text-[13px] tabular-nums";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[52rem] text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
            {["When", "Kind", "Model", "Fresh input", "Cached read", "Cache write", "Output", "Cost"].map((h, i) => (
              <th key={h} scope="col" className={`px-3 py-2 font-medium ${i < 3 ? "" : "text-right"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {calls.map((c) => (
            <tr key={c.id} className="border-b border-[var(--border-color)] last:border-0">
              <td className="whitespace-nowrap px-3 py-2 tabular-nums text-[var(--text-secondary)]">{c.at === null ? "just now" : when.format(c.at)}</td>
              <th scope="row" className="px-3 py-2 text-left font-medium text-[var(--text-primary)]">{callLabel(c)}</th>
              <td className="px-3 py-2 text-[var(--text-secondary)]">{MODEL_NAMES[c.model] ?? (c.model || "—")}</td>
              <td className={cell}>{whole.format(c.input)}</td>
              <td className={cell}>{whole.format(c.cacheRead)}</td>
              <td className={cell}>{whole.format(c.cacheWrite)}</td>
              <td className={cell}>{whole.format(c.output)}</td>
              <td className={`${cell} font-semibold text-[var(--text-primary)]`}>{usd(c.costUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
