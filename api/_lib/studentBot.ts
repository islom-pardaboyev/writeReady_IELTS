import { randomBytes } from 'crypto';
import { FieldValue, Timestamp, type Query } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { db } from './db.js';
import { runPool } from './pool.js';
import { currentMonthKey, resolvePaidStatus } from './shared.js';
import { usedThisCycle } from './planCycle.js';
import { LIMITS, essayKeys, essaySignature, findSimilarReport, loadSavedReport, loadScoreLock, saveScoreLock, type ScoreLock, type TaskType } from './savedReports.js';
import { CreditError, consumeCredit, freeReportRoom, keepCharge, refundCredit, type Credit } from './credits.js';
import type { CreditSource } from './charges.js';
import { FREE_EVERY_DAYS, FREE_EVERY_MS, lastFreeAt, nextFreeReportAt } from './freeReport.js';
import { MAX_SENTENCES, countSentences } from './essayGuard.js';
import { extractJson, type BandScores } from './bandScore.js';
import { tg, tgUpload, esc, botUsername, webhookSecret, TelegramError } from './telegramApi.js';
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
 * A student picks Task 1 or Task 2, sends it (for Task 1 the chart as a
 * photo first) and gets back the same full report the site writes, as a PDF
 * with the bands under it. Same model, same prompt, same PDF design.
 *
 * What a check costs: a student who connected their site account (/account,
 * or the button under a report) spends exactly what the site would
 * (./credits.ts): plan reports, then bonus reports, or the free report every
 * 30 days. A Telegram account on its own gets one free report every 30 days.
 * Invites add at most one extra a month.
 */

export const BOT_USERS = 'bot_users';
const BOT_LINKS = 'bot_links';
/** Checks per Tashkent day (yyyy-mm-dd), and in 'all', for /admin. */
const BOT_STATS = 'bot_stats';
/** Bot reports that are in no site history, so /admin can still list and count them. */
const BOT_REPORTS = 'bot_reports';

/** The most extra checks one student can earn from invites in a month. */
const MAX_INVITE_REWARDS_PER_MONTH = 1;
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
/** Roughly what one bot check costs in AI (a full report), for /admin. */
const CHECK_COST_SOM = 1200;
/** A check that has shown no result for this long crashed; let the student try again. */
const STUCK_CHECK_MS = 6 * 60 * 1000;
/** How many of a student's update ids are remembered against a second delivery. */
const RECENT_UPDATES = 30;

type Step = 'idle' | 'chart' | 'question' | 'essay' | 'checking';

export interface BotUser {
  telegramId: string;
  chatId: number;
  firstName?: string;
  /** Their Telegram @username, if they have one. */
  username?: string;
  /** When they last wrote to the bot or pressed a button. */
  lastSeenAt?: number;
  createdAt: number;
  /** The update handled last, and the last few, so one Telegram delivers twice is handled once. */
  lastUpdateId: number;
  recentUpdates?: number[];
  step: Step;
  checkingAt?: number;
  /** The task being sent. Missing on a check started before Task 1 was offered, which was Task 2. */
  taskType?: TaskType;
  /** The Task 1 chart the student sent, as a small WebP data URL (./botChart.ts). */
  chart?: string;
  question?: string;
  essay?: string;
  /** The site account, once the student has connected it. */
  uid?: string;
  /** When this Telegram account last spent its own free report (while not connected). */
  freeReportAt?: number;
  /** When to tell the student their free report is back; null once told. */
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
  taskType?: TaskType;
  /** The Task 1 chart, as a data URL. */
  chart?: string;
  question?: string;
  essay?: string;
  /** The check the student was shown, which the site shows when the link opens instead of marking again. */
  result?: Marked;
  createdAt: number;
  expiresAt: number;
}

export interface MarkInput {
  taskType: TaskType;
  question: string;
  essay: string;
  wordCount: number;
  /** The Task 1 chart, as a data URL. */
  chart?: string;
  /** Bands already fixed for this exact text: the report must show them. */
  lock: ScoreLock | null;
  /** The bands of a nearly identical earlier version, which hold unless the changes earn a move. */
  anchor: BandScores | null;
}

export interface Marked {
  scores: BandScores;
  topic: string;
  /** The model's JSON, as the site stores a report. */
  raw: string;
  /** The weak points the report names, for the student's history. */
  issues?: string[];
}

/** A finished report with what it was written about. */
export interface BotReport extends Marked {
  taskType: TaskType;
  question: string;
  essay: string;
  chart?: string;
}

/** What the webhook plugs in: the AI marking, the PDF, reading photos, and saving to a connected student's history. */
export interface BotDeps {
  mark(input: MarkInput): Promise<Marked>;
  pdf(report: BotReport, reportUrl: string): Promise<Buffer>;
  /** A photo the student sent, as the chart the report is written from. */
  chart(fileId: string): Promise<string>;
  /** Returns the id of the history entry. */
  saveToAccount(uid: string, report: BotReport, source: Credit['source']): Promise<string>;
  /** Runs a long job after Telegram has been answered. Without it the job is simply waited for. */
  background?(work: () => Promise<unknown>): void;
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
interface TgFile { file_id: string; file_size?: number; mime_type?: string }
interface TgMessage { chat: { id: number; type: string }; from?: TgUser; text?: string; caption?: string; photo?: TgFile[]; document?: TgFile }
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
      const user: BotUser = { telegramId: String(from.id), createdAt: Date.now(), step: 'idle', ...base, recentUpdates: [updateId] };
      tx.set(ref, user);
      return { user, isNew: true };
    }
    const existing = snap.data() as BotUser;
    const recent = existing.recentUpdates ?? [];
    // Not "older than the last one": two messages sent together can arrive the
    // other way round, and the earlier one still has to be handled.
    if (existing.lastUpdateId === updateId || recent.includes(updateId)) return null;
    const fields = { ...base, recentUpdates: [...recent, updateId].slice(-RECENT_UPDATES) };
    // Writing to the bot again means they unblocked it.
    tx.set(ref, existing.blocked ? { ...fields, blocked: false } : fields, { merge: true });
    return { user: { ...existing, ...fields }, isNew: false };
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
  // Opting out of messages must always work, even for someone who left the
  // channel or never joined: nobody should be unable to make the bot stop.
  const isOptOut = !!callback && ['news:off', 'remind:off'].includes(callback.data ?? '');
  if (!isStart && !isOptOut) {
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
    await onFile(user, message!, deps);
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

  const step = user.step === 'checking' && !stillChecking(user) ? 'essay' : user.step;
  if (step === 'chart') return send(user.chatId, 'First send the <b>chart</b> as a photo. You can put the question in its caption.', CANCEL);
  if (step === 'question') return takeQuestion(user, text);
  if (step === 'essay') return takeEssay(user, text);
  if (step === 'checking') return send(user.chatId, STILL_CHECKING);
  return send(user.chatId, 'To check an essay, tap the button below.', MENU);
}

const STILL_CHECKING = 'Still writing your report. It arrives here in a few minutes.';
const stillChecking = (user: BotUser, now = Date.now()) => user.step === 'checking' && now - (user.checkingAt ?? 0) <= STUCK_CHECK_MS;

async function onButton(user: BotUser, data: string, deps: BotDeps, messageId?: number): Promise<void> {
  if (data === 'px:more') return oneMore(user);
  if (data.startsWith('px:')) return answerPractice(user, data, messageId);
  if (data === 'check') return startCheck(user);
  if (data === 'task:1' || data === 'task:2') return pickTask(user, data === 'task:1' ? 'Task 1' : 'Task 2');
  if (data === 'go') {
    // Marking takes minutes; Telegram is answered first, so it never waits on it.
    if (deps.background) return deps.background(() => runCheck(user, deps));
    return runCheck(user, deps);
  }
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
    `Hi${name}! 👋\n\nSend me an IELTS Writing Task 1 or Task 2 answer and I'll send back a full feedback report as a PDF.\n\n` +
      `You get <b>1 free report every ${FREE_EVERY_DAYS} days</b>. Invite friends to get more.` +
      (invited ? '\n\n🎁 A friend invited you. After your first check, you both get 1 extra free report.' : ''),
    MENU,
  );
}

async function help(user: BotUser): Promise<void> {
  await send(
    user.chatId,
    '<b>How it works</b>\n\n' +
      '1. Tap <i>Check my essay</i> or send /check.\n' +
      '2. Pick Task 1 or Task 2. Task 1: send the chart as a photo, the question, then your answer. Task 2: send the question, then your essay.\n' +
      '3. In a few minutes you get a PDF report with your bands, every sentence reviewed, vocabulary, grammar and a model answer.\n\n' +
      `<b>Free reports</b>: 1 every ${FREE_EVERY_DAYS} days. If you connect your WriteReady account (/account), it is shared with the site.\n\n` +
      '/check: check an essay\n/account: your free reports and site account\n/invite: get free reports for inviting friends\n/practice: your 30-second daily practice\n/tips: a tip for a higher writing band\n/cancel: stop the current check\n/contact: write to the WriteReady team\n\n' +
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
  await userRef(user.telegramId).set({ ...CLEARED }, { merge: true });
  await send(user.chatId, 'Cancelled.', MENU);
}

async function invite(user: BotUser): Promise<void> {
  const link = `https://t.me/${await botUsername()}?start=ref_${user.telegramId}`;
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Check your IELTS essay for free with WriteReady:')}`;
  await send(
    user.chatId,
    '🎁 <b>Invite friends, get free reports</b>\n\n' +
      `Send your link to friends. When a friend checks their first essay here, you both get 1 extra free report (at most ${MAX_INVITE_REWARDS_PER_MONTH} a month).\n\n` +
      `Your link:\n${esc(link)}\n\nExtra checks you have: <b>${user.bonusChecks ?? 0}</b>`,
    [[{ text: '📤 Share my link', url: share }], [{ text: '⬅️ Menu', data: 'menu' }]],
  );
}

// ── Free checks ──────────────────────────────────────────────────────────────

const PLAN_NAMES: Record<string, string> = { free: 'Free', basic: 'Basic', standard: 'Standard', premium: 'Premium', custom: 'Customizable', forever: 'Lifetime' };

/** A paid plan on the connected account: a check in the bot spends one of its reports. */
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
  /** 1 when the free report is ready, else 0. Always 0 on a paid plan. */
  free: number;
  /** When the next free report is ready, while none is. */
  nextFreeAt: number | null;
  /** Counted on the connected site account, so shared with the site. */
  shared: boolean;
  /** Extra reports from invites. */
  bonus: number;
  /** Bonus reports on the connected site account. */
  siteBonus: number;
  /** The connected account's paid plan, whose reports the bot spends too. */
  plan: PaidPlan | null;
}

const canCheck = (a: Allowance) =>
  a.free + a.bonus + a.siteBonus > 0 || (a.plan !== null && (a.plan.left === null || a.plan.left > 0));

/** The connected site account's profile, or null (not connected, or not created yet). */
async function loadAccount(user: BotUser): Promise<Record<string, unknown> | null> {
  if (!user.uid) return null;
  const snap = await db().collection('users').doc(user.uid).get();
  return snap.exists ? (snap.data() ?? {}) : null;
}

/** When this Telegram account's own free report is ready (0: now). */
const nextBotFree = (user: BotUser, now: number) => nextFreeReportAt({ at: user.freeReportAt }, now);

function allowanceOf(user: BotUser, account: Record<string, unknown> | null, now = Date.now()): Allowance {
  const bonus = user.bonusChecks ?? 0;
  if (account) {
    const plan = paidPlanOf(account);
    const next = plan ? 0 : nextFreeReportAt(account.freeUsage, now);
    const siteBonus = typeof account.bonusAnalyses === 'number' ? account.bonusAnalyses : 0;
    return { free: plan || next ? 0 : 1, nextFreeAt: next || null, shared: true, bonus, siteBonus, plan };
  }
  const next = nextBotFree(user, now);
  return { free: next ? 0 : 1, nextFreeAt: next || null, shared: false, bonus, siteBonus: 0, plan: null };
}

/** What the student can still spend, without spending it. */
async function allowance(user: BotUser, now = Date.now()): Promise<Allowance> {
  return allowanceOf(user, await loadAccount(user), now);
}

/** How many site accounts one request reads for a send loop (see accountBatches). */
const ACCOUNT_BATCH = 50;

/**
 * The site accounts of the students a send loop (the daily practice, the
 * reminders) is about to reach, for `loadAccount`'s answer without one read
 * per student. The accounts are read ACCOUNT_BATCH at a time with a single
 * getAll, and a batch is read only when the loop gets to its first student:
 * a student far down the list is read minutes later than one at the top, as
 * they were with a read each, so something the loop decides on (a free report
 * spent on the site in the meantime) is as fresh as before, and students the
 * loop never reaches before its deadline cost no read at all. A batch that
 * cannot be read falls back to the one-student read, so a failure never stops
 * a send. Nothing is kept after the loop: this is not a cache.
 */
function accountBatches(users: readonly BotUser[]): (user: BotUser) => Promise<Record<string, unknown> | null> {
  const place = new Map(users.map((u, i) => [u.telegramId, i]));
  const batches = new Map<number, Promise<Map<string, Record<string, unknown> | null> | null>>();
  const batchOf = (n: number) => {
    let batch = batches.get(n);
    if (!batch) {
      const uids = [...new Set(users.slice(n * ACCOUNT_BATCH, (n + 1) * ACCOUNT_BATCH).map((u) => u.uid).filter((uid): uid is string => Boolean(uid)))];
      batch = uids.length
        ? db().getAll(...uids.map((uid) => db().collection('users').doc(uid)))
            .then((snaps) => new Map(snaps.map((s): [string, Record<string, unknown> | null] => [s.id, s.exists ? (s.data() ?? {}) : null])))
            .catch((e) => {
              console.error('bot: could not read a batch of accounts, reading them one at a time:', e);
              return null;
            })
        : Promise.resolve(new Map());
      batches.set(n, batch);
    }
    return batch;
  };
  return async (user) => {
    if (!user.uid) return null;
    const at = place.get(user.telegramId);
    const found = at === undefined ? null : await batchOf(Math.floor(at / ACCOUNT_BATCH));
    return found ? found.get(user.uid) ?? null : loadAccount(user);
  };
}

/** What a report was paid with, and what to put back if it fails. */
type Spent =
  | { from: 'account'; credit: Credit; remindAt: number | null }
  | { from: 'bot'; freeReportAt: number; remindAt: number | null }
  | { from: 'bonus' };

/** Why there was nothing to spend. */
type Refused = 'none' | 'busy' | 'paused';

/** Takes one extra report earned from invites. */
async function spendInvite(telegramId: string): Promise<Spent | null> {
  const botRef = userRef(telegramId);
  return db().runTransaction(async (tx): Promise<Spent | null> => {
    const bonus = ((await tx.get(botRef)).data() as BotUser).bonusChecks ?? 0;
    if (bonus <= 0) return null;
    tx.set(botRef, { bonusChecks: bonus - 1 }, { merge: true });
    return { from: 'bonus' };
  });
}

/**
 * Takes one report. A connected account spends what the site would
 * (./credits.ts), then an invite's extra; a Telegram account on its own
 * spends its free report, then an extra. Spending a free report also sets
 * when to say it is back (sendReminders).
 */
async function spendReport(user: BotUser, now = Date.now()): Promise<{ spent: Spent | null; refused: Refused }> {
  const ok = (spent: Spent) => ({ spent, refused: 'none' as Refused });
  const no = (refused: Refused) => ({ spent: null, refused });
  const botRef = userRef(user.telegramId);
  const remind = (at: number) => (user.remindersOff ? {} : { remindAt: at });
  const remindAt = user.remindAt ?? null;

  if (user.uid && (await loadAccount(user))) {
    try {
      const credit = await consumeCredit(user.uid);
      if (credit.source === 'free') await botRef.set(remind(now + FREE_EVERY_MS), { merge: true });
      return ok({ from: 'account', credit, remindAt });
    } catch (e) {
      if (!(e instanceof CreditError)) throw e;
      if (e.code === 'PAUSED') return no('paused');
      const extra = await spendInvite(user.telegramId);
      if (extra) return ok(extra);
      return no(e.code === 'FREE_BUSY' ? 'busy' : 'none');
    }
  }

  const free = await db().runTransaction(async (tx): Promise<Spent | null> => {
    const bot = (await tx.get(botRef)).data() as BotUser;
    if (nextBotFree(bot, now)) return null;
    tx.set(botRef, { freeReportAt: now, ...remind(now + FREE_EVERY_MS) }, { merge: true });
    return { from: 'bot', freeReportAt: bot.freeReportAt ?? 0, remindAt: bot.remindAt ?? null };
  });
  // The whole site gives a limited number of free reports a day.
  if (free && (await freeReportRoom())) return ok(free);
  if (free) await refundReport(user, free);
  const extra = await spendInvite(user.telegramId);
  if (extra) return ok(extra);
  return no(free ? 'busy' : 'none');
}

/** Gives back what a report was charged when it could not be delivered. */
async function refundReport(user: BotUser, spent: Spent): Promise<void> {
  const botRef = userRef(user.telegramId);
  if (spent.from === 'account') {
    await refundCredit(user.uid!, spent.credit.source, spent.credit.chargeId);
    await botRef.set({ remindAt: spent.remindAt }, { merge: true });
  } else if (spent.from === 'bot') {
    await botRef.set({ freeReportAt: spent.freeReportAt, remindAt: spent.remindAt }, { merge: true });
  } else {
    await botRef.set({ bonusChecks: FieldValue.increment(1) }, { merge: true });
  }
}

function allowanceLine(a: Allowance): string {
  const extras = a.bonus + a.siteBonus;
  const main = a.plan
    ? `${planLeft(a.plan)}.`
    : a.free ? 'Free report: <b>ready</b>.' : `Next free report: <b>${tashkentTime(a.nextFreeAt ?? 0)}</b>.`;
  return extras ? `${main} Extra reports: <b>${extras}</b>.` : main;
}

async function noChecksLeft(user: BotUser, a: Allowance): Promise<void> {
  const invite = '🎁 Invite a friend: when they check their first essay, you both get 1 extra report.';
  if (a.plan) {
    return send(
      user.chatId,
      `📖 ${planLeft(a.plan)}.\n\n${invite}`,
      [[{ text: '💳 See plans', url: `${SITE}/pricing` }], [{ text: '🎁 Invite friends', data: 'invite' }]],
    );
  }
  const rows: Button[][] = [[{ text: '🎁 Invite friends', data: 'invite' }], [{ text: '💳 See plans', url: `${SITE}/pricing` }]];
  if (!a.shared) rows.unshift([{ text: '🔗 Connect my account', data: 'connect' }]);
  await send(
    user.chatId,
    `You've used your free report${a.shared ? ' (it is shared with the site)' : ''}. The next one is ready on <b>${tashkentTime(a.nextFreeAt ?? 0)}</b>.\n\n` +
      `${invite}\n📖 A paid plan gives you more reports every month.`,
    rows,
  );
}

// ── Account ──────────────────────────────────────────────────────────────────

/** /account: the student's free reports, their site account and their settings. */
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
    const siteBonus = a.siteBonus;
    if (siteBonus > 0) lines.push(`Bonus reports on the site: <b>${siteBonus}</b>`);
  } else if (user.uid) {
    lines.push('WriteReady account: connected, still being set up on the site');
  } else {
    lines.push('WriteReady account: ❌ not connected');
  }

  lines.push('');
  const freeNow = `<b>${a.free ? 'ready' : `next on ${tashkentTime(a.nextFreeAt ?? 0)}`}</b>`;
  if (!a.plan) lines.push(`Free report: ${freeNow} (1 every ${FREE_EVERY_DAYS} days${a.shared ? ', shared with the site' : ''})`);
  lines.push(`Extra reports from invites: <b>${a.bonus}</b>`);
  lines.push(`Essays checked here: <b>${user.checks ?? 0}</b>`);
  lines.push(`Daily practice: <b>${typeof user.wordHour === 'number' ? `${pad(user.wordHour)}:00` : 'off'}</b>`);
  lines.push(`Message when a free report is back: <b>${user.remindersOff ? 'off' : 'on'}</b>`);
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
      'Connected, the bot and the site share your plan or free report, and the essays you check here are saved in your history on the site.',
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
    on ? "🔔 Done. I'll send a message when your free report is back." : '🔕 Done. No more messages when your free report is back. Turn them on again in /account.',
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
      'The WriteReady team has turned them off for a while. Nothing was taken from your free reports, and anything you already sent is kept.\n\n' +
      'Your daily practice, /account and invites work as usual.',
    [[{ text: '📚 Daily practice', data: 'word' }], [{ text: '💬 Contact us', url: CONTACT_URL }]],
  );
}

const CLEARED = { step: 'idle' as Step, question: '', essay: '', chart: '' };

export async function startCheck(user: BotUser): Promise<void> {
  if (!(await checksOpen())) return checksPaused(user);
  if (stillChecking(user)) return send(user.chatId, STILL_CHECKING);
  const left = await allowance(user);
  if (!canCheck(left)) return noChecksLeft(user, left);
  await userRef(user.telegramId).set({ ...CLEARED }, { merge: true });
  await send(user.chatId, 'Which task do you want checked?', [
    [{ text: '📊 Task 1', data: 'task:1' }, { text: '✍️ Task 2', data: 'task:2' }],
    [{ text: 'Cancel', data: 'cancel' }],
  ]);
}

async function pickTask(user: BotUser, taskType: TaskType): Promise<void> {
  if (!(await checksOpen())) return checksPaused(user);
  if (stillChecking(user)) return send(user.chatId, STILL_CHECKING);
  const task1 = taskType === 'Task 1';
  await userRef(user.telegramId).set({ ...CLEARED, taskType, step: task1 ? 'chart' : 'question' }, { merge: true });
  await send(
    user.chatId,
    task1
      ? 'Send the <b>chart</b> (graph, table, map or diagram) as a photo.\n\nYou can put the question in the photo\'s caption.'
      : 'Send the <b>Task 2 question</b>, the whole task as it appears in the exam.',
    CANCEL,
  );
}

/** A message with no text: the Task 1 chart when one is expected. */
async function onFile(user: BotUser, message: TgMessage, deps: BotDeps): Promise<void> {
  if (user.step !== 'chart') {
    // The rest of an album, or a photo where words are wanted.
    return send(user.chatId, user.step === 'question' || user.step === 'essay'
      ? 'Please send this part as a text message.'
      : 'To check an essay, tap the button below.', user.step === 'question' || user.step === 'essay' ? CANCEL : MENU);
  }
  // Telegram sends a photo in several sizes, smallest first. A picture sent
  // "as a file" arrives as a document.
  const picture = message.photo?.[message.photo.length - 1]
    ?? (message.document?.mime_type?.startsWith('image/') ? message.document : undefined);
  if (!picture) return send(user.chatId, 'Please send the chart as a <b>photo</b> (a screenshot is fine).', CANCEL);
  if ((picture.file_size ?? 0) > MAX_PHOTO_BYTES) return send(user.chatId, 'That picture is too large. Please send it as a photo, not as a file.', CANCEL);
  let chart: string;
  try {
    chart = await deps.chart(picture.file_id);
  } catch (e) {
    console.error('bot: could not read the chart photo:', e);
    return send(user.chatId, 'I could not read that picture. Please send it again.', CANCEL);
  }
  const caption = message.caption?.trim() ?? '';
  const hasQuestion = caption.length >= MIN_QUESTION_CHARS && caption.length <= LIMITS.questionChars;
  await userRef(user.telegramId).set({ chart, step: hasQuestion ? 'essay' : 'question', question: hasQuestion ? caption : '', essay: '' }, { merge: true });
  await send(
    user.chatId,
    hasQuestion
      ? `Got the chart and the question. Now send your <b>answer</b>.\n\n${SPLIT_NOTE}`
      : 'Got the chart. Now send the <b>Task 1 question</b> as text.',
    CANCEL,
  );
}

const MIN_QUESTION_CHARS = 20;
/** Telegram's own limit for a file a bot can download. */
const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const SPLIT_NOTE = 'If Telegram splits a long answer into parts, send them all, then tap <i>Check my essay</i>.';

async function takeQuestion(user: BotUser, text: string): Promise<void> {
  const task = user.taskType ?? 'Task 2';
  if (text.length < MIN_QUESTION_CHARS) {
    return send(user.chatId, `That looks too short for a ${task} question. Please send the whole question.`, CANCEL);
  }
  if (text.length > LIMITS.questionChars) {
    return send(user.chatId, `That question is too long. Please send just the ${task} question.`, CANCEL);
  }
  await userRef(user.telegramId).set({ step: 'essay', question: text, essay: '' }, { merge: true });
  await send(user.chatId, `Now send your <b>answer</b>.\n\n${SPLIT_NOTE}`, CANCEL);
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
    `Got it: <b>${words} words</b>. Send more if your answer continues, or tap the button to check it.`,
    [[{ text: '✅ Check my essay', data: 'go' }], [{ text: 'Cancel', data: 'cancel' }]],
  );
}

async function runCheck(user: BotUser, deps: BotDeps): Promise<void> {
  // Paused after the student started: the essay stays, for when checks are back.
  if (!(await checksOpen())) return checksPaused(user);
  const ref = userRef(user.telegramId);
  const checkingAt = Date.now();
  // Only one check at a time: a second tap on the button, or Telegram
  // delivering it twice, finds the check already running and stops here.
  const started = await db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as BotUser;
    const stuck = current.step === 'checking' && !stillChecking(current, checkingAt);
    if ((current.step !== 'essay' && !stuck) || !current.essay || !current.question) return null;
    tx.set(ref, { step: 'checking', checkingAt }, { merge: true });
    return current;
  });
  if (!started) {
    if (user.step === 'checking') return send(user.chatId, STILL_CHECKING);
    return send(user.chatId, 'To check an essay, tap the button below.', MENU);
  }

  const taskType = started.taskType ?? 'Task 2';
  const question = started.question!;
  const essay = started.essay!;
  const chart = taskType === 'Task 1' ? started.chart || undefined : undefined;
  const wordCount = countWords(essay);
  const backToEssay = () => ref.set({ step: 'essay' }, { merge: true });

  if (wordCount < MIN_WORDS) {
    await backToEssay();
    return send(user.chatId, `Your answer is ${wordCount} words. Send at least ${MIN_WORDS} words to get a report (the exam asks for ${taskType === 'Task 1' ? 150 : 250}).`);
  }
  const sentences = countSentences(essay);
  if (sentences > MAX_SENTENCES) {
    await backToEssay();
    return send(user.chatId, `Your answer has ${sentences} sentences. The checker accepts up to ${MAX_SENTENCES}. /cancel to start again.`);
  }

  const keys = essayKeys(taskType, question, essay);
  const optional = <T>(what: string, p: Promise<T>) => p.catch((e) => {
    console.error(`bot: could not ${what}:`, e);
    return null;
  });
  // A full report this student already has on this exact text is sent again
  // without charging, and without asking the AI for a second one.
  const saved = started.uid ? await optional('read saved reports', loadSavedReport(started.uid, keys.contentKey)) : null;
  const kept = saved?.tier === 'full' ? saved : null;

  let spent: Spent | null = null;
  if (!kept) {
    const taken = await spendReport(started).catch(async (e) => {
      await backToEssay();
      throw e;
    });
    spent = taken.spent;
    if (!spent) {
      await backToEssay();
      if (taken.refused === 'busy') return send(user.chatId, "Today's free reports are all taken. Yours is still yours: please tap <i>Check my essay</i> again tomorrow.", [[{ text: '✅ Check my essay', data: 'go' }]]);
      if (taken.refused === 'paused') return send(user.chatId, "Several of your reports didn't finish today, so new ones are paused until tomorrow. You weren't charged. Write to @writeready_admin if this keeps happening.");
      return noChecksLeft(started, await allowance(started));
    }
  }

  const code = randomBytes(9).toString('base64url');
  const url = `${SITE}/tg/${code}`;
  let report: BotReport;
  let fresh = false;
  try {
    await send(user.chatId, '⏳ Writing your full report. This takes a few minutes; the PDF will arrive here.');
    await tg('sendChatAction', { chat_id: user.chatId, action: 'upload_document' }).catch(() => {});
    if (kept) {
      report = { taskType, question, essay, chart, raw: kept.raw, scores: kept.scores, topic: kept.topic };
    } else {
      const lock = await optional('read the score lock', loadScoreLock(keys.contentKey));
      const similar = !lock && started.uid ? await optional('look for earlier versions', findSimilarReport(started.uid, keys, essaySignature(essay))) : null;
      const marked = await deps.mark({ taskType, question, essay, wordCount, chart, lock, anchor: similar?.scores ?? null });
      // A text marked before keeps its bands, here as on the site.
      report = { taskType, question, essay, chart, ...(lock ? withScores(marked, lock.scores) : marked) };
      fresh = !lock;
    }
    const pdf = await deps.pdf(report, url);
    // The button and the PDF open the essay on the site. The link is private
    // to this student and carries no essay text itself: the site fetches it
    // after sign-in, once (openLink). Saved before the PDF that points to it.
    await saveLink(started, code, report);
    await sendReport(started, report, pdf, url);
  } catch (e) {
    console.error('bot: the report failed:', e);
    if (spent) await refundReport(started, spent).catch((err) => console.error('bot: refund failed:', err));
    await countCheck('failed');
    await finish(user.telegramId, checkingAt, { step: 'essay' });
    return send(user.chatId, 'Sorry, the report failed and you were not charged. Tap the button to try again.', [
      [{ text: '🔁 Try again', data: 'go' }],
      [{ text: 'Cancel', data: 'cancel' }],
    ]);
  }

  // Delivered: from here nothing is given back, and nothing here may fail the check.
  await countCheck('checks');
  if (fresh) {
    await saveScoreLock(keys.contentKey, taskType, { scores: report.scores, topic: report.topic })
      .catch((e) => console.error('bot: could not save the score lock:', e));
  }
  if (!kept) {
    const source: CreditSource = spent?.from === 'account' ? spent.credit.source : spent?.from === 'bot' ? 'free' : 'bonus';
    const inHistory = started.uid
      ? await deps.saveToAccount(started.uid, report, source).then(() => true, (e) => {
        console.error('bot: could not save to the account:', e);
        return false;
      })
      : false;
    if (!inHistory) await logReport(code, started, report, source);
  }
  if (spent?.from === 'account') await keepCharge(started.uid!, spent.credit.chargeId);
  await finish(user.telegramId, checkingAt, { ...CLEARED, checks: (started.checks ?? 0) + 1 });
  await rewardInvite(user.telegramId).catch((e) => console.error('bot: invite reward failed:', e));
}

/** The report with its bands replaced, in the JSON too. */
function withScores(marked: Marked, scores: BandScores): Marked {
  return { ...marked, scores, raw: JSON.stringify({ ...(extractJson(marked.raw) as Record<string, unknown>), scores }) };
}

/** Ends this check's turn, unless the student has since cancelled or started another. */
async function finish(telegramId: string, checkingAt: number, fields: Record<string, unknown>): Promise<void> {
  const ref = userRef(telegramId);
  await db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as BotUser | undefined;
    const mine = current?.step === 'checking' && current.checkingAt === checkingAt;
    const { checks, ...rest } = fields;
    const update = { ...(mine ? rest : {}), ...(checks === undefined ? {} : { checks }) };
    if (Object.keys(update).length) tx.set(ref, update, { merge: true });
  });
}

/** A student has one report link at a time: the one from their previous check goes, so unused links never pile up. */
async function saveLink(user: BotUser, code: string, report: BotReport): Promise<void> {
  if (user.linkCode) {
    await db().collection(BOT_LINKS).doc(user.linkCode).delete()
      .catch((e) => console.error('bot: could not delete the previous link:', e));
  }
  const link: StoredLink = {
    telegramId: user.telegramId,
    taskType: report.taskType,
    ...(report.chart ? { chart: report.chart } : {}),
    question: report.question,
    essay: report.essay,
    result: { scores: report.scores, topic: report.topic, raw: report.raw, issues: report.issues ?? [] },
    createdAt: Date.now(),
    expiresAt: Date.now() + LINK_DAYS * DAY_MS,
  };
  await db().collection(BOT_LINKS).doc(code).set({ ...link });
  await userRef(user.telegramId).set({ linkCode: code }, { merge: true });
}

/** One message: the PDF, with the overall band and the four criterion bands under it. */
async function sendReport(user: BotUser, report: BotReport, pdf: Buffer, url: string): Promise<void> {
  const { scores, taskType } = report;
  const after = await allowance((await userRef(user.telegramId).get()).data() as BotUser);
  const caption =
    `📊 <b>${taskType} · Overall band ${scores.overall.toFixed(1)}</b>\n\n` +
    `${taskType === 'Task 1' ? 'Task Achievement' : 'Task Response'}: <b>${scores.taskAchievement.toFixed(1)}</b>\n` +
    `Coherence and Cohesion: <b>${scores.coherenceCohesion.toFixed(1)}</b>\n` +
    `Lexical Resource: <b>${scores.lexicalResource.toFixed(1)}</b>\n` +
    `Grammatical Range and Accuracy: <b>${scores.grammaticalRangeAccuracy.toFixed(1)}</b>\n\n` +
    '<i>An AI estimate. The PDF has your full feedback and a model answer.</i>\n\n' +
    allowanceLine(after);
  await tgUpload(
    'sendDocument',
    {
      chat_id: String(user.chatId),
      caption,
      parse_mode: 'HTML',
      reply_markup: keyboard([[{ text: '🌐 Open on writeready.uz', url }], [{ text: '✍️ Check another essay', data: 'check' }]]),
    },
    { field: 'document', name: `WriteReady_Feedback_${taskType.replace(' ', '')}_${tashkentDay()}.pdf`, type: 'application/pdf', data: pdf },
  );
}

/** Keeps a delivered report that is in no site history, for /admin: who, which task and the bands, never the essay. Never stops a check. */
async function logReport(code: string, user: BotUser, report: BotReport, source: CreditSource): Promise<void> {
  await db().collection(BOT_REPORTS).doc(code).set({
    telegramId: user.telegramId,
    name: user.firstName ?? '',
    username: user.username ?? '',
    ...(user.uid ? { uid: user.uid } : {}),
    taskType: report.taskType,
    scores: report.scores,
    source,
    createdAt: FieldValue.serverTimestamp(),
  }).catch((e) => console.error('bot: could not log the report:', e));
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
    const monthKey = currentMonthKey();
    // The friend's extra counts as their one for this month.
    tx.set(friendRef, {
      referralRewarded: true,
      bonusChecks: (friend.bonusChecks ?? 0) + 1,
      referralMonth: { monthKey, count: MAX_INVITE_REWARDS_PER_MONTH },
    }, { merge: true });
    if (!inviterSnap.exists) return { friendChat: friend.chatId, inviterChat: null };
    const inviter = inviterSnap.data() as BotUser;
    const count = inviter.referralMonth?.monthKey === monthKey ? inviter.referralMonth.count : 0;
    if (count >= MAX_INVITE_REWARDS_PER_MONTH) return { friendChat: friend.chatId, inviterChat: null };
    tx.set(inviterRef, { bonusChecks: (inviter.bonusChecks ?? 0) + 1, referralMonth: { monthKey, count: count + 1 } }, { merge: true });
    return { friendChat: friend.chatId, inviterChat: inviter.chatId };
  });
  if (!outcome) return;
  await send(outcome.friendChat, '🎁 You joined through a friend\'s invite, so you got <b>1 extra free report</b>.').catch(() => {});
  if (outcome.inviterChat !== null) {
    await send(outcome.inviterChat, '🎁 A friend you invited just checked their first essay. You got <b>1 extra free report</b>!').catch(() => {});
  }
}

// ── Connecting the site account ──────────────────────────────────────────────

/** What a link opens on the site: an essay, or only the account connected. */
type OpenedLink =
  | { kind: 'essay'; taskType: TaskType; question: string; essay: string; chart?: string }
  | { kind: 'connect' }
  /** Opening it would connect a Telegram account: the student is asked first, and the link stays unused. */
  | { kind: 'confirm'; telegram: { name: string; username: string } };

/**
 * Opens a link from the bot for a signed-in student. A "See full feedback"
 * link returns the essay for the site to show, saves the check the student
 * already got to this account (saveToAccount), and connects the Telegram
 * account to this site account if it is not connected yet. A "Connect my
 * account" link only connects, and may move the Telegram to another account.
 * A free report already spent in the bot is carried over, so connecting
 * never hands out a second one.
 *
 * A link opens once. It is read and deleted in the same transaction, so a
 * second tap on the button, or a second tab, finds nothing: it can never start
 * a second report on the same essay, and used links do not stay in the
 * database.
 *
 * A connected Telegram account can sign in to the site account (the Mini App
 * gives it a token), so nothing connects unless the student said yes
 * (`confirmed`): anyone can make a link for their own Telegram and send it to
 * someone else, and opening it used to hand them that person's account.
 *
 * Null when the link is unknown, used or expired; 'not-ready' when
 * a connect link meets an account the site is still creating (the link is
 * kept for the next try).
 */
export async function openLink(
  code: string,
  uid: string,
  saveToAccount?: BotDeps['saveToAccount'],
  confirmed = false,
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

    const bot = botSnap.exists ? (botSnap.data() as BotUser) : null;
    // An account the site has not finished creating is left for next time,
    // so this never writes a half profile.
    const connects = connectOnly ? bot?.uid !== uid : !bot?.uid;
    const willConnect = !!bot && !expired && accountSnap.exists && connects;
    // Asked before anything is written, so the link still works after "yes".
    if (willConnect && !confirmed) return { ask: { name: bot.firstName ?? '', username: bot.username ?? '' } };

    tx.delete(linkRef);
    const botUpdate: Record<string, unknown> = {};
    const codeField = connectOnly ? 'connectCode' : 'linkCode';
    if (bot?.[codeField] === code) botUpdate[codeField] = '';
    let connectedChat: number | null = null;
    if (willConnect) {
      botUpdate.uid = uid;
      connectedChat = bot.chatId;
      // The Telegram account's own free report counts as this account's.
      const here = bot.uid ? 0 : bot.freeReportAt ?? 0;
      const theirs = lastFreeAt(accountSnap.data()!.freeUsage);
      if (here > theirs) tx.set(accountRef, { freeUsage: { at: here } }, { merge: true });
      // From now on the free report comes back with the site's.
      const next = nextFreeReportAt({ at: Math.max(here, theirs) });
      botUpdate.remindAt = next && !bot.remindersOff ? next : null;
    }
    if (Object.keys(botUpdate).length) tx.set(botRef, botUpdate, { merge: true });
    if (expired || (connectOnly && !bot)) return null;
    return { link, connectedChat, paid: paidPlanOf(accountSnap.data()) !== null, accountExists: accountSnap.exists };
  });
  // Two plain checks: Vercel type-checks api/ without strict mode, where
  // `!opened` does not rule the object out.
  if (opened === null) return null;
  if (opened === 'not-ready') return 'not-ready';
  if (opened.ask) return { kind: 'confirm', telegram: opened.ask };
  if (opened.connectedChat !== null) {
    await send(
      opened.connectedChat,
      '✅ Your Telegram is now connected to your WriteReady account. ' +
        (opened.paid
          ? 'Checks here use your plan\'s reports,'
          : `You get 1 free report every ${FREE_EVERY_DAYS} days, shared between the bot and the site,`) +
        ' and the essays you check here are saved in your history on the site.',
    ).catch(() => {});
  }
  const { link } = opened;
  if (link.kind === 'connect') return { kind: 'connect' };
  if (!link.question || !link.essay) return null;
  const taskType = link.taskType ?? 'Task 2';
  // The report the student already has goes into this account's history
  // before the site opens the essay, so the site finds it there and shows it:
  // no second marking, and nothing more is spent. A link from before the bot
  // wrote full reports holds scores only, and is not saved as one.
  if (link.result && 'issues' in link.result && saveToAccount && opened.accountExists) {
    await saveToAccount(uid, { ...link.result, taskType, question: link.question, essay: link.essay, chart: link.chart }, 'free')
      // It is in the history now, so /admin counts it there and not twice.
      .then(() => store.collection(BOT_REPORTS).doc(code).delete())
      .catch((e) => console.error('bot: could not save the report to the account:', e));
  }
  return { kind: 'essay', taskType, question: link.question, essay: link.essay, ...(link.chart ? { chart: link.chart } : {}) };
}

/**
 * "Continue with Telegram" on the sign-in page for a Telegram account that is
 * not connected to any site account yet: makes one and connects it, so
 * Telegram works for signing up as well as signing in. The account has no
 * email (no code sign-in, no emails); its uid is `tg_<telegram id>`, so a
 * second click or a second tab lands on the same account, never a new one.
 *
 * The free report is shared from the start, like a connect: one this Telegram
 * account already spent counts for the new account.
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

    const spentAt = bot?.freeReportAt ?? 0;
    const next = nextFreeReportAt({ at: spentAt });
    if (!accountSnap.exists) {
      // The same fields the site writes for a new profile (src/firebase/firestore.ts).
      tx.set(accountRef, {
        email: '',
        plan: 'free',
        subscriptionExpiresAt: null,
        createdAt: FieldValue.serverTimestamp(),
        notification: '🎁 Welcome! You get 1 free full AI report every 30 days. Give it a try!',
        signUpMethod: 'telegram',
        ...(spentAt ? { freeUsage: { at: spentAt } } : {}),
      });
    }
    if (!bot) {
      const fresh: BotUser = {
        telegramId: who.id, chatId: Number(who.id), firstName: who.firstName, username: who.username,
        createdAt: Date.now(), lastSeenAt: Date.now(), lastUpdateId: 0, step: 'idle', uid,
      };
      tx.set(botRef, fresh);
    } else if (!bot.uid) {
      tx.set(botRef, { uid, remindAt: next && !bot.remindersOff ? next : null }, { merge: true });
    }
    return uid;
  });
}

// ── Disconnecting (the Account page) ─────────────────────────────────────────

export interface ConnectedTelegram {
  id: string;
  name: string;
  username: string;
  /** This Telegram is how the account is signed in to, so it stays. */
  locked: boolean;
}

/**
 * Every Telegram connected to this site account. More than one is possible,
 * and one the student does not know is exactly what they need to see.
 */
export async function connectedTelegrams(uid: string): Promise<ConnectedTelegram[]> {
  const snap = await db().collection(BOT_USERS).where('uid', '==', uid).get();
  const ids = snap.docs.map((d) => d.id);
  // An account made with "Continue with Telegram" has no email: its own
  // Telegram stays, and so does the last one if its own has moved elsewhere.
  const telegramOnly = uid.startsWith('tg_');
  const hasOwn = ids.some((id) => uid === `tg_${id}`);
  return snap.docs.map((d) => {
    const bot = d.data() as BotUser;
    return {
      id: d.id,
      name: bot.firstName ?? '',
      username: bot.username ?? '',
      locked: telegramOnly && (uid === `tg_${d.id}` || (!hasOwn && ids.length === 1)),
    };
  });
}

/**
 * Disconnects one Telegram from this account and signs the account out
 * everywhere, so a session it already opened ends too. A free report spent on
 * the account stays spent for that Telegram: without this, connecting and
 * disconnecting would hand out one free report after another.
 */
export async function disconnectTelegram(uid: string, telegramId: string): Promise<'not-connected' | 'locked' | { othersSignedOut: boolean }> {
  const found = (await connectedTelegrams(uid)).find((t) => t.id === telegramId);
  if (!found) return 'not-connected';
  if (found.locked) return 'locked';
  const store = db();
  const botRef = userRef(telegramId);
  const accountRef = store.collection('users').doc(uid);
  const done = await store.runTransaction(async (tx) => {
    const botSnap = await tx.get(botRef);
    const accountSnap = await tx.get(accountRef);
    const bot = botSnap.exists ? (botSnap.data() as BotUser) : null;
    if (bot?.uid !== uid) return false;
    const spentAt = Math.max(bot.freeReportAt ?? 0, lastFreeAt(accountSnap.data()?.freeUsage));
    const next = nextFreeReportAt({ at: spentAt });
    tx.set(botRef, {
      uid: '',
      freeReportAt: spentAt,
      remindAt: next && !bot.remindersOff ? next : null,
      // The band of the account's latest report does not leave with the Telegram.
      lastBand: FieldValue.delete(),
    }, { merge: true });
    return true;
  });
  if (!done) return 'not-connected';
  // After the unlink, so nothing can sign in again in between.
  const othersSignedOut = await getAuth().revokeRefreshTokens(uid).then(() => true, (e) => {
    console.error('bot: could not sign the account out after disconnecting:', e);
    return false;
  });
  return { othersSignedOut };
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
  /** What they spend: their own free report (Telegram only), the site account's, or a plan's. */
  freeRule: 'bot' | 'site' | 'plan';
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
  // All in one request.
  if (uids.length) {
    const found = await db().getAll(...uids.map((uid) => db().collection('users').doc(uid)));
    for (const account of found) accounts.set(account.id, account.exists ? (account.data() ?? {}) : null);
  }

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
      freeReady: a.plan ? canCheck(a) : a.free > 0,
      nextFreeAt: a.nextFreeAt,
      freeRule: a.plan ? 'plan' : a.shared ? 'site' : 'bot',
      extraChecks: a.bonus,
      invitesThisMonth: u.referralMonth?.monthKey === monthKey ? u.referralMonth.count : 0,
      invited: Boolean(u.referredBy),
      wordHour: typeof u.wordHour === 'number' ? u.wordHour : null,
      reminders: !u.remindersOff,
      announcements: !u.announcementsOff,
      blocked: u.blocked === true,
      writing: u.step === 'chart' || u.step === 'question' || u.step === 'essay',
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
  // The seven days and the running total, in one request instead of eight.
  const statsDocs = await store.getAll(...[...days, 'all'].map((id) => store.collection(BOT_STATS).doc(id)));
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
  { command: 'check', description: 'Check a Task 1 or Task 2 essay' },
  { command: 'account', description: 'Your reports and site account' },
  { command: 'invite', description: 'Get a free report for inviting friends' },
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

const SHORT_DESCRIPTION = 'Your IELTS Writing coach: a full essay report as a PDF, daily practice and tips.';
const DESCRIPTION =
  'Your IELTS Writing coach in Telegram.\n\n' +
  '✍️ Send a Task 1 or Task 2 answer: a full feedback report as a PDF, with your bands.\n' +
  '🎯 30-second daily practice: words, linkers, paraphrases, common errors and Task 1.\n' +
  '💡 Tips for a higher writing band.\n\n' +
  '1 free report every 30 days, more for inviting friends. Plans on writeready.uz.';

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
export async function goalOf(user: BotUser, account?: Record<string, unknown> | null): Promise<StudyGoal | undefined> {
  if (user.uid) {
    // A caller that has read the account already (the daily practice, a batch at a time) hands it in.
    const profile = account !== undefined ? account : (await db().collection('users').doc(user.uid).get().catch(() => null))?.data();
    const fromAccount = readGoal(profile?.goal);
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
async function sendPractice(user: BotUser, today: string, account?: Record<string, unknown> | null): Promise<void> {
  if (planFor(today) === 'summary') {
    const streak = liveStreak({ streak: user.streak ?? 0, lastAnswerDay: user.lastAnswerDay ?? null }, today);
    await send(user.chatId, summaryText(user.practiceWeek, streak, today));
  }
  // "⏳ 23 days to your exam" above the question, when the student gave a date.
  const countdown = countdownLine(await goalOf(user, account).catch(() => undefined), today);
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
  const ref = userRef(user.telegramId);
  // Read again inside a transaction: two taps, or the chat and the Mini App at
  // once, would otherwise both count the answer from the same old numbers.
  const result = await db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as BotUser;
    const isToday = current.todayQuestion?.day === today && current.todayQuestion.id === id;
    const repeat = (isToday && typeof current.todayQuestion?.chosen === 'number')
      // The same message's buttons, or the same "one more" question, answered a moment ago.
      || (typeof extra.lastAnswerMessage === 'number' && current.lastAnswerMessage === extra.lastAnswerMessage)
      || (extra.extraId === null && !isToday && current.extraId !== id);
    if (repeat) return { counted: false, fields: current as Partial<BotUser> };
    const streak = updateStreak({ streak: current.streak ?? 0, lastAnswerDay: current.lastAnswerDay ?? null }, today);
    const missed = updateMissed(current.missed ?? [], id, right);
    const update: Partial<BotUser> = {
      ...extra,
      lastAnswerId: id,
      missed,
      missedPicks: updatePicks(current.missedPicks ?? [], missed, id, chosen, right),
      streak: streak.streak,
      lastAnswerDay: streak.lastAnswerDay,
      practiceWeek: updateWeek(current.practiceWeek, today, right),
      answeredDays: updateAnsweredDays(current.answeredDays ?? [], today),
      ...(isToday ? { todayQuestion: { day: today, id, chosen } } : {}),
    };
    tx.set(ref, update, { merge: true });
    return { counted: true, fields: update };
  });
  Object.assign(user, result.fields);
  if (result.counted) await countPractice(right);
  return { id, chosen, right, counted: result.counted };
}

/**
 * "Try again" on the Mini App's My mistakes: a right answer takes the question
 * off the "got it wrong" list, a wrong one keeps it (at the end) with the new
 * pick. Only the list changes: a retry is not a day's answer, so the streak,
 * the week and /admin's count stay as they are.
 */
export async function retryMistake(user: BotUser, id: string, chosen: number): Promise<boolean> {
  const right = chosen === 0;
  const ref = userRef(user.telegramId);
  const fields = await db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as BotUser;
    const missed = updateMissed(current.missed ?? [], id, right);
    const missedPicks = updatePicks(current.missedPicks ?? [], missed, id, chosen, right);
    tx.set(ref, { missed, missedPicks }, { merge: true });
    return { missed, missedPicks };
  });
  Object.assign(user, fields);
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

/** Sent already, or answered in the Mini App before the message went out. */
const hadToday = (user: BotUser, today: string) =>
  user.lastWordDay === today || (user.todayQuestion?.day === today && typeof user.todayQuestion.chosen === 'number');

/**
 * Marks today's question as this run's to send, before it is sent, so two runs
 * of the job at once can never both send it. Null when another already has.
 */
async function claimDay(telegramId: string, today: string): Promise<BotUser | null> {
  const ref = userRef(telegramId);
  return db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as BotUser | undefined;
    if (!current || hadToday(current, today)) return null;
    tx.set(ref, { lastWordDay: today }, { merge: true });
    return current;
  });
}

/** Messages at once, and how long the job may go on starting new ones. */
const SEND_LANES = 10;
const PRACTICE_MS = 170_000;
const REMINDER_MS = 50_000;

/**
 * Called by the hourly cron job (api/_lib/routes/botDaily.ts): the daily practice for everyone who
 * picked this hour and has not had today's. A student who blocked the bot is
 * switched off, so they are not tried again every day.
 */
export async function sendDailyPractice(
  hour: number, now = new Date(), deadline = Date.now() + PRACTICE_MS,
): Promise<{ sent: number; stopped: number; left: number }> {
  const today = tashkentDay(now);
  const snap = await db().collection(BOT_USERS).where('wordHour', '==', hour).get();
  const due = snap.docs.map((doc) => doc.data() as BotUser).filter((user) => !hadToday(user, today));
  let sent = 0;
  let stopped = 0;
  // Sunday sends two messages each: the week's score, then the question.
  const gapMs = planFor(today) === 'summary' ? 90 : 45;
  // Each message shows the student's exam countdown, which lives on the site account.
  const accountOf = accountBatches(due);
  const { left } = await runPool(due, async (item) => {
    const { telegramId } = item;
    let user: BotUser | null = null;
    try {
      user = await claimDay(telegramId, today);
      if (!user) return;
      await sendPractice(user, today, await accountOf(item));
      sent++;
    } catch (e) {
      if (e instanceof TelegramError && e.unreachable) {
        await userRef(telegramId).set({ wordHour: null, blocked: true }, { merge: true });
        stopped++;
        return;
      }
      console.error('bot: daily practice failed for one student:', e);
      // Not sent after all.
      if (user) {
        await userRef(telegramId).set({ lastWordDay: user.lastWordDay ?? FieldValue.delete() }, { merge: true })
          .catch((err) => console.error('bot: could not give back a daily question:', err));
      }
    }
  }, { concurrency: SEND_LANES, gapMs, deadline });
  if (left) console.error(`bot: the daily practice ran out of time with ${left} students not sent to`);
  return { sent, stopped, left };
}

// ── "Your free report is back" ────────────────────────────────────────────────

/**
 * Tells students whose free report came back since they spent it in the bot
 * (spendCheck sets remindAt). Run by the same hourly job as the daily practice,
 * so it only goes out between 06:00 and 23:59 Tashkent time.
 */
export async function sendReminders(
  now = Date.now(), deadline = Date.now() + REMINDER_MS,
): Promise<{ sent: number; stopped: number; left: number }> {
  // Not while checks are paused: the reminders wait, and go out once they are back.
  if (!(await checksOpen(now))) return { sent: 0, stopped: 0, left: 0 };
  const snap = await db().collection(BOT_USERS).where('remindAt', '<=', now).get();
  let sent = 0;
  let stopped = 0;
  const waiting = snap.docs.map((doc) => doc.data() as BotUser);
  // Only students who still want the message need their account looked at.
  const accountOf = accountBatches(waiting.filter((user) => !user.remindersOff));
  // Whoever is left keeps remindAt, so the next hour takes them.
  const { left } = await runPool(waiting, async (user) => {
    const was = user.remindAt ?? null;
    let claimed = false;
    try {
      // Not if it was spent on the site in the meantime, or turned off.
      const due = !user.remindersOff && allowanceOf(user, await accountOf(user), now).free > 0;
      claimed = await moveReminder(user.telegramId, was, null);
      if (!due || !claimed) return;
      await send(
        user.chatId,
        '🎁 <b>Your free report is back.</b> Send me a Task 1 or Task 2 answer whenever you are ready.',
        [[{ text: '✍️ Check my essay', data: 'check' }], [{ text: '🔕 Stop these messages', data: 'remind:off' }]],
      );
      sent++;
    } catch (e) {
      if (e instanceof TelegramError && e.unreachable) {
        await userRef(user.telegramId).set({ remindAt: null, wordHour: null, blocked: true }, { merge: true });
        stopped++;
      } else {
        console.error('bot: a reminder failed for one student:', e);
        // Put back, so the next hour tries again.
        if (claimed) await moveReminder(user.telegramId, null, was).catch((err) => console.error('bot: could not keep a reminder:', err));
      }
    }
  }, { concurrency: SEND_LANES, gapMs: 45, deadline });
  return { sent, stopped, left };
}

/**
 * Changes remindAt only while it still reads `from`: so a reminder is claimed
 * by one run alone, and a check spent meanwhile, which sets the next one, wins.
 */
async function moveReminder(telegramId: string, from: number | null, to: number | null): Promise<boolean> {
  const ref = userRef(telegramId);
  return db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as BotUser | undefined;
    if (!current || (current.remindAt ?? null) !== from) return false;
    tx.set(ref, { remindAt: to }, { merge: true });
    return true;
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
