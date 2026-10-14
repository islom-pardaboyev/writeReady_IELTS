/**
 * Offline checks for a learning center's monthly report pool
 * (api/_lib/centerPool.ts) and how pending charges carry it
 * (api/_lib/charges.ts).
 *
 *   npx tsx --tsconfig tsconfig.scripts.json scripts/test-center-pool.ts
 *
 * What it cannot check: api/pre-check.ts itself, which reads Firestore. Its
 * pool rule is `poolUsed - giveBack >= poolCap`, the same functions used here.
 */
import { POOL_HEADROOM, poolCap, poolFields, poolUsed } from '../api/_lib/centerPool.js';
import { CHARGE_TTL_MS, newCharge, poolRefundOf, sweepStaleCharges } from '../api/_lib/charges.js';
import { planCycle } from '../api/_lib/planCycle.js';

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
}

const CYCLE = '2026-10-20';
const mixed = { name: 'Camelot LC', seatPlans: { basic: 10, standard: 5, premium: 1 } };

console.log('what the pool allows');
{
  const base = 10 * 5 + 5 * 12 + 1 * 20; // 130 reports
  check('the pool is what the places include, plus headroom', poolCap(mixed) === Math.ceil(base * POOL_HEADROOM));
  check('a center from before tiers is priced on its one plan', poolCap({ plan: 'premium', studentLimit: 10 }) === Math.ceil(10 * 20 * POOL_HEADROOM));
  check('headroom is small: at most 10% of recycling', POOL_HEADROOM <= 1.1);
  check('a bigger order has a bigger pool', poolCap({ seatPlans: { basic: 11, standard: 5, premium: 1 } }) > poolCap(mixed));
}

console.log('counting');
{
  check('a new center has used none', poolUsed(mixed, CYCLE) === 0);
  const one = { ...mixed, ...poolFields(mixed, CYCLE, 1) };
  check('one report is counted', poolUsed(one, CYCLE) === 1);
  const two = { ...one, ...poolFields(one, CYCLE, 1) };
  check('and another', poolUsed(two, CYCLE) === 2);
  check('a new month starts again at zero', poolUsed(two, '2026-11-20') === 0);
  check('giving one back counts one less', poolUsed({ ...two, ...poolFields(two, CYCLE, -1) }, CYCLE) === 1);
  check('it never goes below zero', poolUsed({ ...mixed, ...poolFields(mixed, CYCLE, -5) }, CYCLE) === 0);
  check('junk in the field counts as none', poolUsed({ pool: { cycleKey: CYCLE, used: 'many' } }, CYCLE) === 0);
}

console.log('seat churn');
{
  // 3 places on Basic = 15 reports (+10% headroom = 17). One seat is
  // recycled: the same seat writes 5 reports for each of 4 "students".
  const center = { seatPlans: { basic: 3, standard: 0, premium: 0 } };
  let c: Record<string, unknown> = { ...center };
  let allowed = 0;
  for (let student = 0; student < 4; student++) {
    for (let report = 0; report < 5; report++) { // each student's own allowance is 5
      if (poolUsed(c, CYCLE) < poolCap(c)) {
        c = { ...c, ...poolFields(c, CYCLE, 1) };
        allowed++;
      }
    }
  }
  check('recycling one seat four times cannot pass the pool', allowed === poolCap(center));
  check('and that is about what three places were priced for', allowed <= 15 * POOL_HEADROOM + 1);
}

console.log('refunds');
{
  const at = 1_000_000;
  const data = { plan: 'standard', expiresAt: '2026-10-20T23:59:59', usage: { monthKey: planCycle('2026-10-20T23:59:59').key, count: 3 } };
  const charge = newCharge('paid', data, at, 'center-1');
  check('a paid charge in a center carries the center', charge.pool === 'center-1' && typeof charge.cycle === 'string');
  check('no pool without a center', newCharge('paid', data, at).pool === undefined);
  check('a bonus charge never counts in the pool', newCharge('bonus', data, at, 'center-1').pool === undefined);
  check('a paid charge gives back to its pool', poolRefundOf(charge)?.centerId === 'center-1');
  check('a charge with no pool gives nothing back', poolRefundOf(newCharge('paid', data, at)) === null);

  const stale = { ...charge, at: at - CHARGE_TTL_MS - 1 };
  const swept = sweepStaleCharges({ ...data, pendingCharges: { a: stale, b: { ...charge, at } } }, at);
  check('the sweep reports the pool refund of a stale charge', swept.poolRefunds.length === 1 && swept.poolRefunds[0].centerId === 'center-1');
  check('a charge still pending is not refunded to the pool', swept.refunded === 1 && swept.poolRefunds.length === 1);
  check('nothing stale means no pool refunds', sweepStaleCharges({ ...data, pendingCharges: { b: { ...charge, at } } }, at).poolRefunds.length === 0);
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
