import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'crypto';
import { initFirebase, getUid, currentDayKey, resolvePaidStatus } from './_lib/shared.js';
import { setCors, allowedOrigin } from './_lib/cors.js';
import { withErrorTracking } from './_lib/errorTracking.js';

/**
 * User feedback and crash reports: saved to Firestore, then pushed to Telegram
 * so a solo admin actually sees them.
 *
 * Sign-in is optional on purpose. A crash often happens before the user is
 * logged in, or is the very thing that broke their session — requiring auth
 * here would silently drop exactly the reports worth having.
 */

const TELEGRAM_LIMIT = 4096; // Telegram rejects anything longer
const MAX_MESSAGE = 2000; // what we accept from the user
const DAILY_REPORT_LIMIT = 5; // per account, or per IP when signed out
// All signed-out reports together, per hour. The per-IP limit alone lets
// someone with many addresses fill the admin's Telegram; this caps the total.
const ANON_HOURLY_LIMIT = 20;

/**
 * The site only ever sends `location.pathname + location.search`. Anything
 * else (HTML, spaces, quotes) was typed by hand, so it is not kept.
 */
const PAGE_PATTERN = /^\/[\w\-.~!$&'()*+,;=:@%/?]*$/;

/**
 * Every report the site sends comes from a browser, and every browser
 * (Telegram's in-app one included) says "Mozilla/" in its User-Agent. A
 * report from curl, Python or a bare script is still saved, but it does not
 * ring the admin's phone. A User-Agent can be faked, so this only stops the
 * lazy case; the limits above are what stop the rest.
 */
const looksLikeBrowser = (ua: string) => /^Mozilla\/\d/.test(ua);

/**
 * A browser adds an Origin header to every POST it sends, and the site's own
 * pages send ours. A signed-out report without it, or with a foreign one, was
 * not sent from the site (curl, a script, another website), so it is dropped:
 * not saved and not sent to Telegram. The caller still gets ok, so a script
 * learns nothing from the answer.
 */
const fromSite = (req: VercelRequest) => allowedOrigin(req.headers.origin) !== null;

type ReportType = 'crash' | 'bug' | 'idea' | 'other' | 'rating';
const TYPES: ReportType[] = ['crash', 'bug', 'idea', 'other', 'rating'];

const LABEL: Record<ReportType, string> = {
  crash: '🔴 CRASH',
  bug: '🐞 BUG',
  idea: '💡 IDEA',
  other: '💬 FEEDBACK',
  rating: '⭐ RATING',
};

/** Telegram HTML mode only needs these three escaped. */
function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

async function sendToTelegram(html: string): Promise<void> {
  const token = process.env.TELEGRAM_TOKEN;
  const chatId = process.env.CHAT_ID;
  if (!token || !chatId) {
    console.error('report: TELEGRAM_TOKEN or CHAT_ID is not set — report saved to Firestore only');
    return;
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: clip(html, TELEGRAM_LIMIT),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) console.error('report: Telegram rejected the message:', await res.text());
}

/**
 * One report bucket per period, keyed by account when signed in and by a hashed IP
 * when not. Returns false once the bucket is full. The IP is hashed so a raw
 * address is never stored next to a user's words.
 */
async function withinLimit(key: string, period: string, limit: number): Promise<boolean> {
  const db = getFirestore();
  const ref = db.collection('report_limits').doc(key);
  let allowed = true;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = (snap.data() ?? {}) as { dayKey?: string; count?: number };
    const used = d.dayKey === period ? (d.count ?? 0) : 0;
    if (used >= limit) { allowed = false; return; }
    tx.set(ref, { dayKey: period, count: used + 1 }, { merge: true });
  });
  return allowed;
}

async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res, 'POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try { initFirebase(); } catch (e: unknown) {
    console.error('report: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }

  const body = (req.body ?? {}) as {
    type?: string;
    message?: string;
    page?: string;
    rating?: string;
    error?: string;
    stack?: string;
  };

  const type = (TYPES as string[]).includes(body.type ?? '') ? (body.type as ReportType) : 'other';
  const message = clip(String(body.message ?? '').trim(), MAX_MESSAGE);
  const rating = body.rating === 'up' || body.rating === 'down' ? body.rating : null;

  // A rating is one tap and carries no words; everything else must say something.
  if (!message && !rating && type !== 'crash') {
    return res.status(400).json({ error: 'Please write a short message.' });
  }

  // Signed in where possible, anonymous where not.
  let uid: string | null = null;
  try { uid = await getUid(req); } catch { /* anonymous report — still worth having */ }

  const userAgent = clip(String(req.headers['user-agent'] ?? ''), 200);
  const fromBrowser = looksLikeBrowser(userAgent);
  if (!uid && (!fromBrowser || !fromSite(req))) return res.status(200).json({ ok: true });

  // x-real-ip is set by Vercel and cannot be spoofed by the caller; fall back to
  // the first x-forwarded-for entry only if it is missing. Same rule as chat.ts
  // and email-code, so one client gets one bucket everywhere.
  const ip = String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const ipHash = ip ? createHash('sha256').update(ip).digest('hex').slice(0, 16) : 'unknown';

  try {
    if (!(await withinLimit(uid ? `uid_${uid}` : `ip_${ipHash}`, currentDayKey(), DAILY_REPORT_LIMIT))) {
      return res.status(429).json({ error: `You have sent ${DAILY_REPORT_LIMIT} reports today. Thank you — please try again tomorrow.` });
    }
    if (!uid && !(await withinLimit('anon_all', `${currentDayKey()}T${new Date().getHours()}`, ANON_HOURLY_LIMIT))) {
      return res.status(429).json({ error: 'Too many reports right now. Please sign in, or try again in an hour.' });
    }
  } catch (e) {
    // Not let through: the counter is one document per account or address, so a
    // burst of parallel requests makes it fail, and letting those pass would
    // turn the burst into unlimited messages to the admin's Telegram.
    console.error('report: rate-limit check failed:', e);
    return res.status(503).json({ error: 'We could not take your report just now. Please try again in a minute.' });
  }

  // Who is this, in a form that is useful in a Telegram notification?
  const db = getFirestore();
  let who = 'not signed in';
  if (uid) {
    try {
      const snap = await db.collection('users').doc(uid).get();
      const d = snap.data() ?? {};
      const status = resolvePaidStatus(d);
      const name = (d.fullName as string) || (d.email as string) || uid.slice(0, 8);
      who = `${name} · ${status.isCenterStudent ? `centre: ${d.centerName ?? '?'}` : status.plan}`;
    } catch {
      who = uid.slice(0, 8);
    }
  }

  // A feedback page's address ends in the whole encoded essay: hundreds of
  // unreadable characters in the Telegram message, and a copy of the student's
  // writing in the reports collection. Keep the route, drop the payload.
  const rawPage = String(body.page ?? '').trim();
  const page = PAGE_PATTERN.test(rawPage)
    ? clip(rawPage.replace(/^(\/feedback\/)[^/?#]+/, '$1…'), 200)
    : '';
  const errorText = clip(String(body.error ?? '').trim(), 500);
  const stack = clip(String(body.stack ?? '').trim(), 900);

  try {
    await db.collection('user_reports').add({
      type, message, rating, page, userAgent,
      error: errorText || null,
      stack: stack || null,
      uid: uid ?? null,
      ipHash,
      fromBrowser,
      handled: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (e) {
    // Telegram is the delivery that matters most — keep going even if the
    // database write fails, so the report is not lost entirely.
    console.error('report: Firestore write failed:', e);
  }

  const lines = [
    `<b>${LABEL[type]}</b>`,
    '',
    `<b>Who:</b> ${esc(who)}`,
    page ? `<b>Page:</b> ${esc(page)}` : '',
    rating ? `<b>Rating:</b> ${rating === 'up' ? '👍 useful' : '👎 not useful'}` : '',
    message ? `\n${esc(message)}` : '',
    errorText ? `\n<b>Error:</b>\n<code>${esc(errorText)}</code>` : '',
    stack ? `<pre>${esc(stack)}</pre>` : '',
    userAgent ? `\n<i>${esc(userAgent)}</i>` : '',
  ].filter(Boolean);

  // A script's report is in user_reports (fromBrowser: false) for the admin
  // panel, but is not pushed to the phone.
  if (!fromBrowser) return res.status(200).json({ ok: true });
  // A bare 👍/👎 is one tap with no words: it stays in user_reports (admin panel), not in the Telegram chat.
  if (rating && !message) return res.status(200).json({ ok: true });

  try {
    await sendToTelegram(lines.join('\n'));
  } catch (e) {
    console.error('report: Telegram send failed:', e);
  }

  return res.status(200).json({ ok: true });
}

export default withErrorTracking('report', handler);
