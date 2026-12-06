import type { AdminActionKind, AdminLogEntry } from "./adminLog";

/**
 * Filters, day groups and the "nothing matches" sentence for the Activity log.
 * Pure (the clock is passed in), so they can be checked without a browser.
 * Days are the admin's local days, because "today" means their today.
 */

export type KindFilter = "all" | "money" | "plans" | "deletes" | "other";
export type DateFilter = "any" | "today" | "yesterday" | "week" | "month" | "custom";
export type SortOrder = "newest" | "oldest";

export const KIND_GROUPS: Record<Exclude<KindFilter, "all">, AdminActionKind[]> = {
  money: ["balance_add", "balance_reset", "pack_add", "center_payment"],
  plans: ["plan_change", "plan_renew", "custom_count", "bonus_set", "usage_adjust", "promo_create", "promo_change", "promo_redeem", "discount_used"],
  deletes: ["user_delete", "center_delete"],
  other: ["settings", "pilot_change", "bot_message", "setup_link", "password_set"],
};

export const KIND_LABELS: Record<KindFilter, string> = {
  all: "All",
  money: "Money",
  plans: "Plans and reports",
  deletes: "Deletes",
  other: "Settings and messages",
};

export const DATE_LABELS: Record<DateFilter, string> = {
  any: "Any time",
  today: "Today",
  yesterday: "Yesterday",
  week: "Last 7 days",
  month: "This month",
  custom: "Pick dates",
};

export interface LogFilters {
  kind: KindFilter;
  date: DateFilter;
  /** "YYYY-MM-DD" (local), used when date is "custom". Either may be empty. */
  from: string;
  to: string;
  /** The admin login, or "" for everyone. */
  actor: string;
  search: string;
}

export const NO_FILTERS: LogFilters = { kind: "all", date: "any", from: "", to: "", actor: "", search: "" };

export function kindGroupOf(kind: AdminActionKind): Exclude<KindFilter, "all"> {
  for (const [g, kinds] of Object.entries(KIND_GROUPS)) if (kinds.includes(kind)) return g as Exclude<KindFilter, "all">;
  return "other";
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** "2026-12-03" for a local date. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function parseDay(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The custom range in order, so a "to" before the "from" still works. */
export function customDays(from: string, to: string): { from: Date | null; to: Date | null } {
  let a = parseDay(from);
  let b = parseDay(to);
  if (a && b && a > b) [a, b] = [b, a];
  return { from: a, to: b };
}

/** [start, end) of the date filter, or null for any time. An open side is null. */
export function dateRange(f: Pick<LogFilters, "date" | "from" | "to">, now: Date): { start: Date | null; end: Date | null } | null {
  const today = startOfDay(now);
  switch (f.date) {
    case "any": return null;
    case "today": return { start: today, end: addDays(today, 1) };
    case "yesterday": return { start: addDays(today, -1), end: today };
    case "week": return { start: addDays(today, -6), end: addDays(today, 1) };
    case "month": return { start: new Date(today.getFullYear(), today.getMonth(), 1), end: addDays(today, 1) };
    case "custom": {
      const { from, to } = customDays(f.from, f.to);
      if (!from && !to) return null;
      return { start: from, end: to ? addDays(to, 1) : null };
    }
  }
}

/** An entry still waiting for its server time was written a moment ago. */
const timeOf = (e: AdminLogEntry, now: Date) => e.at ?? now;

function matchesDate(e: AdminLogEntry, f: LogFilters, now: Date): boolean {
  const r = dateRange(f, now);
  if (!r) return true;
  const t = timeOf(e, now);
  return (!r.start || t >= r.start) && (!r.end || t < r.end);
}

function matchesSearch(e: AdminLogEntry, q: string, label: string): boolean {
  return !q || [e.email, e.centerName, e.teacherName, e.summary, e.actor, label].some((s) => s?.toLowerCase().includes(q));
}

/** Every filter except the ones named in `skip`. */
export function applyFilters(
  entries: AdminLogEntry[],
  f: LogFilters,
  now: Date,
  labels: Record<AdminActionKind, string>,
  skip: (keyof LogFilters)[] = [],
): AdminLogEntry[] {
  const q = skip.includes("search") ? "" : f.search.trim().toLowerCase();
  return entries.filter((e) =>
    (skip.includes("kind") || f.kind === "all" || KIND_GROUPS[f.kind].includes(e.kind)) &&
    (skip.includes("date") || matchesDate(e, f, now)) &&
    (skip.includes("actor") || !f.actor || e.actor === f.actor) &&
    matchesSearch(e, q, labels[e.kind]),
  );
}

export function sortEntries(entries: AdminLogEntry[], order: SortOrder, now: Date): AdminLogEntry[] {
  const sign = order === "newest" ? -1 : 1;
  return [...entries].sort((a, b) => sign * (timeOf(a, now).getTime() - timeOf(b, now).getTime()));
}

export interface DayGroup {
  key: string;
  /** "Today", "Yesterday" or "30 Nov 2026". */
  label: string;
  /** The other half of the heading: the date for Today and Yesterday, the weekday otherwise. */
  sub: string;
  entries: AdminLogEntry[];
}

/** Consecutive runs of one day, in the order given. */
export function groupByDay(entries: AdminLogEntry[], now: Date): DayGroup[] {
  const todayKey = dayKey(now);
  const yesterdayKey = dayKey(addDays(startOfDay(now), -1));
  const groups: DayGroup[] = [];
  for (const e of entries) {
    const t = timeOf(e, now);
    const key = dayKey(t);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      const date = t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      const weekday = t.toLocaleDateString("en-GB", { weekday: "long" });
      g = key === todayKey ? { key, label: "Today", sub: `${weekday}, ${date}`, entries: [] }
        : key === yesterdayKey ? { key, label: "Yesterday", sub: `${weekday}, ${date}`, entries: [] }
        : { key, label: date, sub: weekday, entries: [] };
      groups.push(g);
    }
    g.entries.push(e);
  }
  return groups;
}

const shortDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "yesterday", "in the last 7 days", "from 1 Nov 2026 to 3 Dec 2026". */
export function datePhrase(f: Pick<LogFilters, "date" | "from" | "to">): string {
  switch (f.date) {
    case "any": return "";
    case "today": return "today";
    case "yesterday": return "yesterday";
    case "week": return "in the last 7 days";
    case "month": return "this month";
    case "custom": {
      const { from, to } = customDays(f.from, f.to);
      if (from && to) return dayKey(from) === dayKey(to) ? `on ${shortDay(from)}` : `from ${shortDay(from)} to ${shortDay(to)}`;
      if (from) return `since ${shortDay(from)}`;
      if (to) return `up to ${shortDay(to)}`;
      return "";
    }
  }
}

/** The filters that are narrowing the list, in the order they are shown. */
export function activeFilters(f: LogFilters): (keyof LogFilters)[] {
  const out: (keyof LogFilters)[] = [];
  if (f.kind !== "all") out.push("kind");
  if (datePhrase(f)) out.push("date");
  if (f.actor) out.push("actor");
  if (f.search.trim()) out.push("search");
  return out;
}

/** 'No money changes yesterday by 02082025 matching "bonus"'. */
export function nothingSentence(f: LogFilters): string {
  const kind: Record<KindFilter, string> = {
    all: "No changes",
    money: "No money changes",
    plans: "No plan or report changes",
    deletes: "No deletes",
    other: "No setting changes or messages",
  };
  const parts = [kind[f.kind]];
  const when = datePhrase(f);
  if (when) parts.push(when);
  if (f.actor) parts.push(`by ${f.actor}`);
  if (f.search.trim()) parts.push(`matching “${f.search.trim()}”`);
  return parts.join(" ");
}

export const FILTER_NAMES: Record<keyof LogFilters, string> = {
  kind: "kind",
  date: "date",
  from: "date",
  to: "date",
  actor: "admin",
  search: "search",
};
