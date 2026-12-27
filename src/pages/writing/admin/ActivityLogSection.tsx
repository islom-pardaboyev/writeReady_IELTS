import wordsArt from "@/assets/people/words.svg";
import { Reveal } from "@/components/ui/Reveal";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Download, FileText, History, RefreshCw, Send, Settings2, Trash2, Wallet, type LucideIcon } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { EmptyState, FilterChips, LoadError, PageHeading, RowSkeletons, SearchField, selectClass } from "@/components/staff/parts";
import { ACTION_LABELS, entryFromDoc, type AdminLogEntry } from "./adminLog";
import {
  DATE_LABELS, FILTER_NAMES, KIND_LABELS, NO_FILTERS,
  activeFilters, applyFilters, dayKey, groupByDay, kindGroupOf, nothingSentence, sortEntries,
  type DateFilter, type KindFilter, type LogFilters, type SortOrder,
} from "./activityLogFilters";
import { csvName, downloadCsv, toCsv } from "./csv";
import { uzs } from "./format";

/** The newest entries only; older ones stay in Firestore and in each user's card. */
const LIMIT = 500;

export function ActivityLogSection({ onOpenUser }: { onOpenUser: (uid: string) => void }) {
  const [entries, setEntries] = useState<AdminLogEntry[]>([]);
  /** When the list was read: "Today" and "Yesterday" are counted from here, so Refresh moves them on. */
  const [loadedAt, setLoadedAt] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const snap = await getDocs(query(collection(db, "admin_log"), orderBy("at", "desc"), limit(LIMIT)));
      setEntries(snap.docs.map((d) => entryFromDoc(d.id, d.data())));
      setLoadedAt(new Date());
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return <ActivityLogView entries={entries} now={loadedAt} loading={loading} failed={failed} onRefresh={load} onOpenUser={onOpenUser} />;
}


const KIND_LOOK: Record<Exclude<KindFilter, "all">, { icon: LucideIcon; cls: string }> = {
  money: { icon: Wallet, cls: "bg-[var(--ad-ok-bg)] text-[var(--ad-ok)]" },
  plans: { icon: FileText, cls: "bg-[var(--ad-soft)] text-[var(--ad-primary-text)]" },
  deletes: { icon: Trash2, cls: "bg-[var(--ad-danger-bg)] text-[var(--ad-danger)]" },
  other: { icon: Settings2, cls: "bg-[var(--ad-row)] text-[var(--ad-text-3)]" },
};

const KIND_ORDER: KindFilter[] = ["all", "money", "plans", "deletes", "other"];
const DATE_ORDER: DateFilter[] = ["any", "today", "yesterday", "week", "month", "custom"];

const clock = (d: Date | null) => (d ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "Now");
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** The log for the entries given. Pure apart from its own filter state, so the layout can be seen without Firestore. */
function ActivityLogView({
  entries,
  now,
  loading,
  failed,
  onRefresh,
  onOpenUser,
}: {
  entries: AdminLogEntry[];
  now: Date;
  loading: boolean;
  failed: boolean;
  onRefresh: () => void;
  onOpenUser: (uid: string) => void;
}) {
  const [f, setF] = useState<LogFilters>(NO_FILTERS);
  const [order, setOrder] = useState<SortOrder>("newest");
  const searchRef = useRef<HTMLInputElement>(null);
  const fromRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<LogFilters>) => setF((prev) => ({ ...prev, ...patch }));

  const filtered = useMemo(() => applyFilters(entries, f, now, ACTION_LABELS), [entries, f, now]);
  const shown = useMemo(() => sortEntries(filtered, order, now), [filtered, order, now]);
  const groups = useMemo(() => groupByDay(shown, now), [shown, now]);

  // Each control counts what it would show with the other filters kept.
  const kindCounts = useMemo(() => {
    const rest = applyFilters(entries, f, now, ACTION_LABELS, ["kind"]);
    const out: Record<KindFilter, number> = { all: rest.length, money: 0, plans: 0, deletes: 0, other: 0 };
    for (const e of rest) out[kindGroupOf(e.kind)]++;
    return out;
  }, [entries, f, now]);

  const dateCounts = useMemo(() => {
    const out = {} as Record<DateFilter, number | undefined>;
    for (const d of DATE_ORDER) {
      out[d] = d === "custom" && f.date !== "custom" ? undefined : applyFilters(entries, { ...f, date: d }, now, ACTION_LABELS).length;
    }
    return out;
  }, [entries, f, now]);

  const actors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of applyFilters(entries, f, now, ACTION_LABELS, ["actor"])) counts.set(e.actor, (counts.get(e.actor) ?? 0) + 1);
    // An admin chosen earlier stays in the list even when the other filters leave them nothing.
    for (const e of entries) if (!counts.has(e.actor)) counts.set(e.actor, 0);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [entries, f, now]);

  const active = activeFilters(f);
  const today = dayKey(now);

  const pickDate = (d: DateFilter) => {
    set({ date: d });
    if (d === "custom") requestAnimationFrame(() => fromRef.current?.focus());
  };

  const exportCsv = () => {
    downloadCsv(csvName("activity-log"), toCsv(
      ["Time", "Action", "Who it was done to", "Details", "Amount (UZS)", "Counted as income", "Admin"],
      shown.map((e) => [e.at, ACTION_LABELS[e.kind], e.email ?? e.centerName ?? e.teacherName ?? e.uid ?? "", e.summary, e.amountUZS ?? "", !!e.income, e.actor]),
    ));
  };

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
        tone="lilac"
        art={wordsArt}
        title="Activity log"
        description="Every change made in this panel to someone's money, plan or account. Recorded from 28 November 2026."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={shown.length === 0} title={active.length ? "Only the changes shown, with the filters applied" : undefined}>
              <Download aria-hidden="true" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
              <RefreshCw aria-hidden="true" className={loading ? "animate-spin motion-reduce:animate-none" : undefined} /> Refresh
            </Button>
          </>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3">
        {/* On a phone the chips and the search each take a row of their own. */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="w-11 shrink-0 text-xs font-medium text-[var(--ad-faint)]">What</span>
          <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-0">
            <FilterChips
              label="Filter by kind of change"
              value={f.kind}
              onChange={(kind) => set({ kind })}
              options={KIND_ORDER.map((id) => ({ id, label: KIND_LABELS[id], count: kindCounts[id] }))}
            />
          </div>
          <div className="w-full lg:w-[300px] lg:shrink-0">
            <SearchField inputRef={searchRef} value={f.search} onChange={(search) => set({ search })} placeholder="Search email, center or detail…" label="Search the log" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--ad-divider)] pt-3">
          <span className="w-11 shrink-0 text-xs font-medium text-[var(--ad-faint)]">When</span>
          <div className="flex min-w-0 flex-1 basis-[calc(100%-3.5rem)] flex-wrap items-center gap-2 sm:basis-0">
            <FilterChips
              label="Filter by date"
              value={f.date}
              onChange={pickDate}
              options={DATE_ORDER.map((id) => ({ id, label: DATE_LABELS[id], count: dateCounts[id] }))}
            />
            {f.date === "custom" && (
              <div className="flex items-center gap-1.5">
                <Input ref={fromRef} type="date" name="log-from" aria-label="From date" max={f.to || today} value={f.from} onChange={(e) => set({ from: e.target.value })} className="h-[30px] w-[140px] px-2 text-[12.5px] tabular-nums" />
                <span aria-hidden="true" className="text-xs text-[var(--ad-faint)]">to</span>
                <Input type="date" name="log-to" aria-label="To date" min={f.from || undefined} max={today} value={f.to} onChange={(e) => set({ to: e.target.value })} className="h-[30px] w-[140px] px-2 text-[12.5px] tabular-nums" />
              </div>
            )}
          </div>
          <label className="flex shrink-0 items-center gap-2 text-xs text-[var(--ad-faint)]">
            By
            <select
              name="log-actor"
              aria-label="Filter by admin"
              value={f.actor}
              onChange={(e) => set({ actor: e.target.value })}
              className={cn(selectClass, "h-[30px] w-auto min-w-[150px] pl-2.5 pr-7 text-[12.5px]", f.actor && "border-[var(--ad-soft-2)] bg-[var(--ad-soft)] text-[var(--ad-primary-text)]")}
            >
              <option value="">Any admin</option>
              {actors.map(([name, n]) => <option key={name} value={name}>{name} ({n})</option>)}
            </select>
          </label>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => setOrder((o) => (o === "newest" ? "oldest" : "newest"))}
            aria-label={order === "newest" ? "Newest first. Show oldest first" : "Oldest first. Show newest first"}
          >
            {order === "newest" ? <ArrowDownWideNarrow aria-hidden="true" /> : <ArrowUpNarrowWide aria-hidden="true" />}
            {order === "newest" ? "Newest first" : "Oldest first"}
          </Button>
        </div>
      </div>

      {failed && <LoadError what="the activity log" onRetry={onRefresh} className="mb-4" />}

      <Reveal loading={loading && entries.length === 0}>{loading && entries.length === 0 ? (
        <RowSkeletons rows={6} />
      ) : shown.length === 0 ? (
        entries.length ? (
          <NothingMatches entries={entries} f={f} now={now} onClear={(keys) => set(Object.fromEntries(keys.map((k) => [k, NO_FILTERS[k]])))} />
        ) : !failed ? (
          <EmptyState icon={History} title="Nothing recorded yet">
            Changes appear here from the next balance top-up, plan change or delete.
          </EmptyState>
        ) : null
      ) : (
        <>
          <div className="mb-3 flex items-baseline justify-between gap-4 px-1">
            <p className="text-sm text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">{plural(shown.length, "change")}</span>
              {groups.length > 1 && <> over {plural(groups.length, "day")}</>}
              {active.length > 0 && (
                <>
                  {" · "}
                  <button type="button" onClick={() => setF(NO_FILTERS)} className="font-medium text-[var(--ad-primary-text)] underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none">
                    Clear filters
                  </button>
                </>
              )}
            </p>
            {entries.length === LIMIT && (
              <p className="text-xs text-[var(--ad-faint)]">Only the newest {LIMIT} are loaded. Older ones are in each user's card.</p>
            )}
          </div>

          <div className="flex flex-col gap-4">
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`log-day-${g.key}`} className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
                <header className="flex items-baseline justify-between gap-4 border-b border-[var(--ad-divider)] bg-[var(--ad-surface)] px-5 py-2.5">
                  <h2 id={`log-day-${g.key}`} className="flex items-baseline gap-2">
                    <span className="font-display text-[15px] font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">{g.label}</span>
                    <span className="text-xs text-[var(--ad-faint)]">{g.sub}</span>
                  </h2>
                  <span className="text-xs tabular-nums text-[var(--text-secondary)]">{plural(g.entries.length, "change")}</span>
                </header>
                <ul className="divide-y divide-[var(--ad-divider)]">
                  {g.entries.map((e) => <LogRow key={e.id} e={e} onOpenUser={onOpenUser} />)}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}</Reveal>
    </div>
  );
}

function LogRow({ e, onOpenUser }: { e: AdminLogEntry; onOpenUser: (uid: string) => void }) {
  const group = kindGroupOf(e.kind);
  const look = KIND_LOOK[group];
  const Icon = e.kind === "bot_message" ? Send : look.icon;
  const clickable = !!e.uid && e.kind !== "user_delete";
  const target = clickable ? e.email || e.uid : e.email || e.centerName || e.teacherName || e.uid;
  // "Deleted a@b.com (Free…)" already names the person; saying it twice is noise.
  const showTarget = !!target && (clickable || !e.summary.includes(target));

  return (
    <li className="grid grid-cols-[44px_28px_minmax(0,1fr)_auto] items-start gap-x-3 px-5 py-3 transition-colors hover:bg-[var(--ad-row-hover)]">
      <time dateTime={e.at?.toISOString()} title={e.at?.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "medium" })} className="pt-[5px] font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
        {clock(e.at)}
      </time>
      <span className={cn("mt-px flex size-7 items-center justify-center rounded-lg", look.cls)} aria-hidden="true">
        <Icon size={14} />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-[var(--text-primary)]">{ACTION_LABELS[e.kind]}</span>
          {e.income && <Badge variant="success" className="text-[0.7rem]">income</Badge>}
          {group === "deletes" && <Badge variant="danger" className="text-[0.7rem]">deleted</Badge>}
        </div>
        {(showTarget || e.summary) && (
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            {showTarget && (clickable ? (
              <button type="button" className="font-medium text-[var(--text-primary)] underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none" onClick={() => onOpenUser(e.uid!)}>
                {target}
              </button>
            ) : (
              <span className="font-medium text-[var(--text-primary)]">{target}</span>
            ))}
            {showTarget && e.summary && " · "}
            {e.summary}
          </p>
        )}
      </div>
      <div className="flex flex-col items-end gap-0.5 pt-[3px] text-right">
        {e.amountUZS !== undefined && <span className="font-mono text-sm tabular-nums text-[var(--text-primary)]">{uzs(e.amountUZS)}</span>}
        <span className="text-xs text-[var(--ad-faint)]">by {e.actor}</span>
      </div>
    </li>
  );
}

/** Says which filter emptied the list, and offers to drop just that one. */
function NothingMatches({ entries, f, now, onClear }: { entries: AdminLogEntry[]; f: LogFilters; now: Date; onClear: (keys: (keyof LogFilters)[]) => void }) {
  const active = activeFilters(f);
  const value = (k: keyof LogFilters) =>
    k === "date" && f.date === "custom" ? "the dates" : `“${k === "kind" ? KIND_LABELS[f.kind] : k === "date" ? DATE_LABELS[f.date] : k === "actor" ? f.actor : f.search.trim()}”`;
  const clearKeys = (k: keyof LogFilters): (keyof LogFilters)[] => (k === "date" ? ["date", "from", "to"] : [k]);
  const culprits = active
    .map((k) => ({ k, n: applyFilters(entries, f, now, ACTION_LABELS, [k]).length }))
    .filter((c) => c.n > 0)
    .sort((a, b) => b.n - a.n);

  let body: string;
  if (culprits.length === 1) {
    const c = culprits[0];
    body = `The ${FILTER_NAMES[c.k]} filter is the one hiding them: without it there ${c.n === 1 ? "is" : "are"} ${plural(c.n, "change")}.`;
  } else if (culprits.length > 1) {
    body = `Remove ${culprits.map((c) => value(c.k)).join(" or ")} to see more.`;
  } else if (active.length > 1) {
    body = "Removing any one filter still leaves nothing. Clear them all to see every change.";
  } else {
    body = "Try another filter.";
  }

  return (
    <EmptyState
      icon={History}
      title={`${nothingSentence(f)}.`}
      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]"
      action={
        <div className="flex flex-wrap justify-center gap-2">
          {culprits.slice(0, 2).map((c) => (
            <Button key={c.k} variant="outline" size="sm" onClick={() => onClear(clearKeys(c.k))}>
              Remove {value(c.k)} · {c.n.toLocaleString("en-GB")}
            </Button>
          ))}
          {active.length > 1 && (
            <Button variant={culprits.length ? "ghost" : "outline"} size="sm" onClick={() => onClear(["kind", "date", "from", "to", "actor", "search"])}>
              Clear all filters
            </Button>
          )}
        </div>
      }
    >
      {body}
    </EmptyState>
  );
}
