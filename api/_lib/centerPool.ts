import type { DocumentReference, Firestore, Transaction } from 'firebase-admin/firestore';
import { PLAN_LIMITS } from './shared.js';
import { type CenterData, centerSeatPlans } from './centerPlan.js';

/**
 * A learning center's monthly pool of reports: the most its students can
 * write between them in one plan month.
 *
 * Each student already has their own monthly allowance (api/pre-check.ts), so
 * the pool only bites where the per-student check cannot: a center that
 * removes a student and invites a new one gets a fresh allowance for the same
 * seat, and the reports the old student wrote were forgotten. That made the
 * AI bill of a seat unbounded while its price was fixed. The pool counts every
 * paid report a center's students write in the cycle, whoever wrote it, and
 * stops at what the seats were priced for.
 *
 *   learningCenters/{id}.pool = { cycleKey, used }
 *
 * `cycleKey` is the students' plan month (planCycle in ./planCycle.ts), so the
 * pool starts again on the day their allowances do. No database in this file:
 * scripts/test-center-pool.ts runs it offline.
 */

/**
 * Room above the sum of the seats' allowances, so a few students added by the
 * admin beyond the places, or a student moved to a higher tier mid-month, are
 * never refused over rounding. It is the most seat recycling can still cost.
 */
export const POOL_HEADROOM = 1.1;

/** The reports a center's seats are priced for in one month, with the headroom. */
export function poolCap(center: CenterData): number {
  const seats = centerSeatPlans(center);
  const base = seats.basic * (PLAN_LIMITS.basic ?? 0) + seats.standard * (PLAN_LIMITS.standard ?? 0) + seats.premium * (PLAN_LIMITS.premium ?? 0);
  return Math.ceil(base * POOL_HEADROOM);
}

/** Reports written this cycle, or 0 when the stored count is from an earlier one. */
export function poolUsed(center: CenterData, cycleKey: string): number {
  const p = center.pool as { cycleKey?: unknown; used?: unknown } | undefined;
  return p && p.cycleKey === cycleKey && typeof p.used === 'number' && p.used > 0 ? Math.floor(p.used) : 0;
}

/** The pool field to write after `delta` reports (negative gives reports back). */
export function poolFields(center: CenterData, cycleKey: string, delta: number): { pool: { cycleKey: string; used: number } } {
  return { pool: { cycleKey, used: Math.max(0, poolUsed(center, cycleKey) + delta) } };
}

/** A report given back to a center's pool: which center, and the plan month it was taken in. */
export interface PoolRefund {
  centerId: string;
  cycle: string;
}

/**
 * The writes that give refunded reports back to their centers' pools, for a
 * transaction that is about to refund a student's charges. Call it after the
 * profile is read and before the first write (Firestore wants every read
 * first), then `tx.set(w.ref, w.fields, { merge: true })` each result.
 *
 * A pool that has already moved to another plan month is left alone: the
 * refunded report belonged to a month that is over.
 */
export async function poolRefundWrites(
  tx: Transaction, db: Firestore, refunds: PoolRefund[],
): Promise<{ ref: DocumentReference; fields: { pool: { cycleKey: string; used: number } } }[]> {
  const groups = new Map<string, { centerId: string; cycle: string; count: number }>();
  for (const r of refunds) {
    const key = `${r.centerId}|${r.cycle}`;
    const g = groups.get(key);
    if (g) g.count++;
    else groups.set(key, { ...r, count: 1 });
  }
  const out: { ref: DocumentReference; fields: { pool: { cycleKey: string; used: number } } }[] = [];
  for (const g of groups.values()) {
    const ref = db.collection('learningCenters').doc(g.centerId);
    const snap = await tx.get(ref);
    if (!snap.exists) continue;
    const c = snap.data()!;
    const stored = c.pool as { cycleKey?: unknown } | undefined;
    if (stored?.cycleKey !== g.cycle) continue;
    out.push({ ref, fields: poolFields(c, g.cycle, -g.count) });
  }
  return out;
}
