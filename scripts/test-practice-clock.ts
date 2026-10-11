/**
 * Offline checks for the Practice and Quick Write clocks (src/lib/practiceClock.ts).
 *
 *   npx tsx --tsconfig tsconfig.scripts.json scripts/test-practice-clock.ts
 */
import { clockText, countdown, readSeconds, TARGET_MINUTES, targetShare } from '../src/lib/practiceClock.js';

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
}

console.log('the clock face');
check('zero', clockText(0) === '0:00');
check('seconds are padded', clockText(65) === '1:05');
check('minutes are not', clockText(12 * 60 + 40) === '12:40');
check('past an hour keeps counting minutes', clockText(61 * 60) === '61:00');

console.log('how much of the suggested time is used');
check('Task 1 aims for 20, Task 2 for 40', TARGET_MINUTES[1] === 20 && TARGET_MINUTES[2] === 40);
check('nothing at the start', targetShare(0, 1) === 0);
check('half way through Task 1', targetShare(600, 1) === 0.5);
check('half way through Task 2', targetShare(1200, 2) === 0.5);
check('never more than full', targetShare(5000, 1) === 1);

console.log('Quick Write countdown');
check('time left', countdown(760, 1200).text === '7:20' && countdown(760, 1200).over === false);
check('exactly out of time is over', countdown(1200, 1200).over === true && countdown(1200, 1200).text === '0:00');
check('counts how far over', countdown(1280, 1200).text === '1:20' && countdown(1280, 1200).over === true);

console.log('seconds as a saved draft holds them');
check('a good value is kept', readSeconds(125) === 125);
check('junk is zero', readSeconds('x') === 0 && readSeconds(-3) === 0 && readSeconds(undefined) === 0 && readSeconds(NaN) === 0);
check('fractions are dropped', readSeconds(9.8) === 9);

console.log(failures ? `\n${failures} failed` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
