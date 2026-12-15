import {
  CEFR, LEVELS, PARTS_OF_SPEECH, RESERVED_SLUGS, STATUSES, TASK_TYPES, TOPIC_ID, WORD_LIST_MAX,
  type AbcQuestionDoc, type ExamQuestionDoc, type Level, type StoryBlank, type StoryDoc, type TopicDoc, type WordDoc,
} from './model.js';

/**
 * Reads what the admin panel sends to api/vocab-admin into the documents of
 * ./model.ts: right types, allowed values, sane lengths, trimmed text. A bad
 * field is a VocabError (400) that names it, never a half-saved document.
 */

export class VocabError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Raw = Record<string, unknown>;

export const asRaw = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});

const bad = (message: string) => new VocabError(400, message);

function text(v: unknown, field: string, max: number): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw bad(`${field} must be text.`);
  const s = v.trim();
  if (s.length > max) throw bad(`${field} is too long (at most ${max} characters).`);
  return s;
}

const optionalText = (v: unknown, field: string, max: number): string | null => text(v, field, max) || null;

function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string): T {
  if (typeof v === 'string' && (allowed as readonly string[]).includes(v)) return v as T;
  throw bad(`${field} must be one of: ${allowed.join(', ')}.`);
}

function int(v: unknown, field: string, min: number, max: number): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw bad(`${field} must be a whole number from ${min} to ${max}.`);
  return n;
}

function bool(v: unknown, field: string): boolean {
  if (typeof v !== 'boolean') throw bad(`${field} must be true or false.`);
  return v;
}

function textList(v: unknown, field: string, maxItems: number, maxLen: number): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw bad(`${field} must be a list.`);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    const s = text(x, field, maxLen);
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  if (out.length > maxItems) throw bad(`${field} can have at most ${maxItems} entries.`);
  return out;
}

const has = (r: Raw, k: string) => Object.prototype.hasOwnProperty.call(r, k);

/** "Work & Careers" -> "work-and-careers". */
export function slugify(name: string): string {
  return name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
}

/** The editable topic fields. `counts`, `schema` and `updated_at` belong to the server. */
export type TopicFields = Pick<TopicDoc, 'name' | 'description' | 'level' | 'order' | 'cover_image_url' | 'tint' | 'status'>;

function topicField(r: Raw, key: keyof TopicFields): TopicFields[keyof TopicFields] {
  switch (key) {
    case 'name': {
      const name = text(r.name, 'Topic name', 60);
      if (!name) throw bad('Topic name is required.');
      return name;
    }
    case 'description': return text(r.description, 'Short description', 160);
    case 'level': return oneOf<Level>(r.level, LEVELS, 'Level');
    case 'order': return int(r.order, 'Order', -9999, 9999);
    case 'cover_image_url': {
      const url = optionalText(r.cover_image_url, 'Cover image', 1000);
      // An upload from the admin panel (api/blog-image, same site) or any https picture.
      if (url && !/^https:\/\//.test(url) && !/^\/api\/blog-image\?id=[A-Za-z0-9]{10,40}$/.test(url)) {
        throw bad('Cover image must be an uploaded picture or an https:// address.');
      }
      return url;
    }
    case 'tint': {
      const tint = text(r.tint, 'Tint', 7);
      if (!/^#[0-9a-fA-F]{6}$/.test(tint)) throw bad('Tint must be a colour like #CFE8D6.');
      return tint.toUpperCase();
    }
    case 'status': return oneOf(r.status, STATUSES, 'Status');
  }
}

const TOPIC_KEYS: (keyof TopicFields)[] = ['name', 'description', 'level', 'order', 'cover_image_url', 'tint', 'status'];

/**
 * A new topic: the name is needed, everything else has a default. The id is the
 * slug, made from the name unless given. `order` stays null when none was sent:
 * the server then puts the topic first (see firstOrder in admin.ts).
 */
export function parseNewTopic(raw: unknown): { id: string; fields: Omit<TopicFields, 'order'> & { order: number | null } } {
  const r = asRaw(raw);
  const fields: Omit<TopicFields, 'order'> & { order: number | null } = {
    name: topicField(r, 'name') as string,
    description: has(r, 'description') ? (topicField(r, 'description') as string) : '',
    level: has(r, 'level') ? (topicField(r, 'level') as Level) : 'B2–C1',
    order: has(r, 'order') ? (topicField(r, 'order') as number) : null,
    cover_image_url: has(r, 'cover_image_url') ? (topicField(r, 'cover_image_url') as string | null) : null,
    tint: has(r, 'tint') ? (topicField(r, 'tint') as string) : '#E3E5EC',
    // A new topic is always a draft: it has nothing in it yet.
    status: 'draft',
  };
  const id = has(r, 'slug') ? text(r.slug, 'Slug', 60) : slugify(fields.name);
  if (!TOPIC_ID.test(id)) throw bad('Slug may use only a–z, 0–9 and "-" (at most 60).');
  // /vocabulary/review and /vocabulary/notebook are pages of their own, not topics.
  if ((RESERVED_SLUGS as readonly string[]).includes(id)) throw bad(`"${id}" is the address of a Vocabulary page. Give the topic another name or slug.`);
  return { id, fields };
}

/** A change to a topic: only the fields sent. The slug cannot change. */
export function parseTopicPatch(raw: unknown): Partial<TopicFields> {
  const r = asRaw(raw);
  if (has(r, 'slug') || has(r, 'id')) throw bad('A topic’s slug cannot change: students’ progress is kept under it.');
  const patch: Partial<TopicFields> = {};
  for (const k of TOPIC_KEYS) if (has(r, k)) (patch as Raw)[k] = topicField(r, k);
  if (!Object.keys(patch).length) throw bad('Nothing to change.');
  return patch;
}

/** Items carry their order; when it is missing the server puts the item last. */
type NoOrder<T> = Omit<T, 'order'> & { order: number | null };

const order = (r: Raw) => (has(r, 'order') && r.order !== null ? int(r.order, 'Order', 0, 9999) : null);

export function parseWord(raw: unknown): NoOrder<WordDoc> {
  const r = asRaw(raw);
  return {
    word: text(r.word, 'Word', 60),
    part_of_speech: oneOf(r.part_of_speech, PARTS_OF_SPEECH, 'Part of speech'),
    meaning: text(r.meaning, 'Meaning', 400),
    example: text(r.example, 'Example sentence', 400),
    pattern: optionalText(r.pattern, 'Grammar pattern', 200),
    cefr: r.cefr ? oneOf(r.cefr, CEFR, 'CEFR level') : null,
    warning: optionalText(r.warning, 'Warning', 400),
    uz: optionalText(r.uz, 'Uzbek translation', 200),
    synonyms: textList(r.synonyms, 'Synonyms', WORD_LIST_MAX, 60),
    antonyms: textList(r.antonyms, 'Antonyms', WORD_LIST_MAX, 60),
    family: textList(r.family, 'Word family', WORD_LIST_MAX, 60),
    collocations: textList(r.collocations, 'Collocations', WORD_LIST_MAX, 80),
    order: order(r),
  };
}

export function parseAbc(raw: unknown): NoOrder<AbcQuestionDoc> {
  const r = asRaw(raw);
  if (!Array.isArray(r.options) || r.options.length !== 3) throw bad('An ABC question has exactly 3 options.');
  const options = r.options.map((o, i) => text(o, `Option ${'ABC'[i]}`, 80)) as [string, string, string];
  const wordId = r.word_id === undefined || r.word_id === null || r.word_id === '' ? null : text(r.word_id, 'Tests word', 128);
  return {
    word_id: wordId,
    sentence: text(r.sentence, 'Sentence', 400),
    options,
    correct_index: int(r.correct_index, 'Correct answer', 0, 2) as 0 | 1 | 2,
    explanation: text(r.explanation, 'Explanation', 400),
    order: order(r),
  };
}

export function parseStory(raw: unknown): NoOrder<StoryDoc> {
  const r = asRaw(raw);
  if (r.blanks !== undefined && !Array.isArray(r.blanks)) throw bad('Blanks must be a list.');
  const blanks: StoryBlank[] = ((r.blanks as unknown[] | undefined) ?? []).map((b) => {
    const x = asRaw(b);
    return {
      index: int(x.index, 'Blank number', 1, 50),
      correct_answer: text(x.correct_answer, 'Correct answer', 80),
      wrong_options: textList(x.wrong_options, 'Wrong options', 5, 80),
    };
  });
  if (new Set(blanks.map((b) => b.index)).size !== blanks.length) throw bad('Each blank number may appear only once.');
  return {
    title: text(r.title, 'Title', 120),
    text: text(r.text, 'Story text', 4000),
    blanks: blanks.sort((a, b) => a.index - b.index),
    order: order(r),
  };
}

export function parseExam(raw: unknown): NoOrder<ExamQuestionDoc> {
  const r = asRaw(raw);
  return {
    task_type: oneOf(r.task_type, TASK_TYPES, 'Task type'),
    prompt: text(r.prompt, 'Prompt', 2000),
    practice_enabled: bool(r.practice_enabled, 'Relax mode'),
    hint: optionalText(r.hint, 'Hint', 300),
    target_words: textList(r.target_words, 'Target words', 20, 60),
    order: order(r),
  };
}
