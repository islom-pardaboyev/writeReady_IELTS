/**
 * Offline checks for search and sharing: titles, descriptions, the sitemap,
 * robots.txt, favicons, llms.txt, and what analytics is allowed to see.
 *   npx tsx scripts/test-seo.ts
 */
import { existsSync, readFileSync } from 'fs';
import { HOME_DESCRIPTION, PUBLIC_PAGES, analyticsPath, isIndexable } from '../src/lib/pageSeo';
import { SITE_URL } from '../src/lib/questionData';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` (${detail})` : ''}`);
};

const indexHtml = readFileSync('index.html', 'utf8');
const sitemap = readFileSync('public/sitemap.xml', 'utf8');
const robots = readFileSync('public/robots.txt', 'utf8');
const llms = readFileSync('public/llms.txt', 'utf8');

// Pages
const paths = PUBLIC_PAGES.map((p) => p.path);
check('public page paths are unique', new Set(paths).size === paths.length);
for (const page of PUBLIC_PAGES) {
  const titled = page.path === '/' ? page.title : `${page.title} | WriteReady IELTS`;
  check(`${page.path} title fits a search result (60 characters or fewer)`, titled.length <= 60, `${titled.length}`);
  check(`${page.path} description is 100 to 160 characters`, page.description.length >= 100 && page.description.length <= 160, `${page.description.length}`);
  check(`${page.path} is indexable`, isIndexable(page.path));
}
check('index.html carries the home description', indexHtml.includes(`content="${HOME_DESCRIPTION}"`));

// Sitemap and robots
// /questions is added to the sitemap by the build (scripts/lib/questionSite.tsx), not kept in the file.
for (const page of PUBLIC_PAGES.filter((p) => p.path !== '/' && p.path !== '/questions')) {
  check(`sitemap lists ${page.path}`, sitemap.includes(`<loc>${SITE_URL}${page.path}</loc>`));
}
check('sitemap uses the www address only', !/https:\/\/writeready\.uz\//.test(sitemap));
check('index.html uses the www address only', !/https:\/\/writeready\.uz/.test(indexHtml));
check('robots.txt points to the sitemap', robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
for (const private_ of ['/admin', '/dashboard', '/feedback/', '/join/', '/tg/', '/v/', '/api/']) {
  check(`robots.txt keeps ${private_} out`, robots.includes(`Disallow: ${private_}`));
}

// Which addresses search engines may list
for (const path of ['/admin', '/dashboard', '/feedback/abc', '/join/token', '/tg/code', '/v/ABCD', '/center-admin', '/no-such-page']) {
  check(`${path} is kept out of search`, !isIndexable(path));
}
for (const path of ['/blog/some-post', '/questions/task2/car-ownership-in-europe']) {
  check(`${path} may be listed`, isIndexable(path));
}

// Analytics: patterns only, never the value in an address
const leaks: [string, string][] = [
  ['/feedback/SECRETID', '/feedback/:id'],
  ['/human-review/REVIEW42', '/human-review/:id'],
  ['/join/INVITE-TOKEN', '/join/:token'],
  ['/tg/LINKCODE', '/tg/:code'],
  ['/v/SCORECODE', '/v/:code'],
  ['/blog/a-post', '/blog/:slug'],
  ['/questions/task1/line-graph-tea', '/questions/:task/:slug'],
  ['/pricing/', '/pricing'],
  ['/writing/mock', '/writing/mock'],
  ['/anything/typed/into/the/bar', '/other'],
];
for (const [address, expected] of leaks) {
  const got = analyticsPath(address);
  check(`analytics sees ${address} as ${expected}`, got === expected, `got ${got}`);
}
check('analytics never sees an invite token', !analyticsPath('/join/INVITE-TOKEN').includes('INVITE'));

// Favicons and llms.txt
for (const file of ['public/favicon.ico', 'public/favicon-16x16.png', 'public/favicon-32x32.png']) {
  check(`${file} exists`, existsSync(file));
}
check('index.html links the favicon', indexHtml.includes('href="/favicon.ico"'));
check('llms.txt names the pricing page', llms.includes(`${SITE_URL}/pricing`));

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
