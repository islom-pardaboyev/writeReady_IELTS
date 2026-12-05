import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import type Anthropic from '@anthropic-ai/sdk';
import { checkSpend } from './spendAlert.js';

// Every Claude call is kept in two places:
//
// 1. Its token counts are added up per UTC day. Each day has AI_USAGE_SHARDS
//    documents in ai_usage/{YYYY-MM-DD}/shards/{n}, and each call adds to one of
//    them picked at random. Firestore accepts only about one write a second to
//    a single document, so one counter for the whole day would queue up as soon
//    as reports came in faster than that. Each feature and task type has its
//    own bucket, e.g. `report_task1`; the assistant has one bucket, `assistant`.
// 2. The call itself goes into ai_calls/{auto id}: its kind, model, tokens and
//    what it cost, so the admin panel can list recent calls one by one (like
//    the cost line the vocab bot shows under each topic). Each one carries
//    `expireAt`, 90 days on, for a Firestore TTL policy on ai_calls to delete it.
//
// The admin panel reads both (src/pages/writing/admin/UsageSection.tsx). Only
// api/ writes these, with the Admin SDK, so no client rule is needed.

const AI_USAGE_SHARDS = 10;
const AI_CALL_KEEP_DAYS = 90;

// 'report_free' is the free report; 'report_paid' a plan or bonus report;
// 'report_bot' one written in the Telegram bot. Days before this split kept both under
// the old `report` feature, which the admin panel still shows as "before split".
// 'assistant' is the "Ask AI" chat (api/chat.ts).
export type AiFeature = 'report_free' | 'report_paid' | 'report_bot' | 'score_test' | 'assistant';

/**
 * US dollars per million tokens: fresh input, cache read, cache write (5 min),
 * output. Keep in step with PRICES in src/pages/writing/admin/aiUsage.ts.
 */
const PRICES: Record<string, { input: number; cacheRead: number; cacheWrite: number; output: number }> = {
  'claude-sonnet-5': { input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
  'claude-sonnet-5-5': { input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 },
  'claude-haiku-5-5': { input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 },
};

interface Counts { input: number; cacheRead: number; cacheWrite: number; output: number }

/** What one call cost, or null for a model missing from PRICES. */
export function callCostUsd(model: string, c: Counts): number | null {
  const p = PRICES[model];
  if (!p) return null;
  return (c.input * p.input + c.cacheRead * p.cacheRead + c.cacheWrite * p.cacheWrite + c.output * p.output) / 1_000_000;
}

function aiUsageBucket(feature: AiFeature, taskType: string | null): string {
  if (feature === 'assistant') return 'assistant';
  return `${feature}_${taskType === 'Task 1' ? 'task1' : 'task2'}`;
}

/** What one day counter bucket cost: the assistant runs on Haiku, everything else on Sonnet. */
export function bucketCostUsd(bucket: string, counts: Partial<Counts>): number {
  const model = bucket.startsWith('assistant') ? 'claude-haiku-5-5' : 'claude-sonnet-5-5';
  return callCostUsd(model, {
    input: counts.input ?? 0, cacheRead: counts.cacheRead ?? 0, cacheWrite: counts.cacheWrite ?? 0, output: counts.output ?? 0,
  }) ?? 0;
}

/**
 * Adds one call's usage to today's counts and to the call list. Never throws:
 * a failed write must not cost the student their report or their answer, so
 * it is logged and skipped.
 */
export async function recordAiUsage(
  feature: AiFeature,
  taskType: string | null,
  model: string,
  usage: Anthropic.Usage | null | undefined,
): Promise<void> {
  if (!usage) return;
  const counts: Counts = {
    input: usage.input_tokens ?? 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    cacheWrite: usage.cache_creation_input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
  };
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const bucket = aiUsageBucket(feature, taskType);
  const db = getFirestore();
  const shard = Math.floor(Math.random() * AI_USAGE_SHARDS);
  const writes = await Promise.allSettled([
    db.collection('ai_usage').doc(day).collection('shards').doc(String(shard)).set({
      [bucket]: {
        calls: FieldValue.increment(1),
        input: FieldValue.increment(counts.input),
        cacheRead: FieldValue.increment(counts.cacheRead),
        cacheWrite: FieldValue.increment(counts.cacheWrite),
        output: FieldValue.increment(counts.output),
      },
    }, { merge: true }),
    db.collection('ai_calls').add({
      at: FieldValue.serverTimestamp(),
      expireAt: Timestamp.fromMillis(now.getTime() + AI_CALL_KEEP_DAYS * 86_400_000),
      feature,
      task: feature === 'assistant' ? null : taskType === 'Task 1' ? 'task1' : 'task2',
      model,
      ...counts,
      costUsd: callCostUsd(model, counts),
    }),
  ]);
  for (const w of writes) {
    if (w.status === 'rejected') console.error('ai usage: could not record a call:', w.reason);
  }
  await checkSpend(bucketCostUsd);
}
