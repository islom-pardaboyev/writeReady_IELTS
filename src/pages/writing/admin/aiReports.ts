// The AI reports the admin Overview lists and counts. A report from the site or
// a connected Telegram account is in feedback_reports; one from a Telegram
// account with no site account is in bot_reports (api/_lib/studentBot.ts).
import { reportBand } from "@shared/bandScore";

/** `source` says which allowance paid for the report. Reports written before
 *  it was recorded have none, which reads as an ordinary plan report. */
export type ReportSource = "paid" | "bonus" | "free";
export type ReportChannel = "site" | "telegram";

export interface ReportLite {
  id: string;
  /** Empty for a Telegram account with no site account. */
  uid: string;
  /** How Telegram names the student, on a bot_reports entry. */
  telegramName: string;
  taskType: "Task 1" | "Task 2";
  band: string;
  source: ReportSource | null;
  channel: ReportChannel;
  /** Writing mode's name. Empty for the bot and for reports older than the field. */
  mode: string;
  createdAt: Date | null;
}

const MODE_LABELS: Record<string, string> = { mock: "Mock", practice: "Practice", quickwrite: "Quick", relax: "Relax" };

export function reportFromDoc(collectionName: "feedback_reports" | "bot_reports", id: string, data: Record<string, unknown>): ReportLite {
  const fromBot = collectionName === "bot_reports";
  const band = reportBand((data.scores ?? {}) as Record<string, unknown>);
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const createdAt = (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.() ?? null;
  return {
    id,
    uid: text(data.uid),
    telegramName: fromBot ? (data.username ? `@${text(data.username)}` : text(data.name) || "Telegram user") : "",
    taskType: text(data.taskType).includes("1") ? "Task 1" : "Task 2",
    // The report's official overall band, the same number the student saw.
    band: band === null ? "" : band.toFixed(1),
    source: data.source === "bonus" || data.source === "free" || data.source === "paid" ? data.source : null,
    channel: fromBot || data.channel === "bot" ? "telegram" : "site",
    mode: MODE_LABELS[text(data.mode)] ?? "",
    createdAt,
  };
}

export const newestReports = (reports: ReportLite[], n: number): ReportLite[] =>
  [...reports].sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)).slice(0, n);

export interface ReportCounts { total: number; paid: number; free: number; bonus: number; site: number; telegram: number }

export function countReports(reports: ReportLite[]): ReportCounts {
  const c: ReportCounts = { total: 0, paid: 0, free: 0, bonus: 0, site: 0, telegram: 0 };
  for (const r of reports) {
    c.total += 1;
    c[r.source ?? "paid"] += 1;
    c[r.channel] += 1;
  }
  return c;
}
