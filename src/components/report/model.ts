import { useMemo } from 'react';
import { findReductiveWords } from '../../../api/_lib/reductiveWords.js';
import { stockHits } from '../../../api/_lib/stockPhrases.js';
import type { EnhancedFeedbackResult, GrammarPoint, ReadabilityTip, SentenceAnalysis, VocabItem } from '../../types/index.js';
import { looseText } from '../../lib/feedbackResult.js';

// Everything the feedback report (design_handoff_feedback_report) shows,
// worked out from the AI report the student already has. Nothing here calls
// the server: older saved reports get every section too.

export type IssueKind = 'word' | 'grammar' | 'flow' | 'read' | 'good';
export type EssayFilter = 'all' | IssueKind;

/** Text, background and underline colour of each kind (--ds-* tokens, so dark mode follows). */
export const KIND_LOOK: Record<IssueKind, { label: string; fg: string; bg: string; line: string }> = {
  word: { label: 'Word choice', fg: 'var(--ds-primary-deep)', bg: 'var(--ds-primary-soft)', line: 'var(--ds-primary)' },
  grammar: { label: 'Grammar', fg: 'var(--ds-danger-text)', bg: 'var(--ds-danger-bg)', line: 'var(--ds-danger)' },
  flow: { label: 'Coherence', fg: 'var(--ds-warning-text)', bg: 'var(--ds-warning-bg)', line: 'var(--ds-warning-icon)' },
  read: { label: 'Hard to read', fg: 'var(--ds-task1-text)', bg: 'var(--ds-task1-bg)', line: 'var(--ds-read)' },
  good: { label: 'Strength', fg: 'var(--ds-success-text)', bg: 'var(--ds-success-bg)', line: 'var(--ds-success)' },
};

// "structure" (how a sentence is built) reads to a student as hard to follow.
const KIND_OF: Record<string, IssueKind> = {
  word_choice: 'word',
  grammar: 'grammar',
  coherence: 'flow',
  structure: 'read',
  ok: 'good',
};

export interface ReportSentence {
  /** Position in sentenceAnalysis. */
  i: number;
  text: string;
  /** The first kind sets the underline colour. */
  kinds: IssueKind[];
  /** The better version; empty for a strength. */
  fix: string;
  why: string;
  isIssue: boolean;
  /** Where the sentence sits in the essay text, when it could be found. */
  at: [number, number] | null;
}

import { countWords } from '../../../api/_lib/wordCount.js';
export const wordCount = countWords;

/**
 * The essay sentence a quote comes from, as an index into `loose` (sentences
 * already passed through looseText), or -1. A quote can be part of a sentence
 * or run over several, so it is matched on its opening words.
 */
export function findSentence(loose: string[], quote: string): number {
  const q = looseText(quote);
  if (!q) return -1;
  const opening = q.slice(0, 40);
  return loose.findIndex((l) => !!l && (l.includes(opening) || q.includes(l)));
}

/** Where each analysed sentence sits in the essay, searched in order. */
function locate(essay: string, texts: string[]): ([number, number] | null)[] {
  let from = 0;
  return texts.map((t) => {
    if (!t) return null;
    let start = essay.indexOf(t, from);
    if (start < 0) start = essay.indexOf(t);
    if (start < 0) return null;
    from = start + t.length;
    return [start, start + t.length];
  });
}

export function buildSentences(analysis: SentenceAnalysis[], tips: ReadabilityTip[], essay: string): ReportSentence[] {
  const loose = analysis.map((s) => looseText(s?.sentence));
  const tipFor = new Map<number, ReadabilityTip>();
  for (const tip of tips) {
    const i = findSentence(loose, tip.original ?? '');
    if (i >= 0 && !tipFor.has(i)) tipFor.set(i, tip);
  }
  const places = locate(essay, analysis.map((s) => s?.sentence ?? ''));
  return analysis.map((sa, i) => {
    const main = KIND_OF[sa.type] ?? 'word';
    const tip = tipFor.get(i);
    let kinds: IssueKind[] = [main];
    let fix = main === 'good' ? '' : sa.improved?.trim() ?? '';
    let why = sa.feedback ?? '';
    if (tip) {
      if (main === 'good') {
        kinds = ['read'];
        fix = tip.clearer;
        why = tip.problem;
      } else {
        if (main !== 'read') kinds = [...kinds, 'read'];
        if (!fix) fix = tip.clearer;
        if (tip.problem && looseText(tip.problem) !== looseText(why)) why = asSentences([why, tip.problem]);
      }
    }
    return { i, text: sa.sentence, kinds, fix, why, isIssue: kinds[0] !== 'good', at: places[i] };
  });
}

/** One run of the essay: plain text, or a sentence the report talks about. */
export interface EssayPiece {
  text: string;
  sentence?: number;
}

/** The essay as paragraphs, each cut into plain runs and analysed sentences. */
export function essayParagraphs(essay: string, sentences: ReportSentence[]): EssayPiece[][] {
  const placed = sentences.filter((s) => s.at).sort((a, b) => a.at![0] - b.at![0]);
  const out: EssayPiece[][] = [];
  const re = /[^\n]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(essay))) {
    const ps = m.index;
    const pe = ps + m[0].length;
    if (!m[0].trim()) continue;
    const pieces: EssayPiece[] = [];
    let cur = ps;
    for (const s of placed) {
      const [a, b] = s.at!;
      if (a < cur || b > pe) continue;
      if (a > cur) pieces.push({ text: essay.slice(cur, a) });
      pieces.push({ text: essay.slice(a, b), sentence: s.i });
      cur = b;
    }
    if (cur < pe) pieces.push({ text: essay.slice(cur, pe) });
    // Leading spaces of an indented paragraph are not part of it.
    if (pieces[0] && !pieces[0].sentence && pieces[0].text.trim() === '') pieces.shift();
    out.push(pieces);
  }
  return out;
}

/** The essay with the chosen fixes put in place of the student's sentences. */
export function essayWithFixes(essay: string, sentences: ReportSentence[], applied: (i: number) => boolean): string {
  const swaps = sentences
    .filter((s) => s.at && s.fix && s.isIssue && applied(s.i))
    .sort((a, b) => b.at![0] - a.at![0]);
  let text = essay;
  for (const s of swaps) text = text.slice(0, s.at![0]) + s.fix + text.slice(s.at![1]);
  return text;
}

export const paragraphsOf = (t: string) => t.split(/\n+/).map((x) => x.trim()).filter(Boolean);

// ── Next steps ────────────────────────────────────────────────────────────────

export interface NextStep {
  text: string;
  tag: string;
  /** The sentence "Show in my essay" opens, if one fits. */
  at: number | null;
}

const AREAS: { test: RegExp; kind: IssueKind | null; name: (task1: boolean) => string }[] = [
  { test: /grammar|tense|article|agreement|\bverbs?\b|plural|punctuat|comma|run-on|sentence boundar|preposition/i, kind: 'grammar', name: () => 'Grammar' },
  { test: /vocabular|\bwords?\b|collocation|phrase|lexical|synonym|repeat|repetit/i, kind: 'word', name: () => 'Vocabulary' },
  { test: /coheren|cohesi|linking|linker|transition|connect|referenc/i, kind: 'flow', name: () => 'Coherence' },
  { test: /position|opinion|idea|example|argument|overview|conclusion|question|develop|support|key feature|trend|data/i, kind: null, name: (t1) => (t1 ? 'Task Achievement' : 'Task Response') },
];

export function buildNextSteps(fixes: string[], sentences: ReportSentence[], task1: boolean): NextStep[] {
  const loose = sentences.map((s) => looseText(s.text));
  return fixes.map((text, n) => {
    const area = AREAS.find((a) => a.test.test(text));
    let at: number | null = null;
    // A fix that quotes the essay points at that sentence.
    for (const q of text.matchAll(/["“‘']([^"“”‘’']{4,})["”’']/g)) {
      const i = findSentence(loose, q[1]);
      if (i >= 0) { at = i; break; }
    }
    if (at === null && area?.kind) at = sentences.find((s) => s.kinds.includes(area.kind!))?.i ?? null;
    if (at === null) at = sentences.find((s) => s.isIssue)?.i ?? null;
    const lead = n === 0 ? 'Start here' : 'Then';
    return { text, tag: area ? `${lead} · ${area.name(task1)}` : lead, at };
  });
}

// ── Word differences ──────────────────────────────────────────────────────────

/** One changed run between the student's sentence and its fixed version. */
export interface Hunk {
  wrong: string;
  right: string;
  /** The fixed sentence's words, and where the change sits in them. */
  rightTokens: string[];
  rightStart: number;
  rightEnd: number;
}

/** The changed runs between two sentences, each with a word of context when one side is empty. */
export function diffHunks(a: string, b: string): Hunk[] {
  const A = a.trim().split(/\s+/).filter(Boolean);
  const B = b.trim().split(/\s+/).filter(Boolean);
  const n = A.length;
  const m = B.length;
  if (n === 0 || m === 0 || n * m > 20000) return [];
  // Longest common subsequence, filled from the end.
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const raw: { a0: number; a1: number; b0: number; b1: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { i++; j++; continue; }
    const a0 = i;
    const b0 = j;
    while ((i < n || j < m) && !(i < n && j < m && A[i] === B[j])) {
      if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) i++;
      else j++;
    }
    raw.push({ a0, a1: i, b0, b1: j });
  }
  return raw.map((r) => {
    let { a0, a1, b0, b1 } = r;
    // An added or dropped word reads better with its neighbour: "for the society" → "for society".
    if (a0 === a1 || b0 === b1) {
      if (a1 < n && b1 < m) { a1++; b1++; } else if (a0 > 0 && b0 > 0) { a0--; b0--; }
    }
    return { wrong: A.slice(a0, a1).join(' '), right: B.slice(b0, b1).join(' '), rightTokens: B, rightStart: b0, rightEnd: b1 };
  }).filter((h) => h.wrong !== h.right);
}

const strip = (t: string) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

// ── Vocabulary ────────────────────────────────────────────────────────────────

/** A vocabulary item's English line, split into its meaning and the student's weaker wording. */
export function splitVocabEnglish(english: string): { meaning: string; insteadOf: string } {
  const at = english.search(/\binstead of\b/i);
  if (at < 0) return { meaning: english.trim(), insteadOf: '' };
  const meaning = english.slice(0, at).replace(/[\s;,.(—–-]+$/, '').trim();
  const insteadOf = english
    .slice(at)
    .replace(/^instead of:?\s*/i, '')
    .replace(/[)\].]+$/, '')
    .replace(/^["“‘']|["”’']$/g, '')
    .trim();
  return { meaning, insteadOf };
}

export interface Collocation {
  weak: string;
  strong: string;
  uz: string;
}

export function buildCollocations(vocab: VocabItem[]): Collocation[] {
  return vocab
    .map((v) => ({ weak: splitVocabEnglish(v.english ?? '').insteadOf, strong: v.word, uz: v.uzbek }))
    .filter((c) => c.weak && c.strong && looseText(c.weak) !== looseText(c.strong));
}

// ── Quiz ──────────────────────────────────────────────────────────────────────

export interface QuizItem {
  q: string;
  opts: string[];
  ans: number;
  why: string;
}

/** The fixed sentence with the changed words blanked, cut to a few words either side. */
function blanked(h: Hunk): string {
  const from = Math.max(0, h.rightStart - 7);
  const to = Math.min(h.rightTokens.length, h.rightEnd + 7);
  const head = h.rightTokens.slice(from, h.rightStart).join(' ');
  const tail = h.rightTokens.slice(h.rightEnd, to).join(' ');
  return `${from > 0 ? '…' : ''}${head ? `${head} ` : ''}___${tail ? ` ${tail}` : ''}${to < h.rightTokens.length ? '…' : ''}`;
}

/**
 * Up to five questions built from this essay's own mistakes: grammar first
 * (the student's words against the fixed ones), then weaker wording against
 * the better collocation. The right answer moves between the options.
 */
export function buildQuiz(grammar: GrammarPoint[], collocations: Collocation[], vocab: VocabItem[]): QuizItem[] {
  const fromGrammar: QuizItem[] = [];
  for (const g of grammar) {
    if (g.kind === 'add' || !g.yours || !g.example) continue;
    const h = diffHunks(g.yours, g.example)[0];
    if (!h || !h.wrong || !h.right || wordCount(h.wrong) > 6 || wordCount(h.right) > 6) continue;
    if (strip(h.wrong).toLowerCase() === strip(h.right).toLowerCase()) continue;
    fromGrammar.push({ q: blanked(h), opts: [strip(h.wrong) || h.wrong, strip(h.right) || h.right], ans: 1, why: g.explanation || g.point });
  }
  const fromWords: QuizItem[] = collocations.map((c) => {
    const meaning = splitVocabEnglish(vocab.find((v) => v.word === c.strong)?.english ?? '').meaning;
    return {
      q: 'Which fits an academic essay better?',
      opts: [c.weak, c.strong],
      ans: 1,
      why: meaning ? `"${c.strong}": ${meaning}.` : `"${c.strong}" is more precise and natural.`,
    };
  });
  const picked = [...fromGrammar.slice(0, 3), ...fromWords];
  const rest = fromGrammar.slice(3);
  const all = [...picked.slice(0, 5), ...rest].slice(0, 5);
  // Alternate where the right answer sits, so it is never always second.
  return all.map((q, k) => (k % 2 === 0 ? { ...q, opts: [q.opts[1], q.opts[0]], ans: 0 } : q));
}

// ── Readability ───────────────────────────────────────────────────────────────

export function sentenceStats(sentences: ReportSentence[], essay: string): { avg: number; max: number; count: number } {
  const texts = sentences.length ? sentences.map((s) => s.text) : essay.split(/(?<=[.!?])\s+/).filter((s) => s.trim());
  const lengths = texts.map(wordCount).filter((n) => n > 0);
  if (lengths.length === 0) return { avg: 0, max: 0, count: 0 };
  return { avg: lengths.reduce((a, b) => a + b, 0) / lengths.length, max: Math.max(...lengths), count: lengths.length };
}

// ── Score ─────────────────────────────────────────────────────────────────────

/** The band the report measures against: 7, or half a band up once 7 is reached. */
export function targetBand(overall: number): number {
  if (overall < 7) return 7;
  return Math.min(9, Math.floor(overall * 2) / 2 + 0.5);
}

/** Position on the bar's band scale, 4 to 9, as a percentage. */
export const bandPct = (band: number) => `${Math.max(0, Math.min(100, ((band - 4) / 5) * 100))}%`;

export const CRITERION_KEYS = ['taskAchievement', 'coherenceCohesion', 'lexicalResource', 'grammaticalRangeAccuracy'] as const;
export type CriterionKey = (typeof CRITERION_KEYS)[number];

export function criterionName(key: CriterionKey, task1: boolean): string {
  switch (key) {
    case 'taskAchievement': return task1 ? 'Task Achievement' : 'Task Response';
    case 'coherenceCohesion': return 'Coherence & Cohesion';
    case 'lexicalResource': return 'Lexical Resource';
    default: return 'Grammar Range & Accuracy';
  }
}

/** Where each criterion is worked on in the report. */
export const CRITERION_TAB: Record<CriterionKey, { tab: string; label: string }> = {
  taskAchievement: { tab: 'criteria', label: 'Band scores' },
  coherenceCohesion: { tab: 'essay', label: 'Coherence' },
  lexicalResource: { tab: 'vocab', label: 'Vocabulary' },
  grammaticalRangeAccuracy: { tab: 'grammar', label: 'Grammar' },
};

/** "Lexical Resource and Grammar are furthest from 7. Start with Vocabulary and Grammar." */
export function biggestWin(feedback: EnhancedFeedbackResult, task1: boolean, target: number): string {
  const bands = CRITERION_KEYS.map((k) => ({ k, band: feedback.scores[k] }));
  const low = Math.min(...bands.map((b) => b.band));
  if (low >= target) return `Every criterion is at Band ${target.toFixed(1)} or above. Keep this level and polish the details below.`;
  const lowest = bands.filter((b) => b.band === low).map((b) => b.k);
  const join = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const names = join(lowest.map((k) => criterionName(k, task1)));
  const areas = join([...new Set(lowest.map((k) => CRITERION_TAB[k].label))]);
  const verb = lowest.length === 1 ? 'is' : 'are';
  if (lowest.length === 4) return `All four criteria are at ${low.toFixed(1)}. Start with your essay, sentence by sentence.`;
  return `${names} ${verb} furthest from ${target.toFixed(1).replace(/\.0$/, '')}. Start with ${areas}.`;
}

/** Strengths or issues as one paragraph of sentences. */
export function asSentences(items: string[]): string {
  return items
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (/[.!?]["”’)]?$/.test(s) ? s : `${s}.`))
    .join(' ');
}

/** "+0.5", "−0.5" or "0.0", with a real minus sign so it reads in a screen reader. */
export function signedBand(delta: number): string {
  if (Math.abs(delta) < 0.01) return '0.0';
  return `${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}`;
}

/** 7 → "7", 7.5 → "7.5". */
export const shortBand = (b: number) => (b % 1 ? b.toFixed(1) : String(b));

// ── Words to upgrade ──────────────────────────────────────────────────────────

export interface Upgrade {
  key: string;
  word: string;
  count: number;
  before: string;
  hit: string;
  after: string;
  alts: string[];
  example?: string;
}

/**
 * The student's general words and memorised phrases, found in the browser
 * from the essay itself (api/_lib/reductiveWords.ts, api/_lib/stockPhrases.ts),
 * so the server does no work for them.
 */
export function useUpgrades(essay: string, question: string): Upgrade[] {
  return useMemo(() => {
    const phrases: Upgrade[] = stockHits(essay, question).map((h) => ({
      key: `p-${h.phrase}`, word: h.phrase, count: h.count, before: h.before, hit: h.match, after: h.after, alts: h.better, example: h.example,
    }));
    const words: Upgrade[] = findReductiveWords(essay, question).map((h) => ({
      key: `w-${h.word}`, word: h.word, count: h.count, before: h.before, hit: h.match, after: h.after, alts: h.better,
    }));
    return [...phrases, ...words].sort((a, b) => b.count - a.count);
  }, [essay, question]);
}
