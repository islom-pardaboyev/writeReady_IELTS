/**
 * What a learning center sells its students, read from its document
 * (learningCenters/{id}).
 *
 * Shared by api/center-student.ts (the admin adding a student by hand) and
 * api/_lib/routes/centerInvite.ts (a student joining through a link), so the
 * two always read a center's plan, contract end and places the same way.
 * No imports: the invite tests (scripts/test-center-invite.ts) run on it
 * offline.
 */

export type CenterData = Record<string, unknown>;

// What a center can sell its students. Same as centerPlanOf in
// src/lib/centerPricing.ts: anything else, including the old "pro", is the
// premium allowance every center had before plans existed.
export const CENTER_PLANS = ['basic', 'standard', 'premium'];
export const DEFAULT_CENTER_PLAN = 'premium';
// Same default as the center portal and the admin panel.
export const DEFAULT_STUDENT_LIMIT = 30;

export function centerPlan(c: CenterData): string {
  return typeof c.plan === 'string' && CENTER_PLANS.includes(c.plan) ? c.plan : DEFAULT_CENTER_PLAN;
}

/** The contract's last day ('YYYY-MM-DD'), or '' when there is none. */
export function centerEndsAt(c: CenterData): string {
  return typeof c.expiresAt === 'string' ? c.expiresAt : '';
}

/** When the center's students lose access: the end of the contract's last day, as api/_lib/shared.ts reads it. */
export function studentExpiry(c: CenterData): string {
  const ends = centerEndsAt(c);
  return ends ? `${ends}T23:59:59` : '';
}

export function contractEnded(c: CenterData, now: Date = new Date()): boolean {
  const expiry = studentExpiry(c);
  if (!expiry) return false;
  const end = new Date(expiry);
  return !Number.isNaN(end.getTime()) && end < now;
}

/**
 * The places the center bought. Same reading as the portal (`studentLimit ?? 30`),
 * except that seats bought per tier (`seatPlans`) are the truth when there are any.
 */
export function studentLimit(c: CenterData): number {
  const mix = readSeatPlans(c.seatPlans);
  if (mix) return seatTotal(mix);
  const n = Number(c.studentLimit ?? DEFAULT_STUDENT_LIMIT);
  return Number.isFinite(n) ? n : DEFAULT_STUDENT_LIMIT;
}

// ── seats bought per tier ────────────────────────────────────────────────
//
// A center buys blocks of places, each block on one tier (`seatPlans`:
// { basic: 20, standard: 8, premium: 2 }), and gives each student a tier out of
// those blocks. A center from before tiers has no `seatPlans`: all its places
// are on its one plan, so nothing has to be migrated.

export type SeatPlans = Record<'basic' | 'standard' | 'premium', number>;

export const emptySeatPlans = (): SeatPlans => ({ basic: 0, standard: 0, premium: 0 });

/** `seatPlans` as stored, or null when it is missing, junk, or holds no seat. */
export function readSeatPlans(raw: unknown): SeatPlans | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const out = emptySeatPlans();
  for (const tier of CENTER_PLANS as (keyof SeatPlans)[]) {
    const n = Number(src[tier] ?? 0);
    out[tier] = Number.isFinite(n) && n > 0 ? Math.min(10_000, Math.floor(n)) : 0;
  }
  return seatTotal(out) > 0 ? out : null;
}

export const seatTotal = (s: SeatPlans): number => s.basic + s.standard + s.premium;

/** The places a center holds on each tier. */
export function centerSeatPlans(c: CenterData): SeatPlans {
  const mix = readSeatPlans(c.seatPlans);
  if (mix) return mix;
  const out = emptySeatPlans();
  const n = Number(c.studentLimit ?? DEFAULT_STUDENT_LIMIT);
  out[centerPlan(c) as keyof SeatPlans] = Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_STUDENT_LIMIT;
  return out;
}

/** The tier a student record sits on: its own `plan`, or the center's plan for records from before tiers. */
export function studentTier(record: CenterData | null | undefined, c: CenterData): keyof SeatPlans {
  const p = record?.plan;
  return typeof p === 'string' && CENTER_PLANS.includes(p) ? (p as keyof SeatPlans) : (centerPlan(c) as keyof SeatPlans);
}

/** How many of the center's students sit on each tier, from their records. */
export function tierUsage(records: CenterData[], c: CenterData): SeatPlans {
  const out = emptySeatPlans();
  for (const r of records) out[studentTier(r, c)]++;
  return out;
}

export function freeSeats(c: CenterData, used: SeatPlans): SeatPlans {
  const bought = centerSeatPlans(c);
  return {
    basic: Math.max(0, bought.basic - used.basic),
    standard: Math.max(0, bought.standard - used.standard),
    premium: Math.max(0, bought.premium - used.premium),
  };
}

/**
 * The tier a new student goes to: the center's chosen `joinTier` while it has
 * a free place, else the tier with the most free places (the cheaper tier wins
 * a tie). Null when every place is taken.
 */
export function pickJoinTier(c: CenterData, used: SeatPlans): keyof SeatPlans | null {
  const free = freeSeats(c, used);
  const wanted = c.joinTier;
  if (typeof wanted === 'string' && CENTER_PLANS.includes(wanted) && free[wanted as keyof SeatPlans] > 0) {
    return wanted as keyof SeatPlans;
  }
  let best: keyof SeatPlans | null = null;
  for (const tier of ['basic', 'standard', 'premium'] as const) {
    if (free[tier] > 0 && (best === null || free[tier] > free[best])) best = tier;
  }
  return best;
}

export type MoveVerdict = { ok: true } | { ok: false; reason: 'none' | 'full'; bought: number };

/**
 * May a student take a place on `tier`? `others` are the center's other
 * students' records (not this one). A student already on the tier keeps their
 * place even when the center is over-allocated, so saving it again never fails.
 */
export function moveVerdict(c: CenterData, others: CenterData[], tier: keyof SeatPlans, alreadyOnIt: boolean): MoveVerdict {
  if (alreadyOnIt) return { ok: true };
  const bought = centerSeatPlans(c)[tier];
  if (bought === 0) return { ok: false, reason: 'none', bought };
  if (tierUsage(others, c)[tier] >= bought) return { ok: false, reason: 'full', bought };
  return { ok: true };
}
