import type { Plan } from '../types';
import { PLAN_INFO, normalizePlan } from './plans';

/**
 * What a learning center pays for its student places.
 *
 * A center buys one plan for all of its students, the same way a shop buys a
 * box of the same thing: the more places it takes, the less each place costs.
 * The ladder below is the price list. Everything else here is arithmetic on
 * top of it, so the admin panel only has to show the result.
 */

/** Centers buy a metered plan; Free and Lifetime are not sold by the seat. */
export type CenterPlanId = Extract<Plan, 'basic' | 'standard' | 'premium'>;

export const CENTER_PLAN_IDS: CenterPlanId[] = ['basic', 'standard', 'premium'];

/** Centers added before plans existed were all given the premium allowance. */
export const DEFAULT_CENTER_PLAN: CenterPlanId = 'premium';

export function centerPlanOf(id?: string | null): CenterPlanId {
  const plan = normalizePlan(id);
  return (CENTER_PLAN_IDS as Plan[]).includes(plan) ? (plan as CenterPlanId) : DEFAULT_CENTER_PLAN;
}

export function centerPlanInfo(id?: string | null) {
  return PLAN_INFO[centerPlanOf(id)];
}

export interface SeatTier {
  /** The tier starts at this many places. */
  minSeats: number;
  /** Taken off every place in the order, as a percent. */
  percent: number;
}

/** The price list. Read it as "from N places, every place costs X% less". */
export const SEAT_TIERS: SeatTier[] = [
  { minSeats: 1, percent: 0 },
  { minSeats: 10, percent: 10 },
  { minSeats: 25, percent: 20 },
  { minSeats: 50, percent: 30 },
  { minSeats: 100, percent: 40 },
];

/** The most an admin may knock off by hand, on top of the ladder. */
export const MAX_EXTRA_DISCOUNT = 50;

/**
 * What the AI costs for one full report, in so'm: about $0.12 at 12,500 so'm
 * a dollar. It is an estimate made on 8 October 2026 from the prompts and the
 * production logs, not a measured bill; update it once real numbers are in.
 */
export const AI_COST_PER_REPORT_UZS = 1_500;

/**
 * The least one place can cost for a month: what the AI costs when the student
 * uses every report the plan gives. Discounts stop here. Before, the ladder and
 * the extra discount together could take a Premium place to 14,700 so'm, about
 * half of what its 20 reports cost to write. Whole thousands, like invoices.
 */
export function floorPerSeatMonthUZS(planId?: string | null): number {
  return Math.ceil((centerPlanInfo(planId).monthlyAnalyses * AI_COST_PER_REPORT_UZS) / 1000) * 1000;
}

export function tierFor(seats: number): SeatTier {
  let match = SEAT_TIERS[0];
  for (const tier of SEAT_TIERS) if (seats >= tier.minSeats) match = tier;
  return match;
}

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)));

/** Invoices are written in whole thousands, so quotes are too. */
const roundUZS = (n: number) => Math.round(n / 1000) * 1000;

const DAY = 86_400_000;
const AVERAGE_MONTH_DAYS = 30.44;

/** Months from today to a contract end date, for the price. Null if it passed. */
export function monthsUntil(endISO?: string | null, fromISO?: string | null): number | null {
  if (!endISO) return null;
  const end = new Date(endISO);
  const from = fromISO ? new Date(fromISO) : new Date();
  if (Number.isNaN(end.getTime()) || Number.isNaN(from.getTime())) return null;
  const days = (end.getTime() - from.getTime()) / DAY;
  if (days <= 0) return null;
  return clamp(days / AVERAGE_MONTH_DAYS, 1, 120);
}

/** The date a contract of this many months ends, as yyyy-mm-dd. */
export function endDateAfterMonths(months: number, fromISO?: string | null): string {
  const from = fromISO ? new Date(fromISO) : new Date();
  const base = Number.isNaN(from.getTime()) ? new Date() : from;
  const end = new Date(base);
  end.setMonth(end.getMonth() + clamp(months, 1, 120));
  return end.toISOString().slice(0, 10);
}

export interface CenterQuoteInput {
  planId?: string | null;
  seats: number;
  months: number;
  /** Hand-typed discount for a negotiated deal, as a percent. */
  extraPercent?: number;
}

export interface CenterQuote {
  planId: CenterPlanId;
  seats: number;
  months: number;
  /** Full price, before any discount. */
  listTotalUZS: number;
  /** What the seat ladder took off, as a percent. */
  tierPercent: number;
  extraPercent: number;
  totalUZS: number;
  /** What one place costs for one month, after everything. */
  perSeatMonthUZS: number;
  savingUZS: number;
  /** The lowest price of one place for one month on this plan (floorPerSeatMonthUZS). */
  floorPerSeatMonthUZS: number;
  /** What was added to bring the discounted total up to that floor; 0 when it was above it. */
  raisedToFloorUZS: number;
  /** The order size whose bulk discount was used: `seats`, or a bigger tier that costs less. */
  pricedAsSeats: number;
  /**
   * Set when the next tier down the ladder costs no more than this order, so
   * the center can have the extra places for the same money.
   */
  freeSeats: { seats: number; extra: number } | null;
}

function ladderTotal(monthlyPriceUZS: number, seats: number, months: number): number {
  return monthlyPriceUZS * seats * months * (1 - tierFor(seats).percent / 100);
}

/**
 * Prices one contract.
 *
 * The ladder has steps, so a big order in a low tier can cost more than a
 * slightly bigger one in the next tier — 24 places at 10% off cost more than
 * 25 at 20% off. A center should never pay more for buying less, so the quote
 * takes the cheapest price its size can reach and says how many places come
 * free with it. No place is priced under the floor (floorPerSeatMonthUZS):
 * the floor applies to the places the center takes, and places are only
 * offered free when they too stay at or above it.
 */
export function quoteCenter({ planId, seats, months, extraPercent = 0 }: CenterQuoteInput): CenterQuote {
  const plan = centerPlanInfo(planId);
  const s = clamp(seats, 1, 10_000);
  const m = clamp(months, 1, 120);
  const extra = clamp(extraPercent, 0, MAX_EXTRA_DISCOUNT);
  const floor = floorPerSeatMonthUZS(planId);
  const discounted = (n: number) => ladderTotal(plan.monthlyPriceUZS, n, m) * (1 - extra / 100);

  const listTotal = plan.monthlyPriceUZS * s * m;
  let pricedAs = s;
  let cheapest = discounted(s);
  for (const tier of SEAT_TIERS) {
    if (tier.minSeats <= s) continue;
    const total = discounted(tier.minSeats);
    if (total < cheapest) {
      cheapest = total;
      pricedAs = tier.minSeats;
    }
  }

  // The floor is a whole number of thousands, so rounding never takes a total under it.
  const best = Math.max(cheapest, floor * s * m);
  const totalUZS = roundUZS(best);

  return {
    planId: centerPlanOf(planId),
    seats: s,
    months: m,
    listTotalUZS: listTotal,
    tierPercent: listTotal > 0 ? Math.round((1 - ladderTotal(plan.monthlyPriceUZS, pricedAs, m) / listTotal) * 100) : 0,
    extraPercent: extra,
    totalUZS,
    perSeatMonthUZS: Math.round(totalUZS / s / m),
    savingUZS: Math.max(0, listTotal - totalUZS),
    floorPerSeatMonthUZS: floor,
    raisedToFloorUZS: Math.max(0, totalUZS - roundUZS(cheapest)),
    pricedAsSeats: pricedAs,
    freeSeats: pricedAs > s && floor * pricedAs * m <= best ? { seats: pricedAs, extra: pricedAs - s } : null,
  };
}

// ── a center that buys places on several tiers ───────────────────────────

/** Places bought on each tier: `{ basic: 20, standard: 8, premium: 2 }`. */
export type SeatPlans = Record<CenterPlanId, number>;

export const emptySeatPlans = (): SeatPlans => ({ basic: 0, standard: 0, premium: 0 });

export const seatTotal = (s: SeatPlans): number => s.basic + s.standard + s.premium;

/**
 * The places a center holds on each tier, read from its document. A center
 * from before tiers has all its places on its one plan, so nothing needs
 * migrating (the same reading as centerSeatPlans in api/_lib/centerPlan.ts).
 */
export function seatPlansOf(c: { seatPlans?: unknown; plan?: string | null; studentLimit?: number | null }): SeatPlans {
  const out = emptySeatPlans();
  const src = c.seatPlans && typeof c.seatPlans === 'object' ? (c.seatPlans as Record<string, unknown>) : null;
  if (src) {
    for (const id of CENTER_PLAN_IDS) {
      const n = Number(src[id] ?? 0);
      out[id] = Number.isFinite(n) && n > 0 ? Math.min(10_000, Math.floor(n)) : 0;
    }
    if (seatTotal(out) > 0) return out;
  }
  const n = Number(c.studentLimit ?? 30);
  out[centerPlanOf(c.plan)] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 30;
  return out;
}

export interface CenterMixInput {
  seatPlans: SeatPlans;
  months: number;
  /** Hand-typed discount for a negotiated deal, as a percent. */
  extraPercent?: number;
}

export interface CenterMixLine {
  planId: CenterPlanId;
  seats: number;
  /** What this block costs for the whole contract, after the discounts and the floor. */
  totalUZS: number;
}

export interface CenterMixQuote {
  seats: number;
  months: number;
  lines: CenterMixLine[];
  listTotalUZS: number;
  tierPercent: number;
  extraPercent: number;
  totalUZS: number;
  /** What one place costs for one month on average. */
  perSeatMonthUZS: number;
  savingUZS: number;
  /** What was added to bring blocks that fell under their AI cost up to it. */
  raisedToFloorUZS: number;
  /** The order size whose bulk discount was used: the seats bought, or a bigger tier that costs less. */
  pricedAsSeats: number;
  /** Set when a bigger tier costs no more, so the center can have the extra places for the same money. */
  freeSeats: { seats: number; extra: number } | null;
  /** Reports the whole order can write in a month: the center's pool before headroom. */
  monthlyReports: number;
}

/**
 * Prices a contract of places on several tiers.
 *
 * The bulk ladder is read on the TOTAL number of places, so 20 Basic and 5
 * Premium together earn the 25-place discount. Each block is still held to its
 * own floor (floorPerSeatMonthUZS): a Premium place never goes under what its
 * 20 reports cost, however many Basic places sit beside it. As in quoteCenter,
 * the center never pays more for fewer places: the quote is the cheapest
 * price any bigger tier would give.
 */
export function quoteCenterMix({ seatPlans, months, extraPercent = 0 }: CenterMixInput): CenterMixQuote {
  const m = clamp(months, 1, 120);
  const extra = clamp(extraPercent, 0, MAX_EXTRA_DISCOUNT);
  const blocks = CENTER_PLAN_IDS.map((id) => ({ id, seats: clamp(seatPlans[id] ?? 0, 0, 10_000) })).filter((b) => b.seats > 0);
  const total = blocks.reduce((n, b) => n + b.seats, 0);

  const cheapestBlock = blocks.length ? blocks.reduce((a, b) => (PLAN_INFO[a.id].monthlyPriceUZS <= PLAN_INFO[b.id].monthlyPriceUZS ? a : b)) : null;

  /**
   * One order size, as quoteCenter reads it: the center takes `orderSeats`
   * places (the extras on its cheapest block) at that size's discount, and each
   * block it really bought is held to its floor. `pre` is the price before the
   * floors, which is what picks the cheapest size.
   */
  const priceAt = (orderSeats: number) => {
    const percent = tierFor(orderSeats).percent;
    const extraSeats = Math.max(0, orderSeats - total);
    let pre = 0;
    let sum = 0;
    let raised = 0;
    const lines = blocks.map((b) => {
      const plan = PLAN_INFO[b.id];
      const paidSeats = b.seats + (cheapestBlock?.id === b.id ? extraSeats : 0);
      const discounted = plan.monthlyPriceUZS * paidSeats * m * (1 - percent / 100) * (1 - extra / 100);
      const floored = floorPerSeatMonthUZS(b.id) * b.seats * m;
      const line = Math.max(discounted, floored);
      pre += discounted;
      sum += line;
      raised += Math.max(0, floored - discounted);
      return { planId: b.id, seats: b.seats, totalUZS: line };
    });
    return { pre, sum, raised, percent, lines };
  };

  const list = blocks.reduce((n, b) => n + PLAN_INFO[b.id].monthlyPriceUZS * b.seats * m, 0);
  let best = priceAt(total);
  let pricedAs = total;
  for (const tier of SEAT_TIERS) {
    if (tier.minSeats <= total) continue;
    const candidate = priceAt(tier.minSeats);
    if (candidate.pre < best.pre) { best = candidate; pricedAs = tier.minSeats; }
  }
  const cheapest = cheapestBlock;
  const extraSeats = pricedAs - total;
  const floorOfExtras = cheapest ? floorPerSeatMonthUZS(cheapest.id) * extraSeats * m : 0;
  const floorsNow = blocks.reduce((n, b) => n + floorPerSeatMonthUZS(b.id) * b.seats * m, 0);

  const totalUZS = roundUZS(best.sum);
  return {
    seats: total,
    months: m,
    lines: best.lines.map((l) => ({ ...l, totalUZS: roundUZS(l.totalUZS) })),
    listTotalUZS: list,
    tierPercent: best.percent,
    extraPercent: extra,
    totalUZS,
    perSeatMonthUZS: total > 0 ? Math.round(totalUZS / total / m) : 0,
    savingUZS: Math.max(0, list - totalUZS),
    raisedToFloorUZS: Math.round(best.raised),
    pricedAsSeats: pricedAs,
    freeSeats: pricedAs > total && cheapest && floorsNow + floorOfExtras <= best.sum ? { seats: pricedAs, extra: extraSeats } : null,
    monthlyReports: blocks.reduce((n, b) => n + PLAN_INFO[b.id].monthlyAnalyses * b.seats, 0),
  };
}

/**
 * Room above the sum of the places' allowances in a center's monthly pool.
 * Keep equal to POOL_HEADROOM in api/_lib/centerPool.ts, which enforces it.
 */
export const POOL_HEADROOM = 1.1;

/** The most reports a center's students can write between them in a month. */
export function poolCapOf(seatPlans: SeatPlans): number {
  const base = CENTER_PLAN_IDS.reduce((n, id) => n + (seatPlans[id] ?? 0) * PLAN_INFO[id].monthlyAnalyses, 0);
  return Math.ceil(base * POOL_HEADROOM);
}
