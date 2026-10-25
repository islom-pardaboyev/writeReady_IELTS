/**
 * Every internal link and navigation target in src/ must lead to a page the
 * app has. A typo or a removed route then fails here instead of showing a
 * visitor a dead link. Offline.
 *   npx tsx scripts/test-links.ts
 */
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const app = readFileSync(join('src', 'App.tsx'), 'utf8');
const routes = [...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((r) => r !== '*');

// A route pattern such as /feedback/:id matches one path segment per parameter.
const matches = (route: string, path: string) => new RegExp(`^${route.replace(/:[^/]+/g, '[^/]+')}$`).test(path);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

// to="/x", href="/x" and navigate("/x"), with plain string literals only.
const LINK = /(?:\bto=|\bhref=|navigate\()(["'])(\/[^"']*)\1/g;

let checked = 0;
const broken: string[] = [];

for (const file of sourceFiles('src')) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(LINK)) {
    const raw = m[2].split(/[?#]/)[0];
    const path = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
    // Not app pages: API calls, static files, and data the build writes.
    if (/^\/(api|question-images|question-data)(\/|$)/.test(path) || /\.[a-z0-9]+$/i.test(path)) continue;
    checked++;
    if (!routes.some((route) => matches(route, path))) {
      const line = text.slice(0, m.index).split('\n').length;
      broken.push(`${file}:${line}  ${m[2]}`);
    }
  }
}

console.log(`checked ${checked} internal links against ${routes.length} routes`);
if (broken.length) {
  console.error(`\n${broken.length} link(s) lead to no route:`);
  for (const b of broken) console.error(`  ${b}`);
  process.exit(1);
}
console.log('all internal links lead to a route');
