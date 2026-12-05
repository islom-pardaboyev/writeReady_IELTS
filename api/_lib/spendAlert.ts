import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { sendAdminAlert } from './errorTracking.js';

/**
 * Tells the admin on Telegram when a day's AI cost passes the budget
 * (AI_DAILY_BUDGET_USD in Vercel, US dollars, default 5), and again at twice
 * and four times it. Days are UTC, like the usage counts it reads
 * (./aiUsage.ts), which cover reports, score tests and the assistant; other AI
 * calls are not counted, so keep a spending limit in the Anthropic console as
 * well.
 *
 * It only warns. Nothing is switched off.
 */

const DEFAULT_BUDGET_USD = 5;
const LEVELS = [4, 2, 1];
const CHECK_EVERY_MS = 2 * 60 * 1000;
const SENT = 'ai_spend_alerts';

export function dailyBudgetUsd(raw = process.env.AI_DAILY_BUDGET_USD): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_BUDGET_USD;
}

/** The highest level of the budget the cost has reached, or 0. */
export const levelReached = (cost: number, budget: number): number => LEVELS.find((l) => cost >= budget * l) ?? 0;

let checkedAt = 0;

/**
 * Looks at today's total and warns if a new level was passed. At most once in
 * CHECK_EVERY_MS per server instance (it reads the day's counter documents).
 * `costOf` prices one counter bucket. Never throws.
 */
export async function checkSpend(
  costOf: (bucket: string, counts: Record<string, number>) => number,
  now = Date.now(),
): Promise<void> {
  if (now - checkedAt < CHECK_EVERY_MS) return;
  checkedAt = now;
  try {
    const db = getFirestore();
    const day = new Date(now).toISOString().slice(0, 10);
    const shards = await db.collection('ai_usage').doc(day).collection('shards').get();
    let cost = 0;
    for (const doc of shards.docs) {
      for (const [bucket, counts] of Object.entries(doc.data())) cost += costOf(bucket, counts as Record<string, number>);
    }
    const budget = dailyBudgetUsd();
    const level = levelReached(cost, budget);
    if (!level) return;
    try {
      // create() fails when this level was already announced today.
      await db.collection(SENT).doc(`${day}_${level}`).create({ cost, budget, at: FieldValue.serverTimestamp() });
    } catch (e) {
      if ((e as { code?: number }).code === 6) return;
      throw e;
    }
    await sendAdminAlert(
      `<b>💸 AI SPEND</b>\nToday (UTC ${day}) the AI has cost about <b>$${cost.toFixed(2)}</b>, `
      + `${level === 1 ? 'over' : `${level} times`} your $${budget.toFixed(2)} daily budget.\nSee Admin → AI usage.`,
    );
  } catch (e) {
    console.error('spend alert: could not check today\'s cost:', e);
  }
}
