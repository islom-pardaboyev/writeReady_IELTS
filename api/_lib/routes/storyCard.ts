import { fileURLToPath } from 'url';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resvg } from '@resvg/resvg-js';
import { readStoryCard, type StoryCard } from '../miniAppExtras.js';

/**
 * GET /api/story-card?p=…&s=… — the picture the Mini App shares to a
 * Telegram Story (WebApp.shareToStory needs an https address it can fetch).
 * What it shows is signed by tg-app's "story" action (../miniAppExtras.ts),
 * so nobody can make a card with a streak or band they did not get. The same
 * link always draws the same card, so it is cached for good.
 */

const W = 1080;
const H = 1920;
const FONT = 'Inter';
const FONT_FILES = ['Inter_400Regular.ttf', 'Inter_600SemiBold.ttf'].map((f) =>
  fileURLToPath(new URL(`../questionInbox/fonts/${f}`, import.meta.url)),
);

// The Mini App's own colours (--ma-* in src/index.css).
const INDIGO = '#4b3cf0';
const DEEP = '#2a1fa8';
const LIME = '#c8f03c';
const INK = '#14142b';
const MUTED = '#67677f';

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Inter draws Latin and Cyrillic; anything else (emoji, other scripts) would come out as empty boxes. */
const drawable = (name: string) => name.replace(/[^\p{Script=Latin}\p{Script=Cyrillic}0-9 .'’-]/gu, '').trim().slice(0, 20);

function stat(y: number, value: string, label: string, accent = false): string {
  return `
    <rect x="96" y="${y}" width="${W - 192}" height="232" rx="40" fill="#ffffff"/>
    <text x="160" y="${y + 150}" font-size="112" font-weight="600" fill="${accent ? INDIGO : INK}" letter-spacing="-3">${xml(value)}</text>
    <text x="${W - 160}" y="${y + 138}" font-size="40" fill="${MUTED}" text-anchor="end">${xml(label)}</text>`;
}

export function storySvg(c: StoryCard): string {
  const name = drawable(c.n);
  const title = name ? `${name}’s IELTS week` : 'My IELTS week';
  const rows = [
    stat(820, String(c.s), c.s === 1 ? 'day in a row' : 'days in a row'),
    stat(1084, String(c.w), c.w === 1 ? 'question this week' : 'questions this week'),
    ...(typeof c.b === 'number' ? [stat(1348, c.b.toFixed(1), 'latest essay band', true)] : []),
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${INDIGO}"/>
      <stop offset="1" stop-color="${DEEP}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="${W - 40}" cy="260" r="260" fill="#ffffff" opacity="0.06"/>
  <circle cx="60" cy="${H - 300}" r="200" fill="#ffffff" opacity="0.05"/>

  <text x="96" y="230" font-size="48" font-weight="600" fill="#ffffff">WriteReady <tspan fill="${LIME}">IELTS</tspan></text>

  <rect x="96" y="420" width="300" height="72" rx="36" fill="${LIME}"/>
  <text x="246" y="468" font-size="34" font-weight="600" fill="${INK}" text-anchor="middle">Daily practice</text>
  <text x="96" y="640" font-size="${title.length > 22 ? 76 : 92}" font-weight="600" fill="#ffffff" letter-spacing="-2.5">${xml(title)}</text>
  ${rows}

  <text x="96" y="${H - 220}" font-size="40" fill="#ffffff" opacity="0.78">One IELTS question a day in Telegram</text>
  <text x="96" y="${H - 156}" font-size="44" font-weight="600" fill="${LIME}">t.me/writeready_student_bot</text>
</svg>`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).json({ error: 'Method not allowed' });
  const card = readStoryCard(req.query.p, req.query.s);
  if (!card) return res.status(404).json({ error: 'This card link is not valid.' });
  try {
    const png = new Resvg(storySvg(card), {
      fitTo: { mode: 'width', value: W },
      font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: FONT },
    }).render().asPng();
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Length', String(png.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(Buffer.from(png));
  } catch (e) {
    console.error('story-card: could not draw:', e);
    return res.status(500).json({ error: 'Could not draw the card.' });
  }
}
