/**
 * Offline checks for reading the AI's report while it streams
 * (src/lib/reportStream.ts): which part is being written, how far along, and
 * the bands and fixes the page shows before the report is finished.
 *
 *   npx tsx --tsconfig tsconfig.scripts.json scripts/test-report-stream.ts
 *
 * The traps it pins down: the evidence block at the start of a report has its
 * own "vocabulary" and "grammar" objects, and every analysed sentence has
 * "type": "grammar". The page's first step detector counted both, so it said
 * "Preparing grammar points" within seconds and then sat there.
 */
import { CRITERIA, normalizeScores } from '../api/_lib/bandScore.js';
import {
  REPORT_STEPS, SCORE_ONLY_STEPS, ReportStreamReader, emptyProgress, stepWeights, type ReportProgress,
} from '../src/lib/reportStream.js';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) console.log(`  ok   ${name}`);
  else { failures++; console.log(`  FAIL ${name}${detail ? `: ${detail}` : ''}`); }
}

const per = <T>(f: (k: string) => T) => Object.fromEntries(CRITERIA.map((k) => [k, f(k)]));
const SCORES = { taskAchievement: 7, coherenceCohesion: 7, lexicalResource: 6.5, grammaticalRangeAccuracy: 6, overall: 6.5 };
const FIXES = ['Fix agreement: "people is" must be "people are".', 'Develop the second reason with an example.', 'Vary your linking words.'];
const REPORT = {
  taskType: 'Task 2',
  topic: 'Public transport',
  wordCount: 274,
  evidence: {
    offTask: [],
    questionParts: ['agree or disagree with spending on public transport'],
    coverage: "developed: 'investing in buses'; thin: 'roads'",
    position: "'I strongly believe' kept to the end",
    support: ["'everyone knows' over-general"],
    cohesion: { paragraphs: 4, heavyLapses: ["'This' with no antecedent"], lightLapses: ["'Moreover' twice"] },
    vocabulary: { errors: ["'do a decision' collocation"], precise: ["'congestion'", "'alleviate'"] },
    grammar: { sentences: 16, realErrors: ["'it make' agreement"], slipOnlySentences: 3, complexStructures: 'varied and mostly working' },
  },
  bandRationale: per((k) => `The ${k} ladder line the evidence reaches.`),
  scores: SCORES,
  feedback: per((k) => ({ strengths: [`A ${k} strength.`], issues: [`A ${k} issue, quoting 'the essay'.`] })),
  priorityFixes: FIXES,
  readability: { summary: 'Easy to follow.', tips: [{ problem: 'Long sentence.', original: 'Sentence 3', clearer: 'Shorter.' }] },
  bandGapAnalysis: 'To reach Band 7: fix agreement in most sentences.',
  sampleResponse: 'A model answer.\n\nIts second paragraph.',
  sentenceAnalysis: Array.from({ length: 12 }, (_, i) => ({
    sentence: `Sentence ${i + 1} of the essay.`,
    type: i % 2 ? 'grammar' : 'word_choice',
    feedback: `Fix the verb in sentence ${i + 1}.`,
    improved: `Sentence ${i + 1}, rewritten.`,
  })),
  vocabulary: Array.from({ length: 6 }, (_, i) => ({ word: `word ${i}`, uzbek: `so'z ${i}`, english: 'meaning', exampleFromEssay: `Example ${i}.` })),
  grammar: Array.from({ length: 4 }, (_, i) => ({ kind: 'mistake', point: `Point ${i}`, explanation: 'Why.', yours: `Sentence ${i + 2}`, example: `Fixed ${i}.` })),
};
const RAW = JSON.stringify(REPORT);

/** Feeds `raw` in pieces of `size` characters and returns every snapshot the page would see. */
function replay(raw: string, size: number, scoreOnly = false) {
  const reader = new ReportStreamReader({ scoreOnly });
  const seen: { at: number; p: ReportProgress }[] = [];
  for (let end = size; ; end += size) {
    const at = Math.min(end, raw.length);
    const p = reader.update(raw.slice(0, at));
    if (p) seen.push({ at, p });
    if (at >= raw.length) break;
  }
  return seen;
}
const firstWhere = (seen: ReturnType<typeof replay>, f: (p: ReportProgress) => boolean) => seen.find((s) => f(s.p));

// ── The parts arrive in order, and none is announced early ──────────────────
console.log('steps');
{
  const seen = replay(RAW, 1);
  const steps = seen.map((s) => s.p.step);
  check('steps never go backwards', steps.every((s, i) => i === 0 || s >= steps[i - 1]));
  check('the last step is reached', steps[steps.length - 1] === REPORT_STEPS.length - 1, String(steps[steps.length - 1]));
  const at = (re: RegExp) => RAW.search(re);
  const stepStart = (n: number) => firstWhere(seen, (p) => p.step >= n)!.at;
  // A step starts at the character that ends its key, and never earlier.
  check('step 1 (marking) starts with bandRationale', stepStart(1) === at(/"bandRationale"\s*:/) + '"bandRationale":'.length, `${stepStart(1)}`);
  check('step 2 (fixes) starts with the feedback section', stepStart(2) === at(/"feedback"\s*:/) + '"feedback":'.length);
  check('step 3 (sample) starts with sampleResponse', stepStart(3) === at(/"sampleResponse"\s*:/) + '"sampleResponse":'.length);
  check('step 4 (sentences) starts with sentenceAnalysis', stepStart(4) === at(/"sentenceAnalysis"\s*:/) + '"sentenceAnalysis":'.length);
  const vocabAt = RAW.indexOf('"vocabulary":[');
  check('step 5 (words) starts with the vocabulary list, not the evidence one', stepStart(5) === vocabAt + '"vocabulary":'.length, `${stepStart(5)} vs ${vocabAt}`);
  const grammarAt = RAW.indexOf('"grammar":[');
  check('step 6 (grammar) starts with the grammar list, not "type": "grammar"', stepStart(6) === grammarAt + '"grammar":'.length, `${stepStart(6)} vs ${grammarAt}`);
  check('nothing is past step 1 inside the evidence block', !seen.some((s) => s.at <= RAW.indexOf('"bandRationale"') && s.p.step > 0));
}

// ── Percent ─────────────────────────────────────────────────────────────────
console.log('percent');
{
  const seen = replay(RAW, 7);
  const pcts = seen.map((s) => s.p.percent);
  check('percent never goes backwards', pcts.every((p, i) => i === 0 || p >= pcts[i - 1]));
  check('percent stays under 100 while writing', Math.max(...pcts) <= 99, String(Math.max(...pcts)));
  check('percent starts at the floor', emptyProgress().percent === 3 && Math.min(...pcts) >= 3);
  const fr = seen.map((s) => s.p.stepFraction);
  check('a step is never shown more than 90% done until the next part starts', Math.max(...fr) <= 0.9, String(Math.max(...fr)));
}

// ── The bands, early ────────────────────────────────────────────────────────
console.log('scores');
{
  const seen = replay(RAW, 1);
  const first = firstWhere(seen, (p) => p.scores !== null)!;
  const closes = RAW.indexOf('}', RAW.indexOf('"scores"')) + 1;
  check('bands appear exactly when the scores object closes', first.at === closes, `${first.at} vs ${closes}`);
  const final = normalizeScores(REPORT.scores)!;
  check('the early bands are the finished report\'s bands', JSON.stringify(first.p.scores) === JSON.stringify(final));
  check('the early overall equals the report\'s overall', first.p.scores!.overall === final.overall);
}
{
  // A reply with a band missing never shows bands.
  const broken = JSON.stringify({ ...REPORT, scores: { taskAchievement: 7, coherenceCohesion: 7, lexicalResource: 6.5 } });
  const seen = replay(broken, 5);
  check('three bands are not enough to show', !seen.some((s) => s.p.scores));
}
{
  // The server's ScorePatch swaps the scores object as the reply streams; what is read is what was sent.
  const locked = RAW.replace(/"scores":\{[^{}]*\}/, '"scores": {"taskAchievement":8,"coherenceCohesion":8,"lexicalResource":7.5,"grammaticalRangeAccuracy":7.5,"overall":8}');
  const first = firstWhere(replay(locked, 3), (p) => p.scores !== null)!;
  check('locked bands read as written', first.p.scores!.taskAchievement === 8 && first.p.scores!.overall === 8, JSON.stringify(first.p.scores));
}

// ── The fixes, early ────────────────────────────────────────────────────────
console.log('fixes');
{
  const seen = replay(RAW, 1);
  const done = firstWhere(seen, (p) => p.fixesDone)!;
  check('all three fixes arrive', done.p.fixes.length === 3 && done.p.fixes.every((f, i) => f === FIXES[i]), JSON.stringify(done.p.fixes));
  const closes = RAW.indexOf(']', RAW.indexOf('"priorityFixes"')) + 1;
  check('the list is done when it closes', done.at === closes, `${done.at} vs ${closes}`);
  const counts = seen.map((s) => s.p.fixes.length);
  check('fixes appear one at a time, in order', counts.every((c, i) => i === 0 || c >= counts[i - 1]) && counts.includes(1) && counts.includes(2));
  const second = firstWhere(seen, (p) => p.fixes.length === 2)!;
  check('a fix is shown only once it is complete', second.p.fixes[1] === FIXES[1] && !second.p.fixesDone);
}
{
  // A quote left unescaped inside a fix: reading stops cleanly, nothing throws, the bands still show.
  const slip = RAW.replace('Develop the second reason with an example.', 'Develop the "second" reason.');
  let threw = false;
  let seen: ReturnType<typeof replay> = [];
  try { seen = replay(slip, 4); } catch { threw = true; }
  check('an unescaped quote does not throw', !threw);
  check('the bands still show after a slip in the fixes', seen.some((s) => s.p.scores));
  const last = seen[seen.length - 1].p;
  check('what was read before the slip is whole strings only', last.fixes.every((f) => typeof f === 'string' && f.length > 0), JSON.stringify(last.fixes));
}

// ── What the next band needs ────────────────────────────────────────────────
console.log('band gap');
{
  const seen = replay(RAW, 1);
  const first = firstWhere(seen, (p) => p.bandGap !== null)!;
  check('the next-band line arrives whole', first.p.bandGap === REPORT.bandGapAnalysis, JSON.stringify(first.p.bandGap));
  const closes = RAW.indexOf('"', RAW.indexOf('"bandGapAnalysis"') + '"bandGapAnalysis":'.length + 1) + 1;
  check('and only once its string has closed', first.at === closes, `${first.at} vs ${closes}`);
  check('it comes after the fixes', first.p.fixesDone);
}

// ── Odd replies ─────────────────────────────────────────────────────────────
console.log('odd replies');
{
  const fenced = '```json\n' + RAW + '\n```';
  const seen = replay(fenced, 9);
  check('a code fence in front still reads', seen.some((s) => s.p.scores) && seen[seen.length - 1].p.step === REPORT_STEPS.length - 1);
}
{
  check('an empty reply is the starting state', new ReportStreamReader().update('') === null);
  check('prose with no report in it shows nothing', replay('I am sorry, I cannot help with that.', 4).length === 0);
}
{
  // Chunk size must not matter.
  const a = replay(RAW, 1).pop()!.p;
  const b = replay(RAW, 97).pop()!.p;
  const c = replay(RAW, RAW.length).pop()!.p;
  check('the same final state at any chunk size', JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(b) === JSON.stringify(c));
}

// ── The free weekly report: the bands only ──────────────────────────────────
console.log('score only');
{
  const scoreOnly = JSON.stringify({ taskType: 'Task 2', topic: 'Transport', wordCount: 274, evidence: REPORT.evidence, bandRationale: REPORT.bandRationale, scores: REPORT.scores });
  const seen = replay(scoreOnly, 3, true);
  const last = seen[seen.length - 1].p;
  check('two steps only', SCORE_ONLY_STEPS.length === 2 && last.step === 1);
  check('the bands show, the fixes never do', seen.some((s) => s.p.scores) && last.fixes.length === 0 && !last.fixesDone);
  check('percent stays under 100', Math.max(...seen.map((s) => s.p.percent)) <= 99);
  check('flagged as score only', last.scoreOnly === true);
  check('no next-band line', last.bandGap === null);
  check('the rail has one weight per step', stepWeights(true).length === 2 && stepWeights(false).length === REPORT_STEPS.length);
}

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nall report-stream checks passed');
