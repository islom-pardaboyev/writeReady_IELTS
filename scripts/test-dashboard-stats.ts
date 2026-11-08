// The "next best step" names the lowest criterion, and only when there is one.
// Run: npx tsx --tsconfig tsconfig.scripts.json scripts/test-dashboard-stats.ts
import assert from 'node:assert/strict';
import { weakestCriterion, dashboardStats, type StatReport } from '../src/lib/dashboardStats';

const r = (ta: number, cc: number, lr: number, gra: number): StatReport => ({
  taskType: 'Task 2',
  createdAt: new Date(),
  scores: { taskAchievement: ta, coherenceCohesion: cc, lexicalResource: lr, grammaticalRangeAccuracy: gra, overall: 6 },
});

// The lowest average wins.
assert.deepEqual(weakestCriterion([r(6.5, 6.5, 6, 5.5), r(7, 6.5, 6, 6)]), { criterion: 'grammaticalRangeAccuracy', average: 5.75 });
// Averaged over several reports, not read from the latest only.
assert.equal(weakestCriterion([r(6, 6, 5, 6), r(6, 6, 6.5, 6)])?.criterion, 'lexicalResource');
// All level: no criterion is the one to work on.
assert.equal(weakestCriterion([r(6, 6, 6, 6)]), null);
// Nothing to compare.
assert.equal(weakestCriterion([]), null);
assert.equal(weakestCriterion([{ taskType: 'Task 2', createdAt: null, scores: { overall: 6 } }]), null);

// It rides on the dashboard figures, from the same recent reports.
const stats = dashboardStats([r(6.5, 6.5, 6, 5.5)], new Date(), {});
assert.equal(stats.weakest?.criterion, 'grammaticalRangeAccuracy');
assert.equal(dashboardStats([], new Date(), {}).weakest, null);

// Overall counts Task 2 twice: Task 1 at 7 and Task 2 at 6 is 6.5, not 6.8.
const task = (taskType: string, band: number): StatReport => ({
  taskType,
  createdAt: new Date(),
  scores: { taskAchievement: band, coherenceCohesion: band, lexicalResource: band, grammaticalRangeAccuracy: band, overall: band },
});
const mixed = dashboardStats([task('Task 1', 7), task('Task 1', 7), task('Task 1', 7), task('Task 2', 6)], new Date(), {});
assert.equal(mixed.currentBand, 6.5);
// One task only: its own average.
assert.equal(dashboardStats([task('Task 2', 6), task('Task 2', 7)], new Date(), {}).currentBand, 6.5);
assert.equal(dashboardStats([task('Task 1', 7)], new Date(), {}).currentBand, 7);

// Averages never read 6.3 or 6.8: the criterion average and the task averages are half bands.
const odd = dashboardStats([r(6.5, 6.5, 6, 6), r(6.5, 6.5, 6, 6.5), r(6.5, 6.5, 6, 6), r(6.5, 6.5, 6, 6.5)], new Date(), {});
assert.equal(odd.weakest?.average, 6); // 6.0 exact here
const odd2 = dashboardStats([r(6.5, 6.5, 6.5, 6), r(6.5, 6.5, 6.5, 6.5), r(6.5, 6.5, 6.5, 6)], new Date(), {});
assert.equal(odd2.weakest?.average, 6); // 6.17 -> 6.0
assert.equal(dashboardStats([task('Task 1', 6.5), task('Task 1', 7), task('Task 1', 7)], new Date(), {}).task1Average, 7); // 6.83 -> 7.0

console.log('dashboard stats: ok');
