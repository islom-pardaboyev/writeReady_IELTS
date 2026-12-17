import { CEFR, CEFR_RUBRIC, type Cefr } from './model.js';
import { asRaw } from './parse.js';
import { claudeWriter, model, obj, readJson, str, type AskModel } from '../vocabBot/generate.js';

/**
 * The level of words and collocations the admin adds by hand (the AI-written
 * ones get theirs in the same call that writes them). One small call.
 * A level is an extra: any failure leaves it empty and never stops a save.
 */

export interface CefrItem { word: string; meaning: string }

const SYSTEM = `You grade English vocabulary for an IELTS app. You get numbered items, each a word or phrase with its meaning.

${CEFR_RUBRIC}

Return levels: exactly one level per item, in the order given.`;

const SCHEMA = obj({ levels: { type: 'array', items: { ...str, enum: CEFR } } });

export async function rateCefr(items: CefrItem[], ask: AskModel): Promise<(Cefr | null)[]> {
  if (!items.length) return [];
  const content = items.map((x, i) => `${i + 1}. ${x.word.slice(0, 80)}: ${x.meaning.slice(0, 200)}`).join('\n');
  const { text, stopReason } = await ask({
    model: model(),
    max_tokens: 2000,
    system: SYSTEM,
    messages: [{ role: 'user', content }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  });
  const raw = asRaw(readJson(text, stopReason, 'level')).levels;
  const levels = Array.isArray(raw) && raw.length === items.length ? raw : [];
  return items.map((_, i) => ((CEFR as readonly string[]).includes(levels[i]) ? (levels[i] as Cefr) : null));
}

async function tryRate(items: CefrItem[]): Promise<(Cefr | null)[]> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || !items.length) return items.map(() => null);
  try {
    return await rateCefr(items, claudeWriter(key));
  } catch (e) {
    console.error('vocab: could not set a CEFR level:', e);
    return items.map(() => null);
  }
}

/** A word as the admin panel sends it, with a level filled in when it has none. */
export async function wordWithCefr(raw: unknown): Promise<unknown> {
  const w = asRaw(raw);
  if (w.cefr || typeof w.word !== 'string' || !w.word.trim()) return raw;
  const [cefr] = await tryRate([{ word: w.word, meaning: String(w.meaning ?? '') }]);
  return { ...w, cefr };
}

/** The same for the collocations of an article being saved. */
export async function articleWithCefr(raw: unknown): Promise<unknown> {
  const a = asRaw(raw);
  if (!Array.isArray(a.collocations)) return raw;
  const list = a.collocations.map(asRaw);
  const missing = list.filter((c) => !c.cefr && typeof c.phrase === 'string' && c.phrase.trim());
  const levels = await tryRate(missing.map((c) => ({ word: String(c.phrase), meaning: String(c.meaning ?? '') })));
  const found = new Map(missing.map((c, i) => [c, levels[i]]));
  return { ...a, collocations: list.map((c) => (found.get(c) ? { ...c, cefr: found.get(c) } : c)) };
}
