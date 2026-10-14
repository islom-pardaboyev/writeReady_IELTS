/**
 * Stock and over-formal phrases that students memorise from IELTS lists and
 * drop into an essay ("it is readily apparent that", "in this day and age").
 * Found here, in code, instead of left to the model: a list match is the same
 * on every run, so the same essay always gets the same flags.
 *
 * The descriptors count this under Lexical Resource: Band 4 names
 * "inappropriate use of memorised/formulaic chunks", and Bands 5 and 6 name
 * lapses in word choice and appropriacy. It is not a Task Achievement or Task
 * Response matter, and the other criteria are never lowered for it. Edit the
 * list to add a phrase; a phrase the question itself uses is never flagged.
 */
const STRONG = [
  // Never natural in a student essay: flagged whenever they appear.
  'readily apparent', 'clearly discernible', 'undeniable fact', 'universally acknowledged',
  'unequivocally', 'firm conviction', 'firmly of the opinion', 'paramount importance',
  'it is crystal clear', 'it is a well-known fact', 'it is widely known that', 'it is no secret that',
  'in this day and age', 'since the dawn of time', 'from time immemorial',
  'a plethora of', 'plethora', 'myriad', 'aforementioned', 'delineates', 'zenith',
  'by virtue of the fact', 'garnered considerable attention', 'incumbent upon', 'recapitulate',
  'in summation', 'upon closer examination', 'graphical representation depicts',
  'a double-edged sword', 'a double edged sword', 'last but not least', 'in a nutshell',
  'tip of the iceberg', 'all and sundry', 'a blessing in disguise', 'the be-all and end-all',
  'by leaps and bounds', 'shadow of a doubt', 'each and every', 'the fact of the matter is',
  'it is high time', 'a panacea for', 'indubitably',
] as const;

const WATCH = [
  // Fine once; a habit when several appear. Flagged together only at WATCH_MIN or more.
  'it is worth noting', 'it is worth mentioning', 'it is interesting to observe',
  'it is imperative to', 'it is crucial to bear in mind', 'it cannot be denied',
  'there is no denying', 'needless to say', 'it goes without saying',
  'in the contemporary world', 'in the modern era of globalisation', "in today's modern world",
  'in the modern world of today', 'from my personal point of view', 'i am inclined to believe',
  'i would like to put forward', 'it is a widely held belief', 'serves to demonstrate',
  'can largely be attributed to the fact', 'of particular significance is the fact',
  'upward trajectory', 'having considered both sides', 'reasonable to posit',
  'issue of considerable magnitude', 'warrants serious consideration',
  'comprehensive overview of', 'becomes evident', 'it is evident from',
] as const;

/** Distinct "watch" phrases needed before they are mentioned at all. */
const WATCH_MIN = 3;

/** At most this many are counted as errors, so one habit cannot sink a criterion on its own. */
export const MAX_COUNTED = 3;

const norm = (t: string) =>
  t.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim();

const hits = (list: readonly string[], text: string, asked: string): string[] => {
  const found: string[] = [];
  // Longest first, so "a plethora of" is reported and "plethora" is not as well.
  for (const p of [...list].sort((a, b) => b.length - a.length)) {
    const needle = ` ${norm(p)} `;
    if (!text.includes(needle) || asked.includes(needle)) continue;
    if (found.some((f) => norm(f).includes(norm(p)))) continue;
    found.push(p);
  }
  return found;
};

/** The always-flagged stock phrases in the essay that are not in the question, each once. */
export function findStockPhrases(essay: string, question = ''): string[] {
  return hits(STRONG, ` ${norm(essay)} `, ` ${norm(question)} `);
}

/** The "watch" phrases, only when there are enough of them to be a habit; [] otherwise. */
export function findTemplateHabit(essay: string, question = ''): string[] {
  const found = hits(WATCH, ` ${norm(essay)} `, ` ${norm(question)} `);
  return found.length >= WATCH_MIN ? found : [];
}

/** The note sent with the essay, or '' when it has none. Exported for scripts/test-stock-phrases.ts. */
export function stockPhraseLine(essay: string, question = ''): string {
  const found = findStockPhrases(essay, question);
  const habit = findTemplateHabit(essay, question);
  if (!found.length && !habit.length) return '';
  const parts: string[] = [];
  if (found.length) {
    const counted = found.slice(0, MAX_COUNTED);
    parts.push(`memorised or over-formal phrases, found by a word list, not by you: ${found.map((p) => `"${p}"`).join(', ')}. Count ${counted.length === found.length ? 'each' : `the first ${MAX_COUNTED}`} once as a word-choice error in evidence.vocabulary.errors (they can never be precise items) and name each in feedback.lexicalResource.issues, quoting the phrase and saying what plain wording to use instead.`);
  }
  if (habit.length) {
    parts.push(`${habit.length} stock openers and linkers that are fine one at a time but, together, read as a memorised template: ${habit.map((p) => `"${p}"`).join(', ')}. Count them together as ONE word-choice error, and name the habit once in feedback.lexicalResource.issues.`);
  }
  return `\nSTOCK PHRASES: ${parts.join(' Also: ')} These are Lexical Resource matters, never Task Achievement or Task Response. Do not lower any other criterion for them, and do not treat the ordinary academic phrases not listed here as errors.`;
}
