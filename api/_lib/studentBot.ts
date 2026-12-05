import { randomBytes } from 'crypto';
import { FieldValue, Timestamp, type Query } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { db } from './db.js';
import { currentMonthKey, currentWeekKey, resolvePaidStatus } from './shared.js';
import { usedThisCycle } from './planCycle.js';
import { LIMITS, essayKeys, loadScoreLock, saveScoreLock, type EssayKeys, type ScoreLock } from './savedReports.js';
import type { BandScores } from './bandScore.js';
import { tg, esc, botUsername, webhookSecret, TelegramError } from './telegramApi.js';
import {
  planFor, nextQuestion, reviewQuestion, renderQuestion, renderAnswer, parseAnswer, questionById,
  updateMissed, updatePicks, updateStreak, liveStreak, updateWeek, updateAnsweredDays, summaryText,
  type PracticeIndex, type WeekScore,
} from './dailyPractice.js';
import { WRITING_TIPS } from './writingTips.js';
import { countdownLine, readGoal, type StudyGoal } from './studyGoal.js';
import { channelStatus, channelUrl, missingChannels } from './channelGate.js';

/**
 * The student Telegram bot: the site's front door inside Telegram.
 *
 * A student sends a Task 2 question and essay and gets back the estimated
 * band and the four criterion bands, and nothing else,
 * from the same marking as the site's free weekly report. A button opens the
 * essay on the site for the full report.
 *
 * Free checks: a Telegram account on its own gets one every two weeks
 * (FREE_CHECK_DAYS), so a second Telegram account is worth little. Once the
 * student connects their site account (/account, or the full-feedback
 * button, then signing in) the bot spends the site's weekly free report
 * instead, which the site gives that account anyway, so connecting costs
 * nothing extra. Invites add extra checks: when a friend checks their first
 * essay, both get one.
 */

export const BOT_USERS = 'bot_users';
const BOT_LINKS = 'bot_links';
/** Checks per Tashkent day (yyyy-mm-dd), and in 'all', for /admin. */
const BOT_STATS = 'bot_stats';

/** A Telegram account that is not connected to the site gets one free check this often. */
const FREE_CHECK_DAYS = 14;
/** A connected account: the site's weekly free report (api/pre-check.ts), shared with the site. */
const FREE_CHECKS_PER_WEEK = 1;
/** The most extra checks one student can earn from invites in a month. */
const MAX_INVITE_REWARDS_PER_MONTH = 5;
/** Below this the bands would say little; the site's minimum for Task 2 is 250. */
const MIN_WORDS = 50;
/** Hours (Tashkent time) a student can pick for the daily practice. vercel.json has one cron job per hour. */
export const WORD_HOURS = Array.from({ length: 18 }, (_, i) => i + 6);

const SITE = 'https://www.writeready.uz';
/** The WriteReady team on Telegram, the same contact the site gives (src/lib/legal.ts). */
const CONTACT_URL = 'https://t.me/writeready_admin';
const DAY_MS = 24 * 3600 * 1000;
const LINK_DAYS = 7;
/** A "Connect my account" link is opened straight away, so it lives for an hour. */
const CONNECT_LINK_MS = 3600 * 1000;
/** Roughly what one bot check costs in AI (a score-only report), for /admin. */
const CHECK_COST_SOM = 250;
/** A check that has shown no result for this long crashed; let the student try again. */
const STUCK_CHECK_MS = 3 * 60 * 1000;

type Step = 'idle' | 'question' | 'essay' | 'checking';

export interface BotUser {
  telegramId: string;
  chatId: number;
  firstName?: string;
  /** Their Telegram @username, if they have one. */
  username?: string;
  /** When they last wrote to the bot or pressed a button. */
  lastSeenAt?: number;
  createdAt: number;
  /** The newest update handled, so one Telegram delivers twice is handled once. */
  lastUpdateId: number;
  step: Step;
  checkingAt?: number;
  question?: string;
  essay?: string;
  /** The site account, once the student has connected it. */
  uid?: string;
  /** When this Telegram account last spent its own free check (while not connected). */
  freeCheckAt?: number | null;
  /** Before checks every two weeks: the week this account's free check was spent. Only read now. */
  weekKey?: string;
  weekCount?: number;
  /** When to tell the student their free check is back; null once told. */
  remindAt?: number | null;
  /** The student turned that message off. */
  remindersOff?: boolean;
  /** The student pressed "Stop announcements" under a post from the admin (api/_lib/broadcast.ts). */
  announcementsOff?: boolean;
  /** Telegram said the bot can no longer write to them (they blocked it). Cleared when they write again. */
  blocked?: boolean;
  /** Extra checks earned from invites. */
  bonusChecks?: number;
  referredBy?: string;
  referralRewarded?: boolean;
  referralMonth?: { monthKey: string; count: number };
  /** Tashkent hour for the daily practice (api/_lib/dailyPractice.ts), or null when it is off. */
  wordHour?: number | null;
  /** How far through the word list, from before the daily practice; practiceIndex.word takes over. */
  wordIndex?: number;
  /** The Tashkent day the last daily question went out, so the hourly job sends one a day. */
  lastWordDay?: string;
  /** How far through each kind of daily question this student is. */
  practiceIndex?: PracticeIndex;
  /** Daily questions they got wrong and have not yet got right, oldest first. */
  missed?: string[];
  /** The wrong option picked for each question in `missed`, as "id:option" (the Mini App's "You chose"). */
  missedPicks?: string[];
  /** Days in a row with an answer, and the last such day. */
  streak?: number;
  lastAnswerDay?: string | null;
  /** The last daily question answered, so "One more" does not ask it again straight away. */
  lastAnswerId?: string;
  /** The message that answer was given under, so a double tap on it counts once. */
  lastAnswerMessage?: number | null;
  practiceWeek?: WeekScore;
  /** Today's daily question once picked (by the daily message or the Mini App), and the answer once given. */
  todayQuestion?: { day: string; id: string; chosen: number | null };
  /** Tashkent days with an answer, the last two weeks, for the Mini App's week. */
  answeredDays?: string[];
  /** The "one more" question the Mini App is showing, the only other one it may answer. */
  extraId?: string | null;
  /** How far through WRITING_TIPS this student is; wraps around once they have had them all. */
  tipIndex?: number;
  checks?: number;
  /** The student's one unused "See full feedback" link, if any. */
  linkCode?: string;
  /** The student's one unused "Connect my account" link, if any. */
  connectCode?: string;
  /** A /start held back until they joined the channel (channelGate.ts): its invite payload and whether they were new then. */
  pendingStart?: { payload: string; isNew: boolean } | null;
  /** Vocabulary (api/_lib/vocab/): the words marked as learned, per topic id. */
  vocab?: Record<string, string[]>;
  /** The topic opened last, for the "Continue" card. */
  vocabLast?: string | null;
  /** Exam questions opened from a topic in Mock or Practice mode, as "<topic id>:<question id>". */
  vocabExamOpened?: string[];
  /** Target band and exam date set in the Mini App while not connected (api/_lib/miniAppExtras.ts); a connected account keeps it on users/{uid}. */
  goal?: unknown;
  /** The latest report's band, for the Mini App's story card. */
  lastBand?: { overall?: number; taskType?: string; at?: number };
}

/**
 * A link the site opens after sign-in (/tg/<code>): the essay behind a "See
 * full feedback" button, or, for kind 'connect', only connecting the account.
 * Used once, then deleted.
 */
interface StoredLink {
  telegramId: string;
  kind?: 'essay' | 'connect';
  taskType?: 'Task 2';
  question?: string;
  essay?: string;
  /** The check the student was shown, which the site shows when the link opens instead of marking again. */
  result?: Marked;
  createdAt: number;
  expiresAt: number;
}

export interface MarkInput {
  question: string;
  essay: string;
  wordCount: number;
  /** Bands already fixed for this exact text: the check must show them. */
  lock: ScoreLock | null;
}

export interface Marked {
  scores: BandScores;
  topic: string;
  /** The model's JSON, as the site stores a report. */
  raw: string;
}

/** What the webhook plugs in: the AI marking, and saving to a connected student's history. */
export interface BotDeps {
  mark(input: MarkInput): Promise<Marked>;
  saveToAccount(uid: string, keys: EssayKeys, essay: string, marked: Marked): Promise<void>;
}

// ── Small helpers ────────────────────────────────────────────────────────────

type Button = { text: string; data?: string; url?: string };

const keyboard = (rows: Button[][]) => ({
  inline_keyboard: rows.map((row) =>
    row.map((b) => (b.url ? { text: b.text, url: b.url } : { text: b.text, callback_data: b.data }))),
});

async function send(chatId: number, html: string, rows?: Button[][]): Promise<void> {
  await tg('sendMessage', {
    chat_id: chatId,
    text: html,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(rows ? { reply_markup: keyboard(rows) } : {}),
  });
}

/** Telegram fetches the file itself from this URL — no upload from this server. */
async function sendVideo(chatId: number, videoUrl: string): Promise<void> {
  await tg('sendVideo', { chat_id: chatId, video: videoUrl });
}

const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Today in Tashkent (UTC+5, no daylight saving), as yyyy-mm-dd. */
export function tashkentDay(now = new Date()): string {
  return new Date(now.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Midnight in Tashkent at the start of that day, in ms. */
const tashkentDayStart = (now = new Date()) => Date.parse(`${tashkentDay(now)}T00:00:00Z`) - 5 * 3600 * 1000;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** A moment in Tashkent time, like "9 Oct, 14:30". */
function tashkentTime(ms: number): string {
  const d = new Date(ms + 5 * 3600 * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** Monday 00:00 UTC of a week key like 2026-W39 (currentWeekKey): when that week's free report starts. */
function weekStartMs(weekKey: string): number {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!m) return 0;
  // ISO week 1 is the week with 4 January in it.
  const jan4 = Date.UTC(Number(m[1]), 0, 4);
  const sinceMonday = (new Date(jan4).getUTCDay() + 6) % 7;
  return jan4 - sinceMonday * DAY_MS + (Number(m[2]) - 1) * 7 * DAY_MS;
}

/** 1234567 as "1 234 567", the way prices are written in Uzbekistan. */
const num = (n: number) => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');

const userRef = (telegramId: string) => db().collection(BOT_USERS).doc(telegramId);

const MENU: Button[][] = [
  [{ text: '✍️ Check my essay', data: 'check' }],
  [{ text: '🎁 Invite friends', data: 'invite' }, { text: '📚 Daily practice', data: 'word' }],
  [{ text: '💡 Writing tips', data: 'tips' }],
  [{ text: '👤 My account', data: 'account' }, { text: '🌐 Open WriteReady', url: SITE }],
  [{ text: '💬 Contact us', url: CONTACT_URL }],
];
const CANCEL: Button[][] = [[{ text: 'Cancel', data: 'cancel' }]];

// ── Updates ──────────────────────────────────────────────────────────────────

interface TgUser { id: number; is_bot?: boolean; first_name?: string; username?: string }
interface TgMessage { chat: { id: number; type: string }; from?: TgUser; text?: string }
interface TgCallback { id: string; from: TgUser; data?: string; message?: { message_id?: number; chat: { id: number } } }
export interface TgUpdate { update_id: number; message?: TgMessage; callback_query?: TgCallback }

/**
 * Records that this update is being handled and returns the student, or
 * null when Telegram already delivered it (it sends again if a reply was slow).
 */
async function claim(updateId: number, from: TgUser, chatId: number): Promise<{ user: BotUser; isNew: boolean } | null> {
  const ref = userRef(String(from.id));
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // Written with every update anyway, so the name, @username and last
    // visit shown in the admin panel cost nothing extra.
    const base = { chatId, firstName: from.first_name ?? '', username: from.username ?? '', lastSeenAt: Date.now(), lastUpdateId: updateId };
    if (!snap.exists) {
      const user: BotUser = { telegramId: String(from.id), createdAt: Date.now(), step: 'idle', ...base };
      tx.set(ref, user);
      return { user, isNew: true };
    }
    const existing = snap.data() as BotUser;
    if ((existing.lastUpdateId ?? -1) >= updateId) return null;
    // Writing to the bot again means they unblocked it.
    tx.set(ref, existing.blocked ? { ...base, blocked: false } : base, { merge: true });
    return { user: { ...existing, ...base }, isNew: false };
  });
}

export async function handleUpdate(update: TgUpdate, deps: BotDeps): Promise<void> {
  const callback = update.callback_query;
  const message = update.message;
  const from = callback?.from ?? message?.from;
  const chatId = callback?.message?.chat.id ?? message?.chat.id;
  // Private chats only: the bot is one student's own tool, never a group's.
  if (!from || from.is_bot || chatId === undefined || (message && message.chat.type !== 'private')) return;

  const claimed = await claim(update.update_id, from, chatId);
  if (!claimed) return;
  const { user, isNew } = claimed;

  if (callback && callback.data === 'sub:check') return checkJoined(user, callback.id, callback.message?.message_id);

  // Nothing works until the student has joined the channel: not /start, not
  // an essay check, not the daily practice. /start goes through start(),
  // which also keeps its invite for after they join.
  const text = message?.text?.trim();
  const isStart = !callback && !!text && /^\/start(@\w+)?(\s|$)/i.test(text);
  if (!isStart) {
    const missing = await missingChannels(user.telegramId);
    if (missing.length > 0) {
      if (callback) {
        await tg('answerCallbackQuery', {
          callback_query_id: callback.id,
          text: 'Please join our channel first, then tap Confirm.',
          show_alert: true,
        }).catch(() => {});
      }
      await askToJoin(user, missing);
      return;
    }
  }

  if (callback) {
    await tg('answerCallbackQuery', { callback_query_id: callback.id }).catch(() => {});
    await onButton(user, callback.data ?? '', deps, callback.message?.message_id);
    return;
  }
  if (!text) {
    await send(chatId, 'Please send your question and essay as text messages.');
    return;
  }
  await onText(user, text, isNew);
}

async function onText(user: BotUser, text: string, isNew: boolean): Promise<void> {
  const command = text.startsWith('/') ? text.split(/\s+/)[0].split('@')[0].toLowerCase() : '';
  if (command === '/start') return start(user, text.split(/\s+/)[1] ?? '', isNew);
  if (command === '/check') return startCheck(user);
  if (command === '/account') return account(user);
  if (command === '/invite') return invite(user);
  // /word was its name before the daily practice; old messages still link to it.
  if (command === '/practice' || command === '/word') return practiceSettings(user);
  if (command === '/tips') return sendTip(user);
  if (command === '/cancel') return cancel(user);
  if (command === '/contact') return contact(user);
  // For anyone else /admin is just an unknown command.
  if (command === '/admin' && isAdmin(user.telegramId)) return adminPanel(user);
  if (command === '/help' || command) return help(user);

  const step = user.step === 'checking' && Date.now() - (user.checkingAt ?? 0) > STUCK_CHECK_MS ? 'essay' : user.step;
  if (step === 'question') return takeQuestion(user, text);
  if (step === 'essay') return takeEssay(user, text);
  if (step === 'checking') return send(user.chatId, 'Still checking your essay. The result comes in a few seconds.');
  return send(user.chatId, 'To check an essay, tap the button below.', MENU);
}

async function onButton(user: BotUser, data: string, deps: BotDeps, messageId?: number): Promise<void> {
  if (data === 'px:more') return oneMore(user);
  if (data.startsWith('px:')) return answerPractice(user, data, messageId);
  if (data === 'check') return startCheck(user);
  if (data === 'go') return runCheck(user, deps);
  if (data === 'invite') return invite(user);
  if (data === 'word') return practiceSettings(user);
  if (data === 'tips') return sendTip(user);
  if (data === 'cancel') return cancel(user);
  if (data === 'menu') return send(user.chatId, 'What would you like to do?', MENU);
  if (data === 'account') return account(user);
  if (data === 'connect') return connectLink(user);
  if (data === 'remind:on' || data === 'remind:off') return setReminders(user, data === 'remind:on');
  if (data === 'news:on' || data === 'news:off') return setAnnouncements(user, data === 'news:on');
  if (data === 'admin' && isAdmin(user.telegramId)) return adminPanel(user);
  if (data.startsWith('hour:')) return setPracticeHour(user, data.slice(5));
}

// ── Subscribe first ──────────────────────────────────────────────────────────

async function askToJoin(user: BotUser, channels: string[]): Promise<void> {
  await send(
    user.chatId,
    'To use the bot, please join our channel below: 👇',
    [...channels.map((c) => [{ text: channels.length > 1 ? `Join ${c}` : 'Join', url: channelUrl(c) }]), [{ text: '✅ Confirm', data: 'sub:check' }]],
  );
}

/**
 * /start: the welcome for a student in the channel; for anyone else (admins
 * too), a request to join first, keeping this /start (and its invite) for
 * after. When Telegram won't say who is in the channel (the bot is not its
 * admin yet), the request is shown anyway and Confirm lets them through.
 * Every other message and button is held back the same way in handleUpdate.
 */
async function start(user: BotUser, payload: string, isNew: boolean): Promise<void> {
  const { missing, unknown } = await channelStatus(user.telegramId);
  const ask = [...missing, ...unknown];
  if (ask.length === 0) return welcome(user, payload, isNew);
  if (!user.pendingStart) await userRef(user.telegramId).set({ pendingStart: { payload, isNew } }, { merge: true });
  await askToJoin(user, ask);
}

/** The "✅ Confirm" button: let them in, or say what is still missing. */
async function checkJoined(user: BotUser, callbackId: string, messageId?: number): Promise<void> {
  const { missing } = await channelStatus(user.telegramId);
  if (missing.length > 0) {
    await tg('answerCallbackQuery', {
      callback_query_id: callbackId,
      text: `You haven't joined ${missing.join(', ')} yet. Join, then tap Confirm again.`,
      show_alert: true,
    }).catch(() => {});
    return;
  }
  await tg('answerCallbackQuery', { callback_query_id: callbackId, text: 'Thanks for joining!' }).catch(() => {});
  if (messageId) await tg('deleteMessage', { chat_id: user.chatId, message_id: messageId }).catch(() => {});
  const pending = user.pendingStart;
  await userRef(user.telegramId).set({ pendingStart: null }, { merge: true });
  if (pending) return welcome(user, pending.payload, pending.isNew);
  await send(user.chatId, '✅ You are in. What would you like to do?', MENU);
}

// ── Menu, help, invites ──────────────────────────────────────────────────────

async function welcome(user: BotUser, payload: string, isNew: boolean): Promise<void> {
  // An invite link opens the bot with "/start ref_<inviter id>". It counts
  // only for a student who is new to the bot, and never for yourself.
  let invited = false;
  const inviter = /^ref_(\d{1,20})$/.exec(payload)?.[1];
  if (isNew && inviter && inviter !== user.telegramId && (await userRef(inviter).get()).exists) {
    await userRef(user.telegramId).set({ referredBy: inviter }, { merge: true });
    invited = true;
  }
  // A short demo up front (the 9:16 tour of the bot, Mini App, vocabulary and
  // Mock), so a student sees it at work before reading about it. Best-effort:
  // a hiccup fetching the video must never cost the student the welcome
  // message and menu that follow.
  await sendVideo(user.chatId, `${SITE}/WriteReady_bot_start_reel.mp4`).catch((e) =>
    console.error('bot: could not send the welcome video:', e),
  );
  const name = user.firstName ? `, ${esc(user.firstName)}` : '';
  await send(
    user.chatId,
    `Hi${name}! 👋\n\nSend me an IELTS Writing Task 2 essay and I'll estimate your band in about 20 seconds.\n\n` +
      `You get <b>1 free check every 2 weeks</b>, or every week once you connect your WriteReady account (/account). Invite friends to get more.` +
      (invited ? '\n\n🎁 A friend invited you. After your first check, you both get 1 extra free check.' : ''),
    MENU,
  );
}

async function help(user: BotUser): Promise<void> {
  await send(
    user.chatId,
    '<b>How it works</b>\n\n' +
      '1. Tap <i>Check my essay</i> or send /check.\n' +
      '2. Send the Task 2 question, then your essay.\n' +
      '3. You get your estimated band and a band for each criterion. The button under it opens the full report on the site.\n\n' +
      '<b>Free checks</b>: 1 every 2 weeks. Connect your WriteReady account in /account to get 1 every week, shared with the site.\n\n' +
      '/check: check an essay\n/account: your free checks and site account\n/invite: get free checks for inviting friends\n/practice: your 30-second daily practice\n/tips: a tip for a higher writing band\n/cancel: stop the current check\n/contact: write to the WriteReady team\n\n' +
      'Questions about the bot, your account or paying for a plan? Write to @writeready_admin.',
    MENU,
  );
}

async function contact(user: BotUser): Promise<void> {
  await send(
    user.chatId,
    '💬 <b>Contact the WriteReady team</b>\n\nFor questions about the bot, your account or paying for a plan, write to @writeready_admin.',
    [[{ text: '💬 Write to @writeready_admin', url: CONTACT_URL }], [{ text: '⬅️ Menu', data: 'menu' }]],
  );
}

async function cancel(user: BotUser): Promise<void> {
  await userRef(user.telegramId).set({ step: 'idle', question: '', essay: '' }, { merge: true });
  await send(user.chatId, 'Cancelled.', MENU);
}

async function invite(user: BotUser): Promise<void> {
  const link = `https://t.me/${await botUsername()}?start=ref_${user.telegramId}`;
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Check your IELTS essay for free with WriteReady:')}`;
  await send(
    user.chatId,
    '🎁 <b>Invite friends, get free checks</b>\n\n' +
      `Send your link to friends. When a friend checks their first essay here, you both get 1 extra free check (up to ${MAX_INVITE_REWARDS_PER_MONTH} a month).\n\n` +
      `Your link:\n${esc(link)}\n\nExtra checks you have: <b>${user.bonusChecks ?? 0}</b>`,
    [[{ text: '📤 Share my link', url: share }], [{ text: '⬅️ Menu', data: 'menu' }]],
  );
}

// ── Free checks ──────────────────────────────────────────────────────────────

/** A site account's weekly free reports used this week (api/pre-check.ts writes them). */
function siteFreeUsed(account: Record<string, unknown> | undefined, weekKey: string): number {
  const free = (account?.freeUsage ?? {}) as { weekKey?: string; count?: number };
  return free.weekKey === weekKey ? (free.count ?? 0) : 0;
}

/** When this Telegram account last spent its own free check, or null if it has not. */
function lastBotFree(user: BotUser): number | null {
  if (typeof user.freeCheckAt === 'number') return user.freeCheckAt;
  // A check spent before checks came every two weeks was counted by week:
  // read it as spent at the start of that week.
  return user.weekKey && (user.weekCount ?? 0) > 0 ? weekStartMs(user.weekKey) : null;
}

/** When this Telegram account's own free check is ready (0: now). */
function nextBotFree(user: BotUser): number {
  const last = lastBotFree(user);
  return last === null ? 0 : last + FREE_CHECK_DAYS * DAY_MS;
}

/** When the site's weekly free report comes back: next Monday 00:00 UTC. */
const nextSiteWeek = () => weekStartMs(currentWeekKey()) + 7 * DAY_MS;

const PLAN_NAMES: Record<string, string> = { free: 'Free', basic: 'Basic', standard: 'Standard', premium: 'Premium', custom: 'Customizable', forever: 'Lifetime' };

/** A paid plan on the connected account. The bot never spends its reports: they are for full reports on the site. */
interface PaidPlan {
  name: string;
  /** Full reports left this month; null for Lifetime, which has no monthly limit. */
  left: number | null;
  limit: number;
}

function paidPlanOf(account: Record<string, unknown> | null | undefined): PaidPlan | null {
  if (!account) return null;
  const { plan, isPaidPlan, monthlyLimit: limit } = resolvePaidStatus(account);
  if (!isPaidPlan) return null;
  if (plan === 'forever') return { name: PLAN_NAMES.forever, left: null, limit };
  const used = usedThisCycle(account.usage, account.expiresAt);
  return { name: PLAN_NAMES[plan] ?? plan, left: Math.max(0, limit - used), limit };
}

const planLeft = (p: PaidPlan) =>
  p.left === null
    ? `Your ${p.name} plan has no monthly limit on full reports`
    : `Your ${p.name} plan has <b>${p.left}</b> of ${p.limit} full reports left this month`;

interface Allowance {
  /** Free checks ready now. */
  free: number;
  /** When the next free check is ready, while none is. */
  nextFreeAt: number | null;
  /** Counted on the connected site account, so shared with the site. */
  shared: boolean;
  /** Extra checks from invites. */
  bonus: number;
  /**
   * The connected account's paid plan. The site gives a paid plan no weekly
   * free report, so for these students the bot's weekly check is not shared
   * with anything: it is an extra on top of the plan.
   */
  plan: PaidPlan | null;
}

/** The connected site account's profile, or null (not connected, or not created yet). */
async function loadAccount(user: BotUser): Promise<Record<string, unknown> | null> {
  if (!user.uid) return null;
  const snap = await db().collection('users').doc(user.uid).get();
  return snap.exists ? (snap.data() ?? {}) : null;
}

function allowanceOf(user: BotUser, account: Record<string, unknown> | null, now = Date.now()): Allowance {
  const bonus = user.bonusChecks ?? 0;
  if (account) {
    const free = Math.max(0, FREE_CHECKS_PER_WEEK - siteFreeUsed(account, currentWeekKey()));
    return { free, nextFreeAt: free ? null : nextSiteWeek(), shared: true, bonus, plan: paidPlanOf(account) };
  }
  const next = nextBotFree(user);
  return next <= now
    ? { free: 1, nextFreeAt: null, shared: false, bonus, plan: null }
    : { free: 0, nextFreeAt: next, shared: false, bonus, plan: null };
}

/** What the student can still spend, without spending it. */
async function allowance(user: BotUser, now = Date.now()): Promise<Allowance> {
  return allowanceOf(user, await loadAccount(user), now);
}

/** What a check was paid with, and what to put back if the marking fails. */
type Spent =
  | { from: 'account'; remindAt: number | null }
  | { from: 'bot'; freeCheckAt: number | null; remindAt: number | null }
  | { from: 'bonus' };

/**
 * Takes one check: the free one first (on the connected account, so the site
 * and the bot share it; otherwise this Telegram account's own, every two
 * weeks), then an extra one from invites. Null when there is none left.
 * Spending a free check also sets when to say it is back (sendReminders).
 */
async function spendCheck(telegramId: string, now = Date.now()): Promise<Spent | null> {
  const store = db();
  const botRef = userRef(telegramId);
  return store.runTransaction(async (tx): Promise<Spent | null> => {
    const bot = (await tx.get(botRef)).data() as BotUser;
    const accountRef = bot.uid ? store.collection('users').doc(bot.uid) : null;
    const account = accountRef ? await tx.get(accountRef) : null;
    const remindAt = bot.remindAt ?? null;
    const remind = (at: number) => (bot.remindersOff ? {} : { remindAt: at });

    if (accountRef && account?.exists) {
      const weekKey = currentWeekKey();
      const used = siteFreeUsed(account.data(), weekKey);
      if (used < FREE_CHECKS_PER_WEEK) {
        tx.set(accountRef, { freeUsage: { weekKey, count: used + 1 } }, { merge: true });
        if (!bot.remindersOff) tx.set(botRef, remind(nextSiteWeek()), { merge: true });
        return { from: 'account', remindAt };
      }
    } else if (nextBotFree(bot) <= now) {
      tx.set(botRef, { freeCheckAt: now, ...remind(now + FREE_CHECK_DAYS * DAY_MS) }, { merge: true });
      return { from: 'bot', freeCheckAt: lastBotFree(bot), remindAt };
    }
    const bonus = bot.bonusChecks ?? 0;
    if (bonus > 0) {
      tx.set(botRef, { bonusChecks: bonus - 1 }, { merge: true });
      return { from: 'bonus' };
    }
    return null;
  });
}

/** Gives back a check the student was charged for when the marking failed. */
async function refundCheck(telegramId: string, spent: Spent): Promise<void> {
  const store = db();
  const botRef = userRef(telegramId);
  await store.runTransaction(async (tx) => {
    const bot = (await tx.get(botRef)).data() as BotUser;
    const accountRef = spent.from === 'account' && bot.uid ? store.collection('users').doc(bot.uid) : null;
    const account = accountRef ? await tx.get(accountRef) : null;
    if (spent.from === 'bonus') {
      tx.set(botRef, { bonusChecks: (bot.bonusChecks ?? 0) + 1 }, { merge: true });
    } else if (spent.from === 'bot') {
      tx.set(botRef, { freeCheckAt: spent.freeCheckAt, remindAt: spent.remindAt }, { merge: true });
    } else {
      tx.set(botRef, { remindAt: spent.remindAt }, { merge: true });
      const weekKey = currentWeekKey();
      const used = siteFreeUsed(account?.data(), weekKey);
      if (accountRef && used > 0) tx.set(accountRef, { freeUsage: { weekKey, count: used - 1 } }, { merge: true });
    }
  });
}

function allowanceLine(a: Allowance): string {
  const free = a.plan
    ? `Free bot check this week: <b>${a.free}</b>`
    : a.shared
      ? `Free this week: <b>${a.free}</b> (shared with the site)`
      : a.free ? 'Free check: <b>ready</b>' : `Next free check: <b>${tashkentTime(a.nextFreeAt ?? 0)}</b>`;
  const line = `${free}. Extra checks: <b>${a.bonus}</b>.`;
  return a.plan ? `${line}\n${planLeft(a.plan)}.` : line;
}

async function noChecksLeft(user: BotUser, a: Allowance): Promise<void> {
  const next = tashkentTime(a.nextFreeAt ?? 0);
  const invite = '🎁 Invite a friend: when they check their first essay, you both get 1 extra check.';
  if (a.plan) {
    // A paying student: point them to the full reports they already have, not to the plans.
    return send(
      user.chatId,
      `You've used this week's free bot check. The next one is ready on <b>${next}</b>.\n\n` +
        `📖 ${planLeft(a.plan)}. Check your essay on writeready.uz for the full report.\n\n${invite}`,
      [[{ text: '🌐 Open WriteReady', url: SITE }], [{ text: '🎁 Invite friends', data: 'invite' }]],
    );
  }
  const rows: Button[][] = [[{ text: '🎁 Invite friends', data: 'invite' }], [{ text: '💳 See plans', url: `${SITE}/pricing` }]];
  let text: string;
  if (a.shared) {
    text = `You've used this week's free check (it is shared with the site). The next one is ready on <b>${next}</b>.`;
  } else {
    text = `You've used your free check. The next one is ready on <b>${next}</b>.\n\n` +
      '🔗 Connect your WriteReady account to get 1 free check every week, shared with the site.';
    rows.unshift([{ text: '🔗 Connect my account', data: 'connect' }]);
  }
  await send(
    user.chatId,
    `${text}\n\n${invite}\n📖 On the site, a paid plan gives you full reports with every sentence corrected.`,
    rows,
  );
}

// ── Account ──────────────────────────────────────────────────────────────────

/** /account: the student's free checks, their site account and their settings. */
async function account(user: BotUser): Promise<void> {
  const profile = await loadAccount(user);
  const a = allowanceOf(user, profile);
  const lines = ['👤 <b>Your account</b>', ''];

  if (profile) {
    const email = typeof profile.email === 'string' ? profile.email : '';
    lines.push(`WriteReady account: ✅ connected${email ? `, ${esc(email)}` : ''}`);
    const p = a.plan;
    lines.push(!p
      ? 'Plan: <b>Free</b>'
      : `Plan: <b>${esc(p.name)}</b>${p.left === null ? ', no monthly limit' : `, ${p.left} of ${p.limit} full reports left this month`}`);
    const siteBonus = typeof profile.bonusAnalyses === 'number' ? profile.bonusAnalyses : 0;
    if (siteBonus > 0) lines.push(`Bonus reports on the site: <b>${siteBonus}</b>`);
  } else if (user.uid) {
    lines.push('WriteReady account: connected, still being set up on the site');
  } else {
    lines.push('WriteReady account: ❌ not connected');
  }

  lines.push('');
  const freeNow = `<b>${a.free ? 'ready' : `next on ${tashkentTime(a.nextFreeAt ?? 0)}`}</b>`;
  lines.push(a.plan
    ? `Free bot check: ${freeNow} (1 a week, on top of your plan; the bot never uses your plan's reports)`
    : a.shared
      ? `Free check: ${freeNow} (1 a week, shared with the site)`
      : `Free check: ${freeNow} (1 every 2 weeks; connect your account for 1 a week)`);
  lines.push(`Extra checks from invites: <b>${a.bonus}</b>`);
  lines.push(`Essays checked here: <b>${user.checks ?? 0}</b>`);
  lines.push(`Daily practice: <b>${typeof user.wordHour === 'number' ? `${pad(user.wordHour)}:00` : 'off'}</b>`);
  lines.push(`Message when a free check is back: <b>${user.remindersOff ? 'off' : 'on'}</b>`);
  lines.push(`Announcements from WriteReady: <b>${user.announcementsOff ? 'off' : 'on'}</b>`);
  lines.push('', `Telegram ID: <code>${esc(user.telegramId)}</code>`);

  const rows: Button[][] = [];
  if (!profile) rows.push([{ text: '🔗 Connect my WriteReady account', data: 'connect' }]);
  rows.push([
    user.remindersOff ? { text: '🔔 Turn messages on', data: 'remind:on' } : { text: '🔕 Turn messages off', data: 'remind:off' },
    { text: '📚 Daily practice', data: 'word' },
  ]);
  rows.push([
    user.announcementsOff ? { text: '📣 Turn announcements on', data: 'news:on' } : { text: '🔕 Turn announcements off', data: 'news:off' },
  ]);
  if (profile) rows.push([{ text: '🔁 Connect a different account', data: 'connect' }]);
  rows.push([{ text: '⬅️ Menu', data: 'menu' }]);
  await send(user.chatId, lines.join('\n'), rows);
}

/**
 * A "Connect my account" link: the site connects this Telegram to whichever
 * account signs in (openLink). One at a time, like the full-feedback link.
 */
/** A fresh one-hour "Connect my account" link on the site (/tg/<code>); the previous one stops working. Also used by the Mini App. */
export async function createConnectUrl(user: BotUser): Promise<string> {
  if (user.connectCode) {
    await db().collection(BOT_LINKS).doc(user.connectCode).delete()
      .catch((e) => console.error('bot: could not delete the previous connect link:', e));
  }
  const code = randomBytes(9).toString('base64url');
  const link: StoredLink = { telegramId: user.telegramId, kind: 'connect', createdAt: Date.now(), expiresAt: Date.now() + CONNECT_LINK_MS };
  await db().collection(BOT_LINKS).doc(code).set({ ...link });
  await userRef(user.telegramId).set({ connectCode: code }, { merge: true });
  user.connectCode = code;
  return `${SITE}/tg/${code}`;
}

async function connectLink(user: BotUser): Promise<void> {
  const url = await createConnectUrl(user);
  await send(
    user.chatId,
    (user.uid ? 'To connect a different WriteReady account' : 'To connect your WriteReady account') +
      ', tap the button and sign in. The link works once, within the next hour.\n\n' +
      'Connected, you get 1 free check every week (shared with the site), and the essays you check here are saved in your history on the site.',
    [[{ text: '🔗 Connect on writeready.uz', url }]],
  );
}

async function setReminders(user: BotUser, on: boolean): Promise<void> {
  // Turned back on while no free check is ready: say when the next one is.
  const a = on ? await allowance(user) : null;
  const remindAt = a && a.free === 0 ? a.nextFreeAt : null;
  await userRef(user.telegramId).set({ remindersOff: !on, remindAt }, { merge: true });
  await send(
    user.chatId,
    on ? "🔔 Done. I'll send a message when your free check is back." : '🔕 Done. No more messages when your free check is back. Turn them on again in /account.',
    [[{ text: '⬅️ Menu', data: 'menu' }]],
  );
}

/** The "Stop announcements" button under every post from the admin, and its switch in /account. */
async function setAnnouncements(user: BotUser, on: boolean): Promise<void> {
  await userRef(user.telegramId).set({ announcementsOff: !on }, { merge: true });
  await send(
    user.chatId,
    on
      ? '📣 Done. You will get announcements from WriteReady again.'
      : '🔕 Done. No more announcements from WriteReady. Your daily practice and essay checks work as before. Turn announcements back on in /account.',
    [[{ text: '⬅️ Menu', data: 'menu' }]],
  );
}

// ── Checking an essay ────────────────────────────────────────────────────────

// ── Pausing checks ───────────────────────────────────────────────────────────

/** How long a server keeps the admin's switch before reading it again. */
const FLAGS_TTL_MS = 30_000;
let checksFlag: { paused: boolean; at: number } | null = null;

/**
 * Admin -> Telegram bot -> Essay checks. False while the admin has paused them
 * (config/featureFlags.botChecksPaused). Kept for half a minute, so a busy bot
 * reads it about twice a minute at most. If it cannot be read, checks go on:
 * the switch is for saving money, not for safety.
 */
async function checksOpen(now = Date.now()): Promise<boolean> {
  if (checksFlag && Math.abs(now - checksFlag.at) < FLAGS_TTL_MS) return !checksFlag.paused;
  try {
    const flags = await db().collection('config').doc('featureFlags').get();
    checksFlag = { paused: flags.data()?.botChecksPaused === true, at: now };
  } catch (e) {
    console.error('bot: could not read whether checks are paused:', e);
    return checksFlag ? !checksFlag.paused : true;
  }
  return !checksFlag.paused;
}

async function checksPaused(user: BotUser): Promise<void> {
  await send(
    user.chatId,
    '⏸ <b>Essay checks are paused for now.</b>\n\n' +
      'The WriteReady team has turned them off for a while. Nothing was taken from your free checks, and anything you already sent is kept.\n\n' +
      'Your daily practice, /account and invites work as usual.',
    [[{ text: '📚 Daily practice', data: 'word' }], [{ text: '💬 Contact us', url: CONTACT_URL }]],
  );
}

export async function startCheck(user: BotUser): Promise<void> {
  if (!(await checksOpen())) return checksPaused(user);
  const left = await allowance(user);
  if (left.free + left.bonus === 0) return noChecksLeft(user, left);
  await userRef(user.telegramId).set({ step: 'question', question: '', essay: '' }, { merge: true });
  await send(
    user.chatId,
    'Send the <b>Task 2 question</b>, the whole task as it appears in the exam.\n\n' +
      '<i>Task 1 needs its chart, so the bot checks Task 2 for now.</i>',
    CANCEL,
  );
}

async function takeQuestion(user: BotUser, text: string): Promise<void> {
  if (text.length < 20) {
    return send(user.chatId, 'That looks too short for a Task 2 question. Please send the whole question.', CANCEL);
  }
  if (text.length > LIMITS.questionChars) {
    return send(user.chatId, 'That question is too long. Please send just the Task 2 question.', CANCEL);
  }
  await userRef(user.telegramId).set({ step: 'essay', question: text, essay: '' }, { merge: true });
  await send(
    user.chatId,
    'Now send your <b>essay</b>.\n\nIf Telegram splits a long essay into parts, send them all, then tap <i>Check my essay</i>.',
    CANCEL,
  );
}

async function takeEssay(user: BotUser, text: string): Promise<void> {
  // Telegram splits a long paste into several messages; they join back in order.
  const essay = user.essay ? `${user.essay}\n${text}` : text;
  const words = countWords(essay);
  if (essay.length > LIMITS.essayChars || words > LIMITS.essayWords) {
    return send(user.chatId, `That's ${words} words, more than the checker takes (${LIMITS.essayWords}). Please send one essay. /cancel to start again.`);
  }
  await userRef(user.telegramId).set({ step: 'essay', essay }, { merge: true });
  await send(
    user.chatId,
    `Got it: <b>${words} words</b>. Send more if your essay continues, or tap the button to check it.`,
    [[{ text: '✅ Check my essay', data: 'go' }], [{ text: 'Cancel', data: 'cancel' }]],
  );
}

async function runCheck(user: BotUser, deps: BotDeps): Promise<void> {
  // Paused after the student started: the essay stays, for when checks are back.
  if (!(await checksOpen())) return checksPaused(user);
  const ref = userRef(user.telegramId);
  // Only one check at a time: a second tap on the button, or Telegram
  // delivering it twice, finds the check already running and stops here.
  const started = await db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as BotUser;
    const stuck = current.step === 'checking' && Date.now() - (current.checkingAt ?? 0) > STUCK_CHECK_MS;
    if ((current.step !== 'essay' && !stuck) || !current.essay || !current.question) return null;
    tx.set(ref, { step: 'checking', checkingAt: Date.now() }, { merge: true });
    return current;
  });
  if (!started) {
    if (user.step === 'checking') return send(user.chatId, 'Still checking your essay. The result comes in a few seconds.');
    return send(user.chatId, 'To check an essay, tap the button below.', MENU);
  }

  const question = started.question!;
  const essay = started.essay!;
  const wordCount = countWords(essay);
  const backToEssay = () => ref.set({ step: 'essay' }, { merge: true });

  if (wordCount < MIN_WORDS) {
    await backToEssay();
    return send(user.chatId, `Your essay is ${wordCount} words. Send at least ${MIN_WORDS} words to get a band (the exam asks for 250).`);
  }

  const spent = await spendCheck(user.telegramId);
  if (!spent) {
    await backToEssay();
    return noChecksLeft(started, await allowance(started));
  }

  await send(user.chatId, '⏳ Checking your essay. This takes about 20 seconds.');
  await tg('sendChatAction', { chat_id: user.chatId, action: 'typing' }).catch(() => {});

  const keys = essayKeys('Task 2', question, essay);
  const lock = await loadScoreLock(keys.contentKey).catch((e) => {
    console.error('bot: could not read the score lock; marking afresh:', e);
    return null;
  });

  let marked: Marked;
  try {
    marked = await deps.mark({ question, essay, wordCount, lock });
  } catch (e) {
    console.error('bot: marking failed:', e);
    await refundCheck(user.telegramId, spent).catch((err) => console.error('bot: refund failed:', err));
    await countCheck('failed');
    await backToEssay();
    return send(user.chatId, 'Sorry, the check failed and you were not charged. Tap the button to try again.', [
      [{ text: '🔁 Try again', data: 'go' }],
      [{ text: 'Cancel', data: 'cancel' }],
    ]);
  }
  await countCheck('checks');
  // A text marked before keeps its bands, here as on the site.
  const scores = lock ? lock.scores : marked.scores;
  const result: Marked = { ...marked, scores };

  if (!lock) {
    await saveScoreLock(keys.contentKey, 'Task 2', { scores, topic: marked.topic })
      .catch((e) => console.error('bot: could not save the score lock:', e));
  }
  if (started.uid) {
    await deps.saveToAccount(started.uid, keys, essay, result).catch((e) => console.error('bot: could not save to the account:', e));
  }

  // The button opens the essay on the site. The link is private to this
  // student and carries no essay text itself: the site fetches it after
  // sign-in, once (openLink). A student has one link at a time: the one from
  // their previous check goes now, so unused links never pile up.
  if (started.linkCode) {
    await db().collection(BOT_LINKS).doc(started.linkCode).delete()
      .catch((e) => console.error('bot: could not delete the previous link:', e));
  }
  const code = randomBytes(9).toString('base64url');
  const link: StoredLink = {
    telegramId: user.telegramId,
    taskType: 'Task 2',
    question,
    essay,
    result,
    createdAt: Date.now(),
    expiresAt: Date.now() + LINK_DAYS * 24 * 3600 * 1000,
  };
  await db().collection(BOT_LINKS).doc(code).set({ ...link });
  await ref.set({ step: 'idle', question: '', essay: '', checks: (started.checks ?? 0) + 1, linkCode: code }, { merge: true });

  const after = await allowance((await ref.get()).data() as BotUser);
  await send(
    user.chatId,
    `📊 <b>Estimated band: ${scores.overall.toFixed(1)}</b>\n\n` +
      `Task Response: ${scores.taskAchievement.toFixed(1)}\n` +
      `Coherence and Cohesion: ${scores.coherenceCohesion.toFixed(1)}\n` +
      `Vocabulary: ${scores.lexicalResource.toFixed(1)}\n` +
      `Grammar: ${scores.grammaticalRangeAccuracy.toFixed(1)}` +
      '\n\n<i>A quick estimate from the same marking as writeready.uz. The full report goes through every sentence and includes a band 8 sample answer.' +
      (after.plan ? ' Getting it uses 1 report from your plan.' : '') + '</i>\n\n' +
      allowanceLine(after),
    [
      [{ text: '📖 See full feedback and a band 8 sample', url: `${SITE}/tg/${code}` }],
      [{ text: '✍️ Check another essay', data: 'check' }],
    ],
  );

  await rewardInvite(user.telegramId).catch((e) => console.error('bot: invite reward failed:', e));
}

/** Adds one to today's numbers for /admin (and to all-time checks). Never stops a check. */
async function countCheck(field: 'checks' | 'failed'): Promise<void> {
  const stats = db().collection(BOT_STATS);
  const one = { [field]: FieldValue.increment(1) };
  await Promise.all([
    stats.doc(tashkentDay()).set(one, { merge: true }),
    field === 'checks' ? stats.doc('all').set(one, { merge: true }) : null,
  ]).catch((e) => console.error('bot: could not count the check:', e));
}

/**
 * The first check of a student who came through an invite: both get one
 * extra check. The inviter's side stops at MAX_INVITE_REWARDS_PER_MONTH.
 */
async function rewardInvite(telegramId: string): Promise<void> {
  const store = db();
  const friendRef = userRef(telegramId);
  const outcome = await store.runTransaction(async (tx) => {
    const friend = (await tx.get(friendRef)).data() as BotUser;
    if (!friend.referredBy || friend.referralRewarded) return null;
    const inviterRef = userRef(friend.referredBy);
    const inviterSnap = await tx.get(inviterRef);
    tx.set(friendRef, { referralRewarded: true, bonusChecks: (friend.bonusChecks ?? 0) + 1 }, { merge: true });
    if (!inviterSnap.exists) return { friendChat: friend.chatId, inviterChat: null };
    const inviter = inviterSnap.data() as BotUser;
    const monthKey = currentMonthKey();
    const count = inviter.referralMonth?.monthKey === monthKey ? inviter.referralMonth.count : 0;
    if (count >= MAX_INVITE_REWARDS_PER_MONTH) return { friendChat: friend.chatId, inviterChat: null };
    tx.set(inviterRef, { bonusChecks: (inviter.bonusChecks ?? 0) + 1, referralMonth: { monthKey, count: count + 1 } }, { merge: true });
    return { friendChat: friend.chatId, inviterChat: inviter.chatId };
  });
  if (!outcome) return;
  await send(outcome.friendChat, '🎁 You joined through a friend\'s invite, so you got <b>1 extra free check</b>.').catch(() => {});
  if (outcome.inviterChat !== null) {
    await send(outcome.inviterChat, '🎁 A friend you invited just checked their first essay. You got <b>1 extra free check</b>!').catch(() => {});
  }
}

// ── Connecting the site account ──────────────────────────────────────────────

/** What a link opens on the site: an essay, or only the account connected. */
type OpenedLink =
  | { kind: 'essay'; taskType: 'Task 2'; question: string; essay: string }
  | { kind: 'connect' };

/**
 * Opens a link from the bot for a signed-in student. A "See full feedback"
 * link returns the essay for the site to show, saves the check the student
 * already got to this account (saveToAccount), and connects the Telegram
 * account to this site account if it is not connected yet. A "Connect my
 * account" link only connects, and may move the Telegram to another account.
 * A free check already spent in the bot this week is carried over, so
 * connecting never hands out a second one.
 *
 * A link opens once. It is read and deleted in the same transaction, so a
 * second tap on the button, or a second tab, finds nothing: it can never start
 * a second report on the same essay, and used links do not stay in the
 * database. Null when the link is unknown, used or expired; 'not-ready' when
 * a connect link meets an account the site is still creating (the link is
 * kept for the next try).
 */
export async function openLink(
  code: string,
  uid: string,
  saveToAccount?: BotDeps['saveToAccount'],
): Promise<OpenedLink | 'not-ready' | null> {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(code)) return null;
  const store = db();
  const linkRef = store.collection(BOT_LINKS).doc(code);
  const accountRef = store.collection('users').doc(uid);
  const opened = await store.runTransaction(async (tx) => {
    const linkSnap = await tx.get(linkRef);
    if (!linkSnap.exists) return null;
    const link = linkSnap.data() as StoredLink;
    const connectOnly = link.kind === 'connect';
    const botRef = userRef(link.telegramId);
    const botSnap = await tx.get(botRef);
    const accountSnap = await tx.get(accountRef);
    const expired = link.expiresAt < Date.now();
    if (connectOnly && !expired && botSnap.exists && !accountSnap.exists) return 'not-ready' as const;

    tx.delete(linkRef);
    const bot = botSnap.exists ? (botSnap.data() as BotUser) : null;
    const botUpdate: Record<string, unknown> = {};
    const codeField = connectOnly ? 'connectCode' : 'linkCode';
    if (bot?.[codeField] === code) botUpdate[codeField] = '';
    let connectedChat: number | null = null;
    // An account the site has not finished creating is left for next time,
    // so this never writes a half profile.
    const connects = connectOnly ? bot?.uid !== uid : !bot?.uid;
    if (bot && !expired && accountSnap.exists && connects) {
      botUpdate.uid = uid;
      connectedChat = bot.chatId;
      const weekKey = currentWeekKey();
      let used = siteFreeUsed(accountSnap.data(), weekKey);
      // The Telegram account's own free check, if spent this week, was this
      // week's free report.
      const lastFree = lastBotFree(bot);
      if (!bot.uid && lastFree !== null && lastFree >= weekStartMs(weekKey) && used < FREE_CHECKS_PER_WEEK) {
        used = FREE_CHECKS_PER_WEEK;
        tx.set(accountRef, { freeUsage: { weekKey, count: used } }, { merge: true });
      }
      // From now on the free check comes back weekly, with the site's.
      botUpdate.remindAt = used >= FREE_CHECKS_PER_WEEK && !bot.remindersOff ? nextSiteWeek() : null;
    }
    if (Object.keys(botUpdate).length) tx.set(botRef, botUpdate, { merge: true });
    if (expired || (connectOnly && !bot)) return null;
    return { link, connectedChat, paid: paidPlanOf(accountSnap.data()) !== null, accountExists: accountSnap.exists };
  });
  // Two plain checks: Vercel type-checks api/ without strict mode, where
  // `!opened` does not rule the object out.
  if (opened === null) return null;
  if (opened === 'not-ready') return 'not-ready';
  if (opened.connectedChat !== null) {
    await send(
      opened.connectedChat,
      '✅ Your Telegram is now connected to your WriteReady account. ' +
        (opened.paid
          ? 'You get 1 free check every week here, on top of your plan (the bot never uses your plan\'s reports),'
          : 'You get 1 free check every week, shared between the bot and the site,') +
        ' and the essays you check here are saved in your history on the site.',
    ).catch(() => {});
  }
  const { link } = opened;
  if (link.kind === 'connect') return { kind: 'connect' };
  if (!link.question || !link.essay) return null;
  // The check the student already has goes into this account's history
  // before the site opens the essay, so the site finds it there and shows it:
  // no second marking, and this week's free report stays unspent. Links made
  // before the check was kept in them skip this.
  if (link.result && saveToAccount && opened.accountExists) {
    await saveToAccount(uid, essayKeys('Task 2', link.question, link.essay), link.essay, link.result)
      .catch((e) => console.error('bot: could not save the check to the account:', e));
  }
  return { kind: 'essay', taskType: 'Task 2', question: link.question, essay: link.essay };
}

/**
 * "Continue with Telegram" on the sign-in page for a Telegram account that is
 * not connected to any site account yet: makes one and connects it, so
 * Telegram works for signing up as well as signing in. The account has no
 * email (no code sign-in, no emails); its uid is `tg_<telegram id>`, so a
 * second click or a second tab lands on the same account, never a new one.
 *
 * The free report is shared from the start, like a connect: a free check this
 * Telegram account already spent this week counts as this week's free report.
 * Returns the uid to sign in as, or null when this Telegram account is
 * already connected to another account (the caller signs in to that one).
 */
export async function signUpWithTelegram(who: { id: string; firstName: string; username: string }): Promise<string | null> {
  const uid = `tg_${who.id}`;
  const auth = getAuth();
  const name = who.firstName.trim().slice(0, 64);
  const existing = await auth.getUser(uid).catch(() => null);
  if (!existing) {
    await auth.createUser({ uid, ...(name ? { displayName: name } : {}) }).catch(async (e: unknown) => {
      // Made by a second click a moment ago: use that one.
      if ((e as { code?: string }).code !== 'auth/uid-already-exists') throw e;
    });
  } else if (existing.disabled) {
    return null;
  }

  const store = db();
  const botRef = userRef(who.id);
  const accountRef = store.collection('users').doc(uid);
  return store.runTransaction(async (tx) => {
    const botSnap = await tx.get(botRef);
    const accountSnap = await tx.get(accountRef);
    const bot = botSnap.exists ? (botSnap.data() as BotUser) : null;
    if (bot?.uid && bot.uid !== uid) return null;

    const weekKey = currentWeekKey();
    const lastFree = bot ? lastBotFree(bot) : null;
    const spentHere = lastFree !== null && lastFree >= weekStartMs(weekKey);
    if (!accountSnap.exists) {
      // The same fields the site writes for a new profile (src/firebase/firestore.ts).
      tx.set(accountRef, {
        email: '',
        plan: 'free',
        subscriptionExpiresAt: null,
        createdAt: FieldValue.serverTimestamp(),
        notification: '🎁 Welcome! You get 1 free AI analysis every week. Give it a try!',
        signUpMethod: 'telegram',
        ...(spentHere ? { freeUsage: { weekKey, count: FREE_CHECKS_PER_WEEK } } : {}),
      });
    }
    if (!bot) {
      const fresh: BotUser = {
        telegramId: who.id, chatId: Number(who.id), firstName: who.firstName, username: who.username,
        createdAt: Date.now(), lastSeenAt: Date.now(), lastUpdateId: 0, step: 'idle', uid,
      };
      tx.set(botRef, fresh);
    } else if (!bot.uid) {
      tx.set(botRef, { uid, remindAt: spentHere && !bot.remindersOff ? nextSiteWeek() : null }, { merge: true });
    }
    return uid;
  });
}

// ── Admin ────────────────────────────────────────────────────────────────────

/** One student in the admin panel's list (src/pages/writing/admin/TelegramBotSection.tsx). */
interface BotStudent {
  telegramId: string;
  name: string;
  username: string;
  joinedAt: number;
  lastSeenAt: number | null;
  /** The connected site account, when there is one. */
  email: string | null;
  /** Plan name for a paid plan on the connected account; null for free or not connected. */
  plan: string | null;
  connected: boolean;
  checks: number;
  /** Free check ready now, or when the next one is. */
  freeReady: boolean;
  nextFreeAt: number | null;
  /** How the free check comes: every 2 weeks (Telegram only), weekly with the site, or weekly on top of a plan. */
  freeRule: 'two-weeks' | 'weekly-site' | 'weekly-plan';
  extraChecks: number;
  invitesThisMonth: number;
  invited: boolean;
  wordHour: number | null;
  reminders: boolean;
  announcements: boolean;
  blocked: boolean;
  /** In the middle of sending a question or essay. */
  writing: boolean;
}

/**
 * The bot's students, newest first, for the admin panel: `limit` at a time,
 * and the next page from `before` (the joinedAt of the last one shown). One
 * read per student, and one per connected site account.
 */
export async function listBotStudents({ limit = 300, before }: { limit?: number; before?: number } = {}): Promise<{
  students: BotStudent[];
  more: boolean;
}> {
  const size = Math.max(1, Math.min(500, Math.floor(limit)));
  let q = db().collection(BOT_USERS).orderBy('createdAt', 'desc');
  if (typeof before === 'number') q = q.where('createdAt', '<', before);
  const snap = await q.limit(size + 1).get();
  const docs = snap.docs.slice(0, size);
  const users = docs.map((d) => d.data() as BotUser);

  const uids = [...new Set(users.map((u) => u.uid).filter((uid): uid is string => Boolean(uid)))];
  const accounts = new Map<string, Record<string, unknown> | null>();
  await Promise.all(uids.map(async (uid) => {
    const account = await db().collection('users').doc(uid).get().catch(() => null);
    accounts.set(uid, account?.exists ? (account.data() ?? {}) : null);
  }));

  const monthKey = currentMonthKey();
  const students = users.map((u): BotStudent => {
    const account = u.uid ? accounts.get(u.uid) ?? null : null;
    const a = allowanceOf(u, account);
    return {
      telegramId: u.telegramId,
      name: u.firstName ?? '',
      username: u.username ?? '',
      joinedAt: u.createdAt ?? 0,
      lastSeenAt: typeof u.lastSeenAt === 'number' ? u.lastSeenAt : null,
      email: account && typeof account.email === 'string' ? account.email : null,
      plan: a.plan?.name ?? null,
      connected: Boolean(u.uid),
      checks: u.checks ?? 0,
      freeReady: a.free > 0,
      nextFreeAt: a.nextFreeAt,
      freeRule: a.plan ? 'weekly-plan' : a.shared ? 'weekly-site' : 'two-weeks',
      extraChecks: a.bonus,
      invitesThisMonth: u.referralMonth?.monthKey === monthKey ? u.referralMonth.count : 0,
      invited: Boolean(u.referredBy),
      wordHour: typeof u.wordHour === 'number' ? u.wordHour : null,
      reminders: !u.remindersOff,
      announcements: !u.announcementsOff,
      blocked: u.blocked === true,
      writing: u.step === 'question' || u.step === 'essay',
    };
  });
  return { students, more: snap.docs.length > size };
}

/** Telegram user IDs allowed /admin: TELEGRAM_ADMIN_IDS in Vercel, comma separated. */
export function adminIds(): string[] {
  return (process.env.TELEGRAM_ADMIN_IDS ?? '').split(',').map((id) => id.trim()).filter((id) => /^\d{1,20}$/.test(id));
}

const isAdmin = (telegramId: string) => adminIds().includes(telegramId);

interface AdminStats {
  students: number;
  newToday: number;
  newWeek: number;
  connected: number;
  wordOn: number;
  /** Daily practice answers in the last 7 days, and how many were right. */
  practiceWeek: number;
  practiceRightWeek: number;
  linksWaiting: number;
  checksToday: number;
  failedToday: number;
  checksWeek: number;
  checksAll: number;
  /** The site's numbers; null when a count could not be read. */
  accounts: number | null;
  accountsToday: number | null;
  reportsToday: number | null;
  reviewsWaiting: number | null;
}

/**
 * The numbers /admin shows. Counts are Firestore count queries: one read per
 * thousand documents counted, so a look costs a few dozen reads at most.
 */
async function adminStats(now = new Date()): Promise<AdminStats> {
  const store = db();
  const count = async (q: Query) => (await q.count().get()).data().count;
  const orNull = (p: Promise<number>) => p.catch((e) => { console.error('bot: an admin count failed:', e); return null; });
  const dayStart = tashkentDayStart(now);
  const weekStart = dayStart - 6 * DAY_MS;
  const since = Timestamp.fromMillis(dayStart);
  const bots = store.collection(BOT_USERS);
  const days = Array.from({ length: 7 }, (_, i) => tashkentDay(new Date(now.getTime() - i * DAY_MS)));
  const statsDocs = await Promise.all([...days, 'all'].map((id) => store.collection(BOT_STATS).doc(id).get()));
  const stat = (i: number, field: string) => Number(statsDocs[i].data()?.[field] ?? 0);

  const [students, newToday, newWeek, connected, wordOn, linksWaiting, accounts, accountsToday, reportsToday, reviewsWaiting] = await Promise.all([
    count(bots),
    count(bots.where('createdAt', '>=', dayStart)),
    count(bots.where('createdAt', '>=', weekStart)),
    count(bots.where('uid', '>', '')),
    count(bots.where('wordHour', '>=', 0)),
    count(store.collection(BOT_LINKS)),
    orNull(count(store.collection('users'))),
    orNull(count(store.collection('users').where('createdAt', '>=', since))),
    orNull(count(store.collection('feedback_reports').where('createdAt', '>=', since))),
    orNull(count(store.collection('humanReviews').where('status', '==', 'pending'))),
  ]);
  return {
    students, newToday, newWeek, connected, wordOn, linksWaiting,
    checksToday: stat(0, 'checks'),
    failedToday: stat(0, 'failed'),
    checksWeek: days.reduce((sum, _, i) => sum + stat(i, 'checks'), 0),
    practiceWeek: days.reduce((sum, _, i) => sum + stat(i, 'practice'), 0),
    practiceRightWeek: days.reduce((sum, _, i) => sum + stat(i, 'practiceRight'), 0),
    checksAll: stat(days.length, 'checks'),
    accounts, accountsToday, reportsToday, reviewsWaiting,
  };
}

async function adminPanel(user: BotUser): Promise<void> {
  const n = await adminStats();
  const orQ = (v: number | null) => (v === null ? '?' : num(v));
  await send(
    user.chatId,
    `🛠 <b>Admin</b> (${tashkentTime(Date.now())})\n\n` +
      '<b>Bot</b>\n' +
      `Students: <b>${num(n.students)}</b> (+${num(n.newToday)} today, +${num(n.newWeek)} in 7 days)\n` +
      `Connected to the site: ${num(n.connected)}\n` +
      `Essays checked: <b>${num(n.checksToday)}</b> today, ${num(n.checksWeek)} in 7 days, ${num(n.checksAll)} in all\n` +
      `Failed checks today: ${num(n.failedToday)}\n` +
      `AI cost of checks: about ${num(n.checksToday * CHECK_COST_SOM)} so'm today, ${num(n.checksWeek * CHECK_COST_SOM)} so'm in 7 days\n` +
      `Daily practice on: ${num(n.wordOn)}\n` +
      `Practice answers: ${num(n.practiceWeek)} in 7 days${n.practiceWeek ? ` (${Math.round((n.practiceRightWeek / n.practiceWeek) * 100)}% right)` : ''}\n` +
      `Unopened links: ${num(n.linksWaiting)}\n` +
      `Essay checks: <b>${(await checksOpen()) ? 'on' : '⏸ paused'}</b>\n\n` +
      '<b>Site</b>\n' +
      `Accounts: <b>${orQ(n.accounts)}</b> (+${orQ(n.accountsToday)} today)\n` +
      `Reports today: ${orQ(n.reportsToday)}\n` +
      `Human checks waiting: <b>${orQ(n.reviewsWaiting)}</b>`,
    [[{ text: '🔄 Refresh', data: 'admin' }, { text: '🌐 Site admin', url: `${SITE}/admin` }]],
  );
}

// ── Connecting the bot to Telegram ───────────────────────────────────────────

/** Telegram does not follow redirects, so this is the address the site answers on directly. */
const WEBHOOK_URL = `${SITE}/api/telegram`;

const COMMANDS = [
  { command: 'check', description: 'Check a Task 2 essay' },
  { command: 'account', description: 'Your free checks and site account' },
  { command: 'invite', description: 'Get free checks for inviting friends' },
  { command: 'practice', description: 'Your 30-second daily practice' },
  { command: 'tips', description: 'A tip for a higher writing band' },
  { command: 'help', description: 'How the bot works' },
  { command: 'cancel', description: 'Stop the current check' },
  { command: 'contact', description: 'Write to the WriteReady team' },
];
/** The button left of the message box: opens the Mini App (src/pages/TelegramAppPage.tsx) instead of the command list. */
const MINI_APP_URL = `${SITE}/app`;
const MENU_BUTTON = { type: 'web_app', text: 'Open WriteReady', web_app: { url: MINI_APP_URL } };

/** Shown in the menu of the admins' own chats only. */
const ADMIN_COMMAND = { command: 'admin', description: 'Numbers for the bot and the site' };

const SHORT_DESCRIPTION = 'Your IELTS Writing coach: essay band in about 20 seconds, daily practice and tips.';
const DESCRIPTION =
  'Your IELTS Writing coach in Telegram.\n\n' +
  '✍️ Send a Task 2 essay: your estimated band and a band for each criterion in about 20 seconds.\n' +
  '🎯 30-second daily practice: words, linkers, paraphrases, common errors and Task 1.\n' +
  '💡 Tips for a higher writing band.\n\n' +
  '1 free check every 2 weeks (every week with a WriteReady account), more for inviting friends. Full reports on writeready.uz.';

type Command = { command: string; description: string };
const sameCommands = (a: Command[], b: Command[]) =>
  JSON.stringify(a.map((c) => [c.command, c.description])) === JSON.stringify(b.map((c) => [c.command, c.description]));
const adminScope = (id: string) => ({ type: 'chat', chat_id: Number(id) });

/** The command menus (everyone's, and each admin's with /admin) and the bot's descriptions, as Telegram shows them. */
async function setBotProfile(): Promise<void> {
  await tg('setMyCommands', { commands: COMMANDS });
  await tg('setChatMenuButton', { menu_button: MENU_BUTTON });
  for (const id of adminIds()) {
    // Fails for an admin who has not started the bot yet; the command works anyway.
    await tg('setMyCommands', { commands: [...COMMANDS, ADMIN_COMMAND], scope: adminScope(id) })
      .catch((e) => console.error(`telegram: could not set the admin menu for ${id}:`, e));
  }
  await tg('setMyShortDescription', { short_description: SHORT_DESCRIPTION });
  await tg('setMyDescription', { description: DESCRIPTION });
}

/**
 * Telegram keeps the command menu and the descriptions itself, so a deploy
 * that changes them does not reach it on its own. The hourly job
 * (api/_lib/routes/botDaily.ts) runs this: whatever Telegram has that differs
 * from the code is set again, so a change shows up within the hour. When
 * nothing changed it only reads. True when it set something.
 */
export async function syncBotProfile(): Promise<boolean> {
  const [commands, short, long] = await Promise.all([
    tg<Command[]>('getMyCommands', {}),
    tg<{ short_description?: string }>('getMyShortDescription', {}),
    tg<{ description?: string }>('getMyDescription', {}),
  ]);
  let changed = false;
  const menu = await tg<{ type?: string; text?: string; web_app?: { url?: string } }>('getChatMenuButton', {}).catch(() => null);
  const menuSet = menu?.type === 'web_app' && menu.text === MENU_BUTTON.text && menu.web_app?.url === MENU_BUTTON.web_app.url;
  if (!menuSet || !sameCommands(commands ?? [], COMMANDS) || short?.short_description !== SHORT_DESCRIPTION || long?.description !== DESCRIPTION) {
    await setBotProfile();
    return true;
  }
  // An admin added in Vercel since: their menu, with /admin. An admin who has
  // not started the bot cannot have one yet, and is tried again next hour.
  const adminCommands = [...COMMANDS, ADMIN_COMMAND];
  for (const id of adminIds()) {
    const theirs = await tg<Command[]>('getMyCommands', { scope: adminScope(id) }).catch(() => null);
    if (theirs && !sameCommands(theirs, adminCommands)) {
      const set = await tg('setMyCommands', { commands: adminCommands, scope: adminScope(id) }).then(() => true, () => false);
      if (set) changed = true;
    }
  }
  return changed;
}

/**
 * Points Telegram at the webhook, with its secret, and sets the command menu.
 * Run with a GET to the webhook address that carries the CRON_SECRET
 * (api/_lib/routes/telegram.ts), so the token never has to leave Vercel. It can
 * only ever set these same values, and only the owner of the secret may ask.
 * When the address is already set it only reports; ?force=1 sets everything
 * again, so the secret always matches the token this server holds (after the
 * token changes, for one).
 */
export async function ensureWebhook(token: string, { force = false } = {}): Promise<{
  changed: boolean; pending: number; lastError: string | null;
}> {
  type Info = { url?: string; pending_update_count?: number; last_error_message?: string };
  let info = await tg<Info>('getWebhookInfo', {});
  const changed = force || info.url !== WEBHOOK_URL;
  if (changed) {
    await tg('setWebhook', {
      url: WEBHOOK_URL,
      secret_token: webhookSecret(token),
      allowed_updates: ['message', 'callback_query'],
    });
    await setBotProfile();
    info = await tg<Info>('getWebhookInfo', {});
  }
  return { changed, pending: info.pending_update_count ?? 0, lastError: info.last_error_message ?? null };
}

// ── Daily practice ───────────────────────────────────────────────────────────

async function practiceSettings(user: BotUser): Promise<void> {
  const hours: Button[] = WORD_HOURS.map((h) => ({
    text: `${user.wordHour === h ? '✅ ' : ''}${String(h).padStart(2, '0')}:00`,
    data: `hour:${h}`,
  }));
  const rows: Button[][] = [];
  for (let i = 0; i < hours.length; i += 4) rows.push(hours.slice(i, i + 4));
  if (typeof user.wordHour === 'number') rows.push([{ text: 'Turn off', data: 'hour:off' }]);
  await send(
    user.chatId,
    '📚 <b>Daily practice</b>\n' +
      'One IELTS Writing question a day. It takes 30 seconds: tap A, B or C.\n\n' +
      '<b>Your week</b>\n' +
      '<b>Mon</b>  📚 A new word\n' +
      '<b>Tue</b>  🔍 Find the mistake\n' +
      '<b>Wed</b>  🔁 Paraphrase\n' +
      '<b>Thu</b>  🔗 Linking words\n' +
      '<b>Fri</b>  📊 Task 1 language\n' +
      '<b>Sat</b>  🔄 Your mistakes again\n' +
      '<b>Sun</b>  🗓 Your score for the week\n\n' +
      'Questions you get wrong come back later, so you remember them.\n\n' +
      (typeof user.wordHour === 'number'
        ? `⏰ Now: every day at <b>${String(user.wordHour).padStart(2, '0')}:00</b>. Pick another hour or turn it off:`
        : '⏰ Pick the hour you want it (Tashkent time):'),
    rows,
  );
}

async function setPracticeHour(user: BotUser, value: string): Promise<void> {
  if (value === 'off') {
    await userRef(user.telegramId).set({ wordHour: null }, { merge: true });
    return send(user.chatId, 'Daily practice turned off. Turn it back on any time with /practice.');
  }
  const hour = Number(value);
  if (!WORD_HOURS.includes(hour)) return;
  await userRef(user.telegramId).set({ wordHour: hour }, { merge: true });
  const at = String(hour).padStart(2, '0');
  await send(user.chatId, `✅ Done. Your daily practice arrives every day between ${at}:00 and ${at}:59. Here is today's:`);
  await sendPractice(user, tashkentDay());
}

/** Where the student is in each list. Students from before the daily practice carry on from their place in the word list. */
const practiceIndexOf = (user: BotUser): PracticeIndex => ({ word: user.wordIndex ?? 0, ...(user.practiceIndex ?? {}) });

/** Sends one question with its A / B / C buttons, under `intro` when given. */
async function sendQuestion(user: BotUser, id: string, intro?: string | null): Promise<void> {
  const q = renderQuestion(id, user.telegramId);
  if (!q) return;
  await send(user.chatId, intro ? `${intro}\n\n${q.text}` : q.text, [q.buttons]);
}

/**
 * The student's target band and exam date: from the site account once
 * connected (set on /welcome), else from the bot record (set in the Mini App).
 */
export async function goalOf(user: BotUser): Promise<StudyGoal | undefined> {
  if (user.uid) {
    const snap = await db().collection('users').doc(user.uid).get().catch(() => null);
    const fromAccount = readGoal(snap?.data()?.goal);
    if (fromAccount) return fromAccount;
  }
  return readGoal(user.goal);
}

/**
 * Today's question for this student: the one already picked today (by the
 * daily message or the Mini App), else a new one, stored so both show the
 * same. A new question of today's kind; on Saturday and Sunday one to
 * review, or a new word for a student with nothing to review yet.
 */
export async function pickToday(user: BotUser, today: string): Promise<string> {
  if (user.todayQuestion?.day === today && questionById(user.todayQuestion.id)) return user.todayQuestion.id;
  const plan = planFor(today);
  let index = practiceIndexOf(user);
  let id = plan === 'review' || plan === 'summary' ? reviewQuestion(user.missed ?? [], index, today, [], user.telegramId) : null;
  if (!id) {
    const next = nextQuestion(plan === 'review' || plan === 'summary' ? 'word' : plan, index, user.telegramId);
    id = next.id;
    index = next.next;
  }
  const todayQuestion = { day: today, id, chosen: null };
  await userRef(user.telegramId).set({ practiceIndex: index, todayQuestion }, { merge: true });
  user.practiceIndex = index;
  user.todayQuestion = todayQuestion;
  return id;
}

/** Today's daily message: the question, after the week's score on Sunday. */
async function sendPractice(user: BotUser, today: string): Promise<void> {
  if (planFor(today) === 'summary') {
    const streak = liveStreak({ streak: user.streak ?? 0, lastAnswerDay: user.lastAnswerDay ?? null }, today);
    await send(user.chatId, summaryText(user.practiceWeek, streak, today));
  }
  // "⏳ 23 days to your exam" above the question, when the student gave a date.
  const countdown = countdownLine(await goalOf(user).catch(() => undefined), today);
  await sendQuestion(user, await pickToday(user, today), countdown);
  await userRef(user.telegramId).set({ lastWordDay: today }, { merge: true });
}

interface AnswerResult { id: string; chosen: number; right: boolean; counted: boolean }

/**
 * Keeps the score for one answer, from the bot or the Mini App: the streak,
 * the week, the days answered, the "got it wrong" list and /admin's count.
 * An answer to today's question that was already given is not counted again.
 */
export async function recordAnswer(user: BotUser, id: string, chosen: number, extra: Partial<BotUser> = {}): Promise<AnswerResult> {
  const today = tashkentDay();
  const right = chosen === 0;
  const isToday = user.todayQuestion?.day === today && user.todayQuestion.id === id;
  if (isToday && typeof user.todayQuestion?.chosen === 'number') return { id, chosen, right, counted: false };
  const streak = updateStreak({ streak: user.streak ?? 0, lastAnswerDay: user.lastAnswerDay ?? null }, today);
  const missed = updateMissed(user.missed ?? [], id, right);
  const update: Partial<BotUser> = {
    ...extra,
    lastAnswerId: id,
    missed,
    missedPicks: updatePicks(user.missedPicks ?? [], missed, id, chosen, right),
    streak: streak.streak,
    lastAnswerDay: streak.lastAnswerDay,
    practiceWeek: updateWeek(user.practiceWeek, today, right),
    answeredDays: updateAnsweredDays(user.answeredDays ?? [], today),
    ...(isToday ? { todayQuestion: { day: today, id, chosen } } : {}),
  };
  await userRef(user.telegramId).set(update, { merge: true });
  Object.assign(user, update);
  await countPractice(right);
  return { id, chosen, right, counted: true };
}

/**
 * "Try again" on the Mini App's My mistakes: a right answer takes the question
 * off the "got it wrong" list, a wrong one keeps it (at the end) with the new
 * pick. Only the list changes: a retry is not a day's answer, so the streak,
 * the week and /admin's count stay as they are.
 */
export async function retryMistake(user: BotUser, id: string, chosen: number): Promise<boolean> {
  const right = chosen === 0;
  const missed = updateMissed(user.missed ?? [], id, right);
  const missedPicks = updatePicks(user.missedPicks ?? [], missed, id, chosen, right);
  await userRef(user.telegramId).set({ missed, missedPicks }, { merge: true });
  Object.assign(user, { missed, missedPicks });
  return right;
}

/** A button under a daily question in the chat: marks the answer, explains it, and keeps the score. */
async function answerPractice(user: BotUser, data: string, messageId?: number): Promise<void> {
  const answer = parseAnswer(data);
  if (!answer || (messageId !== undefined && messageId === user.lastAnswerMessage)) return;
  const text = renderAnswer(answer.id, answer.chosen, user.telegramId);
  if (!text) return;
  const more = keyboard([[{ text: '➕ One more', data: 'px:more' }]]);
  const shown = messageId
    ? await tg('editMessageText', {
      chat_id: user.chatId, message_id: messageId, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: more,
    }).then(() => true, (e) => { console.error('bot: could not mark a practice answer:', e); return false; })
    : false;
  if (!shown) await tg('sendMessage', { chat_id: user.chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: more });
  await recordAnswer(user, answer.id, answer.chosen, { lastAnswerMessage: messageId ?? null });
}

/**
 * "One more". Monday to Friday it keeps to the day's kind (Tuesday gives
 * another "find the mistake"): first one of that kind the student got wrong,
 * else the next new one. Saturday and Sunday are review days, so it gives a
 * question to look at again, or the next new word for a student with nothing
 * to review.
 */
export async function nextExtra(user: BotUser): Promise<string> {
  let index = practiceIndexOf(user);
  const skip = [user.lastAnswerId, user.todayQuestion?.id].filter((x): x is string => !!x);
  const plan = planFor(tashkentDay());
  const kind = plan === 'review' || plan === 'summary' ? null : plan;
  let id = kind
    ? (user.missed ?? []).find((m) => m.startsWith(`${kind}-`) && !skip.includes(m) && questionById(m)) ?? null
    : reviewQuestion(user.missed ?? [], index, `${tashkentDay()}-${Date.now()}`, skip, user.telegramId);
  if (!id) {
    let next = nextQuestion(kind ?? 'word', index, user.telegramId);
    // Only after a whole list wraps round can the next one be the question just answered.
    if (skip.includes(next.id)) next = nextQuestion(kind ?? 'word', next.next, user.telegramId);
    id = next.id;
    index = next.next;
    await userRef(user.telegramId).set({ practiceIndex: index }, { merge: true });
    user.practiceIndex = index;
  }
  return id;
}

async function oneMore(user: BotUser): Promise<void> {
  await sendQuestion(user, await nextExtra(user));
}

/** Adds one to today's practice answers for /admin. Never stops an answer. */
async function countPractice(right: boolean): Promise<void> {
  const one = { practice: FieldValue.increment(1), ...(right ? { practiceRight: FieldValue.increment(1) } : {}) };
  await db().collection(BOT_STATS).doc(tashkentDay()).set(one, { merge: true })
    .catch((e) => console.error('bot: could not count a practice answer:', e));
}

// ── Writing tips ─────────────────────────────────────────────────────────────

/** Sends the student their next writing tip and moves them along the list. */
async function sendTip(user: BotUser): Promise<void> {
  const index = (user.tipIndex ?? 0) % WRITING_TIPS.length;
  await send(
    user.chatId,
    `💡 <b>Writing tip</b>\n\n${esc(WRITING_TIPS[index])}`,
    [[{ text: '➡️ Another tip', data: 'tips' }], [{ text: '⬅️ Menu', data: 'menu' }]],
  );
  await userRef(user.telegramId).set({ tipIndex: index + 1 }, { merge: true });
}

/**
 * Called by the hourly cron job (api/_lib/routes/botDaily.ts): the daily practice for everyone who
 * picked this hour and has not had today's. A student who blocked the bot is
 * switched off, so they are not tried again every day.
 */
export async function sendDailyPractice(hour: number, now = new Date()): Promise<{ sent: number; stopped: number }> {
  const today = tashkentDay(now);
  const snap = await db().collection(BOT_USERS).where('wordHour', '==', hour).get();
  let sent = 0;
  let stopped = 0;
  for (const doc of snap.docs) {
    const user = doc.data() as BotUser;
    // Sent already, or answered in the Mini App before the message went out.
    if (user.lastWordDay === today || (user.todayQuestion?.day === today && typeof user.todayQuestion.chosen === 'number')) continue;
    try {
      await sendPractice(user, today);
      sent++;
    } catch (e) {
      if (e instanceof TelegramError && e.unreachable) {
        await userRef(user.telegramId).set({ wordHour: null, blocked: true }, { merge: true });
        stopped++;
      } else {
        console.error('bot: daily practice failed for one student:', e);
      }
    }
    // Telegram allows about 30 messages a second; stay well under it.
    await new Promise((r) => setTimeout(r, 50));
  }
  return { sent, stopped };
}

// ── "Your free check is back" ────────────────────────────────────────────────

/**
 * Tells students whose free check came back since they spent it in the bot
 * (spendCheck sets remindAt). Run by the same hourly job as the daily practice,
 * so it only goes out between 06:00 and 23:59 Tashkent time.
 */
export async function sendReminders(now = Date.now()): Promise<{ sent: number; stopped: number }> {
  // Not while checks are paused: the reminders wait, and go out once they are back.
  if (!(await checksOpen(now))) return { sent: 0, stopped: 0 };
  const snap = await db().collection(BOT_USERS).where('remindAt', '<=', now).get();
  let sent = 0;
  let stopped = 0;
  for (const doc of snap.docs) {
    const user = doc.data() as BotUser;
    try {
      // Not if it was spent on the site in the meantime, or turned off.
      if (!user.remindersOff && (await allowance(user, now)).free > 0) {
        await send(
          user.chatId,
          '🎁 <b>Your free check is back.</b> Send me a Task 2 essay whenever you are ready.',
          [[{ text: '✍️ Check my essay', data: 'check' }], [{ text: '🔕 Stop these messages', data: 'remind:off' }]],
        );
        sent++;
      }
      await clearReminder(user.telegramId, user.remindAt ?? null);
    } catch (e) {
      if (e instanceof TelegramError && e.unreachable) {
        await userRef(user.telegramId).set({ remindAt: null, wordHour: null, blocked: true }, { merge: true });
        stopped++;
      } else {
        // remindAt stays, so the next hour tries again.
        console.error('bot: a reminder failed for one student:', e);
      }
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return { sent, stopped };
}

/** Clears a sent reminder, unless a check spent meanwhile has set the next one. */
async function clearReminder(telegramId: string, was: number | null): Promise<void> {
  const ref = userRef(telegramId);
  await db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as BotUser | undefined;
    if (current && (current.remindAt ?? null) === was) tx.set(ref, { remindAt: null }, { merge: true });
  });
}

// ── Housekeeping ─────────────────────────────────────────────────────────────

/**
 * Deletes links that expired without being opened. An opened link is deleted
 * straight away (openLink) and a new check replaces the previous one, so
 * these are the only links that would otherwise stay. Run by the hourly job;
 * at most `limit` a run, and the next hour takes the rest.
 */
export async function deleteExpiredLinks(now = Date.now(), limit = 200): Promise<number> {
  const snap = await db().collection(BOT_LINKS).where('expiresAt', '<', now).limit(limit).get();
  await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  return snap.docs.length;
}
