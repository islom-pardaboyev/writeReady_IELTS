/**
 * Offline checks for what the blog cover route accepts (api/_lib/routes/blogImage.ts):
 * a small real JPEG, PNG or WebP, nothing else.
 *
 *   npx tsx --tsconfig tsconfig.scripts.json scripts/test-blog-image.ts
 */
import { readImage } from '../api/_lib/routes/blogImage.js';

let failures = 0;
function check(name: string, ok: boolean) {
  if (ok) console.log(`  ok   ${name}`);
  else { failures++; console.log(`  FAIL ${name}`); }
}
const url = (mime: string, bytes: Buffer) => `data:${mime};base64,${bytes.toString('base64')}`;
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBP'), Buffer.alloc(100, 1)]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 1)]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100, 1)]);

check('a WebP is accepted', readImage(url('image/webp', webp))?.type === 'image/webp');
check('a JPEG is accepted', readImage(url('image/jpeg', jpeg))?.type === 'image/jpeg');
check('a PNG is accepted', readImage(url('image/png', png))?.type === 'image/png');
check('a label that does not match the file is refused', readImage(url('image/png', webp)) === null);
check('text with an image label is refused', readImage(url('image/webp', Buffer.from('<script>alert(1)</script>'))) === null);
check('an SVG is refused', readImage(url('image/svg+xml', Buffer.from('<svg/>'))) === null);
check('a picture over the size limit is refused', readImage(url('image/webp', Buffer.concat([webp, Buffer.alloc(460_000, 1)]))) === null);
check('not a data URL is refused', readImage('https://example.com/a.webp') === null);
check('nothing is refused', readImage(undefined) === null && readImage('') === null);

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log('\nall passed');
