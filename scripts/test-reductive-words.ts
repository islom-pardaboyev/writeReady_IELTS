/**
 * Offline checks for the reductive-word list (api/_lib/reductiveWords.ts).
 * Run with: npx tsx scripts/test-reductive-words.ts
 */
const { findReductiveWords } = await import('../api/_lib/reductiveWords.js');

let failed = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}`);
  if (!ok) failed++;
}

const words = (essay: string, question = '') => findReductiveWords(essay, question).map((h) => h.word);

check('finds a single word', words('The plan is good for cities.').includes('good'));
check('counts every use', findReductiveWords('It is very good. Very big cities are very busy.')
  .find((h) => h.word === 'very')?.count === 3);
check('finds a multi-word entry in any case', words('A LOT OF people agree.').includes('a lot of'));
check('lots of counts as a lot of', words('There are lots of jobs.').includes('a lot of'));
check('plural forms count', findReductiveWords('One thing, then another thing.')[0]?.count === 2);
check('no match inside a longer word', words('The goodness of the bigger plan.').length === 0);
check('a word the question uses is not flagged', words('Big cities are good for work.', 'Are big cities good?').length === 0);
check('the excerpt splits around the word as written', (() => {
  const hit = findReductiveWords('Cities are growing. A lot of people move there.')[0];
  return hit?.before === '' && hit.match === 'A lot of' && hit.after === ' people move there.';
})());
check('most used first', words('Good. Good. Bad.')[0] === 'good');
check('plain essay has none', findReductiveWords('Many people move to cities for work.').length === 0);
check('better words are listed', findReductiveWords('It is good.')[0]?.better.includes('beneficial') === true);

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log('\nall checks passed');
