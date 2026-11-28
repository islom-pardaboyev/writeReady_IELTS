/**
 * Checks the admin revenue sums, the action log's stored shape and the CSV
 * export, offline.
 *
 *   npx tsx scripts/test-admin-revenue.ts
 *
 * Nothing here reaches Firebase.
 */
import { cleanEntry, entryFromDoc, type AdminLogEntry } from '../src/pages/writing/admin/adminLog.js';
import { daysOfMonth, humanCheckFor, incomeFromLog, lastMonths, leftOver, monthKey, totalsFor, type IncomeItem } from '../src/pages/writing/admin/revenue.js';
import { toCsv } from '../src/pages/writing/admin/csv.js';

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
}

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const entry = (over: Partial<AdminLogEntry>): AdminLogEntry => ({
  id: 'x', at: at(2026, 11, 10), actor: 'admin', kind: 'balance_add', summary: '', ...over,
});

console.log('months');
check('month key is local year-month', monthKey(at(2026, 1, 5)) === '2026-01');
check('last 3 months cross the year', lastMonths(3, at(2026, 2, 15)).join() === '2026-02,2026-01,2025-12');
check('November has 30 days', daysOfMonth('2026-11').length === 30 && daysOfMonth('2026-11')[29] === '2026-11-30');
check('February 2028 has 29 days', daysOfMonth('2028-02').length === 29);

console.log('income from the log');
{
  const items = incomeFromLog([
    entry({ kind: 'balance_add', amountUZS: 50_000, income: true, email: 'a@x.uz' }),
    entry({ kind: 'balance_add', amountUZS: 10_000, income: false }),
    entry({ kind: 'plan_change', amountUZS: 29_000, income: true }),
    entry({ kind: 'plan_renew', amountUZS: 19_000, income: true }),
    entry({ kind: 'pack_add', amountUZS: 25_000, income: true }),
    entry({ kind: 'plan_change', amountUZS: 0, income: true }),
    entry({ kind: 'plan_change', amountUZS: 39_000, income: true, at: null }),
  ]);
  check('a gift top-up is not income', !items.some((i) => i.amountUZS === 10_000));
  check('packs come from pack_orders, not the log', !items.some((i) => i.amountUZS === 25_000));
  check('free plans and undated entries are skipped', items.length === 3);
  check('top-up goes to balance', items[0].source === 'balance' && items[0].who === 'a@x.uz');
  check('plan change and renewal go to plans', items[1].source === 'plans' && items[2].source === 'plans');
}

console.log('month totals');
{
  const items: IncomeItem[] = [
    { at: at(2026, 11, 1), source: 'centers', amountUZS: 1_000_000, who: '', note: '' },
    { at: at(2026, 11, 30), source: 'packs', amountUZS: 45_000, who: '', note: '' },
    { at: at(2026, 10, 31), source: 'plans', amountUZS: 29_000, who: '', note: '' },
  ];
  const nov = totalsFor(items, '2026-11');
  check('only the month is added', nov.total === 1_045_000 && nov.plans === 0);
  check('each source on its own', nov.centers === 1_000_000 && nov.packs === 45_000);
  check('an empty month is zero', totalsFor(items, '2026-09').total === 0);
}

console.log('human check');
{
  const t = humanCheckFor([
    { at: at(2026, 11, 3), status: 'checked', priceUZS: 30_000, feeUZS: 5_000 },
    { at: at(2026, 11, 4), status: 'checked', priceUZS: 3_000, feeUZS: 5_000 },
    { at: at(2026, 11, 5), status: 'pending', priceUZS: 30_000, feeUZS: 5_000 },
    { at: at(2026, 10, 5), status: 'checked', priceUZS: 30_000, feeUZS: 5_000 },
  ], '2026-11');
  check('counts checked and waiting', t.checked === 2 && t.waiting === 1);
  check('fee never above the price', t.feeUZS === 8_000);
  check('teacher share is the rest', t.teacherUZS === 25_000 && t.paidUZS === 33_000);
}

check('left over subtracts teachers and AI', leftOver(1_000_000, 25_000, 10, 12_500) === 850_000);

console.log('log entry shape');
{
  const clean = cleanEntry({ kind: 'balance_add', summary: 's', uid: 'u', email: undefined, amountUZS: 5 }, 'islom');
  check('undefined fields are left out', !('email' in clean) && clean.actor === 'islom' && clean.amountUZS === 5);
  const back = entryFromDoc('d', { kind: 'nonsense', summary: 3, amountUZS: Number.NaN, at: { toDate: () => at(2026, 1, 1) } });
  check('unknown kind reads as settings', back.kind === 'settings');
  check('bad fields read as empty', back.summary === '' && back.amountUZS === undefined && back.income === false);
  check('timestamp is read', back.at?.getFullYear() === 2026);
}

console.log('csv');
{
  const csv = toCsv(['a', 'b'], [['x,y', 'say "hi"'], ['=HYPERLINK("evil")', -5], [null, new Date('2026-11-28T00:00:00Z')]]);
  const lines = csv.split('\r\n');
  check('commas and quotes are quoted', lines[1] === '"x,y","say ""hi"""');
  check('a formula is defused', lines[2].startsWith(`"'=HYPERLINK`));
  check('a negative number stays a number', lines[2].endsWith(',-5'));
  check('empty and dates', lines[3] === ',2026-11-28T00:00:00.000Z');
  check('text starting with minus is guarded', toCsv(['a'], [['-1+2']]).endsWith("'-1+2"));
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
