/**
 * Reductive words: general words that shrink what a student means ("good",
 * "very", "a lot of"). Each one is found in the essay by a word list, not by
 * the model, so finding them costs no AI tokens and the same essay always
 * gets the same table. The feedback page shows them with better words
 * (src/components/report/ReductiveWords.tsx). This file is also imported by
 * the browser through the @shared alias, which is why it has no server code.
 *
 * A word the question itself uses is never flagged: "big" in a question about
 * big cities is not the student's weak word. Edit the list to add a word.
 */
interface ReductiveEntry {
  /** The word as it is written in the table. */
  word: string;
  /** Every form that counts, lower case. */
  forms: string[];
  /** Stronger choices, the strongest first. */
  better: string[];
}

const ENTRIES: ReductiveEntry[] = [
  { word: 'good', forms: ['good'], better: ['beneficial', 'effective', 'valuable', 'sound'] },
  { word: 'bad', forms: ['bad'], better: ['harmful', 'damaging', 'detrimental', 'adverse'] },
  { word: 'big', forms: ['big'], better: ['considerable', 'substantial', 'significant', 'major'] },
  { word: 'small', forms: ['small'], better: ['modest', 'limited', 'slight', 'minor'] },
  { word: 'very', forms: ['very'], better: ['highly', 'particularly', 'extremely', 'remarkably'] },
  { word: 'really', forms: ['really'], better: ['truly', 'genuinely', 'particularly', 'markedly'] },
  { word: 'thing', forms: ['thing', 'things'], better: ['factor', 'aspect', 'element', 'issue'] },
  { word: 'a lot of', forms: ['a lot of', 'lots of'], better: ['numerous', 'a considerable number of', 'a substantial amount of', 'many'] },
  { word: 'important', forms: ['important'], better: ['crucial', 'essential', 'vital', 'key'] },
  { word: 'get', forms: ['get', 'gets'], better: ['obtain', 'gain', 'acquire', 'receive'] },
  { word: 'kids', forms: ['kids'], better: ['children', 'young people', 'adolescents'] },
  { word: 'nice', forms: ['nice'], better: ['pleasant', 'attractive', 'appealing', 'enjoyable'] },
  { word: 'go up', forms: ['go up', 'goes up', 'went up', 'going up'], better: ['rise', 'increase', 'climb', 'grow'] },
];

export interface ReductiveHit {
  /** The table's word, e.g. "a lot of". */
  word: string;
  /** How often the essay uses it, in any form. */
  count: number;
  /** The first sentence it appears in, split around the word as written. */
  before: string;
  match: string;
  after: string;
  better: string[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A form is a whole word: not part of a longer word, and not a contraction.
const pattern = (forms: string[]) => `(?<![\\p{L}'])(?:${forms.map(escape).join('|')})(?![\\p{L}'])`;

/** The sentences of a text, split at full stops, question and exclamation marks and line breaks. */
const sentencesOf = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());

/**
 * The reductive words the essay uses, most used first. Words the question
 * uses are left out, and a word the essay never uses is not listed.
 */
export function findReductiveWords(essay: string, question = ''): ReductiveHit[] {
  const text = essay.replace(/[‘’]/g, "'");
  const asked = question.replace(/[‘’]/g, "'");
  const sentences = sentencesOf(text);
  const hits: ReductiveHit[] = [];
  for (const entry of ENTRIES) {
    const source = pattern(entry.forms);
    if (new RegExp(source, 'iu').test(asked)) continue;
    const count = [...text.matchAll(new RegExp(source, 'giu'))].length;
    if (count === 0) continue;
    const first = sentences.find((s) => new RegExp(source, 'iu').test(s)) ?? '';
    const at = new RegExp(source, 'iu').exec(first);
    hits.push({
      word: entry.word,
      count,
      before: at ? first.slice(0, at.index) : first,
      match: at ? at[0] : '',
      after: at ? first.slice(at.index + at[0].length) : '',
      better: entry.better,
    });
  }
  return hits.sort((a, b) => b.count - a.count);
}
