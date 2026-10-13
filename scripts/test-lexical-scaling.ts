/**
 * Offline checks for the length-scaled Lexical Resource limits and the three
 * rule clarifications added on 2026-10-13 (api/feedback.ts). No API calls.
 *
 *   npx tsx --tsconfig tsconfig.scripts.json scripts/test-lexical-scaling.ts
 *
 * Why: a Cambridge 21 sample marked Band 7.5 by examiners was scored 6.5 (TR 6,
 * CC 7, LR 6, GRA 6.5). The scorer's own notes showed an apostrophe counted as
 * a vocabulary error, a misspelling listed as a precise item, the 250-word
 * counts used on a 340-word essay, and "over-general" (Band 7) read as
 * "insufficiently developed" (Band 6).
 */
import { buildPrompt, lengthLine, promptParts } from '../api/feedback.js';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) console.log(`  ok   ${name}`);
  else { failures++; console.log(`  FAIL ${name}${detail ? `: ${detail}` : ''}`); }
}

console.log('length line');
check('nothing for an answer of 250 words', lengthLine(250) === '');
check('nothing for a short answer', lengthLine(180) === '');
check('nothing just over the minimum', lengthLine(280) === '');
const l340 = lengthLine(340);
check('340 words: factor 1.36', l340.includes('1.36 times'), l340);
check('340 words: Band 8 at most 4', l340.includes('Band 8 at most 4;'));
check('340 words: Band 7 at most 5', l340.includes('Band 7.5 and Band 7 at most 5;'));
check('340 words: Band 6.5 is 6 to 8', l340.includes('Band 6.5 from 6 to 8;'));
check('340 words: Band 6 from 9', l340.includes('Band 6 from 9.'));
const l300 = lengthLine(300);
check('300 words: Band 6 only moves from 7 to 8', l300.includes('Band 6 from 8.') && l300.includes('Band 8 at most 3;') && l300.includes('Band 6.5 from 5 to 7;'), l300);
check('a bad count never produces a line', lengthLine(NaN) === '' && lengthLine(Infinity) === '');

console.log('prompt');
const essay = 'word '.repeat(340).trim();
const full = buildPrompt('Q', essay, 'Task 2', 340);
const short = buildPrompt('Q', 'word '.repeat(240).trim(), 'Task 2', 240);
check('the limits sit with the essay', full.includes('LENGTH: this answer has 340 words'));
check('and not with a 240-word one', !short.includes('LENGTH:'));
const a = promptParts(essay, 'Q', 'Task 2', 340);
const b = promptParts('word '.repeat(240).trim(), 'Q', 'Task 2', 240);
check('the limits are in the variable half', a.variable.includes('LENGTH: this answer has 340 words'));
check('the cached half is the same for every length', a.cacheable === b.cacheable && !a.cacheable.includes('LENGTH: this answer has'));
check('an error cannot also be a precise item', full.includes('can never also be a precise item'));
check('an apostrophe is not a vocabulary error', full.includes('is never a vocabulary error'));
check('a wrong preposition is not a grammar error', full.includes('is a Lexical Resource error and is not a real grammar error'));
check('over-general is Band 7', full.includes('"over-general" or "lacks focus"') && full.includes('that is Band 7'));
check('several means three or more', full.includes('"Several" means three or more'));

if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nall lexical-scaling checks passed');
