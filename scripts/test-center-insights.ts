/**
 * Checks the learning-center portal's rules, offline.
 *
 *   npx tsx scripts/test-center-insights.ts
 *
 * Who needs attention, band progress, the class trend, and the places and
 * contract warnings (src/lib/centerInsights.ts). Nothing here reaches Firebase.
 */
import {
  attentionFor, attentionList, classSummary, classTrend, contractAlert, overallOf, progressOf, seatAlert, signed,
  type StudentFacts,
} from '../src/lib/centerInsights.js';

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
}

const NOW = new Date(2026, 9, 14, 12, 0, 0); // 14 Oct 2026
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const pt = (days: number, band: number) => ({ at: ago(days), band });
function student(over: Partial<StudentFacts>): StudentFacts {
  return { id: 's', name: 'Aziza', joinedAt: ago(30), lastActive: ago(1), points: [], monthlyCount: 0, ...over };
}
const kinds = (s: StudentFacts, allowance = 12) => attentionFor(s, allowance, NOW).map((f) => f.kind);

console.log('needs attention');
check('an active student with reports is fine', kinds(student({ points: [pt(10, 6), pt(2, 6.5)] })).length === 0);
check('inactive at exactly 7 days', kinds(student({ lastActive: ago(7) })).join() === 'inactive');
check('not inactive at 6 days', kinds(student({ lastActive: ago(6) })).length === 0);
check('the detail says how many days', attentionFor(student({ lastActive: ago(12) }), 12, NOW)[0].detail === 'No activity for 12 days');
check('never started after the grace days', kinds(student({ lastActive: null, joinedAt: ago(3) })).join() === 'never');
check('a student who joined today is not "never started"', kinds(student({ lastActive: null, joinedAt: ago(0) })).length === 0);
check('two days in is still inside the grace', kinds(student({ lastActive: null, joinedAt: ago(2) })).length === 0);
check('an older record with no join date and no activity is flagged', kinds(student({ lastActive: null, joinedAt: null })).join() === 'never');
check('never started is not also inactive', !kinds(student({ lastActive: null })).includes('inactive'));
check('a drop of half a band is flagged', kinds(student({ points: [pt(20, 6.5), pt(2, 6)] })).join() === 'dropped');
check('a drop of less than half a band is not', kinds(student({ points: [pt(20, 6.5), pt(2, 6.4)] })).length === 0);
check('only the last two reports are compared', kinds(student({ points: [pt(30, 7), pt(20, 5.5), pt(2, 6)] })).length === 0);
check('one report cannot drop', kinds(student({ points: [pt(2, 4)] })).length === 0);
check('using the whole allowance is flagged', kinds(student({ monthlyCount: 12 })).join() === 'quota');
check('one report short of the allowance is not', kinds(student({ monthlyCount: 11 })).length === 0);
check('an allowance of 0 never flags', kinds(student({ monthlyCount: 5 }), 0).length === 0);
{
  const flags = attentionFor(student({ lastActive: ago(9), points: [pt(15, 7), pt(9, 6)], monthlyCount: 12 }), 12, NOW).map((f) => f.kind);
  check('several reasons come most urgent first', flags.join() === 'inactive,dropped,quota');
}
{
  const list = attentionList([
    student({ id: 'a', name: 'Zed', monthlyCount: 12 }),
    student({ id: 'b', name: 'Bek', lastActive: ago(10) }),
    student({ id: 'c', name: 'Ali', lastActive: null }),
    student({ id: 'd', name: 'Cara', lastActive: ago(20) }),
    student({ id: 'e', name: 'Fine' }),
  ], 12, NOW);
  check('the list leaves out students who are fine', list.length === 4 && !list.some((i) => i.id === 'e'));
  check('inactive first (by name), then never started, then quota', list.map((i) => i.id).join() === 'b,d,c,a');
}

console.log('\nprogress');
check('fewer than two reports has no progress', progressOf([]) === null && progressOf([pt(1, 6)]) === null);
{
  const p = progressOf([pt(40, 5.5), pt(20, 6), pt(1, 6.5)])!;
  check('first, latest and change', p.first === 5.5 && p.latest === 6.5 && p.change === 1 && p.reports === 3);
}
check('a change is rounded to a tenth', progressOf([pt(2, 6.1), pt(1, 6.4)])!.change === 0.3);
check('signed() writes plus, minus and zero', signed(0.5) === '+0.5' && signed(-1) === '-1.0' && signed(0) === '0.0' && signed(-0.04) === '0.0');

console.log('\nclass trend');
{
  const t = classTrend([
    student({ points: [pt(5, 6), pt(40, 5)] }),
    student({ points: [pt(3, 7)] }),
  ], NOW);
  check('six months, oldest first, ending this month', t.length === 6 && t[5].label === 'Oct' && t[0].label === 'May');
  check('the average of this month\'s reports', t[5].average === 6.5 && t[5].reports === 2);
  check('last month\'s report is in its own month', t[4].average === 5 && t[4].reports === 1);
  check('months with no reports have no average', t[0].average === null && t[0].reports === 0);
  const wrap = classTrend([], new Date(2026, 0, 15));
  check('it crosses the new year', wrap[0].label === 'Aug' && wrap[5].label === 'Jan' && wrap[0].key === '2025-08');
}

console.log('\nclass summary');
{
  const s = classSummary([
    student({ id: '1', points: [pt(30, 5.5), pt(1, 6.5)] }),
    student({ id: '2', points: [pt(30, 6), pt(1, 6)] }),
    student({ id: '3', points: [pt(30, 7), pt(1, 6.5)] }),
    student({ id: '4', points: [pt(1, 6)] }),
    student({ id: '5', points: [] }),
  ]);
  check('counts', s.students === 5 && s.withReports === 4 && s.measurable === 3);
  check('improved, steady and declined', s.improved === 1 && s.steady === 1 && s.declined === 1);
  check('average band is on the IELTS scale (6.19 reads 6.0)', s.averageBand === 6);
  check('average change is in half bands (0.17 reads 0.0)', s.averageChange === 0);
  const empty = classSummary([]);
  check('an empty center has no averages', empty.averageBand === null && empty.averageChange === null && empty.students === 0);
}

console.log('\nstudent overall');
{
  const t = (task: 1 | 2, band: number, d = 1) => ({ ...pt(d, band), task });
  check('7 on Task 1 and 6 on Task 2 is 6.5, not 6.8', overallOf([t(1, 7, 4), t(1, 7, 3), t(1, 7, 2), t(2, 6, 1)]) === 6.5);
  check('one task alone is its own average', overallOf([t(2, 6, 2), t(2, 7, 1)]) === 6.5);
  check('without task information it is the plain average', overallOf([pt(2, 6), pt(1, 7)]) === 6.5 && overallOf([]) === null);
}

console.log('\nplaces and contract');
check('no end date, no warning', contractAlert(null, '') === null);
check('plenty of time, no warning', contractAlert(31, '1 Dec 2026') === null);
check('30 days left is a warning', contractAlert(30, '13 Nov 2026')?.tone === 'warning');
check('7 days left is urgent', contractAlert(7, '21 Oct 2026')?.tone === 'error');
check('ending today says today', contractAlert(0, '14 Oct 2026')?.title === 'Your contract ends today');
check('an ended contract is an error', contractAlert(-1, '13 Oct 2026')?.tone === 'error' && contractAlert(-1, 'x')?.title === 'Your contract has ended');
check('plenty of places, no warning', seatAlert(10, 30, 0) === null);
check('three left warns', seatAlert(27, 30, 0)?.title === 'Only 3 places left');
check('one left is singular', seatAlert(29, 30, 0)?.title === 'Only 1 place left');
check('90% used warns even in a big center', seatAlert(90, 100, 0)?.title === 'Only 10 places left');
check('full says so', seatAlert(30, 30, 0)?.title === 'All your places are used');
check('idle students are named as the way to free places', (seatAlert(30, 30, 4)?.text ?? '').includes('4 students have not been active'));
check('a limit of 0 gives no places warning', seatAlert(0, 0, 0) === null);

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
