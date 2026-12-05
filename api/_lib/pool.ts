/**
 * Does a long list a few at a time: at most `concurrency` at once, a new one
 * no sooner than `gapMs` after the last (Telegram allows about 30 messages a
 * second), and nothing new after `deadline`, so a serverless function stops
 * while it can still say how many were left. `worker` handles its own errors.
 */
export async function runPool<T>(
  items: readonly T[],
  worker: (item: T) => Promise<void>,
  { concurrency, gapMs, deadline }: { concurrency: number; gapMs: number; deadline: number },
): Promise<{ left: number }> {
  let next = 0;
  let nextStart = 0;
  const lane = async () => {
    while (next < items.length && Date.now() < deadline) {
      const item = items[next++];
      const now = Date.now();
      const at = Math.max(now, nextStart);
      nextStart = at + gapMs;
      if (at > now) await new Promise((r) => setTimeout(r, at - now));
      await worker(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane));
  return { left: items.length - next };
}
