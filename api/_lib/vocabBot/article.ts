import { cleanArticle, ArticleError, articleWords, type Article } from '../vocab/article.js';
import { CEFR, CEFR_RUBRIC } from '../vocab/model.js';
import { GenerateError, model, obj, readJson, str, type AskModel, type AiRequest, type Usage } from './generate.js';

/**
 * Writes the article of a vocabulary topic from the topic's name and its
 * words: one essay-style text that uses every word, with collocations
 * and grammar structures marked and explained (api/_lib/vocab/article.ts).
 *
 * One call to Claude Sonnet 5.5, about 2,500 tokens out, so a few cents. It runs
 * right after the topic is written (./bot.ts) and from the admin panel's
 * Generate button for a topic that already exists (api/_lib/routes/vocabAdmin.ts).
 * Checks use a fake AskModel, so they cost nothing.
 */

/** The length the prompt asks for; the checks only refuse an article far under it. */
export const ARTICLE_WORDS = '580 to 650';

export interface ArticleWordInfo { word: string; pos: string; meaning: string }

const SYSTEM = `You write the reading text of a vocabulary lesson for WriteReady, an IELTS Writing practice app used mostly by students in Uzbekistan aiming for Band 6.5 to 7.5. The student reads one clear essay-style article on the topic, sees how the topic's words work in real sentences, and takes ideas and phrases for their own Task 2 essays.

Write in British English, plain B2 level: sentences of ordinary length, nothing a learner has to decode, no rare words beyond the topic words. No emojis.

LENGTH: ${ARTICLE_WORDS} words in total across all sections.

ONE THEME, FOUR SECTIONS. The article takes one clear position on the topic and every section serves it:
1. Introduction (heading: empty string). 3 to 5 sentences. Sets the topic, shows why it matters today and states the position in its last sentence.
2. First main idea. 
3. Second idea, or the opposite side that the position answers.
4. Conclusion. Closes the position in three or four sentences.
Each of sections 2 and 3 is about 180 to 200 words and is explained, not just stated: a general statement, then WHY it is true or HOW it works in plain words, then a specific, realistic example (a named place, a group of people or a situation, with a few concrete details), then what follows from it. A student should understand every step and be able to lift the idea and the example into their own essay.

HEADINGS. Every heading is written for this topic alone, 2 to 5 words, and says what the section actually argues, for example "Why cities keep growing" or "What a phone changes at school". Never use stock headings such as "The benefits", "The risks", "The advantages", "The disadvantages", "The case for ...", "Finding a balance", "Conclusion" or "Introduction", and do not reuse the same pattern for both ideas. Two different topics must never end up with the same headings.

TOPIC WORDS. You get the topic's words. Use every one at least once, naturally, in a form that fits the sentence (a noun may be plural, a verb may take -ed or -ing). Wrap the FIRST use of each in {w:...}, exactly as it appears in the sentence, for example {w:breakthroughs} or {w:outsource}. Later uses stay plain.

COLLOCATIONS. Wrap 5 to 7 useful collocations in {c:...}: natural word partnerships a Band 7 essay can reuse (verb + noun, adjective + noun, verb + preposition), such as {c:raise concerns} or {c:keep pace with}. They are not the topic words. Each is marked once.

GRAMMAR. Use 2 or 3 structures that lift an essay to Band 7 (second or mixed conditional, passive, relative clause, inversion such as "Not only does ... but also ...", "the more ..., the more ...", cleft sentence, participle clause). Use each once, in a clear place. Wrap the part of the sentence that shows the structure in {g1:...}, {g2:...}, {g3:...}: the whole clause, at most 14 words, numbered in the order they appear.

MARKS: never nest them, never put one across a sentence break, and never use braces for anything else. Everything between the marks is normal prose.

RETURN:
title: a short article title, not just the topic name.
sections: the four sections, each with heading and text (the text carries the marks).
grammar: one entry per {g} mark, in the same order, so entry 1 explains {g1}.
- name: 2 to 5 words, e.g. "Second conditional".
- gist: what it does, in one plain line of at most 10 words, e.g. "Talk about an unreal or unlikely situation".
- formula: the pattern. Words that never change are written as they are; every part the writer chooses is in [square brackets], e.g. "If + [subject] + [past simple], [subject] + would + [verb]". Use simple labels (subject, verb, noun, past participle), at most 8 pieces.
- explanation: when to use it, in one or two short sentences of at most 25 words, with words a B1 learner knows. No grammar jargon beyond the name.
- example: a different sentence using the same structure on a different subject, not from the article.
- wrong: a mistake learners really make with this structure, one short sentence.
- right: the same sentence corrected, changing only the mistake.
- tip: where it helps in an IELTS essay, one sentence of at most 18 words.
collocations: one entry per {c} mark, in the order they appear.
- phrase: the collocation in its base form.
- uz: the natural Uzbek for the whole phrase, not each word translated one by one ("raise concerns" is "xavotir uyg'otmoq", not "ko'tarmoq xavotirlar"). Latin script only, never Cyrillic, no Russian or English words unless Uzbek really uses that word. One to three short renderings separated by commas, the most common first; no explanation.
- ${CEFR_RUBRIC}
- meaning: at most 12 words, without using the phrase.
- example: a new sentence that uses the phrase, not from the article.`;

const SCHEMA = obj({
  title: str,
  sections: { type: 'array', items: obj({ heading: str, text: str }) },
  grammar: { type: 'array', items: obj({ name: str, gist: str, formula: str, explanation: str, example: str, wrong: str, right: str, tip: str }) },
  collocations: { type: 'array', items: obj({ phrase: str, uz: str, cefr: { type: 'string', enum: CEFR }, meaning: str, example: str }) },
});

export function buildArticleRequest(topicName: string, words: ArticleWordInfo[]): AiRequest {
  const list = words.map((w) => `- ${w.word} (${w.pos}): ${w.meaning}`).join('\n');
  return {
    model: model(),
    max_tokens: 8000,
    system: SYSTEM,
    messages: [{ role: 'user', content: `Topic: <topic>${topicName.slice(0, 60)}</topic>\n\nTopic words (all ${words.length} must appear):\n${list}` }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  };
}

export interface GeneratedArticle {
  article: Article;
  /** What the checks fixed or found missing (a topic word the AI left out, for one). */
  notes: string[];
  usage: Usage;
}

export async function generateArticle(topicName: string, words: ArticleWordInfo[], ask: AskModel): Promise<GeneratedArticle> {
  const { text, stopReason, usage } = await ask(buildArticleRequest(topicName, words));
  const raw = readJson(text, stopReason, 'article');
  try {
    const { article, notes } = cleanArticle(raw, words.map((w) => w.word), { autoMark: true });
    const count = articleWords(article);
    if (count > 800) notes.push(`The article is long (${count} words). Shorten it in the editor if you like.`);
    return { article, notes, usage };
  } catch (e) {
    if (e instanceof ArticleError) throw new GenerateError(e.message);
    throw e;
  }
}
