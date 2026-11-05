/**
 * Offline checks for the AI blog draft's Markdown to HTML (src/lib/markdownToHtml.ts).
 *
 *   npx tsx --tsconfig tsconfig.scripts.json scripts/test-markdown.ts
 */
import { markdownToHtml } from '../src/lib/markdownToHtml.js';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) console.log(`  ok   ${name}`);
  else { failures++; console.log(`  FAIL ${name}${detail ? `: ${detail}` : ''}`); }
}
const eq = (name: string, got: string, want: string) => check(name, got === want, `got ${got}`);

eq('a first # title is dropped', markdownToHtml('# Title\n\nHello.'), '<p>Hello.</p>');
eq('the title stays when asked', markdownToHtml('# Title\n\nHello.', { dropTitle: false }), '<h2>Title</h2><p>Hello.</p>');
eq('## and ### become h2 and h3', markdownToHtml('## A\n\n### B'), '<h2>A</h2><h3>B</h3>');
eq('lines of one paragraph are joined', markdownToHtml('One\ntwo\n\nThree'), '<p>One two</p><p>Three</p>');
eq('bold and italic', markdownToHtml('A **bold** and *soft* word'), '<p>A <strong>bold</strong> and <em>soft</em> word</p>');
eq('a bullet list', markdownToHtml('- one\n- **two**'), '<ul><li><p>one</p></li><li><p><strong>two</strong></p></li></ul>');
eq('a numbered list', markdownToHtml('1. Learn\n2. Review'), '<ol><li><p>Learn</p></li><li><p>Review</p></li></ol>');
eq('a heading ends a list and a paragraph', markdownToHtml('Intro\n## Next\n- a'), '<p>Intro</p><h2>Next</h2><ul><li><p>a</p></li></ul>');
eq('html in the draft is escaped', markdownToHtml('<script>x</script> & "q"'), '<p>&lt;script&gt;x&lt;/script&gt; &amp; &quot;q&quot;</p>');
eq('https links only', markdownToHtml('[ok](https://a.uz) [no](javascript:alert(1))'), '<p><a href="https://a.uz" rel="noopener noreferrer">ok</a> [no](javascript:alert(1))</p>');
eq('empty text', markdownToHtml(''), '');
eq('asterisks in the middle of a word stay', markdownToHtml('2*3*4'), '<p>2*3*4</p>');

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log('\nall passed');
