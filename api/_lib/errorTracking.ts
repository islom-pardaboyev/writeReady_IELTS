import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'crypto';
import { format } from 'node:util';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { waitUntil } from '@vercel/functions';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { initFirebase } from './shared.js';
import { underGlobalCap } from './globalCap.js';
import { overBurstLimit } from './burstLimit.js';

/**
 * Error tracking without an outside service.
 *
 * Every route is wrapped (withErrorTracking). What a request writes with
 * console.error, an error it throws, and a 5xx answer are grouped into one
 * event, kept in error_events/{fingerprint} with a count, and sent to the
 * admin's Telegram (TELEGRAM_TOKEN + CHAT_ID, the bot api/report.ts uses).
 *
 * The same error rings at most once an hour, and all alerts together are
 * capped per hour, so a broken deploy cannot flood the phone. Browser errors
 * (./routes/clientError.ts) have a smaller cap of their own: anyone can send
 * those, and they must never use up the server's alerts.
 *
 * Nothing here may break the request it watches: every failure is swallowed.
 */

const EVENTS = 'error_events';
const REPEAT_MS = 60 * 60 * 1000;
/** One write per error per instance in this time; repeats in between are only counted. */
const WRITE_GAP_MS = 60 * 1000;
const ALERTS_PER_HOUR = { server: 20, client: 10 };
const KEEP_MS = 30 * 86_400_000;
const FLUSH_MS = 5_000;

export interface ErrorEvent {
  source: 'server' | 'web' | 'miniapp';
  /** The route, or the page for a browser error. */
  where: string;
  message: string;
  detail?: string;
}

/** Takes out what must not be stored or sent: addresses, keys, tokens, long encoded text. */
export function redact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\d{6,}:[A-Za-z0-9_-]{30,}/g, '[bot token]')
    .replace(/(Bearer\s+)[\w.~+/=-]+/gi, '$1[token]')
    .replace(/\/(feedback|setup|join|tg|v|human-review)\/[^\s/?#)'"]+/gi, '/$1/[id]')
    .replace(/[?#][^\s)'"]*=[^\s)'"]*/g, '')
    .replace(/[A-Za-z0-9_-]{40,}/g, '[long]');
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A message to the admin's Telegram. Never throws; false when it did not go. */
export async function sendAdminAlert(html: string): Promise<boolean> {
  const token = process.env.TELEGRAM_TOKEN;
  const chatId = process.env.CHAT_ID;
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: clip(html, 4000), parse_mode: 'HTML', disable_web_page_preview: true }),
      signal: AbortSignal.timeout(FLUSH_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Numbers and quoted values differ between two copies of one error, so they are left out. */
export function fingerprintOf(e: ErrorEvent): string {
  const shape = `${e.source}|${e.where}|${e.message}`.replace(/\d+/g, '0').replace(/(["'`]).*?\1/g, '$1$1').slice(0, 300);
  return createHash('sha256').update(shape).digest('hex').slice(0, 24);
}

const seen = new Map<string, { writtenAt: number; alertedAt: number; unsaved: number }>();

export async function recordError(raw: ErrorEvent, now = Date.now()): Promise<void> {
  const event: ErrorEvent = {
    source: raw.source,
    where: clip(redact(raw.where), 120),
    message: clip(redact(raw.message), 300),
    detail: raw.detail ? clip(redact(raw.detail), 900) : undefined,
  };
  const id = fingerprintOf(event);
  const local = seen.get(id) ?? { writtenAt: 0, alertedAt: 0, unsaved: 0 };
  seen.delete(id);
  seen.set(id, local);
  if (seen.size > 200) seen.delete(seen.keys().next().value as string);
  if (now - local.writtenAt < WRITE_GAP_MS) {
    local.unsaved++;
    return;
  }
  const times = local.unsaved + 1;
  local.writtenAt = now;
  local.unsaved = 0;

  const kind = event.source === 'server' ? 'server' : 'client';
  let due = false;
  let total = times;
  try {
    initFirebase();
    const db = getFirestore();
    const ref = db.collection(EVENTS).doc(id);
    const result = await db.runTransaction(async (tx) => {
      const d = (await tx.get(ref)).data() as { count?: number; alertedAt?: number } | undefined;
      const ring = now - (d?.alertedAt ?? 0) >= REPEAT_MS;
      tx.set(ref, {
        ...event,
        detail: event.detail ?? null,
        count: FieldValue.increment(times),
        ...(d ? {} : { firstAt: now }),
        lastAt: now,
        ...(ring ? { alertedAt: now } : {}),
        expireAt: Timestamp.fromMillis(now + KEEP_MS),
      }, { merge: true });
      return { ring, total: (d?.count ?? 0) + times };
    });
    total = result.total;
    due = result.ring && (await underGlobalCap(`error_alert_${kind}`, new Date(now).toISOString().slice(0, 13), ALERTS_PER_HOUR[kind]));
  } catch {
    // The database is down, which is itself worth hearing about: once an hour from this instance.
    due = kind === 'server' && now - local.alertedAt >= REPEAT_MS;
  }
  if (!due) return;
  local.alertedAt = now;
  const icon = event.source === 'server' ? '🔥 SERVER' : event.source === 'miniapp' ? '📱 MINI APP' : '🌐 WEBSITE';
  await sendAdminAlert([
    `<b>${icon} ERROR</b> · ${esc(event.where)}`,
    esc(event.message),
    event.detail ? `<pre>${esc(event.detail)}</pre>` : '',
    `Seen ${total} time${total === 1 ? '' : 's'}.`,
  ].filter(Boolean).join('\n'));
}

// ── Watching a request ───────────────────────────────────────────────────────

interface Collected { lines: string[] }
const scope = new AsyncLocalStorage<Collected>();
let patched = false;

function watchConsole(): void {
  if (patched) return;
  patched = true;
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    original(...args);
    const box = scope.getStore();
    if (box && box.lines.length < 10) box.lines.push(format(...args));
  };
}

async function report(where: string, lines: string[]): Promise<void> {
  if (!lines.length) return;
  const [first, ...rest] = lines;
  const [head, ...stack] = first.split('\n');
  // Outside the scope, so the tracker's own logging is never collected.
  await scope.exit(() => recordError({ source: 'server', where, message: head, detail: [...stack, ...rest].join('\n') || undefined }))
    .catch(() => {});
}

const thrown = (e: unknown) => (e instanceof Error ? e.stack ?? e.message : String(e));

type Handler = (req: VercelRequest, res: VercelResponse) => unknown;

/** Routes only Telegram, GitHub or the scheduler call: all from a few shared addresses. */
const NO_BURST_LIMIT = new Set(['telegram', 'question-bot', 'bot-daily', 'bot-update-notice']);

export function withErrorTracking(where: string, handler: Handler): (req: VercelRequest, res: VercelResponse) => Promise<unknown> {
  watchConsole();
  return async (req, res) => {
    if (!NO_BURST_LIMIT.has(where) && overBurstLimit(req)) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
    }
    const box: Collected = { lines: [] };
    try {
      const out = await scope.run(box, async () => handler(req, res));
      if (res.statusCode >= 500 && !box.lines.length) box.lines.push(`answered ${res.statusCode}`);
      // A refusal (4xx) is the caller's mistake, whatever was logged on the way.
      if (res.statusCode >= 400 && res.statusCode < 500) box.lines.length = 0;
      if (box.lines.length) waitUntil(report(where, box.lines));
      return out;
    } catch (e) {
      console.error(`${where}: crashed:`, e);
      waitUntil(report(where, [`crashed: ${thrown(e)}`, ...box.lines]));
      if (!res.headersSent) return res.status(500).json({ error: 'Something went wrong. Please try again.' });
      res.end();
    }
  };
}

/**
 * Work that goes on after the request has been answered. Vercel keeps the
 * function alive for it, up to the function's time limit, and its errors are
 * tracked like a request's.
 */
export function runInBackground(where: string, work: () => Promise<unknown>): void {
  watchConsole();
  const box: Collected = { lines: [] };
  waitUntil(
    scope.run(box, work)
      .catch((e) => { box.lines.unshift(`failed: ${thrown(e)}`); })
      .then(() => report(where, box.lines)),
  );
}
