/**
 * Which days a student was on the site: `users/{uid}.visits`, one entry per day
 * holding the first and last time seen. Shared by the server (routes/seen.ts),
 * the browser ping (src/lib/seen.ts) and the admin panel.
 */
export type Visits = Record<string, [first: number, last: number]>;

export const VISIT_DAYS = 90;

/** Uzbekistan is UTC+5 all year, with no summer time. */
const TASHKENT = 5 * 3_600_000;
const DAY = 86_400_000;

/** The day in Tashkent, as YYYY-MM-DD. */
export const visitDay = (ms: number) => new Date(ms + TASHKENT).toISOString().slice(0, 10);

/** The day `by` days after `day` (before it when negative). */
export const shiftDay = (day: string, by: number) =>
  new Date(Date.parse(day) + by * DAY).toISOString().slice(0, 10);

/** The stored field with anything malformed left out. */
export function readVisits(raw: unknown): Visits {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(
    Object.entries(raw).filter(
      ([, t]) => Array.isArray(t) && typeof t[0] === 'number' && typeof t[1] === 'number',
    ),
  ) as Visits;
}

/** What a visit at `now` changes: today's entry, and the days that are now too old. */
export function visitUpdate(raw: unknown, now: number): { set: Visits; drop: string[] } {
  const stored = readVisits(raw);
  const today = visitDay(now);
  const oldest = shiftDay(today, 1 - VISIT_DAYS);
  return {
    set: { [today]: [stored[today]?.[0] ?? now, now] },
    drop: Object.keys(stored).filter((day) => day < oldest),
  };
}
