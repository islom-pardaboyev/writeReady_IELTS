/**
 * A Vocabulary topic as the Telegram Mini App shows it (src/components/miniapp/).
 * The admin's data model is ./model.ts; ./store.ts reads it into this shape.
 * Until `vocab_topics` has any document, the starter topics in ./starter.ts
 * are shown.
 */

import type { Article } from './article.js';

export type { Article };

export interface VocabWord {
  word: string;
  /** Part of speech, as shown: "verb", "adj", "noun · plural". */
  pos: string;
  meaning: string;
  /** The Uzbek translation. Optional, like the lists below: a block with nothing in it is not shown. */
  uz?: string;
  synonyms?: string[];
  antonyms?: string[];
  /** "vulnerability (noun)" */
  family?: string[];
  collocations?: string[];
  /** The example sentence, with the word as it appears there in square brackets: "Overfishing has [depleted] stocks." */
  example: string;
  /** The grammar pattern: "contribute to + noun / -ing". Optional. */
  pattern?: string;
  /** CEFR level: "B2", "C1". Optional. */
  cefr?: string;
  /** A common mistake with the word. Optional. */
  warning?: string;
}

/** "Choose the best word": `sentence` has "___" where the word goes. */
export interface VocabAbc {
  sentence: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  explain: string;
}

/** A short story with drop-down blanks: `text` has "{}" for each blank, in order. */
export interface VocabStory {
  title: string;
  text: string;
  blanks: { options: string[]; answer: number }[];
}

/** An exam question on this topic, opened in Relax mode. */
export interface VocabExam {
  id: string;
  task: 1 | 2;
  text: string;
  practice: boolean;
  hint?: string;
}

export interface VocabTopic {
  id: string;
  name: string;
  /** One line on what the topic covers, and its level (B1, B2–C1, C1+). Optional: the starter topics have neither. */
  description?: string;
  level?: string;
  /** Sort order on the topics screen, smallest first. */
  order: number;
  /** Background behind the picture, and the whole tile when there is no picture. */
  tint: string;
  /** Picture URL. Optional. */
  image?: string;
  words: VocabWord[];
  abc: VocabAbc[];
  stories: VocabStory[];
  exam: VocabExam[];
  /** The reading text that uses the words (./article.ts). Topics without one have no Article tab. */
  article?: Article;
}

/** The key a learned word is stored under: the word, lower case. */
export const wordKey = (word: string) => word.trim().toLowerCase();
