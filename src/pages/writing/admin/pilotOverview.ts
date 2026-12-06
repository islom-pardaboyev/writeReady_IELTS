import type { PilotReport } from "./pilotSignals";
import { pilotStatus, type PilotStatus } from "./pilotSignals";
import type { UserRow } from "./types";

export interface PilotOverviewRow {
  user: UserRow;
  /** null when this student's reports could not be read. */
  status: PilotStatus | null;
}

export interface PilotOverview {
  rows: PilotOverviewRow[];
  counts: {
    active: number;
    /** Pilot users with at least one bad or warn signal. */
    attention: number;
    /** Counted questions this week, summed over the pilot users. */
    countedThisWeek: number;
    /** Pilot users whose exam questions or band are still owed. */
    examsDue: number;
  };
}

const TONE_RANK = { bad: 0, warn: 1, info: 2 } as const;

const worstTone = (s: PilotStatus): number => Math.min(3, ...s.signals.map((g) => TONE_RANK[g.tone]));

/** Whether the row needs a look: a bad or warn signal, or reports that could not be read. */
export const needsAttention = (s: PilotStatus | null): boolean => !!s && s.signals.some((g) => g.tone !== "info");

/**
 * The pilot users with their status, worst first, and the numbers the Overview
 * box and the Pilot users page show. A user whose reports are missing from
 * byUid has no status and is never counted as healthy.
 */
export function pilotOverview(
  users: UserRow[],
  byUid: Record<string, PilotReport[]>,
  status: "loading" | "failed" | "ready",
  now: Date,
): PilotOverview {
  const pilots = users.filter((u) => u.pilot?.active === true);
  const rows: PilotOverviewRow[] = pilots.map((user) => ({
    user,
    status: status === "ready" && byUid[user.id] ? pilotStatus(user.pilot!, byUid[user.id], now) : null,
  }));
  rows.sort((a, b) => {
    if (!a.status !== !b.status) return a.status ? 1 : -1;
    if (a.status && b.status) {
      const t = worstTone(a.status) - worstTone(b.status);
      if (t) return t;
      const d = a.status.daysLeft - b.status.daysLeft;
      if (d) return d;
    }
    return a.user.email.localeCompare(b.user.email);
  });
  const read = rows.flatMap((r) => (r.status ? [r.status] : []));
  return {
    rows,
    counts: {
      active: rows.length,
      attention: read.filter((s) => needsAttention(s)).length,
      countedThisWeek: read.reduce((n, s) => n + s.weekCounted, 0),
      examsDue: read.filter((s) => s.signals.some((g) => g.kind === "questions-due" || g.kind === "band-due")).length,
    },
  };
}
