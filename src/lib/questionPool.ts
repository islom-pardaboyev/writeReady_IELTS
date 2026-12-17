/**
 * How Mock, Practice and Quick choose the next Task 1 or Task 2 question.
 *
 * The bank keeps growing, and the site promises it is kept up to date, so a
 * plain random pick would mostly hand out old questions once the bank is a
 * year or two old. The rules here:
 *
 *  1. The first question a student gets on opening a page is a fresh one:
 *     added (or brought back from the archive) in the last FRESH_DAYS days,
 *     or one of the FRESH_FALLBACK newest when nothing that recent exists.
 *  2. Later questions are drawn by age: 50% from the last two months, 30%
 *     from two to six months, 20% older. Old questions still come up, less
 *     often. An empty age band hands its share to the others.
 *  3. A question the student already wrote (on any device, see
 *     src/lib/activity.ts) is not given again until every other one is. Once
 *     all are written, the half written longest ago come round first. One that
 *     has appeared in a real exam again since they wrote it counts as
 *     unwritten, once RETURN_AFTER_DAYS have passed.
 *  4. Within one visit nothing repeats until the whole pool has been shown,
 *     and the same question never comes twice in a row.
 *
 * Archived questions never reach this: src/lib/promptCache.ts leaves them out.
 */

import { freshTime, type PoolItem } from "@shared/questionPoolRules";

const DAY = 24 * 60 * 60 * 1000;

export const FRESH_DAYS = 30;
export const FRESH_FALLBACK = 10;
/** A question this new shows a "New" label on the writing pages. */
export const NEW_LABEL_DAYS = 14;
/** A question seen in an exam again can return to a student who wrote it this long ago. */
export const RETURN_AFTER_DAYS = 30;

const AGE_BANDS = [
  { maxDays: 60, weight: 0.5 },
  { maxDays: 180, weight: 0.3 },
  { maxDays: Infinity, weight: 0.2 },
];

/** Question id → when this student last finished an essay on it, in ms. */
export type WrittenQuestions = Record<string, number>;

export function isNewQuestion(q: PoolItem | null | undefined, now = Date.now()): boolean {
  if (!q) return false;
  const t = freshTime(q);
  return t !== undefined && now - t < NEW_LABEL_DAYS * DAY;
}

/** Whether a question written at `writtenAt` is due again because it appeared in an exam since. */
export function returnedAfter(q: PoolItem, writtenAt: number | undefined, now = Date.now()): boolean {
  return writtenAt !== undefined && q.appearedAt !== undefined && q.appearedAt > writtenAt && now - writtenAt > RETURN_AFTER_DAYS * DAY;
}

export class QuestionPicker<T extends PoolItem> {
  private items: T[] = [];
  private written: WrittenQuestions = {};
  private shown = new Set<string>();
  private last: string | null = null;
  private picks = 0;

  private readonly random: () => number;
  private readonly now: () => number;

  constructor(random: () => number = Math.random, now: () => number = Date.now) {
    this.random = random;
    this.now = now;
  }

  setItems(items: T[]): void {
    this.items = items;
  }

  setWritten(written: WrittenQuestions): void {
    this.written = written;
  }

  /** When the student last wrote this question, if it is back because it appeared again; otherwise null. */
  returnedFrom(q: T | null): number | null {
    if (!q) return null;
    const at = this.written[q.id];
    return returnedAfter(q, at, this.now()) ? at : null;
  }

  next(): T | null {
    if (this.items.length === 0) return null;
    if (this.items.length === 1) return this.take(this.items[0]);

    let candidates = this.items.filter((q) => q.id !== this.last && !this.shown.has(q.id));
    if (candidates.length === 0) {
      // Every question was shown this visit: start another round.
      this.shown.clear();
      candidates = this.items.filter((q) => q.id !== this.last);
    }

    let pool = candidates.filter((q) => !(q.id in this.written) || returnedAfter(q, this.written[q.id], this.now()));
    if (pool.length === 0) {
      const byWritten = [...candidates].sort((a, b) => this.written[a.id] - this.written[b.id]);
      pool = byWritten.slice(0, Math.ceil(byWritten.length / 2));
    }

    return this.take(this.picks === 0 ? this.pickFresh(pool) : this.pickByAge(pool));
  }

  private take(q: T): T {
    this.picks++;
    this.shown.add(q.id);
    this.last = q.id;
    return q;
  }

  private any(list: T[]): T {
    return list[Math.min(list.length - 1, Math.floor(this.random() * list.length))];
  }

  private pickFresh(pool: T[]): T {
    const since = this.now() - FRESH_DAYS * DAY;
    const recent = pool.filter((q) => (freshTime(q) ?? 0) >= since);
    if (recent.length) return this.any(recent);
    const newest = [...pool].sort((a, b) => (freshTime(b) ?? 0) - (freshTime(a) ?? 0)).slice(0, FRESH_FALLBACK);
    return this.any(newest);
  }

  private pickByAge(pool: T[]): T {
    const now = this.now();
    const bands: T[][] = AGE_BANDS.map(() => []);
    for (const q of pool) {
      const t = freshTime(q);
      const days = t === undefined ? Infinity : (now - t) / DAY;
      bands[AGE_BANDS.findIndex((b) => days < b.maxDays || b.maxDays === Infinity)].push(q);
    }
    const filled = AGE_BANDS.map((b, i) => ({ weight: b.weight, items: bands[i] })).filter((b) => b.items.length);
    const total = filled.reduce((s, b) => s + b.weight, 0);
    let roll = this.random() * total;
    for (const b of filled) {
      roll -= b.weight;
      if (roll < 0) return this.any(b.items);
    }
    return this.any(filled[filled.length - 1].items);
  }
}
