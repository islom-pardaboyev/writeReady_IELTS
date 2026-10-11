/**
 * Checks the level test's rules and the question bank, offline.
 *
 *   npx tsx scripts/test-level-test.ts
 *
 * Nothing here reaches Firebase or the network. It runs on
 * src/lib/levelTest.ts and the owner's bank, src/lib/levelTestQuestions.ts,
 * so a mistake made while editing the bank (a wrong answer index, a missing
 * option, a score band out of order) fails here before a student sees it.
 */
import { LEVEL_SCALE, QUESTIONS } from '../src/lib/levelTestQuestions.js';
import { LEVEL_TEST_DESCRIPTION, LEVEL_TEST_QUESTIONS, LEVEL_TEST_TITLE } from '../src/lib/levelTestMeta.js';
import { TEST_LENGTH, emptyAnswers, levelIndexOf, levelOf, questionLevelIndex, scoreOf } from '../src/lib/levelTest.js';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `: ${detail}`}`);
  if (!ok) failures++;
}

console.log('the bank');
{
  check('there are 40 questions', QUESTIONS.length === 40 && TEST_LENGTH === 40);
  check('the search description counts the same questions', LEVEL_TEST_QUESTIONS === QUESTIONS.length);
  check('the search title and description fit a results page', LEVEL_TEST_TITLE.length + ' | WriteReady IELTS'.length <= 65 && LEVEL_TEST_DESCRIPTION.length <= 160, `${LEVEL_TEST_TITLE.length} / ${LEVEL_TEST_DESCRIPTION.length}`);
  check('ids run 1 to 40 in order', QUESTIONS.every((q, i) => q.id === i + 1));
  check('every question has four options', QUESTIONS.every((q) => q.options.length === 4));
  check('every answer is an index of those options', QUESTIONS.every((q) => Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length));
  check('no question repeats an option', QUESTIONS.every((q) => new Set(q.options.map((o) => o.toLowerCase())).size === q.options.length),
    QUESTIONS.filter((q) => new Set(q.options.map((o) => o.toLowerCase())).size !== q.options.length).map((q) => q.id).join(', '));
  check('no question is empty', QUESTIONS.every((q) => q.question.trim().length > 5 && q.options.every((o) => o.trim().length > 0)));
  check('no question is asked twice', new Set(QUESTIONS.map((q) => q.question)).size === QUESTIONS.length);
  check('every question has a level that is on the scale', QUESTIONS.every((q) => LEVEL_SCALE.some((s) => s.code === q.level)));
  check('the level label matches the scale', QUESTIONS.every((q) => LEVEL_SCALE.find((s) => s.code === q.level)?.label === q.levelLabel));
  const order = QUESTIONS.map((q) => questionLevelIndex(q));
  check('the questions go from easy to hard', order.every((v, i) => i === 0 || v >= order[i - 1]));
  check('the correct answers are not all the same letter', new Set(QUESTIONS.map((q) => q.answer)).size > 1);
}

console.log('\nthe scale');
{
  check('it has seven levels, A1 to C2', LEVEL_SCALE.length === 7 && LEVEL_SCALE[0].code === 'A1' && LEVEL_SCALE[6].code === 'C2');
  check('it starts at zero', LEVEL_SCALE[0].min === 0);
  check('the bands rise', LEVEL_SCALE.every((s, i) => i === 0 || s.min > LEVEL_SCALE[i - 1].min));
  check('the top band can be reached', LEVEL_SCALE[6].min <= QUESTIONS.length);
}

console.log('\nscoring');
{
  const all = QUESTIONS.map((q) => q.answer);
  check('a blank test scores nothing', scoreOf(emptyAnswers()) === 0);
  check('a perfect test scores forty', scoreOf(all) === 40);
  check('a wrong answer scores nothing', scoreOf([...all.slice(0, 39), (QUESTIONS[39].answer + 1) % 4]) === 39);
  check('an unanswered question scores nothing', scoreOf([...all.slice(0, 39), null]) === 39);
  check('zero is A1', levelOf(0).code === 'A1');
  check('7 is still A1 and 8 is A2', levelOf(7).code === 'A1' && levelOf(8).code === 'A2');
  check('14 is A2 and 15 is B1', levelOf(14).code === 'A2' && levelOf(15).code === 'B1');
  check('20 is B1 and 21 is B1+', levelOf(20).code === 'B1' && levelOf(21).code === 'B1+');
  check('26 is B1+ and 27 is B2', levelOf(26).code === 'B1+' && levelOf(27).code === 'B2');
  check('32 is B2 and 33 is C1', levelOf(32).code === 'B2' && levelOf(33).code === 'C1');
  check('37 is C1 and 38 is C2', levelOf(37).code === 'C1' && levelOf(38).code === 'C2');
  check('forty is C2', levelOf(40).code === 'C2' && levelIndexOf(40) === 6);
  check('a score below zero is still A1', levelOf(-3).code === 'A1');
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
