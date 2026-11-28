import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { db } from './db.js';
import {
  MAX_TRIES_PER_DAY, PROMO_CODES, REDEMPTIONS, normalizeCode, paidBefore, promoProblem, readCode, PromoError, type PromoDiscount, type PromoProblem,
} from './promoRules.js';

export * from './promoRules.js';


/**
 * Promo codes. The admin makes them in the admin panel
 * (src/pages/writing/admin/PromoSection.tsx, straight into Firestore under the
 * admin rule); students enter them on the Pricing page, and only this file,
 * through api/_lib/routes/promo.ts, lets a code change an account.
 *
 * A code gives one of two things:
 *   reports  N full reports at once, added to the student's bonusAnalyses
 *   percent  N% off their next payment. Payments are card transfers checked by
 *            hand, so this only marks the account (promoDiscount): the Pricing
 *            page shows the lower price, the admin sees the discount on the
 *            user card and clears it once the payment it was for is in.
 *
 * Each student can use a code once (promo_codes/{CODE}/redemptions/{uid}). A
 * code can be capped in uses, end on a date, or be for one account only, so
 * the admin can send one person a code of their own.
 */

/** Admin-log kinds that are a plan bought (with income: true). */
const PLAN_PAYMENTS = ['plan_change', 'plan_renew', 'custom_count'];

/** The profile, then any pack order, then any plan payment in the admin log. */
async function hasPaid(
  tx: FirebaseFirestore.Transaction, store: Firestore, uid: string, account: Record<string, unknown>,
): Promise<boolean> {
  if (paidBefore(account)) return true;
  const [packs, payments] = await Promise.all([
    tx.get(store.collection('pack_orders').where('uid', '==', uid).limit(1)),
    tx.get(store.collection('admin_log').where('uid', '==', uid).where('income', '==', true).limit(50)),
  ]);
  return !packs.empty || payments.docs.some((d) => PLAN_PAYMENTS.includes(d.get('kind')));
}

/** Tashkent's calendar day, for the daily try limit. */
export function tryDay(now: number): string {
  return new Date(now + 5 * 3_600_000).toISOString().slice(0, 10);
}

function triesToday(account: Record<string, unknown>, day: string): number {
  const t = account.promoTries as { day?: unknown; count?: unknown } | undefined;
  return t && t.day === day && typeof t.count === 'number' ? t.count : 0;
}

export type Redeemed =
  | { kind: 'reports'; value: number; bonusReports: number }
  | { kind: 'percent'; value: number };

/**
 * Uses the code for this student, in one transaction: checks it, gives what
 * it gives, counts the use and records who used it. A wrong code counts
 * towards the daily try limit; a right one never does.
 */
export async function redeemPromo(
  uid: string,
  email: string,
  rawCode: unknown,
  { now = Date.now(), store = db() }: { now?: number; store?: Firestore } = {},
): Promise<Redeemed> {
  const accountRef = store.collection('users').doc(uid);
  const day = tryDay(now);
  const code = normalizeCode(rawCode);

  const outcome = await store.runTransaction(async (tx): Promise<{ problem: PromoProblem } | { done: Redeemed }> => {
    const accountSnap = await tx.get(accountRef);
    if (!accountSnap.exists) return { problem: 'no-account' as const };
    const account = accountSnap.data() ?? {};
    const tries = triesToday(account, day);
    if (tries >= MAX_TRIES_PER_DAY) return { problem: 'too-many-tries' as const };
    const countTry = () => tx.set(accountRef, { promoTries: { day, count: tries + 1 } }, { merge: true });
    if (!code) {
      countTry();
      return { problem: 'bad-code' as const };
    }

    const codeRef = store.collection(PROMO_CODES).doc(code);
    const redemptionRef = codeRef.collection(REDEMPTIONS).doc(uid);
    const [codeSnap, redemptionSnap] = await Promise.all([tx.get(codeRef), tx.get(redemptionRef)]);
    const promo = codeSnap.exists ? readCode(codeSnap.data()) : null;
    const paid = promo && promo.audience !== 'anyone' ? await hasPaid(tx, store, uid, account) : false;
    const problem = promoProblem(promo, { uid, now, redeemed: redemptionSnap.exists, account, paidBefore: paid });
    if (problem || !promo) {
      if (problem === 'not-found' || problem === 'bad-code') countTry();
      return { problem: problem ?? ('not-found' as const) };
    }

    const bonusBefore = typeof account.bonusAnalyses === 'number' ? account.bonusAnalyses : 0;
    if (promo.kind === 'reports') {
      tx.set(accountRef, { bonusAnalyses: FieldValue.increment(promo.value) }, { merge: true });
    } else {
      const discount: PromoDiscount = { code, percent: promo.value, at: now };
      tx.set(accountRef, { promoDiscount: discount }, { merge: true });
    }
    tx.update(codeRef, { uses: FieldValue.increment(1), lastUsedAt: now });
    tx.set(redemptionRef, { uid, email, at: now, kind: promo.kind, value: promo.value });
    const summary = promo.kind === 'reports'
      ? `Used promo code ${code}: +${promo.value} reports, bonus reports ${bonusBefore} → ${bonusBefore + promo.value}`
      : `Used promo code ${code}: ${promo.value}% off the next payment`;
    // In the student's bell (src/components/ui/NotificationBell.tsx).
    tx.set(store.collection('notifications').doc(uid).collection('items').doc(), {
      type: 'promo',
      fromUserName: 'WriteReady',
      preview: promo.kind === 'reports'
        ? `Code ${code}: ${promo.value} full ${promo.value === 1 ? 'report' : 'reports'} added to your account.`
        : `Code ${code}: ${promo.value}% off your next plan or report pack.`,
      read: false,
      // A Timestamp like every other notification, so the bell sorts it among them.
      createdAt: Timestamp.fromMillis(now),
    });
    tx.set(store.collection('admin_log').doc(), {
      kind: 'promo_redeem', summary, uid, email, actor: 'student', at: FieldValue.serverTimestamp(),
    });
    return {
      done: promo.kind === 'reports'
        ? { kind: 'reports' as const, value: promo.value, bonusReports: bonusBefore + promo.value }
        : { kind: 'percent' as const, value: promo.value },
    };
  });

  // Vercel type-checks api/ without strict mode, where `in` does not narrow.
  const problem = (outcome as { problem?: PromoProblem }).problem;
  if (problem) throw new PromoError(problem);
  return (outcome as { done: Redeemed }).done;
}
