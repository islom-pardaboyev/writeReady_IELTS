/**
 * What a learning center's portal tells its owner, worked out from the scores
 * and activity the portal already has. No database, so
 * scripts/test-center-insights.ts runs every rule offline.
 *
 * Three questions it answers:
 *   - who needs a nudge          (attentionFor)
 *   - are the bands going up     (progressOf, classTrend, classSummary)
 *   - is the center running out  (seatAlert, contractAlert)
 */

import { exactFromTaskAverages, toHalfBand } from '@shared/bandScore';

const DAY = 86_400_000;

/** Days without any activity before a student is called inactive. */
export const INACTIVE_DAYS = 7;
/** Days a new student gets to open the site before "never started" is raised. */
export const NEVER_GRACE_DAYS = 3;
/** A new report this many bands (or more) below the one before it is a drop. */
export const DROP_BANDS = 0.5;
/** Months the class trend looks back, this one included. */
export const TREND_MONTHS = 6;

export interface BandPoint {
  at: Date;
  band: number;
  /** Which task the report was for, so Task 2 can count twice. Left out when unknown. */
  task?: 1 | 2;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * A student's overall band: Task 2 counts twice as much as Task 1, as in
 * IELTS, so 7 on Task 1 and 6 on Task 2 is 6.5. Without task information it
 * is the plain average to a tenth. Null with no reports.
 */
export function overallOf(points: BandPoint[]): number | null {
  const exact = exactOverallOf(points);
  return exact === null ? null : toHalfBand(exact);
}

/** The same before rounding, so a class average rounds once, at the end. */
function exactOverallOf(points: BandPoint[]): number | null {
  if (points.length === 0) return null;
  if (points.some((p) => p.task === undefined)) return mean(points.map((p) => p.band));
  return exactFromTaskAverages(
    mean(points.filter((p) => p.task === 1).map((p) => p.band)),
    mean(points.filter((p) => p.task === 2).map((p) => p.band)),
  );
}

/** Everything the rules need to know about one student. */
export interface StudentFacts {
  id: string;
  name: string;
  /** When they joined the center; null for older records without a date. */
  joinedAt: Date | null;
  /** Last time they used the site or got a report; null if never. */
  lastActive: Date | null;
  /** Their reports' overall bands, oldest first. */
  points: BandPoint[];
  /** Reports used in the current month of their plan. */
  monthlyCount: number;
}

// ── 1. Who needs attention ───────────────────────────────────────────────

export type AttentionKind = 'inactive' | 'never' | 'dropped' | 'quota';

export interface AttentionFlag {
  kind: AttentionKind;
  /** One sentence for the owner, e.g. "No activity for 12 days". */
  detail: string;
}

export interface AttentionItem {
  id: string;
  name: string;
  /** Most urgent first. */
  flags: AttentionFlag[];
}

/** Lower is more urgent. */
const ORDER: Record<AttentionKind, number> = { inactive: 0, never: 1, dropped: 2, quota: 3 };

export const ATTENTION_LABEL: Record<AttentionKind, string> = {
  inactive: 'Inactive',
  never: 'Not started',
  dropped: 'Band dropped',
  quota: 'Used all reports',
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const wholeDays = (from: Date, to: Date) => Math.floor((to.getTime() - from.getTime()) / DAY);
const bandText = (b: number) => (Math.round(b * 10) / 10).toFixed(1);

/** The reasons to look at this student today, most urgent first; empty when they are fine. */
export function attentionFor(s: StudentFacts, allowance: number, now: Date): AttentionFlag[] {
  const flags: AttentionFlag[] = [];

  if (s.lastActive === null) {
    // Never used the site. A new student gets a few days before this counts.
    const age = s.joinedAt ? wholeDays(s.joinedAt, now) : null;
    if (age === null || age >= NEVER_GRACE_DAYS) {
      flags.push({
        kind: 'never',
        detail: age === null ? 'Has not opened WriteReady yet' : `Joined ${age} ${plural(age, 'day', 'days')} ago and has not started`,
      });
    }
  } else {
    const idle = wholeDays(s.lastActive, now);
    if (idle >= INACTIVE_DAYS) flags.push({ kind: 'inactive', detail: `No activity for ${idle} days` });
  }

  const n = s.points.length;
  if (n >= 2) {
    const last = s.points[n - 1].band;
    const before = s.points[n - 2].band;
    if (before - last >= DROP_BANDS - 1e-9) {
      flags.push({ kind: 'dropped', detail: `Latest band ${bandText(last)}, down from ${bandText(before)}` });
    }
  }

  if (allowance > 0 && s.monthlyCount >= allowance) {
    flags.push({ kind: 'quota', detail: `Used all ${allowance} AI reports this month` });
  }

  return flags.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}

/** Every student with at least one flag, the most urgent first, then by name. */
/** `allowance` is one number for everyone, or looks it up per student (each can be on a different plan). */
export function attentionList(students: StudentFacts[], allowance: number | ((s: StudentFacts) => number), now: Date): AttentionItem[] {
  return students
    .map((s) => ({ id: s.id, name: s.name, flags: attentionFor(s, typeof allowance === 'function' ? allowance(s) : allowance, now) }))
    .filter((i) => i.flags.length > 0)
    .sort((a, b) => ORDER[a.flags[0].kind] - ORDER[b.flags[0].kind] || a.name.localeCompare(b.name));
}

// ── 2. Progress ──────────────────────────────────────────────────────────

export interface Progress {
  first: number;
  latest: number;
  /** latest - first, in tenths of a band. */
  change: number;
  reports: number;
}

/** A student's first and latest band; null with fewer than two reports (nothing to compare). */
export function progressOf(points: BandPoint[]): Progress | null {
  if (points.length < 2) return null;
  const first = points[0].band;
  const latest = points[points.length - 1].band;
  return { first, latest, change: Math.round((latest - first) * 10) / 10, reports: points.length };
}

/** "+0.5", "-1.0", "0.0": how a change is written. */
export function signed(change: number): string {
  const v = Math.round(change * 10) / 10;
  if (v === 0) return '0.0';
  return `${v > 0 ? '+' : '-'}${Math.abs(v).toFixed(1)}`;
}

export interface MonthPoint {
  /** 'YYYY-MM'. */
  key: string;
  /** 'Oct'. */
  label: string;
  /** Average of the bands reported that month, one decimal; null when there were none. */
  average: number | null;
  reports: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** The center's average band for each of the last `months` calendar months, oldest first. */
export function classTrend(students: StudentFacts[], now: Date, months = TREND_MONTHS): MonthPoint[] {
  const slots: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    slots.push({ key: monthKey(d), label: MONTHS[d.getMonth()], average: null, reports: 0 });
  }
  const sums = new Map<string, { total: number; n: number }>();
  for (const s of students) {
    for (const p of s.points) {
      const k = monthKey(p.at);
      const cur = sums.get(k) ?? { total: 0, n: 0 };
      cur.total += p.band;
      cur.n += 1;
      sums.set(k, cur);
    }
  }
  for (const slot of slots) {
    const cur = sums.get(slot.key);
    if (cur && cur.n > 0) {
      slot.average = toHalfBand(cur.total / cur.n);
      slot.reports = cur.n;
    }
  }
  return slots;
}

export interface ClassSummary {
  students: number;
  /** Students with at least one report. */
  withReports: number;
  /** Students with two or more reports, so progress can be measured. */
  measurable: number;
  improved: number;
  steady: number;
  declined: number;
  /** Average of the students' overall bands (Task 2 counted twice), or null with none. */
  averageBand: number | null;
  /** Average of (latest - first) over measurable students, or null with none. */
  averageChange: number | null;
}

export function classSummary(students: StudentFacts[]): ClassSummary {
  let withReports = 0;
  let measurable = 0;
  let improved = 0;
  let steady = 0;
  let declined = 0;
  let totalChange = 0;
  let bandTotal = 0;
  let bandCount = 0;
  for (const s of students) {
    if (s.points.length > 0) withReports++;
    const overall = exactOverallOf(s.points);
    if (overall !== null) { bandTotal += overall; bandCount++; }
    const prog = progressOf(s.points);
    if (!prog) continue;
    measurable++;
    totalChange += prog.change;
    if (prog.change > 0) improved++;
    else if (prog.change < 0) declined++;
    else steady++;
  }
  return {
    students: students.length,
    withReports,
    measurable,
    improved,
    steady,
    declined,
    averageBand: bandCount > 0 ? toHalfBand(bandTotal / bandCount) : null,
    averageChange: measurable > 0 ? toHalfBand(totalChange / measurable) : null,
  };
}

// ── 6. Places and contract ───────────────────────────────────────────────

export type AlertTone = 'error' | 'warning';

export interface PortalAlert {
  id: 'contract' | 'seats';
  tone: AlertTone;
  title: string;
  text: string;
}

/** Days of the contract left before the owner is warned. */
export const CONTRACT_WARN_DAYS = 30;
/** Days left at which the warning turns urgent. */
export const CONTRACT_URGENT_DAYS = 7;

/**
 * The contract warning, or null when there is nothing to say.
 * `daysLeft` is whole days to the contract's last day (negative once over),
 * or null when WriteReady has set no end date.
 */
export function contractAlert(daysLeft: number | null, endDate: string): PortalAlert | null {
  if (daysLeft === null) return null;
  if (daysLeft < 0) {
    return {
      id: 'contract',
      tone: 'error',
      title: 'Your contract has ended',
      text: `It ended on ${endDate}. Your students are on the free plan and new invite links are switched off until WriteReady renews it.`,
    };
  }
  if (daysLeft > CONTRACT_WARN_DAYS) return null;
  const when = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
  return {
    id: 'contract',
    tone: daysLeft <= CONTRACT_URGENT_DAYS ? 'error' : 'warning',
    title: `Your contract ends ${when}`,
    text: `After ${endDate} your students lose the plan you gave them. Contact WriteReady to renew it in time.`,
  };
}

/** Places left at which the owner is told it is running low. */
export const SEATS_LOW_AT = 3;

/**
 * The places warning, or null. `idle` is how many students have not started
 * (or have gone quiet): they are the first places to free up.
 */
export function seatAlert(used: number, limit: number, idle: number): PortalAlert | null {
  if (limit <= 0) return null;
  const left = Math.max(0, limit - used);
  const hint = idle > 0
    ? ` ${idle} ${plural(idle, 'student has', 'students have')} not been active and could be removed to free places.`
    : ' Remove a student, or contact WriteReady for more places.';
  if (left === 0) {
    return { id: 'seats', tone: 'warning', title: 'All your places are used', text: `New students cannot join until a place is free.${hint}` };
  }
  if (left <= SEATS_LOW_AT || used / limit >= 0.9) {
    return { id: 'seats', tone: 'warning', title: `Only ${left} ${plural(left, 'place', 'places')} left`, text: `${used} of ${limit} places are used.${hint}` };
  }
  return null;
}
