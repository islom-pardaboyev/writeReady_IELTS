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

const EMPTY_BUCKET: AiUsageBucket = { calls: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };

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
 * US dollars per million tokens: fresh input, cache read, cache write (5 min),
 * output. Keep in step with PRICES in api/_lib/aiUsage.ts.
 */
const PRICES = {
  "claude-sonnet-5": { input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
  "claude-haiku-5-5": { input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 },
} as const;

/** The model behind each bucket: the assistant runs on Haiku 5.5, reports and the score test on Sonnet 5. */
export function modelForBucket(key: string): keyof typeof PRICES {
  return key.startsWith("assistant") ? "claude-haiku-5-5" : "claude-sonnet-5";
}

/**
 * What the counts cost in US dollars, at the prices of the bucket's model
 * (Sonnet 5 when no bucket is given).
 */
export function costUsd(b: AiUsageBucket, key = ""): number {
  const p = PRICES[modelForBucket(key)];
  return (b.input * p.input + b.cacheRead * p.cacheRead + b.cacheWrite * p.cacheWrite + b.output * p.output) / 1_000_000;
}

/** The cost of every bucket whose key starts with `prefix`, each at its own model's prices. */
export function totalCostUsd(days: AiUsageDay[], prefix = ""): number {
  let total = 0;
  for (const d of days) {
    for (const [key, b] of Object.entries(d.buckets)) {
      if (key.startsWith(prefix)) total += costUsd(b, key);
    }
  }
  return total;
}

/** One Claude call from ai_calls (api/_lib/aiUsage.ts). */
export interface AiCall {
  id: string;
  /** Milliseconds since 1970, or null while the server time is not set yet. */
  at: number | null;
  feature: string;
  task: "task1" | "task2" | null;
  model: string;
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  /** Worked out on the server at the time of the call; null for a model it had no price for. */
  costUsd: number | null;
}

/** Reads one ai_calls document. Missing or odd fields count as zero. */
export function callFromDoc(id: string, data: Record<string, unknown>): AiCall {
  const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
  const at = data.at as { toMillis?: () => number } | null | undefined;
  return {
    id,
    at: at && typeof at.toMillis === "function" ? at.toMillis() : null,
    feature: typeof data.feature === "string" ? data.feature : "",
    task: data.task === "task1" || data.task === "task2" ? data.task : null,
    model: typeof data.model === "string" ? data.model : "",
    input: num(data.input),
    cacheRead: num(data.cacheRead),
    cacheWrite: num(data.cacheWrite),
    output: num(data.output),
    costUsd: typeof data.costUsd === "number" && Number.isFinite(data.costUsd) ? data.costUsd : null,
  };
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
