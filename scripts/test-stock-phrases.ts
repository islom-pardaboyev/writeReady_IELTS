/**
 * Offline checks for the stock-phrase list (api/_lib/stockPhrases.ts).
 * Run with: npx tsx scripts/test-stock-phrases.ts
 */
const { findStockPhrases, findTemplateHabit, stockPhraseLine, MAX_COUNTED } = await import('../api/_lib/stockPhrases.js');

let failed = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}`);
  if (!ok) failed++;
}

check('finds a stock phrase', findStockPhrases('It is readily apparent that cities grow.').includes('readily apparent'));
check('ignores case and punctuation', findStockPhrases('IN THIS DAY, AND AGE... people travel.').length === 1);
check('reports the longest match only', JSON.stringify(findStockPhrases('There is a plethora of jobs.')) === '["a plethora of"]');
check('plain essay has none', findStockPhrases('Many people move to cities for work.').length === 0);
check('a phrase the question uses is not flagged', findStockPhrases('Last but not least, jobs.', 'Discuss last but not least.').length === 0);
check('no note when nothing found', stockPhraseLine('Many people move.') === '');
check('note names Lexical Resource, not task criteria', /Lexical Resource matters, never Task Achievement/.test(stockPhraseLine('A myriad of reasons exist.')));
const many = 'In a nutshell, a myriad of people, last but not least, are in this day and age undeniable fact.';
check('caps the counted errors', new RegExp(`first ${MAX_COUNTED}`).test(stockPhraseLine(many)));

check('ordinary academic phrases are never flagged', stockPhraseLine('In terms of cost, with regard to jobs, in stark contrast, on balance, all things considered, in conclusion, governments ought to act.') === '');
check('one watch phrase alone is not mentioned', findTemplateHabit('It is worth noting that jobs rise.').length === 0 && stockPhraseLine('It is worth noting that jobs rise.') === '');
const habit = 'It is worth noting that jobs rise. Needless to say, pay is low. It is imperative to act.';
check('three watch phrases are one habit', findTemplateHabit(habit).length === 3 && /ONE word-choice error/.test(stockPhraseLine(habit)));
check('habit and strong phrases both reported', /found by a word list/.test(stockPhraseLine(habit + ' A myriad of reasons.')) && /ONE word-choice/.test(stockPhraseLine(habit + ' A myriad of reasons.')));

// Every listed phrase has a plainer choice and an example, and the hit finder shows them.
const { STRONG, WATCH, STOCK_BETTER, stockHits } = await import('../api/_lib/stockPhrases.js');
for (const p of [...STRONG, ...WATCH]) {
  const entry = STOCK_BETTER[p];
  check(`"${p}" has two or more better choices and an example`, !!entry && entry.better.length >= 2 && entry.example.length > 0);
}
const sample = stockHits('It is readily apparent that cities grow. Readily apparent, indeed. In this day and age, people move.');
check('stock hit counts every use', sample.find((h) => h.phrase === 'readily apparent')?.count === 2);
check('stock hit splits the first sentence around the phrase', sample.find((h) => h.phrase === 'readily apparent')?.match === 'readily apparent');
check('stock hit carries its better choice', sample.find((h) => h.phrase === 'in this day and age')?.better.includes('today') === true);
check('a phrase the question uses is not a hit', stockHits('Last but not least, jobs.', 'Discuss last but not least.').length === 0);

console.log(failed ? `\n${failed} failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
