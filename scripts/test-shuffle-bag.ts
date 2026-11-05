/**
 * Offline checks for the shuffle bag (src/lib/shuffleBag.ts).
 *
 *   npx tsx scripts/test-shuffle-bag.ts
 */
import { ShuffleBag } from '../src/lib/shuffleBag.js';

let failures = 0;
const check = (name: string, ok: boolean) => {
  if (ok) console.log(`  ok   ${name}`);
  else { failures++; console.log(`  FAIL ${name}`); }
};

type P = { id: number; createdAt?: number };
// 30 prompts, id 0 the oldest, id 29 the newest.
const pool: P[] = Array.from({ length: 30 }, (_, i) => ({ id: i, createdAt: 1000 + i }));
const tierOf = (p: P) => Math.floor(p.id / 10); // 0 old, 1 middle, 2 new

const bag = new ShuffleBag<P>((p) => p.createdAt);
bag.setItems(pool);

let everyPassComplete = true;
let everyRoundMixed = true;
let noRepeatInRow = true;
let prev: P | null = null;
for (let pass = 0; pass < 200; pass++) {
  const seen: P[] = [];
  for (let i = 0; i < pool.length; i++) {
    const p = bag.next()!;
    if (prev && p === prev) noRepeatInRow = false;
    prev = p;
    seen.push(p);
  }
  if (new Set(seen).size !== pool.length) everyPassComplete = false;
  for (let r = 0; r < pool.length; r += 3) {
    if (new Set(seen.slice(r, r + 3).map(tierOf)).size !== 3) everyRoundMixed = false;
  }
}
check('a full pass shows every prompt exactly once', everyPassComplete);
check('every three prompts in a row are one old, one middle, one new', everyRoundMixed);
check('no prompt twice in a row, across passes too', noRepeatInRow);

// A pool that keeps growing: 100 old prompts, then 5 new ones. The new ones
// must still turn up regularly, and the oldest must too.
const grown: P[] = Array.from({ length: 105 }, (_, i) => ({ id: i, createdAt: 1000 + i }));
const gBag = new ShuffleBag<P>((p) => p.createdAt);
gBag.setItems(grown);
const first = Array.from({ length: 12 }, () => gBag.next()!);
check('in 12 picks from 105, the newest third and the oldest third both show', first.some((p) => p.id >= 70) && first.some((p) => p.id < 35));

// Prompts with no date count as oldest and are still dealt.
const undated: P[] = [{ id: 0 }, { id: 1 }, { id: 2, createdAt: 5 }, { id: 3, createdAt: 9 }];
const uBag = new ShuffleBag<P>((p) => p.createdAt);
uBag.setItems(undated);
check('undated prompts are dealt', new Set(Array.from({ length: 4 }, () => uBag.next()!.id)).size === 4);

// Without a rank it behaves as before.
const plain = new ShuffleBag<number>();
plain.setItems([1, 2, 3, 4]);
check('plain bag still deals each once per pass', new Set([plain.next(), plain.next(), plain.next(), plain.next()]).size === 4);
const one = new ShuffleBag<number>(); one.setItems([7]);
check('single item and empty pool', one.next() === 7 && new ShuffleBag<number>().next() === null);

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log('\nall passed');
