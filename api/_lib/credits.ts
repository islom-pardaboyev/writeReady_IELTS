import { createHmac } from 'crypto';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { currentDayKey, resolvePaidStatus } from './shared.js';
import { nextRenewal, planCycle, usedThisCycle } from './planCycle.js';
import { nextRefundUsage, reportsPaused } from './essayGuard.js';
import { chargeIdOf, clearCharge, newCharge, pendingChargeOf, poolRefundOf, refundFields, runningChargeFor, sweepStaleCharges, type CreditSource } from './charges.js';
import { poolCap, poolFields, poolRefundWrites, poolUsed } from './centerPool.js';
import { FREE_REPORTS_PER_DAY, nextFreeReportAt } from './freeReport.js';
import { underGlobalCap } from './globalCap.js';

/**
 * Taking, keeping and giving back the credit behind one AI report. The site
 * (api/pre-check.ts and api/feedback.ts) and the Telegram bot spend through
 * here, so a report costs a student the same wherever they ask for it.
 *
 * What a credit came from is its CreditSource (./charges.ts):
 *
 *   'paid'   the monthly plan quota        refunds to usage
 *   'bonus'  admin-granted or bought       refunds to bonusAnalyses
 *   'free'   the free report every 30 days refunds to freeUsage
 *
 * All three buy the same full report.
 */

/** IN_PROGRESS: a report for this same essay was started a moment ago and has not finished (runningChargeFor in ./charges.ts). */
type CreditErrorCode = 'USER_NOT_FOUND' | 'LIMIT_REACHED' | 'CENTER_LIMIT' | 'FREE_LIMIT_REACHED' | 'FREE_BUSY' | 'PAUSED' | 'IN_PROGRESS';
export class CreditError extends Error {
  /** For LIMIT_REACHED and FREE_LIMIT_REACHED: when the allowance refills, or null when it will not. */
  renewsAt: Date | null = null;
  constructor(public code: CreditErrorCode) { super(code); }
}

function signToken(uid: string, source: CreditSource, ts: number): string {
  // No default: a secret written in the source code would let anyone sign
  // their own tokens. api/feedback.ts refuses to run without it too.
  const secret = process.env.NONCE_SECRET;
  if (!secret) throw new Error('NONCE_SECRET is not set');
  const b64uid = Buffer.from(uid).toString('base64url');
  const payload = `${b64uid}.${source}.${ts}`;
  const sig = createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export interface Credit {
  source: CreditSource;
  /** Signed proof for api/feedback.ts that this report was paid for. */
  token: string;
  /** The pending charge's key, for keepCharge and refundCredit. */
  chargeId: string;
}

async function takeCredit(uid: string, essayKey?: string): Promise<Credit> {
  const db = getFirestore();
  const userRef = db.collection('users').doc(uid);
  // Asking for a report is the clearest sign a student is here, and this
  // write happens anyway, so "last active" comes along for free.
  const seen = { lastActiveAt: FieldValue.serverTimestamp() };
  // The token's timestamp and the pending charge's, so they name one moment.
  const at = Date.now();

  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists) return new CreditError('USER_NOT_FOUND');

    // A learning-center student's reports also count in the center's monthly
    // pool (./centerPool.ts), so the center's document is read here, with
    // the profile: Firestore wants every read before the first write.
    const centerId = typeof snap.data()!.centerId === 'string' ? (snap.data()!.centerId as string) : '';
    const centerRef = centerId ? db.collection('learningCenters').doc(centerId) : null;
    const centerSnap = centerRef ? await tx.get(centerRef) : null;
    // A student who holds a lifetime plan of their own is not on the center's bill.
    const ownLifetime = snap.data()!.plan === 'forever' || snap.data()!.subscription === 'forever';
    const center = centerSnap?.exists && !ownLifetime ? centerSnap.data()! : null;

    // Charges for reports that could never finish come back first, so the
    // numbers below are the ones the student really has (./charges.ts).
    const sweep = sweepStaleCharges(snap.data()!, at);
    const data = sweep.data;

    // Reports the sweep gave back to the student go back to the pool too.
    const cycleKey = planCycle(data.expiresAt).key;
    const giveBack = center ? sweep.poolRefunds.filter((r) => r.centerId === centerId && r.cycle === cycleKey).length : 0;
    const writePool = (taken: number) => {
      if (center && centerRef && (taken || giveBack)) tx.set(centerRef, poolFields(center, cycleKey, taken - giveBack), { merge: true });
    };

    // Takes the credit and writes down the pending charge that keepCharge or
    // refundCredit settles. Everything goes in one write, refunds from the
    // sweep included.
    const take = (src: CreditSource, rest: Record<string, unknown>): Credit => {
      // A bonus report's practice exercises can be checked for a while after
      // (api/check-practice.ts). A free report's cannot.
      const fields = src === 'bonus' ? { ...rest, bonusReportAt: at } : rest;
      const token = signToken(uid, src, at);
      const chargeId = chargeIdOf(token.slice(token.lastIndexOf('.') + 1));
      const swept = (sweep.fields.pendingCharges ?? {}) as Record<string, unknown>;
      // Only a plan report counts in the pool; a bonus or free one does not.
      const pooled = src === 'paid' && center !== null;
      tx.set(userRef, {
        ...sweep.fields,
        ...fields,
        ...seen,
        pendingCharges: { ...swept, [chargeId]: newCharge(src, data, at, pooled ? centerId : undefined, essayKey) },
      }, { merge: true });
      writePool(pooled ? 1 : 0);
      return { source: src, token, chargeId };
    };
    // A refusal still saves what the sweep gave back.
    const refuse = (error: CreditError) => {
      if (Object.keys(sweep.fields).length) tx.set(userRef, sweep.fields, { merge: true });
      writePool(0);
      return error;
    };

    // This same essay is already being written: no second credit, whether the
    // student has plenty left or (a free student) none. The read and the write
    // are one transaction on this profile, so two requests arriving together
    // cannot both get past here.
    if (essayKey && runningChargeFor(data, essayKey, at)) return refuse(new CreditError('IN_PROGRESS'));

    // Too many reports the AI started and could not finish today. They were
    // all refunded; new ones wait for tomorrow (./essayGuard.ts).
    if (reportsPaused(data.aiRefunds, currentDayKey())) return refuse(new CreditError('PAUSED'));

    // One shared definition of "has paid" across every route — see
    // resolvePaidStatus in ./shared.ts. It applies the expiresAt rule (a
    // lapsed paid plan reverts to free, because nothing else ever downgrades
    // the stored `plan` field; lifetime plans never expire), matching what
    // src/hooks/useUsage.ts shows the user. A centre student holds the plan
    // their centre bought and the centre's contract end date.
    const { isPaidPlan, monthlyLimit } = resolvePaidStatus(data);
    const bonus = typeof data.bonusAnalyses === 'number' ? data.bonusAnalyses : 0;

    if (!isPaidPlan) {
      // Admin-granted bonus reports are used before the free one.
      if (bonus > 0) return take('bonus', { bonusAnalyses: bonus - 1 });

      const next = nextFreeReportAt(data.freeUsage, at);
      if (next) {
        const used = new CreditError('FREE_LIMIT_REACHED');
        used.renewsAt = new Date(next);
        return refuse(used);
      }
      return take('free', { freeUsage: { at } });
    }

    // monthlyLimit covers every paid plan: a learning-center student's profile
    // carries the plan their center bought, and a Customizable plan carries its
    // own number, so one value serves students and individual customers alike.
    // The month is the plan's own, counted from its end date, so a plan given
    // on the 20th refills on the 20th, not on the 1st (./planCycle.ts).
    const used = usedThisCycle(data.usage, data.expiresAt);
    // The center's pool is the sum of what its places were priced for. A
    // student who still has their own allowance is stopped here only when the
    // center's students, past and present, have already written all of it.
    const poolFull = center !== null && poolUsed(center, cycleKey) - giveBack >= poolCap(center);
    if (used < monthlyLimit && !poolFull) {
      return take('paid', { usage: { monthKey: cycleKey, count: used + 1 } });
    }

    // The month's allowance is spent. Fall back to bonus reports before
    // refusing: the monthly allowance resets and is lost if unused, a bonus
    // never expires, so spending the plan first is what the student wants.
    if (bonus > 0) return take('bonus', { bonusAnalyses: bonus - 1 });

    const limitReached = new CreditError(poolFull && used < monthlyLimit ? 'CENTER_LIMIT' : 'LIMIT_REACHED');
    limitReached.renewsAt = nextRenewal(data.expiresAt);
    return refuse(limitReached);
  });

  if (result instanceof CreditError) throw result;
  return result;
}

/** One of today's free reports across the whole site. False when they are all taken, or the count cannot be read. */
export async function freeReportRoom(): Promise<boolean> {
  try {
    return await underGlobalCap('free_report', currentDayKey(), FREE_REPORTS_PER_DAY);
  } catch (e) {
    console.error('credits: could not count the free reports; refusing:', e);
    return false;
  }
}

/**
 * Takes the credit for one report, or throws a CreditError saying why there is none.
 * `essayKey` (the essay's contentKey) lets a second request for an essay whose
 * report is still being written be refused as IN_PROGRESS instead of charged.
 */
export async function consumeCredit(uid: string, essayKey?: string): Promise<Credit> {
  const credit = await takeCredit(uid, essayKey);
  if (credit.source === 'free' && !(await freeReportRoom())) {
    await refundCredit(uid, credit.source, credit.chargeId);
    throw new CreditError('FREE_BUSY');
  }
  return credit;
}

// Gives back the credit consumeCredit took, so a failed or cut-off report
// never costs the student a report from their monthly, free or bonus
// allowance.
//
// `chargeId` names the pending charge written down with it (./charges.ts).
// Refunding clears it, so the same credit can never come back twice: not from
// a second refund, and not from the sweep that gives back charges nobody
// settled. A token signed before pending charges existed has none; it is
// refunded all the same, because spendToken already lets each token through
// once. `mustBePending` turns that off, for a token that never got that far.
//
// `aiRan` is true once the AI was asked to write: its text has already gone to
// the browser, so a script could ask, be refunded and ask again. The refund
// is still given; it is counted, and new reports pause for the day once there
// are too many (./essayGuard.ts). A refund for a problem found before the AI
// was asked costs nothing and is not counted.
//
// Never throws. If it fails, the charge stays pending and the sweep gives it
// back later.
export async function refundCredit(
  uid: string, source: CreditSource, chargeId: string,
  { aiRan = false, mustBePending = false } = {},
): Promise<void> {
  try {
    const db = getFirestore();
    const userRef = db.collection('users').doc(uid);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists) return;
      const data = snap.data()!;
      const charge = pendingChargeOf(data, chargeId);
      if (!charge && mustBePending) return;
      // A report a learning center's pool counted goes back there too, so a
      // failed report never uses up the center's month (./centerPool.ts).
      const fromPool = poolRefundOf(charge);
      const poolWrites = fromPool ? await poolRefundWrites(tx, db, [fromPool]) : [];
      // The token says exactly which allowance was charged, so put it back there.
      const fields = {
        ...refundFields(data, source, charge),
        ...(charge ? { pendingCharges: clearCharge(chargeId) } : {}),
        ...(aiRan ? { aiRefunds: nextRefundUsage(data.aiRefunds, currentDayKey()) } : {}),
      };
      if (Object.keys(fields).length) tx.set(userRef, fields, { merge: true });
      for (const w of poolWrites) tx.set(w.ref, w.fields, { merge: true });
    });
  } catch (e) {
    console.error(`credits: could not refund ${uid} now; the sweep will:`, e);
  }
}

// The report was delivered and saved, so the credit is spent for good.
export async function keepCharge(uid: string, chargeId: string): Promise<void> {
  try {
    await getFirestore().collection('users').doc(uid).update({ [`pendingCharges.${chargeId}`]: FieldValue.delete() });
  } catch (e) {
    // The sweep will refund it: the student gets this report free, which is
    // the right way round for a mistake to fall.
    console.error(`credits: could not settle ${uid}'s charge:`, e);
  }
}
