import { FREE_EVERY_DAYS, nextFreeReportAt } from "@shared/freeReport";

// The free report as the site talks about it. The rule itself is shared with
// the server (api/_lib/freeReport.ts).
export { FREE_EVERY_DAYS };

export const hasFreeReport = (free: unknown): boolean => nextFreeReportAt(free) === 0;

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

/** "4 January", the day the next free report is ready, or "" when it is ready now. */
export function freeReportBackOn(free: unknown): string {
  const next = nextFreeReportAt(free);
  return next ? day.format(next) : "";
}
