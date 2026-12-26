import { createHash } from 'crypto';
import { FieldValue, type Timestamp } from 'firebase-admin/firestore';
import { db } from './db.js';
import { esc, tg } from './telegramApi.js';
import { adminChatId, pressAllowed, type ReviewCallback } from './samples/review.js';
import { emailProblem } from './emailShape.js';
import { ttlCache } from './ttlCache.js';

/**
 * Gifts from /support-the-project (src/pages/SupportProjectPage.tsx), and what
 * happens to them. The plan: docs/superpowers/specs/2026-12-05-support-the-project-design.md.
 *
 *   1. A visitor sends the money to the card, then presses "I've sent": the
 *      gift is saved in `supporters` as 'pending' (createGift).
 *   2. The admins get it in Telegram through @writeready_student_bot, with
 *      Confirm / Confirm, hide message / Reject (notifyAdmins). The same
 *      choices are in Admin -> Supporters (api/_lib/routes/support.ts).
 *   3. Confirmed: the name goes on the wall, the money goes into admin_log as
 *      income (so Admin -> Revenue counts it under Donations), and the giver
 *      gets a thank-you email (decide).
 *
 *   4. A confirmed gift can be taken off the wall (the money still counts), or
 *      deleted, which also removes its Revenue entry (a test, or a mistake).
 *
 * `supporters` and `support_ips` are read and written only by this server and
 * the admin panel: firestore.rules gives browsers no rule for them, so only the
 * admins' catch-all applies. The wall (wall) never sends an email or an amount.
 */

export const SUPPORTERS = 'supporters';
const IPS = 'support_ips';

export type Currency = 'UZS' | 'USD';
export type SupportStatus = 'pending' | 'confirmed' | 'rejected';
export type Decision = 'confirm' | 'quiet' | 'reject' | 'unlist' | 'delete';

const LIMITS: Record<Currency, { min: number; max: number }> = {
  UZS: { min: 5_000, max: 50_000_000 },
  USD: { min: 1, max: 5_000 },
};
/** Sends from one address in an hour; more are refused. */
const PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;

export class SupportError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface Gift {
  amount: number;
  currency: Currency;
  name: string;
  email: string;
  message: string;
}

/** A clean gift from the page's request body, or a SupportError naming what is wrong. */
export function readGift(body: unknown): Gift {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const currency: Currency = b.currency === 'USD' ? 'USD' : 'UZS';
  const amount = Number(b.amount);
  const { min, max } = LIMITS[currency];
  if (!Number.isInteger(amount) || amount < min || amount > max) {
    throw new SupportError(400, `The amount must be a whole number from ${min} to ${max} ${currency}.`);
  }
  const text = (v: unknown, cap: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, cap) : '');
  const name = text(b.name, 60);
  const email = text(b.email, 120).toLowerCase();
  const message = text(b.message, 200);
  if (!name) throw new SupportError(400, 'Please add your name.');
  // The same check as the sign-in code (api/_lib/emailShape.ts): a missing ending or a typo is named.
  const problem = emailProblem(email);
  if (problem) throw new SupportError(400, problem);
  return { amount, currency, name, email, message };
}

const cap = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1);

/** How a supporter is shown on the wall: "Kamron I." (the page shows the same preview). */
export function shownName(full: string): string {
  const [first = '', second = ''] = full.trim().split(/\s+/);
  return second ? `${cap(first)} ${second.charAt(0).toLocaleUpperCase()}.` : cap(first);
}

/** "50 000 UZS" or "$5". */
export function amountText(amount: number, currency: Currency): string {
  return currency === 'USD' ? `$${amount.toLocaleString('en-US')}` : `${amount.toLocaleString('en-US').replace(/,/g, ' ')} UZS`;
}

const ipKey = (ip: string) => createHash('sha256').update(`support:${ip || 'unknown'}`).digest('hex').slice(0, 40);

/**
 * Saves a pending gift and returns its id. At most PER_HOUR from one address:
 * the address is kept only as a hash, with the times of its last sends.
 */
export async function createGift(gift: Gift, ip: string): Promise<string> {
  const store = db();
  const ipRef = store.collection(IPS).doc(ipKey(ip));
  const ref = store.collection(SUPPORTERS).doc();
  await store.runTransaction(async (tx) => {
    const snap = await tx.get(ipRef);
    const now = Date.now();
    const recent = ((snap.exists ? snap.get('times') : []) as unknown[])
      .map(Number)
      .filter((t) => Number.isFinite(t) && now - t < HOUR_MS);
    if (recent.length >= PER_HOUR) throw new SupportError(429, 'Too many sends from here. Please try again in an hour.');
    tx.set(ipRef, { times: [...recent, now] });
    tx.set(ref, {
      ...gift,
      shownName: shownName(gift.name),
      status: 'pending' satisfies SupportStatus,
      hideMessage: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
  return ref.id;
}

interface StoredGift extends Gift {
  shownName: string;
  status: SupportStatus;
  hideMessage: boolean;
  /** Confirmed, but taken off the wall: the money still counts. */
  offWall?: boolean;
  createdAt?: Timestamp;
  confirmedAt?: Timestamp;
}

// ── The wall ─────────────────────────────────────────────────────────────────

export interface WallEntry {
  shownName: string;
  message: string | null;
  confirmedAt: string;
}

/**
 * The wall reads every confirmed gift, and the page that shows it is public,
 * so a warm server keeps the answer for 30 seconds (decide() forgets it at
 * once). Only the default `limit` is kept.
 */
const wallCache = ttlCache<{ count: number; supporters: WallEntry[] }>(30_000);

/** The number of confirmed supporters and the newest `limit` of them. Names and messages only. */
export function wall(limit = 20): Promise<{ count: number; supporters: WallEntry[] }> {
  return limit === 20 ? wallCache.get(() => readWall(limit)) : readWall(limit);
}

async function readWall(limit: number): Promise<{ count: number; supporters: WallEntry[] }> {
  // Filtered on status alone and sorted here: an order by another field would need a composite index.
  const snap = await db().collection(SUPPORTERS).where('status', '==', 'confirmed').get();
  const entries = snap.docs
    .map((d) => d.data() as StoredGift)
    .filter((g) => g.confirmedAt && !g.offWall)
    .sort((a, b) => b.confirmedAt!.toMillis() - a.confirmedAt!.toMillis());
  return {
    count: entries.length,
    supporters: entries.slice(0, limit).map((g) => ({
      shownName: g.shownName || shownName(g.name),
      message: g.hideMessage || !g.message ? null : g.message,
      confirmedAt: g.confirmedAt!.toDate().toISOString(),
    })),
  };
}

// ── Deciding ─────────────────────────────────────────────────────────────────

/** What a decision did. Flat, not a union: Vercel checks api/ without strictNullChecks. */
export interface DecideResult {
  /** 'done', or 'already' when the gift was decided before, or 'missing'. */
  outcome: 'done' | 'already' | 'missing';
  /** The gift's status after the call ('deleted' once deleted). */
  status: SupportStatus | 'deleted';
  /** Set when a thank-you email went out with this call. */
  emailed: boolean;
}

export const DECISION_LABEL: Record<Decision, string> = {
  confirm: '✅ Confirmed · on the wall',
  quiet: '✅ Confirmed · on the wall without the message',
  reject: '❌ Rejected · the money did not arrive',
  unlist: '✅ Confirmed · taken off the wall',
  delete: '🗑 Deleted',
};

/**
 * Confirms, rejects, unlists or deletes a gift. Confirm and reject act only on a
 * gift still pending, so a button pressed twice (or in both Telegram and the
 * panel) does nothing the second time. Unlist takes a confirmed gift off the
 * wall (for a giver who asks) and keeps its income. Delete removes the gift and
 * its Revenue entry, for a gift that should never have counted.
 */
export async function decide(id: string, decision: Decision, actor: string): Promise<DecideResult> {
  const store = db();
  const ref = store.collection(SUPPORTERS).doc(id);
  let gift: StoredGift | null = null;

  const result = await store.runTransaction(async (tx): Promise<DecideResult> => {
    gift = null; // a retried transaction starts again
    const snap = await tx.get(ref);
    if (!snap.exists) return { outcome: 'missing', status: 'deleted', emailed: false };
    const g = snap.data() as StoredGift;
    if (decision === 'delete') {
      if (g.status === 'confirmed' && g.confirmedAt) {
        // The log entry was written in the same commit as confirmedAt, so both
        // carry the same server time. Every read comes before the first write.
        const logged = await tx.get(store.collection('admin_log').where('at', '==', g.confirmedAt));
        logged.docs
          .filter((d) => d.get('kind') === 'donation' && d.get('email') === g.email)
          .forEach((d) => tx.delete(d.ref));
      }
      tx.delete(ref);
      return { outcome: 'done', status: 'deleted', emailed: false };
    }
    if (decision === 'unlist') {
      if (g.status !== 'confirmed') return { outcome: 'already', status: g.status, emailed: false };
      tx.update(ref, { offWall: true });
      return { outcome: 'done', status: 'confirmed', emailed: false };
    }
    if (g.status !== 'pending') return { outcome: 'already', status: g.status, emailed: false };
    if (decision === 'reject') {
      tx.update(ref, { status: 'rejected', decidedAt: FieldValue.serverTimestamp(), decidedBy: actor });
      return { outcome: 'done', status: 'rejected', emailed: false };
    }
    tx.update(ref, {
      status: 'confirmed',
      hideMessage: decision === 'quiet',
      confirmedAt: FieldValue.serverTimestamp(),
      decidedAt: FieldValue.serverTimestamp(),
      decidedBy: actor,
    });
    // Income for Admin -> Revenue (Donations). Only UZS has a figure in UZS.
    tx.set(store.collection('admin_log').doc(), {
      kind: 'donation',
      actor,
      at: FieldValue.serverTimestamp(),
      summary: `Donation confirmed: ${amountText(g.amount, g.currency)} from ${g.name}`,
      email: g.email,
      ...(g.currency === 'UZS' ? { amountUZS: g.amount, income: true } : { income: false }),
    });
    gift = g;
    return { outcome: 'done', status: 'confirmed', emailed: false };
  });

  // The wall may have changed (a gift confirmed, taken off or deleted).
  wallCache.clear();

  // After the change is saved: a failed email must not undo the confirmation.
  const confirmed = gift as StoredGift | null;
  if (confirmed) {
    try {
      result.emailed = await sendThanks(confirmed);
      await ref.update(result.emailed ? { emailedAt: FieldValue.serverTimestamp() } : { emailSkipped: true });
    } catch (e) {
      console.error(`support: the thank-you email for ${id} failed:`, e);
      await ref.update({ emailError: String(e instanceof Error ? e.message : e).slice(0, 200) }).catch(() => {});
    }
  }
  return result;
}

// ── The thank-you email ──────────────────────────────────────────────────────

const DEFAULT_FROM = 'WriteReady <code@writeready.uz>';
const PAGE = 'https://www.writeready.uz/support-the-project';

/** RESEND_FROM as in api/_lib/routes/emailCode.ts: quotes pasted around it are dropped. */
function sender(): string {
  const raw = (process.env.RESEND_FROM ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  return raw || DEFAULT_FROM;
}

/** A plain-text thank-you: no design, just the words (the owner's choice). */
export function thanksEmail(g: Pick<Gift, 'name' | 'amount' | 'currency'>): { subject: string; text: string } {
  const first = cap(g.name.trim().split(/\s+/)[0] ?? '');
  const subject = 'Thank you for supporting WriteReady';
  const text = [
    `Hi ${first},`,
    '',
    `Thank you for your gift of ${amountText(g.amount, g.currency)}. We received it.`,
    `Your name is now on the supporter wall as ${shownName(g.name)}: ${PAGE}`,
    '',
    'Your support helps keep WriteReady free for students.',
    '',
    'WriteReady IELTS',
  ].join('\n');
  return { subject, text };
}

/**
 * The thank-you email through Resend (RESEND_API_KEY). Without a key nothing is
 * sent: local development prints it instead. Returns whether it was sent.
 */
async function sendThanks(g: StoredGift): Promise<boolean> {
  const mail = thanksEmail(g);
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    console.log(`support: no RESEND_API_KEY, so no thank-you email went to ${g.email}:\n${mail.text}`);
    return false;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: sender(), to: [g.email], subject: mail.subject, text: mail.text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text().catch(() => '')).slice(0, 150)}`);
  return true;
}

// ── Telegram ─────────────────────────────────────────────────────────────────

function giftHtml(g: Gift): string {
  return [
    `💛 <b>New gift: ${esc(amountText(g.amount, g.currency))}</b>`,
    `${esc(g.name)} · ${esc(g.email)}`,
    g.message ? `“${esc(g.message)}”` : '<i>No message</i>',
    '',
    `Check that the money arrived on the ${g.currency === 'USD' ? 'Visa' : 'Humo'} card, then press a button.`,
  ].join('\n');
}

const buttons = (id: string) => ({
  inline_keyboard: [
    [
      { text: '✅ Confirm', callback_data: `sup:c:${id}` },
      { text: '❌ Reject', callback_data: `sup:r:${id}` },
    ],
    [{ text: '✅ Confirm, hide message', callback_data: `sup:q:${id}` }],
  ],
});

/** Tells the admin chat about a new gift. Never throws: the gift is saved either way and waits in the panel. */
export async function notifyAdmins(id: string, gift: Gift): Promise<void> {
  const chatId = adminChatId();
  if (!chatId) {
    console.error('support: neither ADMIN_TELEGRAM_CHAT_ID nor TELEGRAM_ADMIN_IDS is set; the gift waits in Admin -> Supporters');
    return;
  }
  try {
    await tg('sendMessage', { chat_id: chatId, text: giftHtml(gift), parse_mode: 'HTML', reply_markup: buttons(id), disable_web_page_preview: true });
  } catch (e) {
    console.error(`support: could not tell the admins about ${id}:`, e);
  }
}

const PRESS: Record<string, Decision> = { c: 'confirm', q: 'quiet', r: 'reject' };

/**
 * A press on one of the gift's buttons (from api/_lib/routes/telegram.ts).
 * Returns false when the press is not one of ours.
 */
export async function handleSupportPress(cb: ReviewCallback): Promise<boolean> {
  const m = /^sup:([cqr]):([\w-]{1,40})$/.exec(cb.data ?? '');
  if (!m) return false;
  const answer = (text: string) => tg('answerCallbackQuery', { callback_query_id: cb.id, text }).catch(() => {});
  const chatId = cb.message?.chat.id;
  if (!pressAllowed(chatId, cb.from.id)) {
    console.error(`support: refused a press from ${cb.from.id} in chat ${chatId}`);
    await answer('Not allowed.');
    return true;
  }
  const decision = PRESS[m[1]];
  let label: string;
  try {
    const r = await decide(m[2], decision, `telegram:${cb.from.id}`);
    label = r.outcome === 'done'
      ? DECISION_LABEL[decision] + (r.status === 'confirmed' ? (r.emailed ? ' · thank-you email sent' : ' · no email sent') : '')
      : r.outcome === 'missing' ? '⚠️ This gift no longer exists' : `Already ${r.status}`;
  } catch (e) {
    console.error(`support: ${decision} on ${m[2]} failed:`, e);
    await answer('Something went wrong. Try again.');
    return true;
  }
  await answer(label);
  const snap = await db().collection(SUPPORTERS).doc(m[2]).get().catch((): null => null);
  const g = snap?.exists ? (snap.data() as Gift) : null;
  try {
    await tg('editMessageText', {
      chat_id: chatId,
      message_id: cb.message!.message_id,
      text: `${g ? giftHtml(g).split('\n\n')[0] : '💛 Gift'}\n\n<b>${esc(label)}</b>`,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    });
  } catch (e) {
    console.error('support: could not update the admin message:', e);
  }
  return true;
}
