import Anthropic from '@anthropic-ai/sdk';
import { CEFR, CEFR_RUBRIC, LEVELS, PARTS_OF_SPEECH, PUBLISH_MINIMUMS, WORD_LIST_MAX, type Cefr, type Level, type PartOfSpeech } from '../vocab/model.js';
import { parseAbc, parseExam, parseStory, parseWord } from '../vocab/parse.js';

/**
 * Writes a whole vocabulary topic from its name: the words, the ABC
 * questions, a fill-in story and IELTS Task 2 questions, in the shape
 * api/_lib/vocab/model.ts stores. @writeready_bot calls it (./bot.ts) when
 * the admin sends a topic name and a cover picture.
 *
 * One call to Claude Sonnet 5.5 per topic. The picture is only the cover and
 * is not sent to the AI, so it costs nothing. VOCAB_BOT_MODEL changes the model.
 */

const DEFAULT_MODEL = 'claude-sonnet-5-5';
export const model = () => (process.env.VOCAB_BOT_MODEL ?? '').trim() || DEFAULT_MODEL;

/** Sonnet 5.5's price per million tokens, for the cost line under each topic. */
const PRICE = { input: 2, output: 10 };

/** How much the AI writes. Over the publish minimums, so the admin can delete weak items and still publish. */
export const TARGET = { words: 12, abc: 8, stories: 1, exam: 2 } as const;

const SYSTEM = `You write vocabulary lessons for WriteReady, an IELTS Writing practice app used mostly by students in Uzbekistan aiming for Band 6.5 to 7.5. A lesson is one topic. In the app a student reads the words, answers ABC questions, fills the blanks of a short story, and then writes an IELTS Task 2 essay that should use the words.

Write everything in English (British spelling). Plain, exact language a B1–B2 learner understands. No emojis.

You get the topic name. Return:

description: one short line (at most 120 characters) saying what the topic covers, e.g. "Words for jobs, careers and the modern workplace."

level: the level of most of the words: "B1", "B2–C1" or "C1+".

words: exactly ${TARGET.words} items, the words and phrases a Band 7 essay on this topic needs. Mix the kinds: mostly verbs, nouns and adjectives, plus at least 3 collocations or phrases (e.g. "pose a threat", "a growing concern").
Choose them by these rules:
- On this topic: every item belongs to this topic. Leave out words that would fit any essay.
- Academic: words an educated writer naturally uses in formal academic writing. No slang, idioms or conversational phrases.
- Useful, not impressive: never pick a word only because it looks advanced; prefer the precise, common academic word to a rare one. Avoid words every student already knows (good, important, problem).
- No repeats of meaning: no two items that mean the same or nearly the same thing (e.g. not both "mitigate" and "alleviate").
- Usable: a student can put it into a Task 2 essay on this topic without forcing it.
Each item has:
- word: the word or phrase in its base form, lower case unless it is a name.
- part_of_speech: one of verb, noun, adj, adverb, phrase, collocation.
- ${CEFR_RUBRIC}
- meaning: one clear sentence, at most 25 words, without using the word itself.
- uz: the natural Uzbek for the word in the sense it has in your example sentence, not each word translated one by one: give what a fluent speaker would say for the idea ("vulnerable" is "himoyasiz, zaif"; "a marked decline" is "sezilarli pasayish", not "belgilangan pasayish"). Latin script only, never Cyrillic, and no Russian or English words unless Uzbek really uses that word. One to three short renderings separated by commas, the most common first. No explanation, no brackets: the English meaning explains. Never empty, never a copy of the English.
- synonyms: up to 4 English words or phrases that could replace the word in your example sentence without changing its meaning, in the same part of speech and form (a verb in its base form). Fewer is better than weak: an empty list when nothing really fits. Never the word itself, never two that differ only in form.
- antonyms: up to 3 words that mean the opposite in this sense. An empty list when there is no real opposite (most nouns and collocations have none).
- family: up to 4 other forms of the same word, each with its part of speech in brackets: "vulnerability (noun)", "vulnerably (adverb)". Only forms that exist and a student could use. An empty list for a phrase or collocation.
- collocations: up to 4 natural phrases of 2 to 4 words that contain the word itself, such as "highly vulnerable" or "pose a threat to" for "vulnerable" and "threat". They are used in an exercise where the FIRST word of the phrase is hidden and the student picks it from several options, so: the first word is the word that makes the collocation (the verb, adverb or adjective a learner gets wrong: pose + a threat, highly + vulnerable, heavy + burden), and no other common word could take its place. Leave out a phrase that two different first words would complete, a phrase that begins with a, an or the, and a phrase that begins with the target word. An empty list when no such phrase exists, and always empty when the word is itself a collocation.
- pattern: how the word is built into a sentence, at most 80 characters, e.g. "contribute to + noun / -ing", "detrimental to + noun", "deplete + resources / stocks / supplies", "a rise in + noun", "pose a threat to + noun". Every item has one. Name the prepositions and forms that follow it, not just the part of speech; add "uncountable" or "plural" when that matters.
- example: one natural sentence from an IELTS Writing Task 2 essay on this topic (an opinion, a cause, an effect or a solution; not a chat, a story or a description of a chart), using the pattern above, with the target word wrapped in *asterisks* exactly once, as it appears in the sentence (inflected if needed), e.g. "Overfishing has *depleted* fish stocks in many coastal regions."
- warning: the mistake learners really make with this word: the wrong preposition, a word it is confused with, countable or not, a register problem, overuse. One or two short sentences; you may show a wrong form with ✗. Do not just repeat the pattern. Use an empty string when there is nothing worth warning about. Give a warning for at least half of the words.

abc: exactly ${TARGET.abc} fill-the-gap questions, each testing one word from your list (use each word at most once).
- word: the tested word exactly as in the words list.
- sentence: a new sentence (not the example) with ___ where the answer goes. Exactly one ___.
- options: three answers that each fit the gap grammatically (same form, e.g. all past participles); the two wrong ones are real words, preferably other words of this topic, clearly wrong in this sentence.
- correct_index: 0, 1 or 2. Spread the correct answer over the three places.
- explanation: one short sentence on why the answer is right, shown after the student answers.

stories: exactly ${TARGET.stories} story of 80–130 words on the topic, natural and a little interesting, with 4 to 6 numbered gaps written {1}, {2}, … in order. Each gap is one of your words, each used once.
- title: a short title.
- text: the story with the gaps.
- blanks: one per gap: index (the number), correct_answer (exactly as it fits the gap), wrong_options (2 other words of the topic in the same form, wrong in that gap).

exam: exactly ${TARGET.exam} IELTS Writing Task 2 questions on the topic, worded exactly like real exam questions (an opinion statement or situation, then the question: agree/disagree, discuss both views, advantages and disadvantages, causes and solutions, or a two-part question). Use different question types.
- prompt: the question as the exam words it, without "Write at least 250 words" or "Give reasons for your answer…".
- hint: one sentence on how to plan the answer.
- target_words: 4 to 6 words from your list that fit this question, exactly as written in the words list.`;

export const str = { type: 'string' };
export const obj = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const strings = { type: 'array', items: str };

const SCHEMA = obj({
  description: str,
  level: { type: 'string', enum: LEVELS },
  words: { type: 'array', items: obj({ word: str, part_of_speech: { type: 'string', enum: PARTS_OF_SPEECH }, cefr: { type: 'string', enum: CEFR }, meaning: str, uz: str, synonyms: strings, antonyms: strings, family: strings, collocations: strings, pattern: str, example: str, warning: str }) },
  abc: { type: 'array', items: obj({ word: str, sentence: str, options: { type: 'array', items: str }, correct_index: { type: 'integer', enum: [0, 1, 2] }, explanation: str }) },
  stories: { type: 'array', items: obj({ title: str, text: str, blanks: { type: 'array', items: obj({ index: { type: 'integer' }, correct_answer: str, wrong_options: { type: 'array', items: str } }) } }) },
  exam: { type: 'array', items: obj({ prompt: str, hint: str, target_words: { type: 'array', items: str } }) },
});

export function buildRequest(topicName: string) {
  return {
    model: model(),
    max_tokens: 32000,
    system: SYSTEM,
    messages: [{ role: 'user' as const, content: `Topic name: <topic>${topicName.slice(0, 60)}</topic>` }],
    output_config: { effort: 'medium' as const, format: { type: 'json_schema' as const, schema: SCHEMA } },
    // If Sonnet 5.5 declines (it should not for a word list), the API answers with the model it picks.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default' as const,
  };
}

export interface Usage { input: number; output: number }

/** How far the answer has got, read off the JSON as it streams in (for the loader in the chat). */
export interface Progress { stage: 'thinking' | 'words' | 'abc' | 'stories' | 'exam'; words: number; abc: number }

/** Where an answer written so far has got. The keys come in the schema's order. */
export function progressOf(soFar: string): Progress {
  const count = (re: RegExp) => (soFar.match(re) ?? []).length;
  const stage = soFar.includes('"exam"') ? 'exam'
    : soFar.includes('"stories"') ? 'stories'
      : soFar.includes('"abc"') ? 'abc'
        : soFar.includes('"words"') ? 'words' : 'thinking';
  return { stage, words: count(/"part_of_speech"/g), abc: count(/"correct_index"/g) };
}

/** What is sent to the model: the topic request, or the article's (./article.ts). */
export interface AiRequest {
  model: string;
  max_tokens: number;
  system: string;
  messages: { role: 'user'; content: string }[];
  output_config: { effort: 'low' | 'medium' | 'high'; format: { type: 'json_schema'; schema: Record<string, unknown> } };
  betas: string[];
  fallbacks: 'default';
}

export type AskModel = (
  request: AiRequest,
  onProgress?: (p: Progress) => void,
) => Promise<{ text: string; stopReason: string | null; usage: Usage }>;

/** The real call, streamed so a long answer does not hit a timeout. Checks use a fake instead, so they cost nothing. */
export function claudeWriter(apiKey: string): AskModel {
  const client = new Anthropic({ apiKey });
  return async (request, onProgress) => {
    const stream = client.beta.messages.stream(request as unknown as Anthropic.Beta.Messages.MessageCreateParamsStreaming);
    if (onProgress) stream.on('text', (_delta, soFar) => onProgress(progressOf(soFar)));
    const message = await stream.finalMessage();
    const text = message.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const u = message.usage;
    const input = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    return { text, stopReason: message.stop_reason, usage: { input, output: u.output_tokens ?? 0 } };
  };
}

/** US dollars for one call at Sonnet 5.5's prices. */
export const costOf = (u: Usage) => (u.input * PRICE.input + u.output * PRICE.output) / 1_000_000;

export class GenerateError extends Error {}

// ── What comes back, checked ─────────────────────────────────────────────

export interface GeneratedWord {
  word: string; part_of_speech: PartOfSpeech; cefr: Cefr | null; meaning: string; pattern: string | null; example: string; warning: string | null;
  uz: string | null; synonyms: string[]; antonyms: string[]; family: string[]; collocations: string[];
}
/** `word` is an index into `words`, turned into a real id when saved. */
export interface GeneratedAbc { word: number | null; sentence: string; options: [string, string, string]; correct_index: 0 | 1 | 2; explanation: string }
export interface GeneratedStory { title: string; text: string; blanks: { index: number; correct_answer: string; wrong_options: string[] }[] }
export interface GeneratedExam { task_type: 'task2'; prompt: string; practice_enabled: true; hint: string | null; target_words: string[] }

export interface GeneratedTopic {
  description: string;
  level: Level;
  words: GeneratedWord[];
  abc: GeneratedAbc[];
  stories: GeneratedStory[];
  exam: GeneratedExam[];
  /** What was dropped or fixed, for the admin's reply. */
  notes: string[];
  usage: Usage;
}

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v: unknown, max: number): Record<string, unknown>[] =>
  (Array.isArray(v) ? v.slice(0, max) : []).map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}));
const key = (w: string) => w.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
/** A short list of phrases: trimmed, no repeats, at most WORD_LIST_MAX (a longer one is cut, not refused). */
const phrases = (v: unknown, max: number): string[] => [...new Set((Array.isArray(v) ? v : []).map((x) => s(x, max)).filter(Boolean))].slice(0, WORD_LIST_MAX);

/** Exactly one *…* in the example. A word the AI forgot to mark is marked where it first appears. */
function markedExample(example: string, word: string): string | null {
  const marks = example.match(/\*[^*\n]+\*/g) ?? [];
  if (marks.length === 1 && example.split('*').length === 3) return example;
  if (marks.length > 0) return null;
  const at = example.toLowerCase().indexOf(word.toLowerCase().split(' ')[0]);
  if (at < 0) return null;
  const end = example.slice(at).search(/[^A-Za-z'-]/);
  const stop = end < 0 ? example.length : at + end;
  return `${example.slice(0, at)}*${example.slice(at, stop)}*${example.slice(stop)}`;
}

/** Moves the right answer to a random place: models like to put it first. */
function shuffled(options: string[], correct: number): { options: [string, string, string]; correct_index: 0 | 1 | 2 } {
  const order = [0, 1, 2].sort(() => Math.random() - 0.5);
  return { options: order.map((i) => options[i]) as [string, string, string], correct_index: order.indexOf(correct) as 0 | 1 | 2 };
}

/**
 * Turns the AI's answer into items the admin parsers accept. A bad item is
 * dropped with a note instead of failing the whole topic: the admin sees the
 * notes and can add one by hand in the panel.
 */
export function cleanTopic(raw: unknown, usage: Usage): GeneratedTopic {
  const r = (raw ?? {}) as Record<string, unknown>;
  const notes: string[] = [];
  const level = LEVELS.includes(r.level as Level) ? (r.level as Level) : 'B2–C1';

  const words: GeneratedWord[] = [];
  for (const w of list(r.words, 20)) {
    const word = s(w.word, 60);
    const example = markedExample(s(w.example, 400), word);
    const candidate = {
      word, part_of_speech: w.part_of_speech, cefr: CEFR.includes(w.cefr as Cefr) ? (w.cefr as Cefr) : null, meaning: s(w.meaning, 400), pattern: s(w.pattern, 200) || null, example, warning: s(w.warning, 400) || null,
      uz: s(w.uz, 200) || null, synonyms: phrases(w.synonyms, 60), antonyms: phrases(w.antonyms, 60), family: phrases(w.family, 60), collocations: phrases(w.collocations, 80),
    };
    try {
      if (!word || !example || !candidate.meaning) throw new Error('missing a field');
      if (words.some((x) => key(x.word) === key(word))) throw new Error('twice in the list');
      const { order: _, ...ok } = parseWord(candidate);
      words.push(ok as GeneratedWord);
    } catch (e) {
      notes.push(`Word "${word || '?'}" left out (${(e as Error).message}).`);
    }
  }
  const wordIndex = new Map(words.map((w, i) => [key(w.word), i]));

  const abc: GeneratedAbc[] = [];
  for (const q of list(r.abc, 15)) {
    const options = Array.isArray(q.options) ? q.options.map((o) => s(o, 80)) : [];
    const sentence = s(q.sentence, 400);
    const correct = typeof q.correct_index === 'number' ? q.correct_index : -1;
    try {
      if ((sentence.match(/_{3,}/g) ?? []).length !== 1) throw new Error('needs exactly one ___');
      if (options.length !== 3 || options.some((o) => !o) || new Set(options.map(key)).size !== 3) throw new Error('needs 3 different options');
      if (![0, 1, 2].includes(correct)) throw new Error('no correct answer');
      const mixed = shuffled(options, correct);
      parseAbc({ sentence, ...mixed, explanation: s(q.explanation, 400), word_id: null });
      abc.push({ word: wordIndex.get(key(s(q.word, 60))) ?? null, sentence, ...mixed, explanation: s(q.explanation, 400) });
    } catch (e) {
      notes.push(`An ABC question was left out (${(e as Error).message}).`);
    }
  }

  const stories: GeneratedStory[] = [];
  for (const st of list(r.stories, 3)) {
    const text = s(st.text, 4000);
    const gaps = [...new Set([...text.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])))];
    const blanks = list(st.blanks, 20)
      .map((b) => ({ index: Number(b.index), correct_answer: s(b.correct_answer, 80), wrong_options: (Array.isArray(b.wrong_options) ? b.wrong_options : []).map((o) => s(o, 80)).filter(Boolean).slice(0, 5) }))
      .filter((b) => gaps.includes(b.index));
    try {
      if (!gaps.length) throw new Error('no {1} gaps');
      if (blanks.length !== gaps.length || blanks.some((b) => !b.correct_answer || !b.wrong_options.length)) throw new Error('a gap has no answer');
      const { order: _, ...ok } = parseStory({ title: s(st.title, 120), text, blanks });
      stories.push(ok);
    } catch (e) {
      notes.push(`The story was left out (${(e as Error).message}).`);
    }
  }

  const exam: GeneratedExam[] = [];
  for (const q of list(r.exam, 4)) {
    const target = (Array.isArray(q.target_words) ? q.target_words : [])
      .map((w) => words[wordIndex.get(key(s(w, 60))) ?? -1]?.word)
      .filter((w): w is string => Boolean(w));
    const item = { task_type: 'task2' as const, prompt: s(q.prompt, 2000), practice_enabled: true as const, hint: s(q.hint, 300) || null, target_words: [...new Set(target)] };
    try {
      if (item.prompt.length < 40) throw new Error('too short');
      parseExam(item);
      exam.push(item);
    } catch (e) {
      notes.push(`An exam question was left out (${(e as Error).message}).`);
    }
  }

  const short = (['words', 'abc', 'stories', 'exam'] as const).filter((k) => ({ words, abc, stories, exam })[k].length < PUBLISH_MINIMUMS[k]);
  if (short.length) notes.push(`Below the publish minimum: ${short.join(', ')}. Add the rest in the admin panel.`);

  return { description: s(r.description, 160), level, words, abc, stories, exam, notes, usage };
}

/** The JSON object in the AI's answer, or a GenerateError saying what went wrong. */
export function readJson(text: string, stopReason: string | null, what: string): unknown {
  if (stopReason === 'refusal') throw new GenerateError(`the AI declined to write this ${what}`);
  if (stopReason === 'max_tokens') throw new GenerateError('the AI answer was cut off');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new GenerateError('the AI answer had no JSON');
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new GenerateError('the AI answer was not valid JSON');
  }
}

export async function generateTopic(name: string, ask: AskModel, onProgress?: (p: Progress) => void): Promise<GeneratedTopic> {
  const { text, stopReason, usage } = await ask(buildRequest(name), onProgress);
  const raw = readJson(text, stopReason, 'topic');
  const topic = cleanTopic(raw, usage);
  if (!topic.words.length) throw new GenerateError('the AI answer had no usable words');
  return topic;
}
