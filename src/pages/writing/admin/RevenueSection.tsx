import levelArt from "@/assets/people/level.svg";
import { Reveal, Figure } from "@/components/ui/Reveal";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, collectionGroup, documentId, getDocs, query, where } from "firebase/firestore";
import { Download, RefreshCw, Wallet } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { EmptyState, Field, FilterChips, LoadError, Panel, PageHeading, RowSkeletons, StatStrip } from "@/components/staff/parts";
import { dayFromDoc, mergeDays, totalCostUsd } from "./aiUsage";
import { entryFromDoc } from "./adminLog";
import { csvName, downloadCsv, toCsv } from "./csv";
import { uzs } from "./format";
import {
  SOURCES,
  SOURCE_LABELS,
  daysOfMonth,
  humanCheckFor,
  incomeFromLog,
  lastMonths,
  leftOver,
  monthKey,
  monthLabel,
  totalsFor,
  type IncomeItem,
  type ReviewMoney,
} from "./revenue";
import { NumberInput } from "@/components/ui/number-input";

const MONTHS = 6;
const RATE_KEY = "admin.uzsPerUsd";
const DEFAULT_RATE = 12_500;
const num = (n: number) => n.toLocaleString("en-US");

const toDate = (v: unknown): Date | null => (v as { toDate?: () => Date } | undefined)?.toDate?.() ?? null;

function readRate(): number {
  try {
    const n = Number(localStorage.getItem(RATE_KEY));
    return n > 0 ? n : DEFAULT_RATE;
  } catch {
    return DEFAULT_RATE;
  }
}

export function RevenueSection() {
  const [items, setItems] = useState<IncomeItem[]>([]);
  const [reviews, setReviews] = useState<ReviewMoney[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // AI cost is read per month (one query per day), only for the month shown.
  const [aiUsd, setAiUsd] = useState<Record<string, number | "failed">>({});

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [centers, centerPayments, packs, log, hc] = await Promise.all([
        getDocs(collection(db, "learningCenters")),
        // Only learningCenters/{id}/payments uses this collection name.
        getDocs(collectionGroup(db, "payments")),
        getDocs(collection(db, "pack_orders")),
        getDocs(query(collection(db, "admin_log"), where("income", "==", true))),
        getDocs(collection(db, "humanReviews")),
      ]);
      const centerName = new Map(centers.docs.map((d) => [d.id, (d.data().name as string) ?? "Center"]));
      const next: IncomeItem[] = [];
      centerPayments.docs.forEach((d) => {
        const at = toDate(d.data().at);
        const amount = Number(d.data().amount) || 0;
        const centerId = d.ref.parent.parent?.id ?? "";
        if (!at || amount <= 0) return;
        const months = Number(d.data().months) || 0;
        next.push({ at, source: "centers", amountUZS: amount, who: centerName.get(centerId) ?? "Deleted center", note: months ? `${months} ${months === 1 ? "month" : "months"}` : "" });
      });
      packs.docs.forEach((d) => {
        const at = toDate(d.data().createdAt);
        const amount = Number(d.data().priceUZS) || 0;
        if (!at || amount <= 0) return;
        next.push({ at, source: "packs", amountUZS: amount, who: (d.data().email as string) ?? "", note: `${Number(d.data().analyses) || 0} reports` });
      });
      next.push(...incomeFromLog(log.docs.map((d) => entryFromDoc(d.id, d.data()))));
      setItems(next.sort((a, b) => b.at.getTime() - a.at.getTime()));
      setReviews(hc.docs.flatMap((d) => {
        const data = d.data();
        const checked = data.status === "checked";
        const at = toDate(checked ? data.checkedAt ?? data.requestedAt : data.requestedAt);
        if (!at) return [];
        return [{
          at,
          status: checked ? "checked" as const : "pending" as const,
          priceUZS: typeof data.priceUZS === "number" ? data.priceUZS : 0,
          // Reviews from before the fee was stored used the standard 5,000 UZS (src/firebase/teachers.ts).
          feeUZS: typeof data.platformFeeUZS === "number" ? data.platformFeeUZS : 5000,
        }];
      }));
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAi = useCallback(async (key: string) => {
    try {
      const days = daysOfMonth(key);
      const [parents, shards] = await Promise.all([
        getDocs(query(collection(db, "ai_usage"), where(documentId(), ">=", days[0]), where(documentId(), "<=", days.at(-1)!))),
        Promise.all(days.map((day) => getDocs(collection(db, "ai_usage", day, "shards")))),
      ]);
      const parentByDay = new Map(parents.docs.map((d) => [d.id, dayFromDoc(d.id, d.data())]));
      const merged = days.map((day, i) => mergeDays(day, [
        parentByDay.get(day) ?? { day, buckets: {} },
        ...shards[i].docs.map((s) => dayFromDoc(day, s.data())),
      ]));
      setAiUsd((p) => ({ ...p, [key]: totalCostUsd(merged) }));
    } catch (e) {
      console.error(e);
      setAiUsd((p) => ({ ...p, [key]: "failed" }));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <RevenueView
      items={items}
      reviews={reviews}
      aiUsd={aiUsd}
      loading={loading}
      failed={failed}
      onRefresh={() => { load(); setAiUsd({}); }}
      requestAi={loadAi}
    />
  );
}

/** The revenue figures for the records given. Pure, so the layout can be seen without Firestore. */
function RevenueView({
  items,
  reviews,
  aiUsd,
  loading,
  failed,
  onRefresh,
  requestAi,
}: {
  items: IncomeItem[];
  reviews: ReviewMoney[];
  aiUsd: Record<string, number | "failed">;
  loading: boolean;
  failed: boolean;
  onRefresh: () => void;
  requestAi: (month: string) => void;
}) {
  const months = useMemo(() => lastMonths(MONTHS), []);
  const [month, setMonth] = useState(months[0]);
  const [rate, setRate] = useState(readRate);
  useEffect(() => { if (aiUsd[month] === undefined) requestAi(month); }, [month, aiUsd, requestAi]);

  const saveRate = (n: number) => {
    setRate(n);
    try { if (n > 0) localStorage.setItem(RATE_KEY, String(n)); } catch { /* only a convenience */ }
  };

  const totals = useMemo(() => totalsFor(items, month), [items, month]);
  const hc = useMemo(() => humanCheckFor(reviews, month), [reviews, month]);
  const history = useMemo(() => months.map((m) => ({ m, t: totalsFor(items, m), hc: humanCheckFor(reviews, m) })), [months, items, reviews]);
  const monthItems = useMemo(() => items.filter((i) => monthKey(i.at) === month), [items, month]);
  const ai = aiUsd[month];
  const aiKnown = typeof ai === "number";
  const net = aiKnown && rate > 0 ? leftOver(totals.total, hc.teacherUZS, ai, rate) : null;

  const exportMonth = () => {
    downloadCsv(csvName(`income-${month}`), toCsv(
      ["Date", "Source", "From", "Details", "Amount (UZS)"],
      monthItems.map((i) => [i.at.toISOString().slice(0, 10), SOURCE_LABELS[i.source], i.who, i.note, i.amountUZS]),
    ));
  };

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
        tone="mint"
        art={levelArt}
        title="Revenue"
        description="Money that came in each month, what teachers earned from it and what the AI cost."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportMonth} disabled={loading || monthItems.length === 0}>
              <Download aria-hidden="true" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
              <RefreshCw aria-hidden="true" className={loading ? "animate-spin motion-reduce:animate-none" : undefined} /> Refresh
            </Button>
          </>
        }
      />

      <FilterChips
        label="Month"
        value={month}
        onChange={setMonth}
        options={months.map((m) => ({ id: m, label: monthLabel(m) }))}
      />

      {failed && <LoadError what="revenue" onRetry={onRefresh} className="mt-4" />}

      <Reveal loading={loading && items.length === 0}>{loading && items.length === 0 ? (
        <div className="mt-5"><RowSkeletons rows={4} /></div>
      ) : failed && items.length === 0 ? null : (
        <div className="mt-5 flex flex-col gap-5">
          <StatStrip
            items={[
              { label: "Came in", value: num(totals.total), hint: `UZS · ${monthLabel(month)}` },
              { label: "Teachers earned", value: num(hc.teacherUZS), hint: `UZS · ${hc.checked} Human ${hc.checked === 1 ? "Check" : "Checks"} done` },
              { label: "AI cost", value: <Figure loading={ai === undefined}>{typeof ai === "number" ? `$${ai.toFixed(2)}` : "–"}</Figure>, hint: aiKnown ? `≈ ${uzs(Math.round(ai * rate))}` : ai === "failed" ? "Could not load" : "Claude, from the token counts" },
              { label: "Left over", value: <Figure loading={ai === undefined}>{net === null ? "…" : num(net)}</Figure>, hint: "UZS · came in − teachers − AI" },
            ]}
          />

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Where it came from" description={monthLabel(month)}>
              <table className="w-full text-sm">
                <tbody>
                  {SOURCES.map((s) => (
                    <tr key={s} className="border-b border-[var(--border-color)] last:border-0">
                      <th scope="row" className="py-2.5 text-left font-medium text-[var(--text-primary)]">{SOURCE_LABELS[s]}</th>
                      <td className="py-2.5 text-right font-mono text-[13px] tabular-nums">{uzs(totals[s])}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className="pt-3 text-left font-semibold text-[var(--text-primary)]">Total</th>
                    <td className="pt-3 text-right font-mono text-[13px] font-semibold tabular-nums">{uzs(totals.total)}</td>
                  </tr>
                </tbody>
              </table>
            </Panel>

            <Panel title="Human Check" description="Paid from students' balances, so the top-ups above already include it.">
              <table className="w-full text-sm">
                <tbody>
                  {[
                    ["Checked this month", String(hc.checked)],
                    ["Still waiting", String(hc.waiting)],
                    ["Students paid", uzs(hc.paidUZS)],
                    ["WriteReady keeps", uzs(hc.feeUZS)],
                    ["Teachers earned", uzs(hc.teacherUZS)],
                  ].map(([k, v]) => (
                    <tr key={k} className="border-b border-[var(--border-color)] last:border-0">
                      <th scope="row" className="py-2.5 text-left font-medium text-[var(--text-primary)]">{k}</th>
                      <td className="py-2.5 text-right font-mono text-[13px] tabular-nums">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>

          <Panel title={`Last ${MONTHS} months`} description="Money in by source, in UZS. Pick a month to see its payments.">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
                    <th scope="col" className="px-3 py-2 font-medium">Month</th>
                    {SOURCES.map((s) => <th key={s} scope="col" className="px-3 py-2 text-right font-medium">{SOURCE_LABELS[s]}</th>)}
                    <th scope="col" className="px-3 py-2 text-right font-medium">Teachers</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Total in</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(({ m, t, hc: h }) => (
                    <tr key={m} className={`border-b border-[var(--border-color)] last:border-0 ${m === month ? "bg-[var(--bg-subtle)]" : ""}`}>
                      <th scope="row" className="whitespace-nowrap px-3 py-2.5 font-medium text-[var(--text-primary)]">
                        <button type="button" className="underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none" onClick={() => setMonth(m)}>{monthLabel(m)}</button>
                      </th>
                      {SOURCES.map((s) => <td key={s} className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{t[s] ? num(t[s]) : "–"}</td>)}
                      <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{h.teacherUZS ? num(h.teacherUZS) : "–"}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-[13px] font-semibold tabular-nums">{num(t.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="Payments" description={monthLabel(month)} bodyClassName="pb-2">
            {monthItems.length === 0 ? (
              <EmptyState icon={Wallet} title="Nothing came in this month">Payments appear here when they are recorded in the panel.</EmptyState>
            ) : (
              <ul className="divide-y divide-[var(--border-color)]">
                {monthItems.map((i, n) => (
                  <li key={n} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-[var(--text-primary)]">{i.who || "Unknown"}</p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                        {i.at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {SOURCE_LABELS[i.source]}{i.note && ` · ${i.note}`}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm tabular-nums text-[var(--text-primary)]">{uzs(i.amountUZS)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="How this is counted">
            <div className="flex flex-col gap-4 text-sm leading-relaxed text-[var(--text-secondary)] md:flex-row md:items-start md:gap-8">
              <ul className="list-disc space-y-1.5 pl-5 md:flex-1">
                <li>Learning-center payments and report packs are counted from their own records, so their full history is here.</li>
                <li>Plans and balance top-ups are counted from the activity log, which started on 28 November 2026. Before that date they were not recorded, so earlier months show less than came in.</li>
                <li>A plan counts at its list price when you switch or renew it. Tick "Free gift" when nobody paid, and it is left out.</li>
                <li>Teachers' share is counted when a review is checked; a top-up is counted when it arrives. So one month can look better or worse than it is.</li>
              </ul>
              <Field label="1 US dollar in UZS" htmlFor="uzs-rate" hint="For the AI cost. Saved on this computer only." className="w-full md:w-[220px]">
                <NumberInput id="uzs-rate" name="uzs-rate" decimal min={1} autoComplete="off" className="font-mono" value={rate || ""} onValueChange={(n) => saveRate(n ?? 0)} />
              </Field>
            </div>
          </Panel>
        </div>
      )}</Reveal>
    </div>
  );
}
