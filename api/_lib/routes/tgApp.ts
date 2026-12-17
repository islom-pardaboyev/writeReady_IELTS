import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAuth } from 'firebase-admin/auth';
import { initFirebase } from '../shared.js';
import { db } from '../db.js';
import { verifyInitData, verifyLoginWidget, type TelegramIdentity } from '../telegramAuth.js';
import {
  BOT_USERS, tashkentDay, pickToday, recordAnswer, retryMistake, nextExtra, createConnectUrl, startCheck, signUpWithTelegram, type BotUser,
} from '../studentBot.js';
import { questionView, liveStreak, weekOf, planFor, pickOf, type QuestionView } from '../dailyPractice.js';
import { tgUpload, TelegramError } from '../telegramApi.js';
import { missingForApp, channelUrl } from '../channelGate.js';
import {
  goalOf, goalView, parseGoal, saveGoalFor, ownMistakes, ownMistakeCount, answerOwnMistake, storyCardFor, storyCardUrl,
} from '../miniAppExtras.js';
import { vocabHome, vocabTopic, vocabBundle, setLearned, markExamOpened } from '../vocab/store.js';
import { whoIs } from '../vocab/progress.js';

/**
 * POST /api/tg-app: the Telegram Mini App (src/pages/TelegramAppPage.tsx)
 * and "Log in with Telegram" on the sign-in page.
 *
 *   Every action after 'open' is refused (403, with `joinFirst`) until the student is in the channel (../channelGate.ts).
 *   { action: 'open', initData, bundle? }         the home screen (and the channels still to join); a connected student also gets a customToken.
 *                                                 With bundle: true (the first open of a visit) the Vocabulary list and the "Continue" topic come along as `vocab`
 *   { action: 'answer', initData, id, option }    answers today's question (or the "one more" one)
 *   { action: 'more', initData }                  one more question, to review
 *   { action: 'mistakes', initData }              the questions still to get right, each with the wrong option picked (`chosen`, null when not kept)
 *   { action: 'retry', initData, id, option }     "Try again" on a mistake: right takes it off the list, wrong keeps it; not counted as a day's answer
 *   { action: 'start', initData }                 a customToken for a student who taps a writing mode: a Telegram account with no site account gets a new one (sign-up with Telegram)
 *   { action: 'connect', initData }               a one-hour "connect my account" link on the site
 *   { action: 'check', initData }                 the bot asks for an essay in the chat
 *   { action: 'pdf', initData, fileName, data }   the bot sends a PDF, or a score card's PNG, (base64) the page made to the student's chat
 *   { action: 'vocab', initData }                 the Vocabulary topics with the student's progress
 *   { action: 'vocab-topic', initData, topic }    one topic: words, exercises, exam questions, learned words
 *   { action: 'vocab-learn', initData, topic, word, learned }   marks a word as learned (or not)
 *   { action: 'vocab-exam', initData, topic, exam }   notes that an exam question was opened
 *   { action: 'login-config' }                    the bot's public id, which the sign-in page's Telegram popup needs
 *   { action: 'login', widget }                   the login widget's data: a customToken; a Telegram account with no site account gets a new one
 *
 * Every request carries what Telegram signed (api/_lib/telegramAuth.ts), so
 * nobody can act as another Telegram account. The practice state is the bot's
 * (bot_users), so the chat and the app always show the same streak and week.
 */

/** A PDF or score card picture from the site's pages; base64 keeps the request under Vercel's 4.5 MB body limit. */
const FILE_MAX_BYTES = 3 * 1024 * 1024;

/** The two kinds of file the page may ask the bot to send, told apart by their first bytes. */
const FILE_KINDS = [
  { ext: 'pdf', type: 'application/pdf', magic: Buffer.from('%PDF-', 'latin1') },
  { ext: 'png', type: 'image/png', magic: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
];

const joinList = (channels: string[]) => channels.map((c) => ({ name: c, url: channelUrl(c) }));

const WEEKDAYS =['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

class AppError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** The student's bot record, made on the spot for someone who opened the app before writing to the bot. */
async function loadUser(who: TelegramIdentity): Promise<BotUser> {
  const ref = db().collection(BOT_USERS).doc(who.id);
  const snap = await ref.get();
  if (snap.exists) return snap.data() as BotUser;
  const user: BotUser = {
    telegramId: who.id, chatId: Number(who.id), firstName: who.firstName, username: who.username,
    createdAt: Date.now(), lastSeenAt: Date.now(), lastUpdateId: 0, step: 'idle',
  };
  await ref.set(user);
  return user;
}

/**
 * A sign-in token for the site account connected to this Telegram account, or
 * null when there is none to sign in to. Every open asks for one, so a token is
 * reused for ten minutes on a warm server (they are good for an hour): the
 * account lookup and the signing are two calls the home screen need not wait for.
 */
const TOKEN_REUSE_MS = 10 * 60 * 1000;
const tokens = new Map<string, { at: number; token: string | null }>();

async function tokenFor(user: BotUser): Promise<string | null> {
  if (!user.uid) return null;
  const hit = tokens.get(user.uid);
  if (hit && Date.now() - hit.at < TOKEN_REUSE_MS) return hit.token;
  const auth = getAuth();
  const account = await auth.getUser(user.uid).catch(() => null);
  // A failed lookup is not remembered: the next open tries again.
  if (!account) return null;
  const token = account.disabled ? null : await auth.createCustomToken(user.uid);
  tokens.set(user.uid, { at: Date.now(), token });
  if (tokens.size > 500) tokens.delete(tokens.keys().next().value as string);
  return token;
}

export interface AppState {
  name: string;
  /** Today in Tashkent (yyyy-mm-dd): what the page shows from an earlier day is dropped. */
  day: string;
  connected: boolean;
  streak: number;
  week: { answered: number; right: number };
  /** Monday to Sunday of this week. */
  days: { label: string; answered: boolean; today: boolean; future: boolean }[];
  today: { question: QuestionView; chosen: number | null; review: boolean } | null;
  mistakes: number;
  dailyHour: number | null;
}

/** The questions still to get right that still exist. */
const mistakeCount = (user: BotUser) => (user.missed ?? []).filter((m) => questionView(m, user.telegramId)).length;

async function state(user: BotUser): Promise<AppState> {
  const today = tashkentDay();
  const id = await pickToday(user, today);
  const question = questionView(id, user.telegramId);
  const monday = weekOf(today);
  const answered = new Set(user.answeredDays ?? []);
  const days = WEEKDAYS.map((label, i) => {
    const d = new Date(`${monday}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const day = d.toISOString().slice(0, 10);
    return { label, answered: answered.has(day), today: day === today, future: day > today };
  });
  const week = user.practiceWeek?.week === monday ? user.practiceWeek : { answered: 0, right: 0 };
  const plan = planFor(today);
  return {
    name: user.firstName ?? '',
    day: today,
    connected: !!user.uid,
    streak: liveStreak({ streak: user.streak ?? 0, lastAnswerDay: user.lastAnswerDay ?? null }, today),
    week: { answered: week.answered, right: week.right },
    days,
    today: question
      ? { question, chosen: user.todayQuestion?.day === today && user.todayQuestion.id === id ? user.todayQuestion.chosen : null, review: plan === 'review' || plan === 'summary' }
      : null,
    mistakes: mistakeCount(user),
    dailyHour: typeof user.wordHour === 'number' ? user.wordHour : null,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const token = process.env.TELEGRAM_STUDENT_BOT_TOKEN;
  if (!token) {
    console.error('tg-app: TELEGRAM_STUDENT_BOT_TOKEN is not set');
    return res.status(500).json({ error: 'The Telegram app is not set up.' });
  }
  const body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}) as Record<string, unknown>;
  const action = String(body.action ?? '');

  try {
    initFirebase();

    if (action === 'login-config') {
      // The part of the token before ":" is the bot's public id, not the secret.
      return res.status(200).json({ botId: Number(token.split(':')[0]) || null });
    }

    if (action === 'login') {
      const who = verifyLoginWidget((body.widget ?? {}) as Record<string, unknown>, token);
      if (!who) throw new AppError(401, 'Telegram could not confirm this sign-in. Please try again.');
      const snap = await db().collection(BOT_USERS).doc(who.id).get();
      const bot = snap.exists ? (snap.data() as BotUser) : null;
      if (bot?.uid) {
        // Connected already: sign in to that account (null when it is disabled or gone).
        const customToken = await tokenFor(bot);
        if (!customToken) throw new AppError(403, 'This Telegram account cannot sign in right now. Please use another way, or write to support.');
        return res.status(200).json({ customToken });
      }
      // Not connected to any account: make one for it (sign-up with Telegram).
      const uid = await signUpWithTelegram(who);
      if (!uid) throw new AppError(403, 'This Telegram account cannot sign in right now. Please use another way, or write to support.');
      return res.status(200).json({ customToken: await getAuth().createCustomToken(uid), created: true });
    }

    const who = verifyInitData(String(body.initData ?? ''), token);
    if (!who) throw new AppError(401, 'Please open WriteReady from the Telegram bot.');
    const user = await loadUser(who);

    if (action === 'open') {
      // The Vocabulary part is optional: if it cannot be read, the home screen still opens and Vocabulary asks for itself.
      const vocab = body.bundle === true ? vocabBundle(whoIs(user)).catch((e) => { console.error('tg-app: vocab bundle failed:', e); return null; }) : null;
      // The goal and the count of the student's own report sentences come with
      // "open" only (the app keeps them), so an answer costs no extra reads.
      const goal = goalOf(user).then((g) => goalView(g)).catch((e) => { console.error('tg-app: goal read failed:', e); return null; });
      const own = user.uid ? ownMistakeCount(user.uid).catch(() => 0) : 0;
      const [s, customToken, missing, bundle, goalNow, ownCount] = await Promise.all([state(user), tokenFor(user), missingForApp(user.telegramId, true), vocab, goal, own]);
      const joinFirst = joinList(missing);
      return res.status(200).json({ ...s, customToken, joinFirst, goal: goalNow, ownMistakes: ownCount, ...(bundle && !joinFirst.length ? { vocab: bundle } : {}) });
    }

    // The channel is the rule for every action, not only for the screen "open"
    // shows: someone who leaves it with the app still open is stopped too.
    const notJoined = await missingForApp(user.telegramId);
    if (notJoined.length) {
      return res.status(403).json({ error: 'Join our channel to keep using WriteReady.', joinFirst: joinList(notJoined) });
    }

    if (action === 'start') {
      // Already connected: that account's token. Otherwise make a Telegram account, so a first tap on "Mock exam" just works.
      const existing = await tokenFor(user);
      if (existing) return res.status(200).json({ customToken: existing });
      if (user.uid) throw new AppError(403, 'This Telegram account cannot sign in right now. Please use another way, or write to support.');
      const uid = await signUpWithTelegram(who);
      if (!uid) throw new AppError(403, 'This Telegram account cannot sign in right now. Please use another way, or write to support.');
      return res.status(200).json({ customToken: await getAuth().createCustomToken(uid), created: true });
    }

    if (action === 'goal') {
      let goal;
      try {
        goal = parseGoal(body);
      } catch (e) {
        throw new AppError(400, (e as Error).message);
      }
      await saveGoalFor(user, goal);
      return res.status(200).json({ goal: goalView(goal) });
    }

    if (action === 'own-mistakes') {
      return res.status(200).json({ cards: user.uid ? await ownMistakes(user.uid) : [] });
    }

    if (action === 'own-mistake') {
      const option = Number(body.option);
      if (!user.uid || ![0, 1].includes(option)) throw new AppError(400, 'That sentence has changed. Please reload.');
      return res.status(200).json(await answerOwnMistake(user.uid, String(body.id ?? '').slice(0, 32), option));
    }

    if (action === 'story') {
      // Drawn from the bot record, not from what the page sends, and signed.
      const today = tashkentDay();
      const streak = liveStreak({ streak: user.streak ?? 0, lastAnswerDay: user.lastAnswerDay ?? null }, today);
      const weekAnswered = user.practiceWeek?.week === weekOf(today) ? user.practiceWeek.answered : 0;
      return res.status(200).json({ url: storyCardUrl(storyCardFor(user, streak, weekAnswered)) });
    }

    if (action === 'answer') {
      const id = String(body.id ?? '');
      const option = Number(body.option);
      const view = questionView(id, user.telegramId);
      const isToday = user.todayQuestion?.day === tashkentDay() && user.todayQuestion.id === id;
      // The last answer sent again, because the page never got our reply: it is kept already, so it is not counted twice.
      const resent = id === user.lastAnswerId && id !== user.extraId && !isToday;
      const allowed = resent || id === user.todayQuestion?.id || id === user.extraId;
      if (!view || !allowed || ![0, 1, 2].includes(option)) throw new AppError(400, 'That question has changed. Please reload.');
      const right = resent ? option === 0 : (await recordAnswer(user, id, option, id === user.extraId ? { extraId: null } : {})).right;
      return res.status(200).json({ right, rightLetter: view.rightLetter, explain: view.explain, state: await state(user) });
    }

    if (action === 'more') {
      const id = await nextExtra(user);
      await db().collection(BOT_USERS).doc(user.telegramId).set({ extraId: id }, { merge: true });
      return res.status(200).json({ question: questionView(id, user.telegramId) });
    }

    if (action === 'mistakes') {
      const list = [...(user.missed ?? [])].reverse().map((m) => questionView(m, user.telegramId)).filter((v): v is QuestionView => !!v);
      return res.status(200).json({ mistakes: list.map((v) => ({ ...v, chosen: pickOf(user.missedPicks, v.id) })) });
    }

    if (action === 'retry') {
      const id = String(body.id ?? '');
      const option = Number(body.option);
      if (!questionView(id, user.telegramId) || ![0, 1, 2].includes(option)) throw new AppError(400, 'That question has changed. Please reload.');
      const right = await retryMistake(user, id, option);
      return res.status(200).json({ right, mistakes: mistakeCount(user) });
    }

    if (action === 'connect') {
      return res.status(200).json({ url: await createConnectUrl(user) });
    }

    if (action === 'check') {
      await startCheck(user);
      return res.status(200).json({ ok: true });
    }

    if (action === 'pdf') {
      // Telegram's in-app window cannot save a file the page made, so the
      // bot sends it to the student's own chat instead.
      const data = Buffer.from(String(body.data ?? ''), 'base64');
      if (data.length > FILE_MAX_BYTES) throw new AppError(413, 'This file is too large to send.');
      const kind = FILE_KINDS.find((k) => data.subarray(0, k.magic.length).equals(k.magic));
      if (!kind) throw new AppError(400, 'This kind of file cannot be sent.');
      const raw = String(body.fileName ?? '');
      const name = /^[\w.-]{1,80}$/.test(raw) && raw.endsWith(`.${kind.ext}`) ? raw : `WriteReady.${kind.ext}`;
      await tgUpload('sendDocument', { chat_id: user.chatId }, { field: 'document', name, type: kind.type, data });
      return res.status(200).json({ ok: true });
    }

    if (action === 'vocab') {
      return res.status(200).json(await vocabHome(whoIs(user)));
    }

    if (action === 'vocab-topic') {
      const topic = await vocabTopic(whoIs(user), String(body.topic ?? ''));
      if (!topic) throw new AppError(404, 'This topic is no longer here. Go back and pick another.');
      return res.status(200).json({ topic });
    }

    if (action === 'vocab-learn') {
      const learned = await setLearned(whoIs(user), String(body.topic ?? ''), String(body.word ?? ''), body.learned === true);
      if (!learned) throw new AppError(404, 'This word is no longer in the topic. Please reload.');
      return res.status(200).json({ learned });
    }

    if (action === 'vocab-exam') {
      await markExamOpened(whoIs(user), String(body.topic ?? ''), String(body.exam ?? ''));
      return res.status(200).json({ ok: true });
    }

    throw new AppError(400, 'Unknown action.');
  } catch (e) {
    if (e instanceof AppError) return res.status(e.status).json({ error: e.message });
    if (e instanceof TelegramError && e.unreachable) {
      return res.status(409).json({ error: 'The bot cannot write to you. Open the bot chat, tap Start, then try again.' });
    }
    console.error('tg-app: failed:', e);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
}
