function shuffle<T>(items: T[]): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * One pass over the pool in the order it will be dealt. Without a `rank` that
 * is a plain shuffle. With one (a prompt's creation time), the pool is cut into
 * an oldest, a middle and a newest third, and the pass deals one from each
 * third in turn, in random order within each round. So a pool that keeps
 * growing never buries the old prompts or the new ones: any three prompts in a
 * row, a student sees one of each age.
 */
function planPass<T>(items: T[], rank?: (item: T) => number | undefined): T[] {
  if (!rank || items.length < 3) return shuffle(items);
  const sorted = items
    .map((item, i) => ({ item, at: rank(item) ?? 0, i }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .map((x) => x.item);
  const cut = (n: number) => Math.round((sorted.length * n) / 3);
  const tiers = [sorted.slice(0, cut(1)), sorted.slice(cut(1), cut(2)), sorted.slice(cut(2))].map(shuffle);
  const plan: T[] = [];
  while (tiers.some((t) => t.length > 0)) {
    const round = shuffle(tiers.filter((t) => t.length > 0));
    for (const t of round) plan.push(t.pop()!);
  }
  return plan;
}

/**
 * Hands out items in random order without repeats until every item in the
 * pool has been shown once, then reshuffles for the next pass. Unlike
 * independent Math.random() draws, this guarantees every item (including
 * ones just added to the pool) gets picked within one full cycle, and never
 * repeats the same item twice in a row.
 *
 * Pass `rank` (older = smaller) to spread each pass across old, middle and
 * new items; see planPass.
 */
export class ShuffleBag<T> {
  private items: T[] = [];
  private queue: T[] = [];
  private last: T | null = null;

  private readonly rank?: (item: T) => number | undefined;

  constructor(rank?: (item: T) => number | undefined) {
    this.rank = rank;
  }

  setItems(items: T[]): void {
    this.items = items;
    this.queue = this.queue.filter((item) => items.includes(item));
  }

  next(): T | null {
    if (this.items.length === 0) return null;
    if (this.items.length === 1) {
      this.last = this.items[0];
      return this.last;
    }
    if (this.queue.length === 0) {
      const plan = planPass(this.items, this.rank);
      // Never open a pass with what closed the last one.
      if (plan[0] === this.last) {
        const swap = plan.findIndex((item) => item !== this.last);
        if (swap > 0) [plan[0], plan[swap]] = [plan[swap], plan[0]];
      }
      // The queue is popped from the end, so store the plan reversed.
      this.queue = plan.reverse();
    }
    const picked = this.queue.pop()!;
    this.last = picked;
    return picked;
  }
}
