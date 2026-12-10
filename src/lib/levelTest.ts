import { LEVEL_SCALE, QUESTIONS, type LevelQuestion, type LevelStep } from './levelTestQuestions';

/**
 * The level test's rules, with no screen in them. The questions and the score bands are in
 * src/lib/levelTestQuestions.ts, which the owner writes.
 *
 * A student answers all of the questions; each correct answer is one point;
 * the level is the highest one whose `min` the score reaches.
 */

export const TEST_LENGTH = QUESTIONS.length;

export { LEVEL_TEST_MINUTES as TEST_MINUTES } from './levelTestMeta';

/** An answer per question: the chosen option's index, or null while it is unanswered. */
export type Answers = (number | null)[];

export function emptyAnswers(): Answers {
  return QUESTIONS.map(() => null);
}

/**
 * The order each question's options are shown in, drawn fresh for every
 * attempt: on question q, screen position i shows `options[orders[q][i]]`.
 * An answer is always stored as the option's index in the bank (not its place
 * on screen), so scoring and the bank do not change. Questions stay in bank
 * order: the test climbs from easy to hard.
 */
export type OptionOrders = number[][];

export function shuffledOrders(random: () => number = Math.random, questions: LevelQuestion[] = QUESTIONS): OptionOrders {
  return questions.map((q) => {
    const order = q.options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  });
}

/** True when `raw` holds, for every question, a permutation of that question's option indexes. */
function validOrders(raw: unknown, questions: LevelQuestion[] = QUESTIONS): raw is OptionOrders {
  if (!Array.isArray(raw) || raw.length !== questions.length) return false;
  return raw.every((order, q) => {
    const n = questions[q].options.length;
    return Array.isArray(order) && order.length === n && new Set(order).size === n && order.every((o) => Number.isInteger(o) && o >= 0 && o < n);
  });
}

/** How many answers are right. Unanswered and wrong both score nothing. */
export function scoreOf(answers: Answers, questions: LevelQuestion[] = QUESTIONS): number {
  return questions.reduce((n, q, i) => n + (answers[i] === q.answer ? 1 : 0), 0);
}

/** Index in LEVEL_SCALE of the level a score reaches. */
export function levelIndexOf(score: number, scale: LevelStep[] = LEVEL_SCALE): number {
  let found = 0;
  scale.forEach((step, i) => {
    if (score >= step.min) found = i;
  });
  return found;
}

/** 754 seconds as "12:34". */
export function clockOf(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ── a test in progress, kept in this tab ─────────────────────────────────
// A reload or a slip of the thumb should not cost twenty minutes. It lives in
// sessionStorage, so it ends with the tab, and is dropped once the result is shown.
const KEY = 'wr_level_test';

interface Progress {
  answers: Answers;
  /** How each question's options were laid out, so a reload shows them in the same places. */
  orders: OptionOrders;
  index: number;
  /** Seconds spent on the questions so far; the clock pauses while the test is closed. */
  seconds: number;
}

export function loadProgress(): Progress | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Progress> | null;
    if (!raw || !Array.isArray(raw.answers) || raw.answers.length !== TEST_LENGTH) return null;
    const answers = raw.answers.map((a) => (typeof a === 'number' && a >= 0 && a <= 3 ? a : null));
    const index = Number.isInteger(raw.index) ? Math.min(Math.max(raw.index as number, 0), TEST_LENGTH - 1) : 0;
    const seconds = typeof raw.seconds === 'number' && raw.seconds >= 0 && raw.seconds < 24 * 3600 ? Math.floor(raw.seconds) : 0;
    // Progress saved before the options were shuffled has no layout; its answers are bank indexes, so they stay right.
    const orders = validOrders(raw.orders) ? raw.orders : shuffledOrders();
    return { answers, orders, index, seconds };
  } catch {
    return null;
  }
}

export function saveProgress(p: Progress): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage blocked: the test still works */ }
}

export function clearProgress(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}

/** What each level usually means for IELTS Writing (the ladder and the result). A guide, never a score. */
export const IELTS_RANGE: Record<string, string> = {
  A1: '2–3', A2: '3–4', B1: '4–5', 'B1+': '5–5.5', B2: '5.5–6.5', C1: '7–8', C2: '8.5–9',
};

/** A rough guide from each level to IELTS Writing, shown on the result. Worded as "around", never as a score. */
export const IELTS_GUIDE: Record<string, string> = {
  A1: 'IELTS Writing starts at around level B1. Keep building your English, then try a mock exam.',
  A2: 'IELTS Writing starts at around level B1. Keep building your English, then try a mock exam.',
  B1: 'Most B1 writers score around 4.0 to 5.0 on IELTS Writing.',
  'B1+': 'Most writers at this level score around 5.0 on IELTS Writing.',
  B2: 'Most B2 writers score around 5.5 to 6.5 on IELTS Writing.',
  C1: 'Most C1 writers score around 7.0 to 8.0 on IELTS Writing.',
  C2: 'Most C2 writers score around 8.5 to 9.0 on IELTS Writing.',
};
