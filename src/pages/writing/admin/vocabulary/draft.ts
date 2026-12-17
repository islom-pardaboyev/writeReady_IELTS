import type { AbcQuestion, ExamQuestion, Story, Topic, Word } from "@shared/vocab/model";
import type { ItemInput, ItemKind, TopicFull, TopicInput, VocabApi } from "./api";

/**
 * The topic editor edits a local copy (the draft) and "Save changes" sends
 * only what differs from the last saved copy (the base): the topic's changed
 * fields, then per kind the deleted, new and changed items. Words go before
 * ABC questions, so a question that tests a word added in the same edit gets
 * that word's real id.
 *
 * Each step that succeeds is written into the base and the draft at once, so
 * after a failure (network, a server check) nothing is sent twice: Save again
 * sends only what is left.
 */

/** Ids of items not saved yet. */
export const NEW_PREFIX = "new:";
export const isNew = (id: string) => id.startsWith(NEW_PREFIX);

/** The tile colours of the design, given to new topics in turn. */
export const TINTS = ["#CFE8D6", "#DCE3FB", "#E4DDFB", "#FBDDE0", "#FBEBD0", "#E3E5EC"];
let newCounter = 0;
export const newId = () => `${NEW_PREFIX}${++newCounter}`;

/** A story blank while editing: the wrong options stay the text the admin typed ("a, b"). */
export interface BlankDraft {
  index: number;
  correct_answer: string;
  wrong_text: string;
}
export type StoryDraft = Omit<Story, "blanks"> & { blanks: BlankDraft[] };

export type TopicFields = Pick<Topic, "name" | "description" | "level" | "order" | "cover_image_url" | "tint" | "status">;

export interface Draft {
  topic: TopicFields;
  words: Word[];
  abc: AbcQuestion[];
  stories: StoryDraft[];
  exam: ExamQuestion[];
}

const TOPIC_KEYS: (keyof TopicFields)[] = ["name", "description", "level", "order", "cover_image_url", "tint", "status"];

/** The {1}, {2}, … in a story's text, each once, in number order. */
export function blankNumbers(text: string): number[] {
  const seen = new Set<number>();
  for (const m of text.matchAll(/\{(\d{1,2})\}/g)) {
    const n = Number(m[1]);
    if (n >= 1) seen.add(n);
  }
  return [...seen].sort((a, b) => a - b);
}

const splitWrong = (text: string) => text.split(",").map((s) => s.trim()).filter(Boolean);

function storyToDraft(s: Story): StoryDraft {
  return { ...s, blanks: s.blanks.map((b) => ({ index: b.index, correct_answer: b.correct_answer, wrong_text: b.wrong_options.join(", ") })) };
}

/** What is saved for a story: one blank per {n} in the text, nothing for numbers no longer there. */
function storyOut(s: StoryDraft): ItemInput<"stories"> {
  const byIndex = new Map(s.blanks.map((b) => [b.index, b]));
  return {
    title: s.title,
    text: s.text,
    order: s.order,
    blanks: blankNumbers(s.text).map((index) => {
      const b = byIndex.get(index);
      return { index, correct_answer: b?.correct_answer.trim() ?? "", wrong_options: splitWrong(b?.wrong_text ?? "") };
    }),
  };
}

export function draftOf(full: TopicFull): Draft {
  const t = full.topic;
  return {
    topic: { name: t.name, description: t.description, level: t.level, order: t.order, cover_image_url: t.cover_image_url, tint: t.tint, status: t.status },
    words: full.words,
    abc: full.abc,
    stories: full.stories.map(storyToDraft),
    exam: full.exam,
  };
}

/** The item as it is sent, with its place in the list as its order. */
function payload(kind: ItemKind, item: Word | AbcQuestion | StoryDraft | ExamQuestion, index: number): ItemInput<ItemKind> {
  const { id: _id, ...rest } = item;
  void _id;
  const withOrder = { ...rest, order: index + 1 };
  return kind === "stories" ? storyOut(withOrder as StoryDraft) : (withOrder as ItemInput<ItemKind>);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A saved item compares by the order the server holds, not by its place in
 * the list: after a delete the others keep 2, 3, … until they are saved, and
 * saving renumbers them 1, 2, … so no two items share an order.
 */
const storedIndex = (item: { order: number }) => item.order - 1;

const KINDS: ItemKind[] = ["words", "abc", "stories", "exam"];

function topicPatch(draft: Draft, base: Draft): TopicInput {
  const patch: TopicInput = {};
  for (const k of TOPIC_KEYS) if (!same(draft.topic[k], base.topic[k])) (patch as Record<string, unknown>)[k] = draft.topic[k];
  return patch;
}

/** How many saves "Save changes" would make. 0 means nothing to save. */
export function pendingChanges(draft: Draft, base: Draft): number {
  let n = Object.keys(topicPatch(draft, base)).length ? 1 : 0;
  for (const kind of KINDS) {
    const baseItems = base[kind] as { id: string; order: number }[];
    const items = draft[kind] as { id: string; order: number }[];
    const keep = new Set(items.map((i) => i.id));
    n += baseItems.filter((b) => !keep.has(b.id)).length;
    items.forEach((item, i) => {
      if (isNew(item.id)) return void n++;
      const j = baseItems.findIndex((b) => b.id === item.id);
      if (j < 0 || !same(payload(kind, item as never, i), payload(kind, baseItems[j] as never, storedIndex(baseItems[j])))) n++;
    });
  }
  return n;
}

export interface SaveProgress {
  base: Draft;
  draft: Draft;
}

/**
 * Sends the changes one by one. `onStep` gets the new base and draft after
 * each saved step, so the page keeps them even when a later step throws.
 * Returns the topic as the server last answered it, when it changed.
 */
export async function saveDraft(
  api: VocabApi,
  topicId: string,
  start: SaveProgress,
  onStep: (p: SaveProgress) => void,
): Promise<Topic | null> {
  let { base, draft } = start;
  let savedTopic: Topic | null = null;
  const step = (next: SaveProgress) => {
    base = next.base;
    draft = next.draft;
    onStep(next);
  };

  const patch = topicPatch(draft, base);
  if (Object.keys(patch).length) {
    savedTopic = await api.updateTopic(topicId, patch);
    step({ base: { ...base, topic: { ...base.topic, ...patch } }, draft });
  }

  for (const kind of KINDS) {
    // Deleted.
    const keep = new Set((draft[kind] as { id: string }[]).map((i) => i.id));
    for (const gone of (base[kind] as { id: string }[]).filter((b) => !keep.has(b.id))) {
      await api.deleteItem(topicId, kind, gone.id);
      step({ base: { ...base, [kind]: (base[kind] as { id: string }[]).filter((b) => b.id !== gone.id) }, draft });
    }

    // New and changed, in list order.
    const items = draft[kind] as (Word | AbcQuestion | StoryDraft | ExamQuestion)[];
    for (let i = 0; i < items.length; i++) {
      const item = (draft[kind] as typeof items)[i];
      const baseItems = base[kind] as typeof items;
      const body = payload(kind, item, i);
      if (isNew(item.id)) {
        const saved = await api.createItem(topicId, kind, body as never);
        const savedDraft = kind === "stories" ? { ...(item as StoryDraft), id: saved.id, order: i + 1 } : { ...saved };
        const replace = (list: typeof items) => list.map((x) => (x.id === item.id ? savedDraft : x));
        let nextDraft: Draft = { ...draft, [kind]: replace(draft[kind] as typeof items) };
        // A question still pointing at the word's temporary id now points at the real one.
        if (kind === "words") nextDraft = { ...nextDraft, abc: nextDraft.abc.map((q) => (q.word_id === item.id ? { ...q, word_id: saved.id } : q)) };
        step({ base: { ...base, [kind]: [...baseItems, savedDraft] }, draft: nextDraft });
        continue;
      }
      const j = baseItems.findIndex((b) => b.id === item.id);
      if (j >= 0 && same(body, payload(kind, baseItems[j], storedIndex(baseItems[j])))) continue;
      const answer = await api.updateItem(topicId, kind, item.id, body as never);
      // The server fills a word's level when it was left on Auto.
      const level = kind === "words" ? (answer as Partial<Word> | undefined)?.cefr : undefined;
      const savedItem = { ...item, order: i + 1, ...(level ? { cefr: level } : {}) };
      step({
        base: { ...base, [kind]: baseItems.map((b) => (b.id === item.id ? savedItem : b)) },
        draft: { ...draft, [kind]: (draft[kind] as typeof items).map((x) => (x.id === item.id ? savedItem : x)) },
      });
    }
    // The base in the draft's order, so a later compare sees the same positions.
    const order = new Map((draft[kind] as { id: string }[]).map((x, i) => [x.id, i]));
    step({ base: { ...base, [kind]: (base[kind] as { id: string }[]).slice().sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)) }, draft });
  }
  return savedTopic;
}
