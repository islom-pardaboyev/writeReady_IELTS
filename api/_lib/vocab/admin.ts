import { FieldValue, type DocumentReference, type Firestore, type Timestamp } from 'firebase-admin/firestore';
import {
  VOCAB_ABC, VOCAB_EXAM, VOCAB_SCHEMA, VOCAB_STORIES, VOCAB_TOPICS, VOCAB_WORDS,
  type AbcQuestion, type ExamQuestion, type Story, type Topic, type TopicCounts, type TopicDoc, type Word,
} from './model.js';
import { ArticleError, cleanArticle, readArticle, type Article } from './article.js';
import { VocabError, parseAbc, parseExam, parseNewTopic, parseStory, parseTopicPatch, parseWord } from './parse.js';

/**
 * What api/vocab-admin does in Firestore for Admin -> Vocabulary. Every write
 * is one transaction that also keeps the topic's `counts` and `updated_at`
 * right, so the list page never has to count the subcollections itself.
 *
 * The Firestore is passed in, so the same code runs against a fake in checks.
 */

/** The four kinds of item under a topic, by the key they have in `counts`. */
export const ITEM_KINDS = { words: VOCAB_WORDS, abc: VOCAB_ABC, stories: VOCAB_STORIES, exam: VOCAB_EXAM } as const;
export type ItemKind = keyof typeof ITEM_KINDS;
export const isItemKind = (v: unknown): v is ItemKind => typeof v === 'string' && Object.prototype.hasOwnProperty.call(ITEM_KINDS, v);

const PARSERS = { words: parseWord, abc: parseAbc, stories: parseStory, exam: parseExam } as const;

type Item = Word | AbcQuestion | Story | ExamQuestion;

const topics = (fs: Firestore) => fs.collection(VOCAB_TOPICS);

function topicOut(id: string, d: Record<string, unknown>): Topic {
  const { updated_at, article, ...rest } = d as unknown as TopicDoc;
  return { id, ...rest, has_article: !!article && typeof article === 'object', updated_at: (updated_at as Timestamp | undefined)?.toDate?.().toISOString() ?? null };
}

const notFound = (what: string) => new VocabError(404, `${what} was not found. It may have been deleted; please reload.`);

// ── Topics ───────────────────────────────────────────────────────────────

export interface TopicList {
  topics: Topic[];
  /** Sums for the four stat cards. */
  totals: TopicCounts & { topics: number };
  /** Topics still in the old one-document format: run scripts/migrate-vocab.ts. */
  legacy: string[];
}

export async function listTopics(fs: Firestore): Promise<TopicList> {
  const snap = await topics(fs).get();
  const list: Topic[] = [];
  const legacy: string[] = [];
  for (const d of snap.docs) {
    if (d.get('schema') === VOCAB_SCHEMA) list.push(topicOut(d.id, d.data()));
    else legacy.push(d.id);
  }
  list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const totals = { topics: list.length, words: 0, abc: 0, stories: 0, exam: 0 };
  for (const t of list) {
    totals.words += t.counts.words;
    totals.abc += t.counts.abc;
    totals.stories += t.counts.stories;
    totals.exam += t.counts.exam;
  }
  return { topics: list, totals, legacy };
}

export interface TopicFull {
  topic: Topic;
  words: Word[];
  abc: AbcQuestion[];
  stories: Story[];
  exam: ExamQuestion[];
  /** Null when the topic has no article yet. */
  article: Article | null;
}

async function itemsOf<T extends Item>(ref: DocumentReference, kind: ItemKind): Promise<T[]> {
  const snap = await ref.collection(ITEM_KINDS[kind]).orderBy('order').get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}

export async function getTopic(fs: Firestore, topicId: string): Promise<TopicFull> {
  const ref = topics(fs).doc(topicId);
  const snap = await ref.get();
  if (!snap.exists || snap.get('schema') !== VOCAB_SCHEMA) throw notFound('This topic');
  const [words, abc, stories, exam] = await Promise.all([
    itemsOf<Word>(ref, 'words'), itemsOf<AbcQuestion>(ref, 'abc'), itemsOf<Story>(ref, 'stories'), itemsOf<ExamQuestion>(ref, 'exam'),
  ]);
  return { topic: topicOut(snap.id, snap.data()!), words, abc, stories, exam, article: readArticle(snap.get('article')) };
}

/** One place before the first topic, so a new topic shows at the top of the list and of the app. Reordering renumbers from 1 again. */
async function firstOrder(fs: Firestore): Promise<number> {
  const snap = await topics(fs).orderBy('order').limit(1).get();
  const lowest = snap.docs[0]?.get('order');
  return typeof lowest === 'number' ? lowest - 1 : 1;
}

export async function createTopic(fs: Firestore, raw: unknown): Promise<Topic> {
  const { id, fields } = parseNewTopic(raw);
  const order = fields.order ?? (await firstOrder(fs));
  const ref = topics(fs).doc(id);
  await fs.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) throw new VocabError(409, `A topic with the slug "${id}" already exists. Pick another name or slug.`);
    tx.set(ref, {
      ...fields,
      order,
      slug: id,
      counts: { words: 0, abc: 0, stories: 0, exam: 0 },
      schema: VOCAB_SCHEMA,
      updated_at: FieldValue.serverTimestamp(),
    });
  });
  return topicOut(id, (await ref.get()).data()!);
}

export async function updateTopic(fs: Firestore, topicId: string, raw: unknown): Promise<Topic> {
  const patch = parseTopicPatch(raw);
  const ref = topics(fs).doc(topicId);
  await fs.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('schema') !== VOCAB_SCHEMA) throw notFound('This topic');
    tx.update(ref, { ...patch, updated_at: FieldValue.serverTimestamp() });
  });
  return topicOut(topicId, (await ref.get()).data()!);
}

/** Deletes the topic with everything in it. Students' learned words for it stay on bot_users, unused. */
export async function deleteTopic(fs: Firestore, topicId: string): Promise<void> {
  const ref = topics(fs).doc(topicId);
  if (!(await ref.get()).exists) throw notFound('This topic');
  await fs.recursiveDelete(ref);
}

/** Every topic id in its new place: order becomes 1, 2, 3, … (the list page's drag and drop). */
export async function reorderTopics(fs: Firestore, ids: unknown): Promise<void> {
  const list = idList(ids);
  const refs = list.map((id) => topics(fs).doc(id));
  await fs.runTransaction(async (tx) => {
    const snaps = refs.length ? await tx.getAll(...refs) : [];
    if (snaps.some((s) => !s.exists)) throw notFound('One of the topics');
    refs.forEach((ref, i) => tx.update(ref, { order: i + 1 }));
  });
}

// ── Words, ABC questions, stories, exam questions ─────────────────────────

function idList(v: unknown): string[] {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 128)) {
    throw new VocabError(400, 'ids must be a list of ids.');
  }
  if (new Set(v).size !== v.length) throw new VocabError(400, 'ids has the same id twice.');
  if (v.length > 500) throw new VocabError(400, 'Too many ids at once.');
  return v as string[];
}

function itemId(v: unknown): string {
  if (typeof v !== 'string' || !/^[\w-]{1,128}$/.test(v)) throw new VocabError(400, 'id is missing.');
  return v;
}

const LABEL: Record<ItemKind, string> = { words: 'This word', abc: 'This ABC question', stories: 'This story', exam: 'This exam question' };

export async function createItem(fs: Firestore, topicId: string, kind: ItemKind, raw: unknown): Promise<Item> {
  const { order, ...data } = PARSERS[kind](raw);
  const topicRef = topics(fs).doc(topicId);
  const ref = topicRef.collection(ITEM_KINDS[kind]).doc();
  let saved: Record<string, unknown> = {};
  await fs.runTransaction(async (tx) => {
    const topic = await tx.get(topicRef);
    if (!topic.exists || topic.get('schema') !== VOCAB_SCHEMA) throw notFound('This topic');
    await checkWordLink(tx, topicRef, data);
    const counts = topic.get('counts') as TopicCounts;
    saved = { ...data, order: order ?? counts[kind] + 1 };
    tx.set(ref, saved);
    tx.update(topicRef, { [`counts.${kind}`]: FieldValue.increment(1), updated_at: FieldValue.serverTimestamp() });
  });
  return { id: ref.id, ...saved } as Item;
}

/** Replaces an item with what was sent; its order stays unless one is given. */
export async function updateItem(fs: Firestore, topicId: string, kind: ItemKind, id: unknown, raw: unknown): Promise<Item> {
  const { order, ...data } = PARSERS[kind](raw);
  const topicRef = topics(fs).doc(topicId);
  const ref = topicRef.collection(ITEM_KINDS[kind]).doc(itemId(id));
  let saved: Record<string, unknown> = {};
  await fs.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound(LABEL[kind]);
    await checkWordLink(tx, topicRef, data);
    saved = { ...data, order: order ?? snap.get('order') };
    tx.set(ref, saved);
    tx.update(topicRef, { updated_at: FieldValue.serverTimestamp() });
  });
  return { id: ref.id, ...saved } as Item;
}

/** Deleting a word unlinks the ABC questions that tested it; they stay. */
export async function deleteItem(fs: Firestore, topicId: string, kind: ItemKind, id: unknown): Promise<void> {
  const topicRef = topics(fs).doc(topicId);
  const ref = topicRef.collection(ITEM_KINDS[kind]).doc(itemId(id));
  await fs.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound(LABEL[kind]);
    const linked = kind === 'words' ? await tx.get(topicRef.collection(VOCAB_ABC).where('word_id', '==', ref.id)) : null;
    linked?.docs.forEach((d) => tx.update(d.ref, { word_id: null }));
    tx.delete(ref);
    tx.update(topicRef, { [`counts.${kind}`]: FieldValue.increment(-1), updated_at: FieldValue.serverTimestamp() });
  });
}

export async function reorderItems(fs: Firestore, topicId: string, kind: ItemKind, ids: unknown): Promise<void> {
  const list = idList(ids);
  const topicRef = topics(fs).doc(topicId);
  const refs = list.map((id) => topicRef.collection(ITEM_KINDS[kind]).doc(id));
  await fs.runTransaction(async (tx) => {
    const snaps = refs.length ? await tx.getAll(...refs) : [];
    if (snaps.some((s) => !s.exists)) throw notFound(`One of the ${kind === 'abc' ? 'ABC questions' : kind === 'exam' ? 'exam questions' : kind}`);
    refs.forEach((ref, i) => tx.update(ref, { order: i + 1 }));
    tx.update(topicRef, { updated_at: FieldValue.serverTimestamp() });
  });
}

/** An ABC question may only point at a word of its own topic. */
async function checkWordLink(tx: FirebaseFirestore.Transaction, topicRef: DocumentReference, data: Record<string, unknown>) {
  const wordId = data.word_id;
  if (typeof wordId !== 'string') return;
  const word = await tx.get(topicRef.collection(VOCAB_WORDS).doc(wordId));
  if (!word.exists) throw new VocabError(400, 'The word this question tests is not in this topic.');
}

// ── A whole topic at once (@writeready_bot, api/_lib/vocabBot) ────────────

export interface TopicImport {
  /** Goes through parseNewTopic like a topic made in the panel; it starts as a draft. */
  topic: Record<string, unknown>;
  words: Record<string, unknown>[];
  /** `word` is an index into `words`, or null. */
  abc: (Record<string, unknown> & { word: number | null })[];
  stories: Record<string, unknown>[];
  exam: Record<string, unknown>[];
  /** Already checked by cleanArticle. */
  article?: Article | null;
}

/**
 * Writes a new topic with all its items in one batch, so a failure leaves
 * nothing half made. Every item goes through the same parser as the panel's
 * saves. If the slug is taken, "-2", "-3", … is added.
 */
export async function importTopic(fs: Firestore, input: TopicImport): Promise<Topic> {
  const parsed = parseNewTopic(input.topic);
  let id = parsed.id;
  for (let n = 2; (await topics(fs).doc(id).get()).exists; n++) {
    if (n > 50) throw new VocabError(409, 'Too many topics with this name already.');
    id = `${parsed.id.slice(0, 56)}-${n}`;
  }
  const topicRef = topics(fs).doc(id);
  const batch = fs.batch();
  const wordIds = input.words.map(() => topicRef.collection(VOCAB_WORDS).doc().id);
  input.words.forEach((w, i) => {
    const { order: _, ...data } = parseWord(w);
    batch.set(topicRef.collection(VOCAB_WORDS).doc(wordIds[i]), { ...data, order: i + 1 });
  });
  input.abc.forEach(({ word, ...q }, i) => {
    const { order: _, ...data } = parseAbc({ ...q, word_id: word === null ? null : wordIds[word] ?? null });
    batch.set(topicRef.collection(VOCAB_ABC).doc(), { ...data, order: i + 1 });
  });
  input.stories.forEach((st, i) => {
    const { order: _, ...data } = parseStory(st);
    batch.set(topicRef.collection(VOCAB_STORIES).doc(), { ...data, order: i + 1 });
  });
  input.exam.forEach((e, i) => {
    const { order: _, ...data } = parseExam(e);
    batch.set(topicRef.collection(VOCAB_EXAM).doc(), { ...data, order: i + 1 });
  });
  batch.create(topicRef, {
    ...parsed.fields,
    order: parsed.fields.order ?? (await firstOrder(fs)),
    ...(input.article ? { article: input.article } : {}),
    slug: id,
    counts: { words: input.words.length, abc: input.abc.length, stories: input.stories.length, exam: input.exam.length },
    schema: VOCAB_SCHEMA,
    updated_at: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return topicOut(id, (await topicRef.get()).data()!);
}

// ── The article ──────────────────────────────────────────────────────────

/** The topic's words as written, for the article's checks and for the AI. */
export async function topicWords(fs: Firestore, topicId: string): Promise<{ name: string; words: Word[] }> {
  const ref = topics(fs).doc(topicId);
  const snap = await ref.get();
  if (!snap.exists || snap.get('schema') !== VOCAB_SCHEMA) throw notFound('This topic');
  return { name: String(snap.get('name') ?? ''), words: await itemsOf<Word>(ref, 'words') };
}

/** Stores an article (from the panel's editor, or just written by the AI) after checking it against the topic's words. */
export async function saveArticle(fs: Firestore, topicId: string, raw: unknown, options: { autoMark?: boolean } = {}): Promise<{ article: Article; notes: string[] }> {
  const { words } = await topicWords(fs, topicId);
  let clean;
  try {
    clean = cleanArticle(raw, words.map((w) => w.word), options);
  } catch (e) {
    if (e instanceof ArticleError) throw new VocabError(400, e.message);
    throw e;
  }
  await topics(fs).doc(topicId).update({ article: clean.article, updated_at: FieldValue.serverTimestamp() });
  return clean;
}

export async function deleteArticle(fs: Firestore, topicId: string): Promise<void> {
  const ref = topics(fs).doc(topicId);
  const snap = await ref.get();
  if (!snap.exists || snap.get('schema') !== VOCAB_SCHEMA) throw notFound('This topic');
  await ref.update({ article: FieldValue.delete(), updated_at: FieldValue.serverTimestamp() });
}
