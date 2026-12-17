/**
 * The article of a vocabulary topic: one short essay-style text that uses the
 * topic's words, with its useful collocations and grammar structures marked,
 * and a note for each. Shared by the server (which checks and stores it), the
 * admin panel (which edits it), the Mini App (which shows it) and the PDF
 * builder, so it must stay free of server-only imports.
 *
 * Stored on the topic document as `article`. The text carries its own marks:
 *
 *   {w:innovation}          a topic word, as it appears in the sentence
 *   {c:everyday life}       a collocation
 *   {g1:if it were slower}  the part of a sentence that shows grammar note 1
 *
 * Marks never nest and never cross a sentence. `grammar[0]` is note 1, and so on.
 */

// Types only: the dev server cannot follow a value import between the shared files.
import type { Cefr } from './model.js';

export interface ArticleSection {
  /** Short heading; empty for the introduction. */
  heading: string;
  /** Paragraph text with the marks above. */
  text: string;
}

export interface ArticleGrammar {
  /** "Second conditional" */
  name: string;
  /** One plain line: what it does. Optional: notes written before it have none. */
  gist?: string;
  /** "if + [subject] + [past simple], [subject] + would + [verb]": words in [square brackets] are slots the writer fills. */
  formula: string;
  /** When to use it, in plain words. */
  explanation: string;
  /** A mistake learners make with it, and the same sentence corrected. Optional. */
  wrong?: string;
  right?: string;
  /** Where it helps in an IELTS essay. Optional. */
  tip?: string;
  /** A second example, not from the article. The article's own example is the marked part of the text. */
  example: string;
}

export interface ArticleCollocation {
  phrase: string;
  /** CEFR level. Optional. */
  cefr?: Cefr;
  /** The Uzbek translation. Optional: articles written before it have none. */
  uz?: string;
  meaning: string;
  example: string;
}

/** The formula cut into pieces: a [slot] is something the writer fills in, the rest is fixed. */
export function formulaParts(formula: string): { text: string; slot: boolean }[] {
  const out: { text: string; slot: boolean }[] = [];
  for (const m of formula.matchAll(/\[([^\]]+)\]|([^[\]]+)/g)) {
    if (m[1]) out.push({ text: m[1].trim(), slot: true });
    else {
      for (const t of m[2].split('+')) {
        const x = t.trim();
        if (!x) continue;
        // A bare comma belongs to the piece before it, not to a chip of its own.
        if (/^[,;:]+$/.test(x) && out.length) out[out.length - 1].text += x;
        else out.push({ text: x, slot: false });
      }
    }
  }
  return out;
}

/** The formula as plain text, without the brackets. */
export const plainFormula = (formula: string) => formula.replace(/\[([^\]]+)\]/g, '$1');

export interface Article {
  title: string;
  sections: ArticleSection[];
  grammar: ArticleGrammar[];
  collocations: ArticleCollocation[];
}

/** The most the editor and the parsers accept. */
export const ARTICLE_LIMITS = { sections: 8, text: 2400, grammar: 6, collocations: 10 } as const;

export class ArticleError extends Error {}

// ── Reading the marks ────────────────────────────────────────────────────

export type Piece =
  | { kind: 'text'; text: string }
  | { kind: 'word'; text: string }
  | { kind: 'colloc'; text: string }
  | { kind: 'grammar'; text: string; n: number };

const MARK = /\{(w|c|g(\d{1,2})):([^{}\n]{1,160})\}/g;

/** A paragraph cut into plain text and marked parts. */
export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of text.matchAll(MARK)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ kind: 'text', text: text.slice(last, at) });
    if (m[1] === 'w') out.push({ kind: 'word', text: m[3] });
    else if (m[1] === 'c') out.push({ kind: 'colloc', text: m[3] });
    else out.push({ kind: 'grammar', text: m[3], n: Number(m[2]) });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}

const markOf = (p: Piece) => (p.kind === 'word' ? `{w:${p.text}}` : p.kind === 'colloc' ? `{c:${p.text}}` : p.kind === 'grammar' ? `{g${p.n}:${p.text}}` : p.text);
const toText = (ps: Piece[]) => ps.map(markOf).join('');

export const plain = (text: string) => pieces(text).map((p) => p.text).join('');

export const countWords = (text: string) => (plain(text).match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) ?? []).length;

/** Words in the article's text, without headings and notes. */
export const articleWords = (a: Article) => a.sections.reduce((n, s) => n + countWords(s.text), 0);

/** The marked part of the text that shows grammar note `n` (1-based), or null. */
export function grammarExample(a: Article, n: number): string | null {
  for (const s of a.sections) {
    for (const p of pieces(s.text)) if (p.kind === 'grammar' && p.n === n) return p.text;
  }
  return null;
}

/**
 * The whole sentence of the article that holds grammar note `n` (1-based), as
 * plain text, for "In the article: …". Falls back to the marked part alone.
 */
export function grammarSentence(a: Article, n: number): string | null {
  for (const sec of a.sections) {
    const ps = pieces(sec.text);
    const at = ps.findIndex((p) => p.kind === 'grammar' && p.n === n);
    if (at < 0) continue;
    const before = ps.slice(0, at).map((p) => p.text).join('');
    const after = ps.slice(at + 1).map((p) => p.text).join('');
    const start = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? ')) + 1;
    const stop = after.search(/[.!?](\s|$)/);
    const head = before.slice(start).trim();
    const tail = stop < 0 ? after.trim() : after.slice(0, stop + 1).trim();
    const sentence = `${head} ${ps[at].text}${/^[\s,.;:!?]/.test(tail) || !tail ? '' : ' '}${tail}`.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
    return sentence.charAt(0).toUpperCase() + sentence.slice(1);
  }
  return null;
}

// ── Matching a topic word to the way it appears in the text ──────────────

const tokens = (w: string) => w.toLowerCase().replace(/[^a-z' -]+/g, ' ').split(/[\s-]+/).filter(Boolean);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A pattern for a topic word in any of its forms: each token may continue
 * after its stem, so "breakthrough" finds "breakthroughs" and "outsource"
 * finds "outsourcing". Irregular forms ("kept" for "keep") are not found.
 */
function wordSource(word: string): string | null {
  const ts = tokens(word);
  if (!ts.length) return null;
  return ts.map((t) => `${escape(t.slice(0, Math.max(3, t.length - 3)))}[a-z']*`).join('[\\s-]+');
}

/** True when `marked` is the topic word `word` in some form. */
export function isForm(marked: string, word: string): boolean {
  const src = wordSource(word);
  return !!src && new RegExp(`^${src}$`, 'i').test(marked.trim());
}

// ── Checking an article ──────────────────────────────────────────────────

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, max) : '');
const list = (v: unknown, max: number): Record<string, unknown>[] =>
  (Array.isArray(v) ? v.slice(0, max) : []).map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}));

export interface CleanOptions {
  /** Mark a topic word that the text uses but the author left unmarked (the AI's output). Not for hand edits. */
  autoMark?: boolean;
}

export interface CleanArticle {
  article: Article;
  /** What was fixed or is missing, for whoever reads the result. */
  notes: string[];
}

/**
 * Turns whatever was sent into an Article, or throws ArticleError when there is
 * no text to show. Marks that point at a missing grammar note are removed and
 * the notes are numbered again, so a half-edited article cannot break a screen.
 * `words` are the topic's words, to report the ones the text does not use.
 */
export function cleanArticle(raw: unknown, words: string[] = [], options: CleanOptions = {}): CleanArticle {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const notes: string[] = [];

  const title = s(r.title, 120);
  let sections = list(r.sections, ARTICLE_LIMITS.sections)
    .map((x) => ({ heading: s(x.heading, 80), text: s(x.text, ARTICLE_LIMITS.text) }))
    .filter((x) => x.text);
  if (!sections.length) throw new ArticleError('The article has no text.');
  if (!title) throw new ArticleError('The article needs a title.');

  // Grammar notes: keep the ones the text uses, in order, and number them again.
  const used = new Set<number>();
  for (const sec of sections) for (const p of pieces(sec.text)) if (p.kind === 'grammar') used.add(p.n);
  const rawGrammar = list(r.grammar, ARTICLE_LIMITS.grammar).map((g) => ({
    name: s(g.name, 80), gist: s(g.gist, 100), formula: s(g.formula, 160), explanation: s(g.explanation, 400), example: s(g.example, 300),
    wrong: s(g.wrong, 200), right: s(g.right, 200), tip: s(g.tip, 200),
  }));
  const renumber = new Map<number, number>();
  const grammar: ArticleGrammar[] = [];
  rawGrammar.forEach((g, i) => {
    if (!used.has(i + 1)) {
      if (g.name) notes.push(`Grammar note "${g.name}" was left out: no part of the text is marked with it.`);
      return;
    }
    if (!g.name || !g.explanation) {
      notes.push(`Grammar note ${i + 1} was left out: it needs a name and an explanation.`);
      return;
    }
    grammar.push(g);
    renumber.set(i + 1, grammar.length);
  });

  sections = sections.map((sec) => ({
    heading: sec.heading,
    text: toText(pieces(sec.text).map((p): Piece => {
      // A brace left in plain text is a broken mark: drop it so it never shows on a screen.
      if (p.kind === 'text') return { kind: 'text', text: p.text.replace(/[{}]/g, '') };
      if (p.kind !== 'grammar') return p;
      const n = renumber.get(p.n);
      return n ? { kind: 'grammar', text: p.text, n } : { kind: 'text', text: p.text };
    })),
  }));

  // Topic words: every one should be marked once.
  const missing: string[] = [];
  for (const word of words) {
    const src = wordSource(word);
    if (!src) continue;
    const found = sections.some((sec) => pieces(sec.text).some((p) => p.kind === 'word' && isForm(p.text, word)));
    if (found) continue;
    if (options.autoMark) {
      const re = new RegExp(`\\b${src}\\b`, 'i');
      let done = false;
      sections = sections.map((sec) => {
        if (done) return sec;
        const next = pieces(sec.text).flatMap((p): Piece[] => {
          if (done || p.kind !== 'text') return [p];
          const m = re.exec(p.text);
          if (!m) return [p];
          done = true;
          return [
            { kind: 'text', text: p.text.slice(0, m.index) },
            { kind: 'word', text: m[0] },
            { kind: 'text', text: p.text.slice(m.index + m[0].length) },
          ].filter((x) => x.text) as Piece[];
        });
        return { heading: sec.heading, text: toText(next) };
      });
      if (done) continue;
    }
    missing.push(word);
  }
  if (missing.length) notes.push(`${missing.length === 1 ? 'This topic word is' : 'These topic words are'} not in the article: ${missing.join(', ')}.`);

  const collocations = list(r.collocations, ARTICLE_LIMITS.collocations)
    .map((c) => ({
      phrase: s(c.phrase, 80), meaning: s(c.meaning, 200), example: s(c.example, 300),
      ...(s(c.uz, 200) ? { uz: s(c.uz, 200) } : {}),
      ...(typeof c.cefr === 'string' && /^(A[12]|B[12]|C[12])$/.test(c.cefr) ? { cefr: c.cefr as Cefr } : {}),
    }))
    .filter((c) => c.phrase && c.meaning);

  const article: Article = { title, sections, grammar, collocations };
  if (articleWords(article) < 120) throw new ArticleError('The article is too short to be useful (under 120 words).');
  return { article, notes };
}

/** An article as the Mini App reads it from the topic document: null when it is missing or unusable. */
export function readArticle(raw: unknown): Article | null {
  if (!raw || typeof raw !== 'object') return null;
  try {
    return cleanArticle(raw).article;
  } catch {
    return null;
  }
}
