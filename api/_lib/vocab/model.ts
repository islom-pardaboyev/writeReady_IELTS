import type { Timestamp } from 'firebase-admin/firestore';
import type { Article } from './article.js';

/**
 * The Vocabulary data the admin panel edits (Admin -> Vocabulary), as laid out
 * in the design handoff "WriteReady Admin — Vocabulary Section" (Data model).
 *
 * Firestore, not SQL, so each "table" is a collection:
 *
 *   vocab_topics/{topicId}                       Topic
 *   vocab_topics/{topicId}/vocab_words/{id}      Word
 *   vocab_topics/{topicId}/vocab_abc/{id}        AbcQuestion
 *   vocab_topics/{topicId}/vocab_stories/{id}    Story, with its StoryBlanks inside as `blanks`
 *   vocab_topics/{topicId}/vocab_exam/{id}       ExamQuestion
 *
 * `topic_id` / `story_id` from the handoff are the parent document, so they are
 * not stored again. StoryBlanks live in their story: they come from the
 * story's {1}, {2}, … and are always saved together with it.
 *
 * The subcollection names carry a `vocab_` prefix so a collection-group query
 * (all words of all topics) can never pick up another feature's `words`.
 *
 * Every write goes through api/vocab-admin (Admin SDK), which checks the
 * Validation rules; firestore.rules lets the admin read, never write.
 * The Mini App reads only topics with status "published".
 */

export const VOCAB_TOPICS = 'vocab_topics';
export const VOCAB_WORDS = 'vocab_words';
export const VOCAB_ABC = 'vocab_abc';
export const VOCAB_STORIES = 'vocab_stories';
export const VOCAB_EXAM = 'vocab_exam';

/** Raised by api/_lib/vocab/migrate.ts; topics without it are the old one-document format. */
export const VOCAB_SCHEMA = 2;

export const LEVELS = ['B1', 'B2–C1', 'C1+'] as const;
export type Level = (typeof LEVELS)[number];

export const STATUSES = ['draft', 'published'] as const;
export type TopicStatus = (typeof STATUSES)[number];

export const PARTS_OF_SPEECH = ['verb', 'noun', 'adj', 'adverb', 'phrase', 'collocation'] as const;
export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number];

/** A word's or collocation's own level (a topic's overall level is LEVELS). */
export const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type Cefr = (typeof CEFR)[number];

/** How the AI is told to choose it. */
export const CEFR_RUBRIC = 'cefr: the CEFR level (A1, A2, B1, B2, C1 or C2) at which a learner of English typically learns this word or phrase in the meaning given, graded as strictly as the Cambridge English Vocabulary Profile. Judge the meaning used, not only how common the spelling is.';

export const TASK_TYPES = ['task1', 'task2'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

/** How many of each a topic needs before it can be published ("Ready to publish"). */
export const PUBLISH_MINIMUMS = { words: 10, abc: 5, stories: 1, exam: 1 } as const;

/** A topic id is a short slug, fixed once the topic exists: students' progress is keyed by it. */
export const TOPIC_ID = /^[a-z0-9-]{1,60}$/;

/** Addresses of the website's own Vocabulary pages (/vocabulary/review, /vocabulary/notebook): no topic may use them as its slug. */
export const RESERVED_SLUGS = ['review', 'notebook'] as const;

/** The most entries in each of a word's synonyms, antonyms, family and collocations lists. */
export const WORD_LIST_MAX = 6;

export interface TopicCounts {
  words: number;
  abc: number;
  stories: number;
  exam: number;
}

/** vocab_topics/{id}. The id is the slug. */
export interface TopicDoc {
  name: string;
  slug: string;
  description: string;
  level: Level;
  order: number;
  /** "/api/blog-image?id=…" (uploaded in the admin panel, same site) or an https:// address. */
  cover_image_url: string | null;
  /** Background of the thumbnail, and of the whole tile when there is no cover. "#RRGGBB". */
  tint: string;
  status: TopicStatus;
  /**
   * How many of each the topic holds. Kept by the API on every write, so the
   * list page and the publish checklist need no read of the subcollections.
   */
  counts: TopicCounts;
  /** The topic's reading text (./article.ts). Optional: a topic without one just has no Article tab. */
  article?: Article;
  schema: typeof VOCAB_SCHEMA;
  updated_at: Timestamp;
}

/** vocab_topics/{topicId}/vocab_words/{id} */
export interface WordDoc {
  word: string;
  part_of_speech: PartOfSpeech;
  meaning: string;
  /** The target word wrapped in *asterisks*, exactly once: "Overfishing has *depleted* stocks." */
  example: string;
  /** How the word sits in a sentence: "contribute to + noun / -ing". Words written before it have none. */
  pattern: string | null;
  /** Words written before levels have none. */
  cefr: Cefr | null;
  warning: string | null;
  /**
   * Extra teaching fields, all optional: words written before them have none, and the
   * website hides a block whose field is empty. `uz` is the Uzbek translation, the
   * lists are short phrases (at most WORD_LIST_MAX each).
   */
  uz?: string | null;
  synonyms?: string[];
  antonyms?: string[];
  /** Other forms of the word with their part of speech: "vulnerability (noun)". */
  family?: string[];
  /** Phrases the word starts or sits in: "highly vulnerable". Build collocations (phase 2) uses their first word. */
  collocations?: string[];
  order: number;
}

/** vocab_topics/{topicId}/vocab_abc/{id} */
export interface AbcQuestionDoc {
  /** The word this question tests (a vocab_words id in the same topic), or null. */
  word_id: string | null;
  /** Contains "___" where the answer goes. */
  sentence: string;
  options: [string, string, string];
  correct_index: 0 | 1 | 2;
  /** Shown after the student answers. */
  explanation: string;
  order: number;
}

/** One StoryBlank, inside its story. `index` matches {index} in the story text. */
export interface StoryBlank {
  index: number;
  correct_answer: string;
  wrong_options: string[];
}

/** vocab_topics/{topicId}/vocab_stories/{id} */
export interface StoryDoc {
  title: string;
  /** Contains {1}, {2}, … for the blanks. */
  text: string;
  blanks: StoryBlank[];
  order: number;
}

/** vocab_topics/{topicId}/vocab_exam/{id} */
export interface ExamQuestionDoc {
  task_type: TaskType;
  prompt: string;
  practice_enabled: boolean;
  hint: string | null;
  /** The words the AI looks for in the student's answer. */
  target_words: string[];
  order: number;
}

/** The documents as the API sends them: each with its id, timestamps as ISO strings. */
export type WithId<T> = T & { id: string };
/** The article is read on its own (topic.get), so the topic list does not carry it. */
export type Topic = WithId<Omit<TopicDoc, 'updated_at' | 'article'> & { updated_at: string | null; /** The topic has a reading article (the text itself is not in the list). */ has_article: boolean }>;
export type Word = WithId<WordDoc>;
export type AbcQuestion = WithId<AbcQuestionDoc>;
export type Story = WithId<StoryDoc>;
export type ExamQuestion = WithId<ExamQuestionDoc>;
