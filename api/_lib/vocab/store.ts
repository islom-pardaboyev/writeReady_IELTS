import { db } from '../db.js';
import { addExamOpened, setLastTopic, setLearnedKey, viewOf, type ProgressView, type Who } from './progress.js';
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

/**
 * Topics change rarely, so every read is kept for a few minutes per server
 * instance. The caches hold the promise, so students who arrive together share
 * one read. A topic is read when it is opened (its own four queries); the
 * topic list needs only each topic's words, not its exercises or article.
 */
const CACHE_MS = 5 * 60 * 1000;
interface Hit<T> { at: number; value: Promise<T> }
function cached<T>(store: Map<string, Hit<T>>, key: string, now: number, make: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && now - hit.at < CACHE_MS) return hit.value;
  const value = make();
  store.set(key, { at: now, value });
  // A failed read must not stay cached.
  value.catch(() => { if (store.get(key)?.value === value) store.delete(key); });
  return value;
}
const docsCache = new Map<string, Hit<{ id: string; data: Data }[] | null>>();
const wordsCache = new Map<string, Hit<VocabWord[]>>();
const topicCache = new Map<string, Hit<VocabTopic | null>>();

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

/** A topic's name, order, colour and cover, or null when the document cannot be shown. */
function readHead(id: string, d: Data): Pick<VocabTopic, 'id' | 'name' | 'description' | 'level' | 'order' | 'tint' | 'image'> | null {
  const name = str(d.name, 60);
  if (!TOPIC_ID.test(id) || !name) return null;
  const image = str(d.cover_image_url, 1000);
  const description = str(d.description, 160);
  const level = str(d.level, 10);
  return {
    id,
    name,
    ...(description ? { description } : {}),
    ...(level ? { level } : {}),
    order: num(d.order, 999),
    tint: colour(d.tint),
    // An https address, or a cover uploaded in the admin panel (served by api/blog-image).
    ...(/^https:\/\//.test(image) || /^\/api\/blog-image\?id=[A-Za-z0-9]{10,40}$/.test(image) ? { image } : {}),
  };
}

function readWords(docs: Data[]): VocabWord[] {
  return docs.slice().sort(byOrder).flatMap((w) => {
    const word = str(w.word, 60);
    if (!word || !str(w.meaning)) return [];
    const warning = str(w.warning);
    const pattern = str(w.pattern, 200);
    const cefr = str(w.cefr, 2);
    const uz = str(w.uz, 200);
    // Short lists, each entry trimmed; a list with nothing in it is left out.
    const phrases = (v: unknown, max: number) => list(v).map((x) => str(x, max)).filter(Boolean).slice(0, 6);
    const lists = (['synonyms', 'antonyms', 'family', 'collocations'] as const).flatMap((k) => {
      const items = phrases(w[k], k === 'collocations' ? 80 : 60);
      return items.length ? [[k, items] as const] : [];
    });
    // The admin marks the word with *asterisks*; the app shows it in [brackets].
    const example = str(w.example).replace(/\*(.+?)\*/, '[$1]');
    return [{ word, pos: str(w.part_of_speech, 30), meaning: str(w.meaning), ...(uz ? { uz } : {}), ...Object.fromEntries(lists), example, ...(pattern ? { pattern } : {}), ...(cefr ? { cefr } : {}), ...(warning ? { warning } : {}) }];
  });
}

/**
 * One published topic of the admin model (./model.ts) in the Mini App's shape,
 * checked field by field so a half-edited document cannot break the app.
 */
function readTopic(id: string, d: Data, parts: { words: Data[]; abc: Data[]; stories: Data[]; exam: Data[] }): VocabTopic | null {
  const head = readHead(id, d);
  if (!head) return null;
  const words = readWords(parts.words);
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
    const practice = e.practice_enabled === true;
    if (!text || !practice || typeof e.id !== 'string') return [];
    const hint = str(e.hint);
    return [{ id: e.id, task: e.task_type === 'task1' ? 1 : 2, text, practice, ...(hint ? { hint } : {}) }];
  });
  const article = readArticle(d.article);
  return { ...head, words, abc, stories, exam, ...(article ? { article } : {}) };
}

/** The documents of one part of a topic, each with its id. */
async function part(topicId: string, name: string): Promise<Data[]> {
  const snap = await db().collection(VOCAB_TOPICS).doc(topicId).collection(name).get();
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
}

/** The published topic documents (one query), or null while `vocab_topics` is empty and the starter topics are shown. */
function publishedDocs(now: number) {
  return cached(docsCache, 'all', now, async () => {
    const all = await db().collection(VOCAB_TOPICS).get();
    if (all.empty) return null;
    return all.docs
      .filter((d) => d.get('status') === 'published' && d.get('schema') === VOCAB_SCHEMA)
      .map((d) => ({ id: d.id, data: d.data() as Data }));
  });
}

const byName = (a: { order: number; name: string }, b: { order: number; name: string }) => a.order - b.order || a.name.localeCompare(b.name);

/** One topic with everything in it, or null when it is not published (or has no words). */
export async function loadTopic(id: string, now = Date.now()): Promise<VocabTopic | null> {
  const docs = await publishedDocs(now);
  if (!docs) return STARTER_TOPICS.find((t) => t.id === id) ?? null;
  const doc = docs.find((d) => d.id === id);
  if (!doc) return null;
  return cached(topicCache, id, now, async () => {
    const [words, abc, stories, exam] = await Promise.all([
      part(id, VOCAB_WORDS), part(id, VOCAB_ABC), part(id, VOCAB_STORIES), part(id, VOCAB_EXAM),
    ]);
    // The words are what the topic list shows too: keep them for it.
    const topic = readTopic(id, doc.data, { words, abc, stories, exam });
    return topic && topic.words.length > 0 ? topic : null;
  });
}

/** Every topic's name, cover and words (no exercises), in order: what the topic list needs. */
export async function topicHeads(now: number): Promise<(Pick<VocabTopic, 'id' | 'name' | 'description' | 'level' | 'order' | 'tint' | 'image'> & { words: VocabWord[] })[]> {
  const docs = await publishedDocs(now);
  if (!docs) return STARTER_TOPICS;
  const read = await Promise.all(docs.map(async (d) => {
    const head = readHead(d.id, d.data);
    if (!head) return null;
    const words = await cached(wordsCache, d.id, now, async () => readWords(await part(d.id, VOCAB_WORDS)));
    return words.length ? { ...head, words } : null;
  }));
  return read.filter((t): t is NonNullable<typeof t> => !!t).sort(byName);
}

/** The learned words of a topic that still exist in it. */
export function learnedIn(view: ProgressView, topic: { id: string; words: { word: string }[] }): string[] {
  const keys = new Set(topic.words.map((w) => wordKey(w.word)));
  return (view.learned[topic.id] ?? []).filter((k) => keys.has(k));
}

export interface TopicSummary {
  id: string;
  name: string;
  description?: string;
  level?: string;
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

export async function vocabHome(who: Who, known?: ProgressView): Promise<VocabHome> {
  const [heads, view] = await Promise.all([topicHeads(Date.now()), known ?? viewOf(who)]);
  const topics = heads.map((t) => ({
    id: t.id, name: t.name, ...(t.description ? { description: t.description } : {}), ...(t.level ? { level: t.level } : {}), tint: t.tint, ...(t.image ? { image: t.image } : {}), words: t.words.length, learned: learnedIn(view, t).length,
    wordList: t.words.map((w) => w.word),
  }));
  const last = topics.find((t) => t.id === view.lastTopic);
  return { topics, continueId: last && last.learned < last.words ? last.id : null };
}

export interface TopicView extends Omit<VocabTopic, 'order' | 'exam'> {
  learned: string[];
  exam: (VocabExam & { opened: boolean })[];
}

/** One topic with the student's progress. Opening it makes it the "Continue" topic. */
export async function vocabTopic(who: Who, id: string, known?: ProgressView): Promise<TopicView | null> {
  const view = known ?? await viewOf(who);
  // The "Continue" note is saved while the topic is read, not after it.
  const remember = view.lastTopic !== id && TOPIC_ID.test(id) ? setLastTopic(who, id) : null;
  const [topic] = await Promise.all([loadTopic(id), remember]);
  if (!topic) return null;
  const opened = view.examOpened;
  return {
    id: topic.id,
    name: topic.name,
    ...(topic.description ? { description: topic.description } : {}),
    ...(topic.level ? { level: topic.level } : {}),
    tint: topic.tint,
    ...(topic.image ? { image: topic.image } : {}),
    words: topic.words,
    abc: topic.abc,
    stories: topic.stories,
    ...(topic.article ? { article: topic.article } : {}),
    learned: learnedIn(view, topic),
    exam: topic.exam.map((e) => ({ ...e, opened: opened.has(`${topic.id}:${e.id}`) })),
  };
}

/** Marks a word as learned, or not. Returns the topic's learned words, or null for an unknown topic or word. */
export async function setLearned(who: Who, topicId: string, word: string, learned: boolean): Promise<string[] | null> {
  const topic = await loadTopic(topicId);
  const key = wordKey(word);
  if (!topic || !topic.words.some((w) => wordKey(w.word) === key)) return null;
  const keys = await setLearnedKey(who, topic.id, key, learned);
  return learnedIn({ learned: { [topic.id]: keys }, lastTopic: null, examOpened: new Set() }, topic);
}

/** Remembers that an exam question of a topic was opened, for its "Tried" label. */
export async function markExamOpened(who: Who, topicId: string, examId: string): Promise<boolean> {
  const topic = await loadTopic(topicId);
  if (!topic || !topic.exam.some((e) => e.id === examId)) return false;
  await addExamOpened(who, `${topic.id}:${examId}`);
  return true;
}

/**
 * The topic list and the "Continue" topic in one answer, so the Mini App needs
 * no further request for either when the student opens Vocabulary. The topic
 * is read while the list is, not after it.
 */
export interface VocabBundle extends VocabHome {
  topic: TopicView | null;
}

export async function vocabBundle(who: Who): Promise<VocabBundle> {
  const view = await viewOf(who);
  const last = view.lastTopic;
  const [home, topic] = await Promise.all([vocabHome(who, view), last ? vocabTopic(who, last, view) : null]);
  return { ...home, topic: topic && topic.id === home.continueId ? topic : null };
}
