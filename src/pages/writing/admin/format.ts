import { customAnalysesOf } from "@/lib/plans";
import type { UserRow } from "./types";

const DAY = 86_400_000;

export function formatDate(iso?: string | Date | null): string | null {
  if (!iso) return null;
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function timeAgo(date?: Date | string | null): string {
  if (!date) return "";
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  // Rounded down, never up: 1 h 31 min is "1 hour ago", not "2 hours ago".
  const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (mins < 60) return rtf.format(-Math.max(mins, 0), "minute");
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return rtf.format(-hrs, "hour");
  // Calendar days on this computer's clock, so "yesterday" is the day before
  // today. Counting 24-hour blocks called Saturday 23:00 "yesterday" on Monday.
  const days = daysAgo(d);
  if (days < 7) return rtf.format(-days, "day");
  return formatDate(d) ?? "";
}

/** Calendar days from the date to today (0 = today, 1 = yesterday). */
export function daysAgo(d: Date): number {
  return -(daysUntil(d.toISOString()) ?? 0);
}

/** YYYY-MM-DD in this computer's time zone. toISOString() gives the UTC day, which is the day before for anything after midnight in Tashkent until 05:00. */
export function localDayKey(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Whole days from today to the date (negative when in the past). */
export function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / DAY);
}

export function inDays(n: number): string {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export const uzs = (n: number) => `${n.toLocaleString("en-US")} UZS`;

export const todayKey = () => new Date().toISOString().slice(0, 10);

// ── Plans ────────────────────────────────────────────────────────────────────
export type PlanId = "free" | "basic" | "standard" | "premium" | "custom" | "forever";

export const PLANS: { id: PlanId; label: string; price?: string }[] = [
  { id: "free", label: "Free" },
  { id: "basic", label: "Basic", price: "19,000 UZS" },
  { id: "standard", label: "Standard", price: "29,000 UZS" },
  { id: "premium", label: "Premium", price: "39,000 UZS" },
  { id: "custom", label: "Customizable" },
  { id: "forever", label: "Lifetime" },
];

/** The plan as stored, before expiry. What the plan actually grants today is effectivePlan() in src/lib/plans.ts. */
export function planOf(u: Pick<UserRow, "plan" | "subscription">): PlanId {
  if (u.subscription === "forever" || u.plan === "forever") return "forever";
  if (u.plan === "premium" || u.plan === "standard" || u.plan === "basic" || u.plan === "custom") return u.plan;
  return "free";
}

export function planLabel(u: Pick<UserRow, "plan" | "subscription" | "customAnalyses">): string {
  // Learning-center students carry the legacy "pro" plan.
  if (u.plan === "pro") return "Center";
  const p = planOf(u);
  if (p === "custom") {
    const n = customAnalysesOf(u);
    return n ? `Customizable · ${n}` : "Customizable";
  }
  return PLANS.find((x) => x.id === p)!.label;
}

// Plan tiers never use the state colors (emerald, amber, red).
export function planBadge(u: Pick<UserRow, "plan" | "subscription">): "purple" | "info" | "secondary" | "outline" {
  if (u.plan === "pro") return "outline";
  const p = planOf(u);
  if (p === "forever") return "purple";
  if (p === "premium") return "purple";
  if (p === "basic" || p === "standard" || p === "custom") return "info";
  return "secondary";
}

export function isPaying(u: UserRow): boolean {
  return planOf(u) !== "free";
}

export function isExpiredPaid(u: UserRow): boolean {
  const p = planOf(u);
  return (p === "basic" || p === "standard" || p === "premium" || p === "custom") && !!u.expiresAt && new Date(u.expiresAt) < new Date();
}

export function planStatus(u: UserRow): string {
  const p = planOf(u);
  if (u.plan === "pro") return "Learning center student";
  if (p === "forever") return "Lifetime access, never expires";
  if (p !== "free" && u.expiresAt) {
    const n = p === "custom" ? customAnalysesOf(u) : null;
    const name = p === "custom" ? (n ? `Customizable (${n} a month)` : "Customizable") : planLabel(u);
    return isExpiredPaid(u) ? `${name} plan expired on ${formatDate(u.expiresAt)}` : `${name} plan until ${formatDate(u.expiresAt)}`;
  }
  return "No active plan";
}

export function joinedToday(u: UserRow): boolean {
  return u.createdAt?.slice(0, 10) === todayKey();
}

// ── Activity ─────────────────────────────────────────────────────────────────
// The last time a person opened the site, stamped by api/_lib/routes/seen.ts. Accounts that
// have not been back since that was added fall back to their newest essay
// check — see loadUsers() in AdminPage.tsx.

/** "Active 5 minutes ago", or a plain date once it is over a week old. */
export function lastActiveLabel(u: Pick<UserRow, "lastActiveAt">): string {
  const ago = timeAgo(u.lastActiveAt);
  if (!ago) return "Not active yet";
  // Same cut-off as timeAgo(), so "on" goes exactly with a plain date.
  return daysAgo(new Date(u.lastActiveAt!)) < 7 ? `Active ${ago}` : `Active on ${ago}`;
}
