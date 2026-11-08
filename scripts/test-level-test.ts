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
import {
  TEST_LENGTH, clearProgress, emptyAnswers, levelIndexOf, levelOf, loadProgress, questionLevelIndex, saveProgress, scoreOf,
  shuffledOrders, validOrders,
} from '../src/lib/levelTest.js';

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

console.log('\nshuffled options');
{
  // A small seeded generator, so these checks give the same answer every run.
  const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const orders = shuffledOrders(seeded(7));
  check('every question gets a permutation of its options', validOrders(orders));
  check('the same seed gives the same layout', JSON.stringify(shuffledOrders(seeded(7))) === JSON.stringify(orders));
  check('another seed gives another layout', JSON.stringify(shuffledOrders(seeded(8))) !== JSON.stringify(orders));
  check('the questions stay in bank order', orders.length === QUESTIONS.length);

  // The right answer's place on screen, over many attempts: no letter should stand out.
  const rand = seeded(42);
  const place = [0, 0, 0, 0];
  const RUNS = 500;
  for (let r = 0; r < RUNS; r++) {
    shuffledOrders(rand).forEach((order, q) => { place[order.indexOf(QUESTIONS[q].answer)]++; });
  }
  const share = place.map((n) => n / (RUNS * QUESTIONS.length));
  check('the right answer lands on every letter about a quarter of the time', share.every((s) => s > 0.22 && s < 0.28), share.map((s) => s.toFixed(3)).join(' '));
  check('always picking B no longer reaches B2', (() => {
    // Someone who taps the second letter every time: the score they'd get on one layout.
    const o = shuffledOrders(seeded(3));
    const answers = QUESTIONS.map((_, q) => o[q][1]);
    return scoreOf(answers) < LEVEL_SCALE[4].min;
  })());

  // Answers are bank indexes, so a perfect test still scores forty on any layout.
  check('picking the right option on screen scores forty', (() => {
    const o = shuffledOrders(seeded(11));
    const answers = QUESTIONS.map((q, i) => o[i][o[i].indexOf(q.answer)]);
    return scoreOf(answers) === 40;
  })());

  check('a layout with a repeated option is refused', !validOrders(orders.map((o, i) => (i === 0 ? [0, 0, 1, 2] : o))));
  check('a layout with the wrong length is refused', !validOrders(orders.slice(1)) && !validOrders(orders.map((o, i) => (i === 5 ? o.slice(1) : o))));
  check('junk is refused', !validOrders(null) && !validOrders('x') && !validOrders([[0, 1, 2, 3]]));
}

console.log('\nprogress kept in the tab');
{
  const store = new Map<string, string>();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
  const orders = shuffledOrders();
  const answers = emptyAnswers();
  answers[0] = 2; answers[7] = 0;
  saveProgress({ answers, orders, index: 8, seconds: 95 });
  const back = loadProgress();
  check('a reload brings back the answers and the same layout', !!back && back.index === 8 && back.seconds === 95
    && back.answers[0] === 2 && back.answers[7] === 0 && JSON.stringify(back.orders) === JSON.stringify(orders));

  // Progress saved by the old page had no layout: the answers stay, a fresh layout is drawn.
  store.set('wr_level_test', JSON.stringify({ answers, index: 3, seconds: 10 }));
  const old = loadProgress();
  check('progress from before the shuffle still loads, with a layout', !!old && old.answers[0] === 2 && old.index === 3 && validOrders(old.orders));

  store.set('wr_level_test', JSON.stringify({ answers, orders: [[0, 0, 0, 0]], index: 3, seconds: 10 }));
  check('a broken saved layout is replaced', validOrders(loadProgress()?.orders));
  clearProgress();
  check('finishing clears it', loadProgress() === null);
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
