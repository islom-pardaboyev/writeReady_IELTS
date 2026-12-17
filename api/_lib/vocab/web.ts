import { wordKey, type VocabWord } from './types.js';
import { addDays, loadProgress, streakOf, viewFromProgress, type VocabProgress } from './progress.js';
import { learnedIn, topicHeads, vocabHome, type VocabHome } from './store.js';
import { tashkentDay } from '../studentBot.js';

/**
 * What the website's Vocabulary pages need on top of the Mini App's topic list: the daily
 * goal, the last seven days, the streak, the next word of the "Continue" topic, and Smart
 * Review's queue. Read from the student's own progress (./progress.ts).
 */

/** New words a day the student is asked for. Fixed for now (the design shows 10). */
export const DAILY_GOAL = 10;
/** The most words one Smart Review session shows; the rest wait for the next one. */
export const REVIEW_BATCH = 50;

export interface WebHome extends VocabHome {
  /** The last opened topic that is not finished: its progress and the first word still to learn. */
  next: { topicId: string; word: string; cefr?: string } | null;
  goal: { daily: number; today: number };
  /** The last 7 days, oldest first: words newly learned each day. */
  week: { day: string; count: number }[];
  streak: number;
  learnedTotal: number;
  topicsDone: number;
  /** Words due in Smart Review today (overdue ones count as today). */
  due: number;
}

export async function webHome(uid: string): Promise<WebHome> {
  const p = await loadProgress(uid);
  const view = viewFromProgress(p);
  const [home, heads] = await Promise.all([vocabHome({ uid, bot: null }, view), topicHeads(Date.now())]);
  const today = tashkentDay();
  const last = home.continueId ? heads.find((t) => t.id === home.continueId) : undefined;
  const known = new Set(last ? learnedIn(view, last) : []);
  const word = last?.words.find((w) => !known.has(wordKey(w.word)));
  return {
    ...home,
    next: last && word ? { topicId: last.id, word: word.word, ...(word.cefr ? { cefr: word.cefr } : {}) } : null,
    goal: { daily: DAILY_GOAL, today: p.days[today] ?? 0 },
    week: Array.from({ length: 7 }, (_, i) => {
      const day = addDays(today, i - 6);
      return { day, count: p.days[day] ?? 0 };
    }),
    streak: streakOf(p, today),
    learnedTotal: home.topics.reduce((n, t) => n + t.learned, 0),
    topicsDone: home.topics.filter((t) => t.words > 0 && t.learned >= t.words).length,
    due: (await dueWords(p)).filter((w) => w.due <= today).length,
  };
}

export interface DueWord {
  topicId: string;
  topicName: string;
  due: string;
  word: VocabWord;
}

/** Every learned word that still exists in its topic, with the day it is due; oldest due first. */
async function dueWords(p: VocabProgress): Promise<DueWord[]> {
  const heads = await topicHeads(Date.now());
  const out: DueWord[] = [];
  for (const t of heads) {
    const entries = p.learned[t.id];
    if (!entries) continue;
    for (const w of t.words) {
      const e = entries[wordKey(w.word)];
      if (e) out.push({ topicId: t.id, topicName: t.name, due: e.due, word: w });
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.word.word.localeCompare(b.word.word));
}

export interface ReviewState {
  /** Words to show now (at most REVIEW_BATCH), most overdue first. */
  items: DueWord[];
  /** How many are due today in all, which can be more than `items`. */
  dueTotal: number;
  /** Words by when they come back: today (with overdue), tomorrow, in 2 to 3 days, in 4 to 7 days. */
  upcoming: { today: number; tomorrow: number; soon: number; week: number };
  /** The next day a word is due, when none is due today. */
  nextDue: string | null;
  learnedTotal: number;
}

export async function reviewState(uid: string): Promise<ReviewState> {
  const p = await loadProgress(uid);
  const all = await dueWords(p);
  const today = tashkentDay();
  const within = (from: number, to: number) => all.filter((w) => w.due >= addDays(today, from) && w.due <= addDays(today, to)).length;
  const dueNow = all.filter((w) => w.due <= today);
  return {
    items: dueNow.slice(0, REVIEW_BATCH),
    dueTotal: dueNow.length,
    upcoming: { today: dueNow.length, tomorrow: within(1, 1), soon: within(2, 3), week: within(4, 7) },
    nextDue: dueNow.length ? null : all.find((w) => w.due > today)?.due ?? null,
    learnedTotal: all.length,
  };
}
