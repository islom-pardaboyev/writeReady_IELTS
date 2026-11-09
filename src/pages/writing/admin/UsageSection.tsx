import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, documentId, getDocs, query, where } from "firebase/firestore";
import { Activity, RefreshCw } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { EmptyState, LoadError, Panel, PageHeading, StatStrip, RowSkeletons } from "@/components/staff/parts";
import {
  cacheHitRate,
  costUsd,
  dayFromDoc,
  mergeDays,
  perCall,
  recentDays,
  sumBuckets,
  type AiUsageBucket,
  type AiUsageDay,
} from "./aiUsage";

const WINDOW_DAYS = 30;
const DAILY_ROWS = 14;

const LABELS: Record<string, string> = {
  report_free_task1: "Free report, Task 1",
  report_free_task2: "Free report, Task 2",
  report_paid_task1: "Paid report, Task 1",
  report_paid_task2: "Paid report, Task 2",
  report_task1: "Report, Task 1 (before free/paid split)",
  report_task2: "Report, Task 2 (before free/paid split)",
  score_test_task1: "Score test, Task 1",
  score_test_task2: "Score test, Task 2",
};

const whole = new Intl.NumberFormat();
const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);
const usd = (n: number | null) => (n === null ? "—" : `$${n.toFixed(n < 0.1 ? 4 : 3)}`);
const avg = (n: number | null) => (n === null ? "—" : whole.format(Math.round(n)));

export function UsageSection() {
  const [days, setDays] = useState<AiUsageDay[]>([]);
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
      const [parents, shards] = await Promise.all([
        getDocs(query(collection(db, "ai_usage"), where(documentId(), ">=", dayIds.at(-1) ?? ""))),
        Promise.all(dayIds.map((day) => getDocs(collection(db, "ai_usage", day, "shards")))),
      ]);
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

  return <UsageView days={days} loading={loading} failed={failed} onRefresh={load} />;
}

/** The usage figures for the days given. Pure, so the layout can be seen without Firestore. */
export function UsageView({ days, loading, failed, onRefresh }: { days: AiUsageDay[]; loading: boolean; failed: boolean; onRefresh: () => void }) {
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

  const hasData = reports.calls > 0 || byBucket.some((b) => b.total.calls > 0);

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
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

      {loading && days.length === 0 ? (
        <RowSkeletons rows={4} />
      ) : !hasData ? (
        <EmptyState icon={Activity} title="No AI calls recorded yet">Numbers appear here after the first report runs on the new logging.</EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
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
              head={["Kind", "Calls", "Cache hit", "Fresh input", "Cached read", "Cache write", "Output", "Cost / call"]}
              rows={byBucket.map(({ key, total }) => ({ key, label: LABELS[key], total }))}
            />
          </Panel>

          <Panel title="Last 14 days" description="Student reports per day. A dash in a rate means no reports that day.">
            <Table
              head={["Day", "Reports", "Cache hit", "Fresh input", "Cached read", "Cache write", "Output", "Cost / call"]}
              rows={daily.map(({ day, reports: r }) => ({ key: day, label: day, total: r }))}
            />
          </Panel>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Cost is worked out from the token counts at Sonnet 5 prices ($2 input, $0.20 cache read, $2.50 cache
            write, $10 output per million tokens). Rows marked "before free/paid split" are older calls counted
            together. The cache keeps the rules for about 5 minutes after each report. A low hit rate on a quiet day
            usually means reports were too far apart for the cache to be reused, not that it is broken.
          </p>
        </div>
      )}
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
              <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{usd(perCall(costUsd(total), total.calls))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
