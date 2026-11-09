// The counts api/_lib/aiUsage.ts keeps per day, and the sums the AI usage
// section shows from them. Pure, so the numbers can be checked without Firestore.

export interface AiUsageBucket {
  calls: number;
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

export interface AiUsageDay {
  /** UTC day, YYYY-MM-DD. */
  day: string;
  buckets: Record<string, AiUsageBucket>;
}

export const EMPTY_BUCKET: AiUsageBucket = { calls: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };

/** Reads one day's document. Missing or odd fields count as zero. */
export function dayFromDoc(day: string, data: Record<string, unknown>): AiUsageDay {
  const buckets: Record<string, AiUsageBucket> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!value || typeof value !== "object") continue;
    const v = value as Partial<Record<keyof AiUsageBucket, unknown>>;
    const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
    buckets[key] = {
      calls: num(v.calls),
      input: num(v.input),
      cacheRead: num(v.cacheRead),
      cacheWrite: num(v.cacheWrite),
      output: num(v.output),
    };
  }
  return { day, buckets };
}

/**
 * Adds several parts of one day into one: the day's shard documents, and any
 * counts kept on the day's own document from before the counts were sharded.
 */
export function mergeDays(day: string, parts: AiUsageDay[]): AiUsageDay {
  const buckets: Record<string, AiUsageBucket> = {};
  for (const part of parts) {
    for (const [key, b] of Object.entries(part.buckets)) {
      const total = buckets[key] ?? { ...EMPTY_BUCKET };
      total.calls += b.calls;
      total.input += b.input;
      total.cacheRead += b.cacheRead;
      total.cacheWrite += b.cacheWrite;
      total.output += b.output;
      buckets[key] = total;
    }
  }
  return { day, buckets };
}

/** Adds the buckets whose key starts with `prefix` (or every bucket, with no prefix). */
export function sumBuckets(days: AiUsageDay[], prefix = ""): AiUsageBucket {
  const total = { ...EMPTY_BUCKET };
  for (const d of days) {
    for (const [key, b] of Object.entries(d.buckets)) {
      if (!key.startsWith(prefix)) continue;
      total.calls += b.calls;
      total.input += b.input;
      total.cacheRead += b.cacheRead;
      total.cacheWrite += b.cacheWrite;
      total.output += b.output;
    }
  }
  return total;
}

/**
 * Share of prompt tokens read from the cache. Anthropic's `input_tokens`
 * leaves out cached tokens, so all prompt tokens are the three added together.
 * Null when there were no prompt tokens at all.
 */
export function cacheHitRate(b: AiUsageBucket): number | null {
  const prompt = b.input + b.cacheRead + b.cacheWrite;
  return prompt > 0 ? b.cacheRead / prompt : null;
}

/**
 * What the counts cost in US dollars at claude-sonnet-5's prices per million
 * tokens: $2 fresh input, $0.20 cache read, $2.50 cache write, $10 output.
 * Reports and the score test both run on that model.
 */
export function costUsd(b: AiUsageBucket): number {
  return (b.input * 2 + b.cacheRead * 0.2 + b.cacheWrite * 2.5 + b.output * 10) / 1_000_000;
}

/** An average per call, or null when there were no calls. */
export function perCall(total: number, calls: number): number | null {
  return calls > 0 ? total / calls : null;
}

/** The last `count` UTC days, newest first, as YYYY-MM-DD. */
export function recentDays(count: number, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getTime() - i * 86_400_000);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}
