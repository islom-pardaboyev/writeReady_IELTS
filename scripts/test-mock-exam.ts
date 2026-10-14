/**
 * Offline checks for the Mock Exam clock and time split (src/lib/mockExam.ts).
 *
 *   npx tsx --tsconfig tsconfig.scripts.json scripts/test-mock-exam.ts
 */
import { EXAM_SECONDS, readSpent, splitAdvice, splitMinutes, timerAlert, timerText } from '../src/lib/mockExam.js';

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
}

console.log('the clock counts down in minutes and seconds');
check('a full exam starts at 60:00', timerText(EXAM_SECONDS) === '60:00');
check('one second in reads 59:59', timerText(EXAM_SECONDS - 1) === '59:59');
check('exactly 59 minutes reads 59:00', timerText(59 * 60) === '59:00');
check('61 seconds reads 01:01', timerText(61) === '01:01');
check('60 seconds reads 01:00', timerText(60) === '01:00');
check('the last minute counts seconds', timerText(59) === '00:59');
check('one second reads 00:01', timerText(1) === '00:01');
check('every second changes the reading', timerText(600) !== timerText(599));
check('zero is time up', timerText(0) === 'Time is up');
check('below zero is time up', timerText(-5) === 'Time is up');

console.log('alerts at 10 and 5 minutes');
check('none above 10 minutes', timerAlert(601) === 'none');
check('ten at 10 minutes', timerAlert(600) === 'ten');
check('still ten at 5:01', timerAlert(301) === 'ten');
check('five at 5 minutes', timerAlert(300) === 'five');
check('five in the last second', timerAlert(1) === 'five');
check('up at zero', timerAlert(0) === 'up');

console.log('time spent on each part');
check('rounds to minutes', splitMinutes({ 1: 27 * 60 + 20, 2: 19 * 60 - 10 }).join() === '27,19');
check('no advice for a few minutes of writing', splitAdvice({ 1: 200, 2: 60 }) === null);
check('no advice for a sensible split', splitAdvice({ 1: 22 * 60, 2: 36 * 60 }) === null);
check(
  'says how far Part 1 ran over',
  splitAdvice({ 1: 27 * 60, 2: 19 * 60 }) ===
    'Part 1 took 7 minutes longer than the 20 it should. Part 2 is worth twice as much, so give it the extra time.',
);
check('says when Part 2 got no time', splitAdvice({ 1: 15 * 60, 2: 0 })?.startsWith('You spent no time on Part 2') === true);

console.log('what a saved draft says about time spent');
check('a good value is kept', readSpent({ 1: 100, 2: 250 })[2] === 250);
check('missing is zero', readSpent(undefined)[1] === 0 && readSpent(undefined)[2] === 0);
check('junk is zero', readSpent({ 1: 'x', 2: -4 })[1] === 0 && readSpent({ 1: 'x', 2: -4 })[2] === 0);
check('never more than the exam', readSpent({ 1: 99999, 2: 0 })[1] === EXAM_SECONDS);

console.log(failures ? `\n${failures} failed` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
