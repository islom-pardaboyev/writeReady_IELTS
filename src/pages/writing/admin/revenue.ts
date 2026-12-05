import type { AdminLogEntry } from "./adminLog";

/**
 * Adds up what came in, month by month.
 *
 * Where each kind of money is recorded:
 *   - learning centers: learningCenters/{id}/payments, written when the admin
 *     records a transfer (the full history);
 *   - report packs: pack_orders (the full history);
 *   - plans and balance top-ups: admin_log, only from the day the log started.
 *     Before that nothing recorded them;
 *   - donations: admin_log entries of kind 'donation', written by the server
 *     when an admin confirms a gift (api/_lib/support.ts). UZS gifts only.
 *
 * Human Check is paid out of the balance, so it is not counted again as
 * income. It is shown apart: what WriteReady keeps and what teachers earn.
 */

export type IncomeSource = "centers" | "plans" | "packs" | "balance" | "donations";

export const SOURCE_LABELS: Record<IncomeSource, string> = {
  centers: "Learning centers",
  plans: "Plans",
  packs: "Report packs",
  balance: "Balance top-ups",
  donations: "Donations",
};

export const SOURCES: IncomeSource[] = ["centers", "plans", "packs", "balance", "donations"];

export interface IncomeItem {
  at: Date;
  source: IncomeSource;
  amountUZS: number;
  /** Who paid: an email, a login or a center name. */
  who: string;
  note: string;
}

export interface ReviewMoney {
  /** When it was checked, or requested while it is still waiting. */
  at: Date;
  status: "pending" | "checked";
  priceUZS: number;
  feeUZS: number;
}

/** "2026-11", in the admin's own time zone. */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** The last `count` months, newest first. */
export function lastMonths(count: number, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
  return out;
}

/** "November 2026". */
export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** The YYYY-MM-DD days of a month, for the AI usage documents (UTC day keys). */
export function daysOfMonth(key: string): string[] {
  const [y, m] = key.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${key}-${String(i + 1).padStart(2, "0")}`);
}

const PLAN_KINDS = new Set(["plan_change", "plan_renew"]);

/** The log entries that were money paid to WriteReady. */
export function incomeFromLog(entries: AdminLogEntry[]): IncomeItem[] {
  const out: IncomeItem[] = [];
  for (const e of entries) {
    if (!e.income || !e.at || !e.amountUZS || e.amountUZS <= 0) continue;
    const source: IncomeSource | null =
      e.kind === "balance_add" ? "balance" : e.kind === "donation" ? "donations" : PLAN_KINDS.has(e.kind) ? "plans" : null;
    if (!source) continue;
    out.push({ at: e.at, source, amountUZS: e.amountUZS, who: e.email ?? e.uid ?? "", note: e.summary });
  }
  return out;
}

type SourceTotals = Record<IncomeSource, number> & { total: number };

export function totalsFor(items: IncomeItem[], month: string): SourceTotals {
  const t: SourceTotals = { centers: 0, plans: 0, packs: 0, balance: 0, donations: 0, total: 0 };
  for (const i of items) {
    if (monthKey(i.at) !== month) continue;
    t[i.source] += i.amountUZS;
    t.total += i.amountUZS;
  }
  return t;
}

interface HumanCheckTotals {
  checked: number;
  waiting: number;
  /** What the students paid for the reviews checked this month. */
  paidUZS: number;
  /** WriteReady's part of that. */
  feeUZS: number;
  /** The teachers' part. */
  teacherUZS: number;
}

export function humanCheckFor(reviews: ReviewMoney[], month: string): HumanCheckTotals {
  const t: HumanCheckTotals = { checked: 0, waiting: 0, paidUZS: 0, feeUZS: 0, teacherUZS: 0 };
  for (const r of reviews) {
    if (monthKey(r.at) !== month) continue;
    if (r.status !== "checked") { t.waiting++; continue; }
    const fee = Math.min(r.feeUZS, r.priceUZS);
    t.checked++;
    t.paidUZS += r.priceUZS;
    t.feeUZS += fee;
    t.teacherUZS += Math.max(0, r.priceUZS - fee);
  }
  return t;
}

/**
 * What is left of the month's income after the teachers' share and the AI
 * bill. Top-ups are counted when they come in, but the teachers' share only
 * when a review is checked, so one month can look better or worse than it is.
 */
export function leftOver(income: number, teacherUZS: number, aiUsd: number, uzsPerUsd: number): number {
  return Math.round(income - teacherUZS - aiUsd * uzsPerUsd);
}
