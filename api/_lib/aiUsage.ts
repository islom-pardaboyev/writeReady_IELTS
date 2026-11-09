import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import type Anthropic from '@anthropic-ai/sdk';

// Every Claude call's token counts, added up per UTC day. Each day has
// AI_USAGE_SHARDS documents in ai_usage/{YYYY-MM-DD}/shards/{n}, and each call
// adds to one of them picked at random. Firestore accepts only about one write
// a second to a single document, so one counter for the whole day would queue
// up as soon as reports came in faster than that. The admin panel adds the
// shards back up (src/pages/writing/admin/UsageSection.tsx). Each feature and
// task type has its own bucket, e.g. `report_task1`. Only api/ writes these,
// with the Admin SDK, so no client rule is needed.

export const AI_USAGE_SHARDS = 10;

// 'report_free' is the free weekly score-only report; 'report_paid' is the full
// report (paid plan or admin bonus). Days before this split kept both under
// the old `report` feature, which the admin panel still shows as "before split".
export type AiFeature = 'report_free' | 'report_paid' | 'score_test';

export function aiUsageBucket(feature: AiFeature, taskType: string): string {
  return `${feature}_${taskType === 'Task 1' ? 'task1' : 'task2'}`;
}

/** The counts one bucket keeps. Field names match the stored document. */
export interface AiUsageBucket {
  calls: number;
  /** Input tokens after the last cache breakpoint, billed at full price. */
  input: number;
  /** Input tokens read from the prompt cache, billed at about a tenth. */
  cacheRead: number;
  /** Input tokens written to the prompt cache, billed at about 1.25x. */
  cacheWrite: number;
  output: number;
}

/**
 * Adds one call's usage to today's document. Never throws: a failed write
 * must not cost the student their report, so it is logged and skipped.
 */
export async function recordAiUsage(feature: AiFeature, taskType: string, usage: Anthropic.Usage | null | undefined): Promise<void> {
  if (!usage) return;
  const day = new Date().toISOString().slice(0, 10);
  const bucket = aiUsageBucket(feature, taskType);
  try {
    const shard = Math.floor(Math.random() * AI_USAGE_SHARDS);
    await getFirestore().collection('ai_usage').doc(day).collection('shards').doc(String(shard)).set({
      [bucket]: {
        calls: FieldValue.increment(1),
        input: FieldValue.increment(usage.input_tokens ?? 0),
        cacheRead: FieldValue.increment(usage.cache_read_input_tokens ?? 0),
        cacheWrite: FieldValue.increment(usage.cache_creation_input_tokens ?? 0),
        output: FieldValue.increment(usage.output_tokens ?? 0),
      },
    }, { merge: true });
  } catch (e) {
    console.error('ai usage: could not record a call:', e);
  }
}
