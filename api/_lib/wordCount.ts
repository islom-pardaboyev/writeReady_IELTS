/**
 * How WriteReady counts words, everywhere: the writing screens, the report,
 * the PDF and the server's limits all import this one function, so a student
 * never sees two different counts for the same essay.
 *
 * Words are what whitespace separates, as on the IELTS computer test: a
 * hyphenated word ("well-known") and a number ("2025") are one word each, and
 * punctuation stuck to a word does not add one.
 */
export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
