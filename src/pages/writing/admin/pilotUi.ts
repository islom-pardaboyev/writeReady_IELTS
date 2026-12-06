import type { UserReport } from "./userReports";
import type { UserRow } from "./types";

/** Mode names as the admin shows them. */
export const MODE_LABEL: Record<string, string> = { mock: "Mock", practice: "Practice", quickwrite: "Quick", relax: "Relax" };

/** Text colour of a signal by tone. */
export const TONE = {
  bad: "text-red-600 dark:text-red-400",
  warn: "text-amber-700 dark:text-amber-400",
  info: "text-[var(--text-secondary)]",
} as const;

export interface PilotReportItem { report: UserReport; user: UserRow }

/** The reports of the given pilot users, newest first. */
export function pilotReportItems(users: UserRow[], byUid: Record<string, UserReport[]>): PilotReportItem[] {
  return users
    .flatMap((user) => (byUid[user.id] ?? []).map((report) => ({ report, user })))
    .sort((a, b) => (b.report.createdAt?.getTime() ?? 0) - (a.report.createdAt?.getTime() ?? 0));
}
