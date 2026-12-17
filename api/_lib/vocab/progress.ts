import { FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore';
import { db } from '../db.js';
import { BOT_USERS, tashkentDay, type BotUser } from '../studentBot.js';

/**
 * A student's Vocabulary progress, for the website and the Telegram Mini App.
 *
 * One place per student:
 *   - a student with a site account (`bot_users.uid`, or a student on the website) keeps
 *     it in `vocab_progress/{uid}`, written only by the server;
 *   - a Telegram student who never connected an account keeps using their
 *     `bot_users/{telegramId}` record, as before.
 * The first time a connected student's progress is read, the Telegram record is merged
 * into the account's (mergeTelegram), once per Telegram id, so nothing is lost and
 * both places show the same words.
 *
 * Word keys come from wordKey() and can hold spaces and dots, so every write goes through a
 * merge `set` with nested maps (field names are taken literally there), never a dotted
 * `update('a.b')` path.
 */

export const VOCAB_PROGRESS = 'vocab_progress';

export type Rating = 'forgot' | 'almost' | 'knew';
/** Days until a word comes back after each answer in Smart Review. */
export const RATING_DAYS: Record<Rating, number> = { forgot: 1, almost: 3, knew: 7 };
export const RATINGS = Object.keys(RATING_DAYS) as Rating[];

export interface LearnedEntry {
  /** When it was marked as learned (ms). */
  at: number;
  /** Tashkent day (yyyy-mm-dd) it is next due in Smart Review. */
  due: string;
  last?: Rating;
}

export interface VocabProgress {
  learned: Record<string, Record<string, LearnedEntry>>;
  lastTopic: string | null;
  /** "topicId:examId", newest 200. */
  examOpened: string[];
  /** Words newly learned per day, newest 60 days. */
  days: Record<string, number>;
  /** Words reviewed per day, newest 60 days. */
  reviewed: Record<string, number>;
  /** Telegram ids already merged in. */
  mergedFrom: string[];
}

/** Who is asking: the site account (when there is one) and the Telegram record (when it came from the Mini App). */
export interface Who {
  uid: string | null;
  bot: BotUser | null;
}

export const whoIs = (user: BotUser): Who => ({ uid: user.uid ?? null, bot: user });

const KEEP_DAYS = 60;
const EXAM_KEEP = 200;
/** More merged words than this are spread over the next week instead of all falling due today. */
const MERGE_SPREAD_OVER = 20;

const ref = (uid: string) => db().collection(VOCAB_PROGRESS).doc(uid);

/** yyyy-mm-dd plus `n` days (calendar arithmetic in UTC, which is all a plain date needs). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A stored document read defensively: a bad field becomes empty, never a crash. */
export function readProgress(data: unknown): VocabProgress {
  const d = obj(data);
  const learned: VocabProgress['learned'] = {};
  for (const [topic, words] of Object.entries(obj(d.learned))) {
    const out: Record<string, LearnedEntry> = {};
    for (const [key, raw] of Object.entries(obj(words))) {
      const e = obj(raw);
      const at = Number(e.at);
      const due = typeof e.due === 'string' && DAY.test(e.due) ? e.due : null;
      if (!Number.isFinite(at) || !due) continue;
      out[key] = { at, due, ...(RATINGS.includes(e.last as Rating) ? { last: e.last as Rating } : {}) };
    }
    learned[topic] = out;
  }
  const counts = (v: unknown) => Object.fromEntries(Object.entries(obj(v)).filter(([k, n]) => DAY.test(k) && Number.isFinite(Number(n))).map(([k, n]) => [k, Number(n)]));
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return {
    learned,
    lastTopic: typeof d.lastTopic === 'string' ? d.lastTopic : null,
    examOpened: strings(d.examOpened).slice(-EXAM_KEEP),
    days: counts(d.days),
    reviewed: counts(d.reviewed),
    mergedFrom: strings(d.mergedFrom),
  };
}

/** Day keys older than the newest KEEP_DAYS: written as deletions with the next change so the maps stay small. */
function staleDays(map: Record<string, number>, today: string): Record<string, FieldValue> {
  const oldest = addDays(today, -(KEEP_DAYS - 1));
  return Object.fromEntries(Object.keys(map).filter((k) => k < oldest).map((k) => [k, FieldValue.delete()]));
}

// ── Merging the Telegram record into the account ─────────────────────────

/** `uid:telegramId` pairs merged by this server instance: the check is skipped from then on. */
const merged = new Set<string>();

/**
 * Merges Telegram records into `vocab_progress/{uid}`, once per Telegram id: the union of learned
 * words (a word the account already has keeps its own dates), the last topic when the account has
 * none, and the opened exam questions. New words are due today; more than 20 are spread over the
 * next 7 days so a long history does not land as one big review. Runs in a transaction, so two
 * devices opening at once merge once.
 */
export async function mergeTelegram(uid: string, telegramIds: string[]): Promise<VocabProgress> {
  const ids = [...new Set(telegramIds)].filter((id) => !merged.has(`${uid}:${id}`));
  const target = ref(uid);
  if (!ids.length) return readProgress((await target.get()).data());
  const result = await db().runTransaction(async (tx) => {
    const snap = await tx.get(target);
    const p = readProgress(snap.data());
    const todo = ids.filter((id) => !p.mergedFrom.includes(id));
    if (!todo.length) return p;
    const bots: DocumentSnapshot[] = await tx.getAll(...todo.map((id) => db().collection(BOT_USERS).doc(id)));

    const added: { topic: string; key: string }[] = [];
    let lastTopic = p.lastTopic;
    let examOpened = p.examOpened;
    for (const bot of bots) {
      const b = obj(bot.data());
      for (const [topic, keys] of Object.entries(obj(b.vocab))) {
        for (const key of Array.isArray(keys) ? keys : []) {
          if (typeof key !== 'string' || !key || p.learned[topic]?.[key] || added.some((a) => a.topic === topic && a.key === key)) continue;
          added.push({ topic, key });
        }
      }
      if (!lastTopic && typeof b.vocabLast === 'string') lastTopic = b.vocabLast;
      const opened = Array.isArray(b.vocabExamOpened) ? b.vocabExamOpened.filter((x): x is string => typeof x === 'string') : [];
      examOpened = [...new Set([...examOpened, ...opened])].slice(-EXAM_KEEP);
    }
    // A fixed order, so the spread is the same however the records are read.
    added.sort((a, b) => (a.topic + a.key).localeCompare(b.topic + b.key));

    const now = Date.now();
    const today = tashkentDay();
    const learned: Record<string, Record<string, LearnedEntry>> = {};
    added.forEach(({ topic, key }, i) => {
      const offset = added.length > MERGE_SPREAD_OVER ? Math.floor((i * 7) / added.length) : 0;
      const entry: LearnedEntry = { at: now, due: addDays(today, offset) };
      (learned[topic] ??= {})[key] = entry;
      (p.learned[topic] ??= {})[key] = entry;
    });
    const mergedFrom = [...p.mergedFrom, ...todo];
    tx.set(target, { learned, lastTopic, examOpened, mergedFrom }, { merge: true });
    return { ...p, lastTopic, examOpened, mergedFrom };
  });
  for (const id of ids) merged.add(`${uid}:${id}`);
  return result;
}

/** The Telegram ids connected to a site account. */
async function telegramIdsOf(uid: string): Promise<string[]> {
  const snap = await db().collection(BOT_USERS).where('uid', '==', uid).get();
  return snap.docs.map((d) => d.id);
}

/** The progress document with every connected Telegram record merged in (the website's reads). */
export async function loadProgress(uid: string): Promise<VocabProgress> {
  return mergeTelegram(uid, await telegramIdsOf(uid));
}

// ── What the topic screens need, from either place ───────────────────────

export interface ProgressView {
  /** Topic id -> learned word keys. */
  learned: Record<string, string[]>;
  lastTopic: string | null;
  examOpened: Set<string>;
}

export const viewFromProgress = (p: VocabProgress): ProgressView => ({
  learned: Object.fromEntries(Object.entries(p.learned).map(([t, w]) => [t, Object.keys(w)])),
  lastTopic: p.lastTopic,
  examOpened: new Set(p.examOpened),
});

/** Progress as the topic screens read it: from the account when there is one, else from the Telegram record. */
export async function viewOf(who: Who): Promise<ProgressView> {
  if (who.uid) {
    // The Mini App knows its own Telegram id, so it merges only that one; the website merges every connected record.
    const p = who.bot ? await mergeTelegram(who.uid, [who.bot.telegramId]) : await loadProgress(who.uid);
    return viewFromProgress(p);
  }
  const b = who.bot;
  return { learned: b?.vocab ?? {}, lastTopic: b?.vocabLast ?? null, examOpened: new Set(b?.vocabExamOpened ?? []) };
}

/** Makes sure the Telegram record is merged before the first write from the Mini App. */
async function ready(who: Who): Promise<void> {
  if (who.uid && who.bot) await mergeTelegram(who.uid, [who.bot.telegramId]);
}

/** Remembers the topic opened last, for the "Continue" card. */
export async function setLastTopic(who: Who, topicId: string): Promise<void> {
  if (who.uid) {
    await ready(who);
    await ref(who.uid).set({ lastTopic: topicId }, { merge: true });
  } else if (who.bot) {
    await db().collection(BOT_USERS).doc(who.bot.telegramId).set({ vocabLast: topicId }, { merge: true });
    who.bot.vocabLast = topicId;
  }
}

/**
 * Marks a word as learned, or not, and returns the topic's learned keys. A new word is due
 * tomorrow. Two quick marks both survive: the account's change is one transaction, the
 * Telegram record's is an array union.
 */
export async function setLearnedKey(who: Who, topicId: string, key: string, on: boolean): Promise<string[]> {
  if (who.uid) {
    await ready(who);
    const target = ref(who.uid);
    return db().runTransaction(async (tx) => {
      const p = readProgress((await tx.get(target)).data());
      const today = tashkentDay();
      const had = p.learned[topicId]?.[key];
      const change: Record<string, unknown> = {};
      if (on && !had) {
        const entry: LearnedEntry = { at: Date.now(), due: addDays(today, 1) };
        change.learned = { [topicId]: { [key]: entry } };
        change.days = { [today]: (p.days[today] ?? 0) + 1, ...staleDays(p.days, today) };
        (p.learned[topicId] ??= {})[key] = entry;
      } else if (!on && had) {
        change.learned = { [topicId]: { [key]: FieldValue.delete() } };
        // Unmarking a word learned today takes it off today's count again.
        const sameDay = tashkentDay(new Date(had.at)) === today;
        change.days = { ...(sameDay ? { [today]: Math.max(0, (p.days[today] ?? 0) - 1) } : {}), ...staleDays(p.days, today) };
        delete p.learned[topicId][key];
      } else {
        return Object.keys(p.learned[topicId] ?? {});
      }
      tx.set(target, change, { merge: true });
      return Object.keys(p.learned[topicId] ?? {});
    });
  }
  const bot = who.bot;
  if (!bot) return [];
  await db().collection(BOT_USERS).doc(bot.telegramId).set(
    { vocab: { [topicId]: on ? FieldValue.arrayUnion(key) : FieldValue.arrayRemove(key) } },
    { merge: true },
  );
  const now = new Set(bot.vocab?.[topicId] ?? []);
  if (on) now.add(key);
  else now.delete(key);
  bot.vocab = { ...(bot.vocab ?? {}), [topicId]: [...now] };
  return [...now];
}

/** Remembers that an exam question was opened, for its "Tried" label. */
export async function addExamOpened(who: Who, key: string): Promise<void> {
  if (who.uid) {
    await ready(who);
    const target = ref(who.uid);
    await db().runTransaction(async (tx) => {
      const p = readProgress((await tx.get(target)).data());
      if (p.examOpened.includes(key)) return;
      tx.set(target, { examOpened: [...p.examOpened, key].slice(-EXAM_KEEP) }, { merge: true });
    });
    return;
  }
  const bot = who.bot;
  if (!bot || (bot.vocabExamOpened ?? []).includes(key)) return;
  const next = [...(bot.vocabExamOpened ?? []), key].slice(-EXAM_KEEP);
  await db().collection(BOT_USERS).doc(bot.telegramId).set({ vocabExamOpened: next }, { merge: true });
  bot.vocabExamOpened = next;
}

// ── Smart Review (the account only) ──────────────────────────────────────

/**
 * Records one answer in Smart Review: the word comes back in 1, 3 or 7 days. Returns the new due
 * day, or null when the word is not marked as learned (it was unmarked meanwhile).
 */
export async function rateWord(uid: string, topicId: string, key: string, rating: Rating): Promise<string | null> {
  const target = ref(uid);
  return db().runTransaction(async (tx) => {
    const p = readProgress((await tx.get(target)).data());
    const had = p.learned[topicId]?.[key];
    if (!had) return null;
    const today = tashkentDay();
    const due = addDays(today, RATING_DAYS[rating]);
    tx.set(target, {
      learned: { [topicId]: { [key]: { ...had, due, last: rating } } },
      reviewed: { [today]: (p.reviewed[today] ?? 0) + 1, ...staleDays(p.reviewed, today) },
    }, { merge: true });
    return due;
  });
}

/** Consecutive days with at least one new word or one review, counted back from today (or from yesterday while today is still empty). */
export function streakOf(p: VocabProgress, today: string): number {
  const active = (d: string) => (p.days[d] ?? 0) + (p.reviewed[d] ?? 0) > 0;
  let day = active(today) ? today : addDays(today, -1);
  let n = 0;
  while (n < KEEP_DAYS && active(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}
