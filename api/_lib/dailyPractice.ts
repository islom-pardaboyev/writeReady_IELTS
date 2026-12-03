/**
 * The Telegram bot's daily practice (api/_lib/studentBot.ts sends it): one
 * 30-second question a day, answered with a button. Each weekday has its own
 * kind, so a week covers all four Writing criteria:
 *
 *   Mon  word        what a band-raising word means, from an example sentence
 *   Tue  error       which sentence has no mistake
 *   Wed  paraphrase  the best way to reword a phrase from an exam question
 *   Thu  linker      which linking word fits
 *   Fri  task1       which sentence describes the data correctly
 *   Sat  review      a question the student got wrong before (or an older one)
 *   Sun  summary     the week's score and streak, then one review question
 *
 * Nothing here calls an AI: every question, its right answer and its
 * explanation are written out in api/_lib/practice/. Question ids are
 * "<kind>-<position in its list>", so those lists may only ever grow at the
 * end: removing or reordering an item would change what a stored id means.
 *
 * Everything in this file is pure (no database, no Telegram), so it can be
 * checked on its own; studentBot.ts does the storing and sending.
 */
import { DAILY_WORDS } from './dailyWords.js';
import { ERRORS } from './practice/errors.js';
import { PARAPHRASES } from './practice/paraphrases.js';
import { LINKERS } from './practice/linkers.js';
import { TASK1 } from './practice/task1.js';
import type { PracticeItem } from './practice/types.js';

export type PracticeKind = 'word' | 'error' | 'paraphrase' | 'linker' | 'task1';
type DayPlan = PracticeKind | 'review' | 'summary';

/** Sunday is 0, as in Date.getUTCDay(). */
const WEEK: DayPlan[] = ['summary', 'word', 'error', 'paraphrase', 'linker', 'task1', 'review'];

/** What a Tashkent day (yyyy-mm-dd) is for. */
export function planFor(day: string): DayPlan {
  return WEEK[new Date(`${day}T00:00:00Z`).getUTCDay()];
}

/** The Monday (yyyy-mm-dd) of the week a Tashkent day is in: the key for the week's score. */
export function weekOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The day before a Tashkent day (yyyy-mm-dd). */
function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const LISTS: Record<Exclude<PracticeKind, 'word'>, PracticeItem[]> = {
  error: ERRORS,
  paraphrase: PARAPHRASES,
  linker: LINKERS,
  task1: TASK1,
};

const KIND_TITLE: Record<PracticeKind, string> = {
  word: '📚 Word',
  error: '🔍 Find the mistake',
  paraphrase: '🔁 Paraphrase',
  linker: '🔗 Linking words',
  task1: '📊 Task 1 language',
};

/** How many questions a kind has. */
function kindSize(kind: PracticeKind): number {
  return kind === 'word' ? DAILY_WORDS.length : LISTS[kind].length;
}

const questionId = (kind: PracticeKind, index: number) => `${kind}-${index}`;

/** A small, stable hash, so a question always shows its options in the same order. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * A word question: the example sentence with the word in bold, and its
 * Uzbek meaning next to two other words' meanings. The two others are picked
 * by the word and the student, so different students see different wrong
 * meanings, and one student sees the same question every time it is shown.
 */
function wordItem(index: number, student = ''): PracticeItem | null {
  const w = DAILY_WORDS[index];
  if (!w) return null;
  const n = DAILY_WORDS.length;
  const h = hash(`${student}:${w.word}`);
  const others: string[] = [];
  for (let step = 1; others.length < 2 && step < n; step++) {
    const candidate = DAILY_WORDS[(index + 1 + ((h + step * 37) % (n - 1))) % n];
    if (candidate.word !== w.word && candidate.uzbek !== w.uzbek && !others.includes(candidate.uzbek)) others.push(candidate.uzbek);
  }
  // The word as it appears in the example, with any ending (declined, fluctuates).
  const inExample = new RegExp(`\\b${escapeRegExp(w.word)}\\w*`, 'i');
  const example = inExample.test(w.example) ? w.example.replace(inExample, (m) => `**${m}**`) : `**${w.word}**: ${w.example}`;
  return {
    prompt: `What does <b>${w.word}</b> mean here?\n\n<i>${example}</i>`,
    options: [w.uzbek, others[0], others[1]],
    explain: `<b>${w.word}</b>: ${w.meaning}\n<b>How to use it:</b> ${w.usage}`,
  };
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The question with this id, or null for an id that names nothing. `student`
 * (a Telegram id) only changes which wrong meanings a word question offers.
 */
export function questionById(id: string, student = ''): { kind: PracticeKind; index: number; item: PracticeItem } | null {
  const m = /^(word|error|paraphrase|linker|task1)-(\d{1,5})$/.exec(id);
  if (!m) return null;
  const kind = m[1] as PracticeKind;
  const index = Number(m[2]);
  const item = kind === 'word' ? wordItem(index, student) : LISTS[kind][index] ?? null;
  return item ? { kind, index, item } : null;
}

/**
 * The order the three options are shown in: order[k] is the option shown as
 * letter k. Option 0 is always the right one. It depends on the question and
 * the student, so the right answer is not always the same letter for
 * everyone, yet one student sees the same order before and after answering.
 */
function optionOrder(id: string, student = ''): [number, number, number] {
  const orders: [number, number, number][] = [[0, 1, 2], [1, 0, 2], [1, 2, 0], [2, 1, 0], [0, 2, 1], [2, 0, 1]];
  return orders[hash(`${student}#${id}`) % orders.length];
}

const LETTERS = ['A', 'B', 'C'];

/** Turns the **bold** marks the lists use into HTML, escaping everything else. */
function html(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/&lt;(\/?)(b|i)&gt;/g, '<$1$2>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

interface Rendered {
  text: string;
  /** One button per option: its letter, and the callback data that answers with it. */
  buttons: { text: string; data: string }[];
}

/** The message for a question, before it is answered. */
export function renderQuestion(id: string, student = ''): Rendered | null {
  const q = questionById(id, student);
  if (!q) return null;
  const order = optionOrder(id, student);
  const lines = order.map((opt, k) => `<b>${LETTERS[k]}.</b> ${html(q.item.options[opt])}`);
  return {
    text: `<b>${KIND_TITLE[q.kind]}</b>\n\n${html(q.item.prompt)}\n\n${lines.join('\n')}`,
    buttons: order.map((opt, k) => ({ text: LETTERS[k], data: `px:${id}:${opt}` })),
  };
}

/** The same message once answered: which letter was right, and why. */
export function renderAnswer(id: string, chosen: number, student = ''): string | null {
  const q = renderQuestion(id, student);
  const found = questionById(id, student);
  if (!q || !found) return null;
  const order = optionOrder(id, student);
  const right = LETTERS[order.indexOf(0)];
  const verdict = chosen === 0 ? `✅ <b>Correct: ${right}.</b>` : `❌ <b>Not quite.</b> The answer is <b>${right}</b>.`;
  return `${q.text}\n\n${verdict}\n${html(found.item.explain)}`;
}

/** Parses "px:<id>:<option>" from a button. */
export function parseAnswer(data: string): { id: string; chosen: number } | null {
  const m = /^px:([a-z0-9]+-\d{1,5}):([012])$/.exec(data);
  return m && questionById(m[1]) ? { id: m[1], chosen: Number(m[2]) } : null;
}

/** Where a student is in each list. */
export type PracticeIndex = Partial<Record<PracticeKind, number>>;

/** A small seeded random number generator (mulberry32): the same seed always gives the same numbers. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Each student's shuffled order of a kind's list, worked out once per list length. */
const shuffles = new Map<string, number[]>();

/**
 * Where step `step` of a student's way through a kind lands in its list.
 * Every student has their own fixed, fully shuffled order (a Fisher-Yates
 * shuffle seeded by their Telegram id), so two students rarely get the same
 * question on the same day, and one student still meets every question once
 * before any comes back. Without a student it is the list's own order.
 *
 * The shuffle depends on the list's length, so adding questions to a list
 * reshuffles it: a student may then meet a few questions again early.
 */
function positionFor(kind: PracticeKind, step: number, student: string): number {
  const n = kindSize(kind);
  if (!student || n < 3) return step % n;
  const key = `${student}:${kind}:${n}`;
  let order = shuffles.get(key);
  if (!order) {
    order = Array.from({ length: n }, (_, i) => i);
    const random = seededRandom(hash(`${student}:${kind}`));
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (shuffles.size > 500) shuffles.clear();
    shuffles.set(key, order);
  }
  return order[step % n];
}

/** The next new question of a kind for this student, wrapping round once they have had them all. */
export function nextQuestion(kind: PracticeKind, index: PracticeIndex, student = ''): { id: string; next: PracticeIndex } {
  const at = (index[kind] ?? 0) % kindSize(kind);
  return { id: questionId(kind, positionFor(kind, at, student)), next: { ...index, [kind]: at + 1 } };
}

/** The most questions kept in a student's "got it wrong" list. */
const MAX_MISSED = 30;

/**
 * A question to look at again: the oldest one the student got wrong, else
 * one they had a few weeks ago (`seed` picks which, so it varies by day;
 * `student` is the same as for nextQuestion, so it is one they really had).
 * Null for a student who has not had any question yet.
 */
export function reviewQuestion(missed: string[], index: PracticeIndex, seed: string, skip: string[] = [], student = ''): string | null {
  const wrong = missed.find((id) => !skip.includes(id) && questionById(id));
  if (wrong) return wrong;
  const kinds = (Object.keys(index) as PracticeKind[]).filter((k) => (index[k] ?? 0) > 0);
  if (!kinds.length) return null;
  const h = hash(seed);
  for (let tries = 0; tries < 6; tries++) {
    const kind = kinds[(h + tries) % kinds.length];
    const had = Math.min(index[kind] ?? 0, kindSize(kind));
    // Two to four questions back where possible: old enough to have faded.
    const back = had > 4 ? 2 + ((h >>> 3) + tries) % 3 : 1 + ((h >>> 3) + tries) % had;
    const id = questionId(kind, positionFor(kind, (had - back + kindSize(kind)) % kindSize(kind), student));
    if (!skip.includes(id) && questionById(id)) return id;
  }
  return null;
}

/** The "got it wrong" list after an answer: a wrong one goes to the end, a right one leaves it. */
export function updateMissed(missed: string[], id: string, right: boolean): string[] {
  const rest = missed.filter((m) => m !== id);
  return right ? rest : [...rest, id].slice(-MAX_MISSED);
}

/**
 * The wrong option picked for each question still in the "got it wrong" list,
 * as "id:option" (the Mini App's "You chose"). `missed` is the list after
 * this answer: entries for questions that left it are dropped.
 */
export function updatePicks(picks: string[], missed: string[], id: string, chosen: number, right: boolean): string[] {
  const keep = picks.filter((p) => {
    const q = p.slice(0, p.lastIndexOf(':'));
    return q !== id && missed.includes(q);
  });
  return right ? keep : [...keep, `${id}:${chosen}`];
}

/** The wrong option kept for a question, or null when none was kept (mistakes made before picks were kept). */
export function pickOf(picks: string[] | undefined, id: string): number | null {
  const hit = (picks ?? []).find((p) => p.slice(0, p.lastIndexOf(':')) === id);
  if (!hit) return null;
  const n = Number(hit.slice(hit.lastIndexOf(':') + 1));
  return [0, 1, 2].includes(n) ? n : null;
}

interface Streak { streak: number; lastAnswerDay: string | null }

/** The streak after answering on `today`: only the first answer of a day counts. */
export function updateStreak(s: Streak, today: string): Streak {
  if (s.lastAnswerDay === today) return s;
  return { streak: s.lastAnswerDay === dayBefore(today) ? s.streak + 1 : 1, lastAnswerDay: today };
}

/** The streak to show on `today`: one that missed yesterday has ended. */
export function liveStreak(s: Streak, today: string): number {
  return s.lastAnswerDay === today || s.lastAnswerDay === dayBefore(today) ? s.streak : 0;
}

export interface WeekScore { week: string; answered: number; right: number }

/** The week's score after an answer. */
export function updateWeek(w: WeekScore | undefined, today: string, right: boolean): WeekScore {
  const week = weekOf(today);
  const base = w && w.week === week ? w : { week, answered: 0, right: 0 };
  return { week, answered: base.answered + 1, right: base.right + (right ? 1 : 0) };
}

/** Sunday's summary line. `w` is the score kept for the student; a score from another week counts as none. */
export function summaryText(w: WeekScore | undefined, streak: number, today: string): string {
  const score = w && w.week === weekOf(today) ? w : { answered: 0, right: 0 };
  const lines = ['🗓 <b>Your week</b>', ''];
  if (score.answered === 0) {
    lines.push('No answers this week yet. One question a day takes about 30 seconds. A new week starts tomorrow.');
  } else {
    const pct = Math.round((score.right / score.answered) * 100);
    lines.push(`You answered <b>${score.answered}</b> question${score.answered === 1 ? '' : 's'} and got <b>${score.right}</b> right (${pct}%).`);
  }
  if (streak > 1) lines.push(`🔥 Streak: <b>${streak} days</b> in a row.`);
  lines.push('', 'Here is one to review:');
  return lines.join('\n');
}

/** A question laid out for the Mini App page: the same text as the bot's message, as safe HTML (only <b> and <i>). */
export interface QuestionView {
  id: string;
  kind: PracticeKind;
  title: string;
  prompt: string;
  /** In the order shown; `value` is what to send back as the answer. */
  options: { letter: string; text: string; value: number }[];
  rightLetter: string;
  explain: string;
}

export function questionView(id: string, student = ''): QuestionView | null {
  const q = questionById(id, student);
  if (!q) return null;
  const order = optionOrder(id, student);
  return {
    id,
    kind: q.kind,
    title: KIND_TITLE[q.kind],
    prompt: html(q.item.prompt),
    options: order.map((opt, k) => ({ letter: LETTERS[k], text: html(q.item.options[opt]), value: opt })),
    rightLetter: LETTERS[order.indexOf(0)],
    explain: html(q.item.explain),
  };
}

/** The days answered, newest last, kept to the last two weeks: enough to draw this week. */
export function updateAnsweredDays(days: string[], today: string): string[] {
  return days.includes(today) ? days : [...days, today].slice(-14);
}
