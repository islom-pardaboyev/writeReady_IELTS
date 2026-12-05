/**
 * Sets out a Task 2 question as the exam paper does: the statement in one
 * paragraph, what the candidate is asked to do in the next, with a blank line
 * between them. Shared by the site and the server, so keep it free of imports.
 */

/** A sentence that asks something of the candidate. */
const isTask = (sentence: string) =>
  /\?["'”’)]*$/.test(sentence) || /^(discuss|give|explain|describe|include|support|to what extent)\b/i.test(sentence);

/** Where one sentence ends and the next begins, with or without the space after the full stop. */
const SENTENCE_BREAK = /(?<=[.?!]["'”’)]?) +(?=["'“‘(]?[A-Z])|(?<=[?!])(?=[A-Z])|(?<=[a-z]{2}\.)(?=[A-Z][a-z])/;

/**
 * The question in paragraphs. Text that already has a blank line keeps the
 * paragraphs its author made. Otherwise the sentences at the end that ask
 * something become a paragraph of their own. Running it twice changes nothing.
 */
export function layoutTask2(text: string): string {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (paragraphs.length !== 1) return paragraphs.join('\n\n');

  const sentences = paragraphs[0].split(SENTENCE_BREAK).map((s) => s.trim());
  let start = sentences.length;
  while (start > 0 && isTask(sentences[start - 1])) start--;
  // No statement before the questions, or no question at the end: one paragraph.
  if (start === 0 || start === sentences.length) return paragraphs[0];
  return `${sentences.slice(0, start).join(' ')}\n\n${sentences.slice(start).join(' ')}`;
}
