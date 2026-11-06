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

console.log('dashboard stats: ok');
