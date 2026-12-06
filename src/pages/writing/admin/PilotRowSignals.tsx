import { cn } from "@/lib/utils";
import type { Pilot } from "./pilot";
import { pilotStatus, type PilotReport } from "./pilotSignals";

const TONE = {
  bad: "text-red-600 dark:text-red-400",
  warn: "text-amber-700 dark:text-amber-400",
  info: "text-[var(--text-secondary)]",
} as const;

/** Under a user row while the Pilot filter is on. `reports` is null when they could not be read. */
export function PilotRowSignals({ pilot, reports, now }: { pilot: Pilot; reports: PilotReport[] | null; now: Date }) {
  if (!reports) return <p className="mt-1 text-xs text-red-600 dark:text-red-400">Could not read reports</p>;
  const s = pilotStatus(pilot, reports, now);
  const relax = s.relaxThisWeek > 0 ? ` (${s.relaxThisWeek} in Relax, not counted)` : "";
  return (
    <div className="mt-1 flex flex-col gap-0.5 text-xs">
      <p className="tabular-nums text-[var(--text-secondary)]">
        {s.daysLeft} {s.daysLeft === 1 ? "day" : "days"} left · {s.weekCounted} of 2{relax} ·{" "}
        {s.daysSinceCounted === null ? "no counted report yet" : s.daysSinceCounted === 0 ? "counted report today" : `last counted ${s.daysSinceCounted} ${s.daysSinceCounted === 1 ? "day" : "days"} ago`}
      </p>
      {s.signals.map((g) => <p key={g.kind} className={cn("font-medium", TONE[g.tone])}>{g.text}</p>)}
    </div>
  );
}

export function PilotRowSkeleton() {
  return <div aria-hidden="true" className="mt-1.5 h-3 w-3/4 animate-pulse rounded bg-[var(--bg-subtle)] motion-reduce:animate-none" />;
}
