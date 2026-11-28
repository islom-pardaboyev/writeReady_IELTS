import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { Download, History, RefreshCw } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, FilterChips, LoadError, Panel, PageHeading, RowSkeletons, SearchField } from "@/components/staff/parts";
import { ACTION_LABELS, entryFromDoc, type AdminActionKind, type AdminLogEntry } from "./adminLog";
import { csvName, downloadCsv, toCsv } from "./csv";
import { uzs } from "./format";

/** The newest entries only; older ones stay in Firestore and in each user's card. */
const LIMIT = 500;

type Filter = "all" | "money" | "plans" | "deletes";

const GROUPS: Record<Exclude<Filter, "all">, AdminActionKind[]> = {
  money: ["balance_add", "balance_reset", "pack_add", "center_payment"],
  plans: ["plan_change", "plan_renew", "custom_count", "bonus_set", "usage_adjust", "promo_create", "promo_change", "promo_redeem", "discount_used"],
  deletes: ["user_delete", "center_delete"],
};

const fullTime = (d: Date | null) => (d ? d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Just now");

export function ActivityLogSection({ onOpenUser }: { onOpenUser: (uid: string) => void }) {
  const [entries, setEntries] = useState<AdminLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const snap = await getDocs(query(collection(db, "admin_log"), orderBy("at", "desc"), limit(LIMIT)));
      setEntries(snap.docs.map((d) => entryFromDoc(d.id, d.data())));
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return <ActivityLogView entries={entries} loading={loading} failed={failed} onRefresh={load} onOpenUser={onOpenUser} />;
}

/** The log for the entries given. Pure, so the layout can be seen without Firestore. */
export function ActivityLogView({
  entries,
  loading,
  failed,
  onRefresh,
  onOpenUser,
}: {
  entries: AdminLogEntry[];
  loading: boolean;
  failed: boolean;
  onRefresh: () => void;
  onOpenUser: (uid: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => ({
    all: entries.length,
    money: entries.filter((e) => GROUPS.money.includes(e.kind)).length,
    plans: entries.filter((e) => GROUPS.plans.includes(e.kind)).length,
    deletes: entries.filter((e) => GROUPS.deletes.includes(e.kind)).length,
  }), [entries]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter((e) => filter === "all" || GROUPS[filter].includes(e.kind))
      .filter((e) => !q || [e.email, e.centerName, e.summary, e.actor, ACTION_LABELS[e.kind]].some((s) => s?.toLowerCase().includes(q)));
  }, [entries, filter, search]);

  const exportCsv = () => {
    downloadCsv(csvName("activity-log"), toCsv(
      ["Time", "Action", "Who it was done to", "Details", "Amount (UZS)", "Counted as income", "Admin"],
      shown.map((e) => [e.at, ACTION_LABELS[e.kind], e.email ?? e.centerName ?? e.uid ?? "", e.summary, e.amountUZS ?? "", !!e.income, e.actor]),
    ));
  };

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
        title="Activity log"
        description="Every change made in this panel to someone's money, plan or account, newest first. Recorded from 28 November 2026."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={shown.length === 0}>
              <Download aria-hidden="true" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
              <RefreshCw aria-hidden="true" className={loading ? "animate-spin motion-reduce:animate-none" : undefined} /> Refresh
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <FilterChips
          label="Filter actions"
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: "All", count: counts.all },
            { id: "money", label: "Money", count: counts.money },
            { id: "plans", label: "Plans and reports", count: counts.plans },
            { id: "deletes", label: "Deletes", count: counts.deletes },
          ]}
        />
        <div className="w-full sm:max-w-[300px]">
          <SearchField value={search} onChange={setSearch} placeholder="Search email, center or detail…" label="Search the log" />
        </div>
      </div>

      {failed && <LoadError what="the activity log" onRetry={onRefresh} className="mb-4" />}

      {loading && entries.length === 0 ? (
        <RowSkeletons rows={6} />
      ) : shown.length === 0 ? (
        <EmptyState icon={History} title={entries.length ? "Nothing matches" : "Nothing recorded yet"}>
          {entries.length ? "Try another filter or search." : "Changes appear here from the next balance top-up, plan change or delete."}
        </EmptyState>
      ) : (
        <Panel title={`${shown.length} ${shown.length === 1 ? "change" : "changes"}`} description={entries.length === LIMIT ? `The newest ${LIMIT}. Older ones are in each user's card.` : undefined} bodyClassName="pb-2">
          <ul className="divide-y divide-[var(--border-color)]">
            {shown.map((e) => (
              <li key={e.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{ACTION_LABELS[e.kind]}</span>
                    {e.income && <Badge variant="success" className="text-[0.7rem]">income</Badge>}
                    {GROUPS.deletes.includes(e.kind) && <Badge variant="danger" className="text-[0.7rem]">deleted</Badge>}
                  </div>
                  <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                    {e.uid && e.kind !== "user_delete" ? (
                      <button type="button" className="font-medium text-[var(--text-primary)] underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none" onClick={() => onOpenUser(e.uid!)}>
                        {e.email || e.uid}
                      </button>
                    ) : (
                      <span className="font-medium text-[var(--text-primary)]">{e.email || e.centerName || e.uid || "—"}</span>
                    )}
                    {e.summary && <> · {e.summary}</>}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{fullTime(e.at)} · by {e.actor}</p>
                </div>
                {e.amountUZS !== undefined && (
                  <span className="shrink-0 font-mono text-sm tabular-nums text-[var(--text-primary)]">{uzs(e.amountUZS)}</span>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
