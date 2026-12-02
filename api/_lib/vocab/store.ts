import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../db.js';
import { BOT_USERS, type BotUser } from '../studentBot.js';
import { STARTER_TOPICS } from './starter.js';
import { wordKey, type VocabAbc, type VocabExam, type VocabStory, type VocabTopic, type VocabWord } from './types.js';
import { readArticle } from './article.js';
import { TOPIC_ID, VOCAB_ABC, VOCAB_EXAM, VOCAB_SCHEMA, VOCAB_STORIES, VOCAB_TOPICS, VOCAB_WORDS } from './model.js';

/**
 * Reading the Vocabulary topics for the Mini App and keeping each student's
 * progress. Topics come from `vocab_topics` in the admin's model (./model.ts),
 * published ones only, or the starter topics while that collection is empty. Progress lives on the student's
 * bot_users document, like the daily practice.
 */

/** Topics change rarely; one read per server per few minutes keeps Firestore reads low. */
const CACHE_MS = 5 * 60 * 1000;
let cache: { at: number; topics: VocabTopic[] } | null = null;

const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const colour = (v: unknown) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#E3E5EC');
const num = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
type Data = Record<string, unknown>;
const byOrder = (a: Data, b: Data) => num(a.order, 999) - num(b.order, 999);

/** A stable shuffle, so a story's drop-down lists the right word in a fixed but not always first place. */
function mixed(items: string[], seed: string): string[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return items.map((x, i) => ({ x, k: Math.imul(h ^ (i + 1), 2654435761) >>> 0 })).sort((a, b) => a.k - b.k).map((p) => p.x);
}

/**
 * One published topic of the admin model (./model.ts) in the Mini App's shape,
 * checked field by field so a half-edited document cannot break the app.
 */
function readTopic(id: string, d: Data, parts: { words: Data[]; abc: Data[]; stories: Data[]; exam: Data[] }): VocabTopic | null {
  const name = str(d.name, 60);
  if (!TOPIC_ID.test(id) || !name) return null;
  const words: VocabWord[] = parts.words.slice().sort(byOrder).flatMap((w) => {
    const word = str(w.word, 60);
    if (!word || !str(w.meaning)) return [];
    const warning = str(w.warning);
    // The admin marks the word with *asterisks*; the app shows it in [brackets].
    const example = str(w.example).replace(/\*(.+?)\*/, '[$1]');
    return [{ word, pos: str(w.part_of_speech, 30), meaning: str(w.meaning), example, ...(warning ? { warning } : {}) }];
  });
  const abc: VocabAbc[] = parts.abc.slice().sort(byOrder).flatMap((q) => {
    const opts = list(q.options).map((o) => str(o, 80)).filter(Boolean);
    const answer = Number(q.correct_index);
    if (!str(q.sentence).includes('___') || opts.length < 2 || !Number.isInteger(answer) || !opts[answer]) return [];
    return [{ sentence: str(q.sentence), options: opts, answer, explain: str(q.explanation) }];
  });
  const stories: VocabStory[] = parts.stories.slice().sort(byOrder).flatMap((s) => {
    const raw = str(s.text, 4000);
    const blanksByIndex = new Map(list(s.blanks).map((b) => {
      const x = (b ?? {}) as Data;
      return [num(x.index, -1), { right: str(x.correct_answer, 80), wrong: list(x.wrong_options).map((o) => str(o, 80)).filter(Boolean) }] as const;
    }));
    const blanks: VocabStory['blanks'] = [];
    let broken = false;
    // {1}, {2}, … become "{}" in the order they appear.
    const text = raw.replace(/\{(\d+)\}/g, (_, n: string) => {
      const b = blanksByIndex.get(Number(n));
      if (!b || !b.right || !b.wrong.length) {
        broken = true;
        return '';
      }
      const options = mixed([b.right, ...b.wrong.slice(0, 3)], `${id}:${n}`);
      blanks.push({ options, answer: options.indexOf(b.right) });
      return '{}';
    });
    return broken || !blanks.length ? [] : [{ title: str(s.title, 120), text, blanks }];
  });
  const exam: VocabExam[] = parts.exam.slice().sort(byOrder).flatMap((e) => {
    const text = str(e.prompt);
    const mock = e.mock_enabled === true && num(e.time_limit_min, 0) > 0;
    const practice = e.practice_enabled === true;
    if (!text || (!mock && !practice) || typeof e.id !== 'string') return [];
    const hint = str(e.hint);
    return [{ id: e.id, task: e.task_type === 'task1' ? 1 : 2, text, mock, practice, minutes: num(e.time_limit_min, 0), ...(hint ? { hint } : {}) }];
  });
  const image = str(d.cover_image_url, 1000);
  const article = readArticle(d.article);
  return {
    id,
    name,
    order: num(d.order, 999),
    tint: colour(d.tint),
    // An https address, or a cover uploaded in the admin panel (served by api/blog-image).
    ...(/^https:\/\//.test(image) || /^\/api\/blog-image\?id=[A-Za-z0-9]{10,40}$/.test(image) ? { image } : {}),
    words,
    abc,
    stories,
    exam,
    ...(article ? { article } : {}),
  };
}

/** The documents of one part of a topic, each with its id. */
async function part(topicId: string, name: string): Promise<Data[]> {
  const snap = await db().collection(VOCAB_TOPICS).doc(topicId).collection(name).get();
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
}

/**
 * Every topic students can see, in order: the published ones. While
 * `vocab_topics` is still empty, the starter topics.
 */
export async function loadTopics(now = Date.now()): Promise<VocabTopic[]> {
  if (cache && now - cache.at < CACHE_MS) return cache.topics;
  const all = await db().collection(VOCAB_TOPICS).get();
  let topics: VocabTopic[];
  if (all.empty) {
    topics = STARTER_TOPICS;
  } else {
    const published = all.docs.filter((d) => d.get('status') === 'published' && d.get('schema') === VOCAB_SCHEMA);
    const read = await Promise.all(published.map(async (d) => {
      const [words, abc, stories, exam] = await Promise.all([
        part(d.id, VOCAB_WORDS), part(d.id, VOCAB_ABC), part(d.id, VOCAB_STORIES), part(d.id, VOCAB_EXAM),
      ]);
      return readTopic(d.id, d.data(), { words, abc, stories, exam });
    }));
    topics = read.filter((t): t is VocabTopic => !!t && t.words.length > 0);
  }
  topics = topics.slice().sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  cache = { at: now, topics };
  return topics;
}

/** The learned words of a topic that still exist in it. */
function learnedIn(user: BotUser, topic: VocabTopic): string[] {
  const keys = new Set(topic.words.map((w) => wordKey(w.word)));
  return (user.vocab?.[topic.id] ?? []).filter((k) => keys.has(k));
}

export interface TopicSummary {
  id: string;
  name: string;
  tint: string;
  image?: string;
  words: number;
  learned: number;
  /** The topic's words, so the search box finds a topic by one of its words. */
  wordList: string[];
}

export interface VocabHome {
  topics: TopicSummary[];
  /** The topic opened last, while it still has words to learn. */
  continueId: string | null;
}

export async function vocabHome(user: BotUser): Promise<VocabHome> {
  const topics = (await loadTopics()).map((t) => ({
    id: t.id, name: t.name, tint: t.tint, ...(t.image ? { image: t.image } : {}), words: t.words.length, learned: learnedIn(user, t).length,
    wordList: t.words.map((w) => w.word),
  }));
  const last = topics.find((t) => t.id === user.vocabLast);
  return { topics, continueId: last && last.learned < last.words ? last.id : null };
}

export interface TopicView extends Omit<VocabTopic, 'order' | 'exam'> {
  learned: string[];
  exam: (VocabExam & { opened: boolean })[];
}

/** One topic with the student's progress. Opening it makes it the "Continue" topic. */
export async function vocabTopic(user: BotUser, id: string): Promise<TopicView | null> {
  const topic = (await loadTopics()).find((t) => t.id === id);
  if (!topic) return null;
  if (user.vocabLast !== topic.id) {
    await db().collection(BOT_USERS).doc(user.telegramId).set({ vocabLast: topic.id }, { merge: true });
    user.vocabLast = topic.id;
  }
  const opened = new Set(user.vocabExamOpened ?? []);
  return {
    id: topic.id,
    name: topic.name,
    tint: topic.tint,
    ...(topic.image ? { image: topic.image } : {}),
    words: topic.words,
    abc: topic.abc,
    stories: topic.stories,
    ...(topic.article ? { article: topic.article } : {}),
    learned: learnedIn(user, topic),
    exam: topic.exam.map((e) => ({ ...e, opened: opened.has(`${topic.id}:${e.id}`) })),
  };
}

/** Marks a word as learned, or not. Returns the topic's learned words, or null for an unknown topic or word. */
export async function setLearned(user: BotUser, topicId: string, word: string, learned: boolean): Promise<string[] | null> {
  const topic = (await loadTopics()).find((t) => t.id === topicId);
  const key = wordKey(word);
  if (!topic || !topic.words.some((w) => wordKey(w.word) === key)) return null;
  await db().collection(BOT_USERS).doc(user.telegramId).set(
    { vocab: { [topic.id]: learned ? FieldValue.arrayUnion(key) : FieldValue.arrayRemove(key) } },
    { merge: true },
  );
  const now = new Set(user.vocab?.[topic.id] ?? []);
  if (learned) now.add(key);
  else now.delete(key);
  user.vocab = { ...(user.vocab ?? {}), [topic.id]: [...now] };
  return learnedIn(user, topic);
}

/** Remembers that an exam question of a topic was opened, for its "Tried" label. */
export async function markExamOpened(user: BotUser, topicId: string, examId: string): Promise<boolean> {
  const topic = (await loadTopics()).find((t) => t.id === topicId);
  if (!topic || !topic.exam.some((e) => e.id === examId)) return false;
  const key = `${topic.id}:${examId}`;
  if ((user.vocabExamOpened ?? []).includes(key)) return true;
  // The newest 200 are plenty for every topic's questions.
  const next = [...(user.vocabExamOpened ?? []), key].slice(-200);
  await db().collection(BOT_USERS).doc(user.telegramId).set({ vocabExamOpened: next }, { merge: true });
  user.vocabExamOpened = next;
  return true;
}
