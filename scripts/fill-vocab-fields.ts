/**
 * Fills the new word fields (Uzbek, synonyms, antonyms, word family, collocations) on topics that were
 * written before those fields existed. It never changes a field that already has a value.
 *
 * Two steps, so nothing reaches the live Firestore unseen:
 *
 *   1. Ask. Reads the topics and asks the AI (PAID: one call per topic) for the missing fields.
 *      Writes only a file for you to read and edit; the database is not touched.
 *        npx tsx --env-file=.env scripts/fill-vocab-fields.ts                       # every topic
 *        npx tsx --env-file=.env scripts/fill-vocab-fields.ts --topic=environment   # one topic
 *        (add --out=file.json to choose the file; default vocab-fill-proposed.json. Do not commit it.)
 *
 *   2. Write. Reads the checked file and writes it to the LIVE Firestore. Each field is written only if the
 *      word still has none (it is read again at that moment), so editing in the admin in between is safe.
 *        npx tsx --env-file=.env scripts/fill-vocab-fields.ts --write [--out=file.json]
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { initFirebase } from '../api/_lib/shared.js';
import { db } from '../api/_lib/db.js';
import { VOCAB_TOPICS, VOCAB_WORDS, WORD_LIST_MAX } from '../api/_lib/vocab/model.js';
import { claudeWriter, model, readJson, obj, str, costOf } from '../api/_lib/vocabBot/generate.js';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const write = process.argv.includes('--write');
const out = arg('out') ?? 'vocab-fill-proposed.json';
const only = arg('topic');

type Fields = { uz?: string; synonyms?: string[]; antonyms?: string[]; family?: string[]; collocations?: string[] };
interface Proposal { topic: string; word: string; wordId: string; fields: Fields }

const LIST_KEYS = ['synonyms', 'antonyms', 'family', 'collocations'] as const;

const SYSTEM = `You add study fields to the vocabulary words of an IELTS Writing course for Uzbek students. For each word you are given: the word, its meaning and its example sentence. Return one entry per word, with the word spelled exactly as given. Fill only the fields listed in "need" for that word; give an empty string or empty list for the others.

- uz: the natural Uzbek for the word in the sense it has in the example sentence, not each word translated one by one: give what a fluent speaker would say for the idea. Latin script only, never Cyrillic, and no Russian or English words unless Uzbek really uses that word. One to three short renderings separated by commas, the most common first. No explanation, no brackets. Never a copy of the English.
- synonyms: up to 4 English words or phrases that could replace the word in the example sentence without changing its meaning, in the same part of speech and form. Fewer is better than weak: an empty list when nothing really fits. Never the word itself.
- antonyms: up to 3 words that mean the opposite in this sense. An empty list when there is no real opposite.
- family: up to 4 other forms of the same word, each with its part of speech in brackets: "vulnerability (noun)". Only forms that exist. An empty list for a phrase or collocation.
- collocations: up to 4 natural phrases of 2 to 4 words that contain the word, used in an exercise where the FIRST word of the phrase is hidden: the first word must be the one that makes the collocation and no other common word could take its place. No phrase that begins with a, an or the, or with the target word. An empty list when none exists, and always empty when the word is itself a collocation.`;

const strings = { type: 'array', items: str };
const SCHEMA = obj({ words: { type: 'array', items: obj({ word: str, uz: str, synonyms: strings, antonyms: strings, family: strings, collocations: strings }) } });

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const cleanList = (v: unknown, max: number) =>
  [...new Set((Array.isArray(v) ? v : []).map((x) => clean(x, max)).filter(Boolean))].slice(0, WORD_LIST_MAX);

async function ask() {
  const key = (process.env.ANTHROPIC_API_KEY ?? '').trim();
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set (use --env-file=.env).');
  const ai = claudeWriter(key);
  initFirebase();
  const topics = await db().collection(VOCAB_TOPICS).get();
  const proposals: Proposal[] = [];
  let spent = 0;

  for (const t of topics.docs) {
    if (only && t.id !== only) continue;
    const words = await t.ref.collection(VOCAB_WORDS).get();
    const todo = words.docs
      .map((d) => {
        const w = d.data();
        const need = [...(w.uz ? [] : ['uz']), ...LIST_KEYS.filter((k) => !(Array.isArray(w[k]) && w[k].length))];
        return { id: d.id, word: String(w.word ?? ''), meaning: String(w.meaning ?? ''), example: String(w.example ?? ''), pos: String(w.part_of_speech ?? ''), need };
      })
      .filter((w) => w.word && w.need.length);
    if (!todo.length) {
      console.log(`  skip     ${t.id}: nothing missing`);
      continue;
    }
    console.log(`  asking   ${t.id}: ${todo.length} words`);
    const res = await ai({
      model: model(),
      max_tokens: 16000,
      system: SYSTEM,
      messages: [{ role: 'user', content: JSON.stringify(todo.map(({ id: _id, ...w }) => w)) }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    spent += costOf(res.usage);
    const got = (readJson(res.text, res.stopReason, 'the word fields') as { words?: Record<string, unknown>[] }).words ?? [];
    for (const w of todo) {
      const g = got.find((x) => clean(x.word, 80).toLowerCase() === w.word.toLowerCase());
      if (!g) continue;
      const fields: Fields = {};
      if (w.need.includes('uz') && clean(g.uz, 200)) fields.uz = clean(g.uz, 200);
      for (const k of LIST_KEYS) {
        if (!w.need.includes(k)) continue;
        const list = cleanList(g[k], k === 'collocations' ? 80 : 60);
        if (list.length) fields[k] = list;
      }
      if (Object.keys(fields).length) proposals.push({ topic: t.id, word: w.word, wordId: w.id, fields });
    }
  }
  writeFileSync(out, JSON.stringify(proposals, null, 2));
  console.log(`\n${proposals.length} words proposed, about $${spent.toFixed(2)} spent. Read and edit ${out}, then run again with --write.`);
}

async function save() {
  const proposals = JSON.parse(readFileSync(out, 'utf8')) as Proposal[];
  initFirebase();
  let words = 0;
  let fieldsWritten = 0;
  for (const p of proposals) {
    const ref = db().collection(VOCAB_TOPICS).doc(p.topic).collection(VOCAB_WORDS).doc(p.wordId);
    const snap = await ref.get();
    if (!snap.exists) continue;
    const cur = snap.data() ?? {};
    const patch: Record<string, unknown> = {};
    if (p.fields.uz && !cur.uz) patch.uz = clean(p.fields.uz, 200);
    for (const k of LIST_KEYS) {
      const list = cleanList(p.fields[k], k === 'collocations' ? 80 : 60);
      if (list.length && !(Array.isArray(cur[k]) && cur[k].length)) patch[k] = list;
    }
    if (!Object.keys(patch).length) continue;
    await ref.set(patch, { merge: true });
    words += 1;
    fieldsWritten += Object.keys(patch).length;
  }
  console.log(`Wrote ${fieldsWritten} fields on ${words} words (fields that already had a value were left alone).`);
}

(write ? save() : ask()).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
