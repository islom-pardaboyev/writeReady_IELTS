/**
 * Build guard for the Content-Security-Policy in vercel.json.
 *
 * The CSP allows inline <script> blocks only by their sha256 hash (no
 * 'unsafe-inline'), so an edited inline script in index.html would be blocked
 * on the live site without any build error. This runs after `vite build` and
 * the question prerender, reads every HTML file in dist/, and fails the build
 * when an inline script's hash is missing from vercel.json, or when an inline
 * event handler (onload="…", onclick="…") appears, which the CSP blocks too.
 *
 *   node scripts/check-csp-hashes.mjs          check (part of npm run build)
 *   node scripts/check-csp-hashes.mjs --print  print the hashes dist/ needs
 *
 * Vercel reads vercel.json before the build, so the fix is always to paste the
 * printed hashes into its script-src and build again, never to write it here.
 */
import { createHash } from 'crypto';
import { readFile, readdir } from 'fs/promises';
import { join } from 'path';

const DIST = 'dist';
const RUNS_AS_JS = new Set(['', 'text/javascript', 'application/javascript', 'module']);

async function htmlFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await htmlFiles(path)));
    else if (entry.name.endsWith('.html')) out.push(path);
  }
  return out;
}

const needed = new Map(); // hash -> first file it was seen in
const handlers = [];
for (const file of await htmlFiles(DIST)) {
  // Browsers turn CRLF into LF before hashing a script, and a Windows checkout
  // has CRLF files, so the same is done here.
  const html = (await readFile(file, 'utf8')).replace(/\r\n?/g, '\n');
  // HTML comments are matched too, so a comment that mentions <script> is skipped whole.
  for (const [whole, attrs, body] of html.matchAll(/<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (whole.startsWith('<!--') || /\ssrc\s*=/i.test(attrs)) continue;
    const type = (attrs.match(/\stype\s*=\s*["']?([^"'\s>]+)/i)?.[1] ?? '').toLowerCase();
    if (!RUNS_AS_JS.has(type)) continue; // JSON-LD and data blocks never run
    const hash = `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
    if (!needed.has(hash)) needed.set(hash, file);
  }
  for (const [tag] of html.matchAll(/<[a-zA-Z][^<>]*\son[a-z]+\s*=[^<>]*>/g)) {
    handlers.push(`${file}: ${tag.slice(0, 120)}`);
  }
}

if (process.argv.includes('--print')) {
  console.log([...needed.keys()].join(' '));
  process.exit(0);
}

const vercel = JSON.parse(await readFile('vercel.json', 'utf8'));
const csp = vercel.headers
  .flatMap((h) => h.headers)
  .find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src ')) ?? '';

const problems = [];
if (/'unsafe-inline'/.test(scriptSrc)) problems.push("script-src still has 'unsafe-inline'.");
for (const [hash, file] of needed) {
  if (!scriptSrc.includes(hash)) problems.push(`Inline script in ${file} is not allowed: add ${hash} to script-src.`);
}
for (const h of handlers) problems.push(`Inline event handler (blocked by the CSP), use a script instead: ${h}`);

if (problems.length) {
  console.error(`\nCSP check failed (scripts/check-csp-hashes.mjs):\n- ${problems.join('\n- ')}\n`);
  console.error(`Every hash dist/ needs: ${[...needed.keys()].join(' ')}\n`);
  process.exit(1);
}
console.log(`CSP check: ${needed.size} inline script hash(es) all in vercel.json, no inline handlers.`);
