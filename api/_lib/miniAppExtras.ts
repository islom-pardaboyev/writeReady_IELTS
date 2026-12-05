import { createHash } from 'crypto';
import { db } from './db.js';
import { tg, esc } from './telegramApi.js';
import { sign, verifySignature } from './seal.js';
import { CRITERIA, type BandScores } from './bandScore.js';
import { BOT_USERS, tashkentDay, type BotUser } from './studentBot.js';
import { TARGET_BANDS, daysBetween, type StudyGoal, type TargetBand } from './studyGoal.js';

export { goalOf } from './studentBot.js';

/**
 * What ties the site, the bot and the Telegram Mini App together:
 *
 *  1. The exam countdown: the student's goal (band + exam date), read from
 *     the site account when connected, else kept on the bot record.
 *  2. Practice from the student's own essays: the sentences a full (paid)
 *     report corrected, kept per account and asked back in the Mini App.
 *  3. "Your report is ready" in the bot chat once a report is saved.
 *  4. The signed story card the Mini App shares to Telegram Stories.
 */

const SITE = 'https://www.writeready.uz';

// ── 1. Exam countdown ────────────────────────────────────────────────────────

/** The goal as the Mini App shows it. */
export interface GoalView {
  band: TargetBand | null;
  examDate: string | null;
  /** Whole days left (Tashkent calendar); null when there is no date or it has passed. */
  daysLeft: number | null;
}

export function goalView(goal: StudyGoal | undefined, today = tashkentDay()): GoalView | null {
  if (!goal || (!goal.band && !goal.examDate)) return null;
  return { band: goal.band, examDate: goal.examDate, daysLeft: daysBetween(today, goal.examDate) };
}

/** Checks a goal sent from the Mini App. Throws a message the student can read. */
export function parseGoal(body: Record<string, unknown>, today = tashkentDay()): StudyGoal {
  const band = body.band === null || body.band === undefined ? null : String(body.band);
  if (band !== null && !TARGET_BANDS.includes(band as TargetBand)) throw new Error('Pick 6.0, 6.5 or 7.0+.');
  const examDate = body.examDate === null || body.examDate === undefined || body.examDate === '' ? null : String(body.examDate);
  if (examDate !== null) {
    const days = daysBetween(today, examDate);
    if (days === null) throw new Error('Pick a date from today on.');
    if (days > 730) throw new Error('Pick a date within the next two years.');
  }
  return { band: band as TargetBand | null, examDate, at: Date.now() };
}

/** Saved where the site reads it too: on the account when connected, else on the bot record. */
export async function saveGoalFor(user: BotUser, goal: StudyGoal): Promise<void> {
  if (user.uid) await db().collection('users').doc(user.uid).set({ goal }, { merge: true });
  else await db().collection(BOT_USERS).doc(user.telegramId).set({ goal }, { merge: true });
}

// ── 2. Practice from the student's own essays ───────────────────────────────

const OWN = 'report_mistakes';
/** Sentences kept per account: the newest ones, so the list stays about the student's writing now. */
const OWN_MAX = 40;
/** Sentences taken from one report, so one long essay does not fill the list. */
const PER_REPORT = 6;

interface OwnMistake {
  id: string;
  /** The student's sentence as written. */
  wrong: string;
  /** The report's better version. */
  right: string;
  /** Why, from the report. */
  why: string;
  kind: 'grammar' | 'word_choice' | 'structure' | 'coherence';
  reportId: string;
  at: number;
}

/** One question as the Mini App shows it: two versions, in an order fixed per sentence. */
export interface OwnMistakeCard {
  id: string;
  options: string[];
  /** Index of the better version in `options`. */
  answer: number;
  why: string;
  kind: OwnMistake['kind'];
}

const KINDS = new Set(['grammar', 'word_choice', 'structure', 'coherence']);
const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.trim().slice(0, n) : '');

/**
 * Keeps the corrected sentences of a full report for the Mini App. Only
 * grammar and word choice first (the ones a two-way question tests best), then
 * the rest, and never a sentence whose better version is the same text.
 */
/** Returns how many sentences were added. */
export async function saveReportMistakes(uid: string, reportId: string, report: Record<string, unknown>): Promise<number> {
  const list = Array.isArray(report.sentenceAnalysis) ? (report.sentenceAnalysis as Record<string, unknown>[]) : [];
  const now = Date.now();
  const fresh: OwnMistake[] = list
    .map((s) => ({ wrong: clip(s.sentence, 400), right: clip(s.improved, 400), why: clip(s.feedback, 400), kind: String(s.type ?? '') }))
    .filter((s) => KINDS.has(s.kind) && s.wrong && s.right && s.wrong !== s.right && s.wrong.length >= 12)
    .sort((a, b) => Number(!['grammar', 'word_choice'].includes(a.kind)) - Number(!['grammar', 'word_choice'].includes(b.kind)))
    .slice(0, PER_REPORT)
    .map((s) => ({
      ...s,
      kind: s.kind as OwnMistake['kind'],
      id: createHash('sha256').update(`${reportId}:${s.wrong}`).digest('hex').slice(0, 16),
      reportId,
      at: now,
    }));
  if (fresh.length === 0) return 0;
  const ref = db().collection(OWN).doc(uid);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const old = ((snap.data()?.items ?? []) as OwnMistake[]).filter((m) => m.reportId !== reportId);
    tx.set(ref, { items: [...fresh, ...old].slice(0, OWN_MAX) });
  });
  return fresh.length;
}

/** The better version's place, the same every time for one sentence, so a reload does not move it. */
const answerSlot = (id: string) => parseInt(id.slice(0, 2), 16) % 2;

export async function ownMistakes(uid: string): Promise<OwnMistakeCard[]> {
  const snap = await db().collection(OWN).doc(uid).get();
  return ((snap.data()?.items ?? []) as OwnMistake[]).map((m) => {
    const answer = answerSlot(m.id);
    return { id: m.id, options: answer === 0 ? [m.right, m.wrong] : [m.wrong, m.right], answer, why: m.why, kind: m.kind };
  });
}

export async function ownMistakeCount(uid: string): Promise<number> {
  const snap = await db().collection(OWN).doc(uid).get();
  return ((snap.data()?.items ?? []) as unknown[]).length;
}

/** A right answer takes the sentence off the list; a wrong one keeps it. */
export async function answerOwnMistake(uid: string, id: string, option: number): Promise<{ right: boolean; left: number }> {
  const right = option === answerSlot(id);
  const ref = db().collection(OWN).doc(uid);
  const left = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const items = (snap.data()?.items ?? []) as OwnMistake[];
    const left = right ? items.filter((m) => m.id !== id) : items;
    if (left.length !== items.length) tx.set(ref, { items: left });
    return left.length;
  });
  return { right, left };
}

// ── 3. "Your report is ready" in the chat ────────────────────────────────────

const NAMES: Record<string, string> = { coherenceCohesion: 'CC', lexicalResource: 'LR', grammaticalRangeAccuracy: 'GRA' };
/** The first criterion is Task Response in Task 2 and Task Achievement in Task 1. */
const nameOf = (k: string, taskType: string) => (k === 'taskAchievement' ? (/2/.test(taskType) ? 'TR' : 'TA') : NAMES[k] ?? k);
const band = (n: number) => n.toFixed(1);

/**
 * Tells the student in the bot chat that a report is saved, with its bands
 * and, for a full report, how many sentences went to their Mini App practice.
 * Only for an account connected to the bot. Also keeps the band on the bot
 * record for the story card. Never throws: the report is saved either way.
 */
export async function notifyReportReady(
  uid: string,
  r: { taskType: string; scores: BandScores; tier: 'full' | 'limited'; practiceAdded: number },
): Promise<void> {
  try {
    const snap = await db().collection(BOT_USERS).where('uid', '==', uid).limit(1).get();
    const doc = snap.docs[0];
    if (!doc) return;
    const user = doc.data() as BotUser;
    await doc.ref.set({ lastBand: { overall: r.scores.overall, taskType: r.taskType, at: Date.now() } }, { merge: true });
    if (user.blocked) return;
    const parts = CRITERIA.map((k) => (typeof r.scores[k] === 'number' ? `${nameOf(k, r.taskType)} ${band(r.scores[k])}` : null)).filter(Boolean);
    const lines = [
      `📝 <b>Your ${esc(r.taskType)} report is ready</b>`,
      `Estimated band: <b>${band(r.scores.overall)}</b>`,
      parts.join(' · '),
    ];
    if (r.tier === 'full' && r.practiceAdded > 0) {
      lines.push('', `🔁 ${r.practiceAdded} of your sentences are now in <b>My mistakes</b> in the app. Fix them there before your next essay.`);
    } else if (r.tier !== 'full') {
      lines.push('', 'The free report shows your bands. A paid plan marks every sentence and turns your mistakes into practice here.');
    }
    await tg('sendMessage', {
      chat_id: user.chatId,
      text: lines.join('\n'),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[{ text: 'Open my reports', url: `${SITE}/dashboard` }]] },
    });
  } catch (e) {
    console.error('report-ready: could not tell the bot chat:', e);
  }
}

// ── 4. The story card ────────────────────────────────────────────────────────

export interface StoryCard {
  /** First name, as Telegram gave it. */
  n: string;
  /** Day streak. */
  s: number;
  /** Questions answered this week. */
  w: number;
  /** Latest estimated band from a report, or null. */
  b: number | null;
  /** Day the card was made (YYYY-MM-DD), so an old link shows an old card. */
  d: string;
}

const STORY_PURPOSE = 'story-card' as const;
const payloadOf = (c: StoryCard) => Buffer.from(JSON.stringify(c)).toString('base64url');

/** The card's image address: what it shows is signed, so nobody can make one with a band they did not get. */
export function storyCardUrl(c: StoryCard): string {
  const p = payloadOf(c);
  return `${SITE}/api/story-card?p=${p}&s=${sign(STORY_PURPOSE, `story:${p}`)}`;
}

export function readStoryCard(p: unknown, s: unknown): StoryCard | null {
  if (typeof p !== 'string' || p.length > 600 || !verifySignature(STORY_PURPOSE, `story:${p}`, s)) return null;
  try {
    const c = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as StoryCard;
    if (typeof c.n !== 'string' || typeof c.s !== 'number' || typeof c.w !== 'number' || typeof c.d !== 'string') return null;
    return c;
  } catch {
    return null;
  }
}

/** What the Mini App asks for: a card from the bot record, never from what the page sends. */
export function storyCardFor(user: BotUser, streak: number, weekAnswered: number): StoryCard {
  const b = typeof user.lastBand?.overall === 'number' ? user.lastBand.overall : null;
  return { n: (user.firstName ?? '').slice(0, 24), s: streak, w: weekAnswered, b, d: tashkentDay() };
}
