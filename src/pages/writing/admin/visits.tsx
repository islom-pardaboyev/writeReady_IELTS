import { visitDay, shiftDay, VISIT_DAYS, type Visits } from "@shared/visits";
import { FilterChips } from "@/components/staff/parts";
import { formatDate } from "./format";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" });

/** "09:12 – 21:40", or one time when they were seen once. */
export function visitTimes([first, last]: [number, number]): string {
  const from = clock.format(first);
  const to = clock.format(last);
  return from === to ? from : `${from} – ${to}`;
}

/** Today, Yesterday, or any other day still kept. */
export function DayPicker({ day, onChange }: { day: string; onChange: (day: string) => void }) {
  const today = visitDay(Date.now());
  const yesterday = shiftDay(today, -1);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterChips
        label="Day of visit"
        value={day}
        onChange={onChange}
        options={[
          { id: today, label: "Today" },
          { id: yesterday, label: "Yesterday" },
        ]}
      />
      <input
        type="date"
        aria-label="Another day"
        value={day}
        min={shiftDay(today, 1 - VISIT_DAYS)}
        max={today}
        // Clearing the field gives "", which is no day at all.
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="focus-ring h-8 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-2 text-xs text-[var(--text-primary)]"
      />
    </div>
  );
}

/** One person's days, newest first. */
export function VisitList({ visits = {} }: { visits?: Visits }) {
  const days = Object.keys(visits).sort().reverse();
  if (days.length === 0) return <p className="text-sm text-[var(--text-secondary)]">No visits recorded yet.</p>;
  return (
    <ul className="m-0 max-h-64 list-none overflow-y-auto p-0 text-sm">
      {days.map((d) => (
        <li key={d} className="flex justify-between gap-4 border-b border-[var(--border-color)] py-2 last:border-0">
          <span className="text-[var(--text-primary)]">{formatDate(d)}</span>
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">{visitTimes(visits[d])}</span>
        </li>
      ))}
    </ul>
  );
}
