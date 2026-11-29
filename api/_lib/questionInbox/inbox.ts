import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../db.js';
import { timingSafeEqual } from 'crypto';
import { botApi, esc, TelegramError } from '../telegramApi.js';
import { drawChart, pictureToChart } from './chart.js';
import { readPost, ReadError, type AskModel, type ReadPost, type Visual } from './read.js';

/**
 * New exam questions, from the admin's own Telegram channel into the bank.
 *
 * The admin forwards posts from other channels into a private channel of
 * their own (QUESTION_CHANNEL_ID) where @writeready_bot is an admin. This is
 * @writeready_bot's job (TELEGRAM_TOKEN, the bot that already sends crash
 * reports), kept apart from the student bot; its webhook is
 * api/_lib/routes/questionBot.ts.
 * For each post:
 *
 *   1. The AI reads it (./read.ts): the task, the question, and for a chart
 *      the numbers.
 *   2. A chart is redrawn in WriteReady's style (./chart.ts), so the bank never
 *      holds another channel's picture with its name and watermark on it.
 *   3. A question already in the bank, or already waiting here, is skipped.
 *   4. It waits in question_inbox and a preview goes to the admin's chat
 *      with @writeready_bot (reviewChatId) with ✅ Publish / ⏭ Skip.
 *
 * Publish saves it the way Admin → Prompts does: task1_reports or
 * task2_reports, the chart in task1_images, and a new promptsVersion so
 * students' browsers fetch the list again (src/lib/promptCache.ts).
 *
 * The admin can reply to a preview: with a picture to use it as the chart
 * (the only way a diagram, map or process gets one), or with text to replace
 * the question. A new preview follows.
 */

export const INBOX = 'question_inbox';
const TASK1 = 'task1_reports';
const TASK2 = 'task2_reports';
const CHARTS = 'task1_images';
/** The admin panel keeps charts under this too (src/lib/task1Chart.ts MAX_BYTES). */
const MAX_CHART_BYTES = 850_000;

type Status = 'reading' | 'pending' | 'needs_image' | 'published' | 'skipped' | 'duplicate' | 'not_question' | 'failed';

interface InboxItem {
  status: Status;
  task: 'task1' | 'task2' | 'none';
  question: string;
  visual: Visual;
  note: string;
  /** The chart as it will be saved: redrawn, or the admin's own picture. */
  chart?: string;
  thumb?: string;
  chartSource?: 'redrawn' | 'admin';
  source: { chatId: string; messageId: number; link: string };
  review?: { chatId: string; buttonMessageId: number; buttonHtml: string };
  bankId?: string;
}

// ── Telegram shapes (only what is read here) ────────────────────────────────

interface PhotoSize { file_id: string; width: number; height: number; file_size?: number }
interface TgPost {
  message_id: number;
  chat: { id: number; type: string; title?: string };
  from?: { id: number };
  text?: string;
  caption?: string;
  photo?: PhotoSize[];
  document?: { file_id: string; mime_type?: string; file_size?: number };
  reply_to_message?: { message_id: number };
}
interface InboxCallback { id: string; from: { id: number }; data?: string; message?: { message_id: number; chat: { id: number } } }
export interface InboxUpdate { channel_post?: TgPost; message?: TgPost; callback_query?: InboxCallback }

// ── Helpers ──────────────────────────────────────────────────────────────────

const bot = botApi('TELEGRAM_TOKEN');
const { tg, tgUpload, download } = bot;

const channelId = () => (process.env.QUESTION_CHANNEL_ID ?? '').trim();

/**
 * Where previews go: QUESTION_REVIEW_CHAT_ID, or else CHAT_ID, the chat
 * @writeready_bot already sends crash reports to (api/report.ts).
 */
export function reviewChatId(): string {
  return (process.env.QUESTION_REVIEW_CHAT_ID ?? '').trim() || (process.env.CHAT_ID ?? '').trim();
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * A press or a reply counts only in the review chat, and only from the admin:
 * in a private chat with the bot that is the chat itself; in a group, someone
 * in TELEGRAM_ADMIN_IDS.
 */
export function inboxAllowed(chatId: number | string | undefined, fromId: number | string | undefined): boolean {
  const chat = reviewChatId();
  if (!chat || chatId === undefined || fromId === undefined || !same(String(chatId), chat)) return false;
  const admins = (process.env.TELEGRAM_ADMIN_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  return same(String(fromId), chat) || admins.includes(String(fromId));
}

/** For finding the same question again: letters and digits only, lower case. */
export function sameKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** A link the admin can open: t.me/c/<id>/<post> for a private channel they are in. */
function postLink(chatId: number, messageId: number): string {
  const id = String(chatId).replace(/^-100/, '');
  return `https://t.me/c/${id}/${messageId}`;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

/** The post's picture: the largest size of a photo, or an image sent as a file. */
function pictureOf(post: TgPost): { fileId: string; mime: ImageType } | null {
  if (post.photo?.length) {
    const best = [...post.photo].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return { fileId: best.file_id, mime: 'image/jpeg' };
  }
  const mime = post.document?.mime_type as ImageType | undefined;
  if (post.document && mime && IMAGE_TYPES.includes(mime)) return { fileId: post.document.file_id, mime };
  return null;
}

const say = (text: string) => {
  const chat = reviewChatId();
  return chat ? tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true }).catch((e) => console.error('inbox: could not message the admin:', e)) : Promise.resolve();
};

const VISUAL_LABEL: Record<Visual, string> = {
  line: 'line graph', bar: 'bar chart', pie: 'pie chart', table: 'table', mixed: 'mixed chart',
  diagram: 'diagram', map: 'map', process: 'process', none: 'no picture',
};

// ── Duplicates ───────────────────────────────────────────────────────────────

/** Whether the question is in the bank already, or waiting in the inbox (not counting `except`). */
async function isDuplicate(task: 'task1' | 'task2', question: string, except?: string): Promise<'bank' | 'inbox' | null> {
  const key = sameKey(question);
  if (!key) return null;
  const bank = await db().collection(task === 'task1' ? TASK1 : TASK2).select('report').get();
  if (bank.docs.some((d) => sameKey(String(d.get('report') ?? '')) === key)) return 'bank';
  const waiting = await db().collection(INBOX).where('status', 'in', ['pending', 'needs_image']).select('question', 'task').get();
  if (waiting.docs.some((d) => d.id !== except && d.get('task') === task && sameKey(String(d.get('question') ?? '')) === key)) return 'inbox';
  return null;
}

// ── A post in the channel ────────────────────────────────────────────────────

export async function handleChannelPost(post: TgPost, ask: () => AskModel): Promise<void> {
  const expected = channelId();
  if (!expected) {
    // Not set up yet: tell the admin which id to use, so they need not look it up.
    await say(`📥 A post came in from the channel <b>${esc(post.chat.title ?? 'untitled')}</b>.\nTo take questions from it, add <code>QUESTION_CHANNEL_ID=${post.chat.id}</code> in Vercel and redeploy.`);
    return;
  }
  if (String(post.chat.id) !== expected) return;

  const picture = pictureOf(post);
  const text = (post.caption ?? post.text ?? '').trim();
  if (!picture && text.length < 30) return; // a sticker, a "hello", a lone link

  // Claim the post first: Telegram sends an update again when the reply is slow.
  const id = `${String(post.chat.id).replace('-', 'm')}_${post.message_id}`;
  const ref = db().collection(INBOX).doc(id);
  const source = { chatId: String(post.chat.id), messageId: post.message_id, link: postLink(post.chat.id, post.message_id) };
  try {
    await ref.create({ status: 'reading', source, createdAt: FieldValue.serverTimestamp() });
  } catch {
    return;
  }

  let read: ReadPost;
  try {
    const image = picture ? { data: await download(picture.fileId), mime: picture.mime } : undefined;
    read = await readPost({ image, text }, ask());
  } catch (e) {
    console.error(`inbox: could not read post ${id}:`, e);
    await ref.set({ status: 'failed', error: String(e instanceof ReadError ? e.message : e).slice(0, 300) }, { merge: true });
    await say(`⚠️ Could not read <a href="${source.link}">this post</a>${e instanceof ReadError ? `: ${esc(e.message)}` : ''}. Forward it to the channel again to retry.`);
    return;
  }

  if (read.task === 'none' || !read.question) {
    await ref.set({ status: 'not_question', task: 'none', question: '' }, { merge: true });
    await say(`🤷 <a href="${source.link}">This post</a> has no IELTS Writing question in it, so it was skipped.`);
    return;
  }

  await offerQuestion(id, source, read);

  // The same post's Task 2, as an inbox item of its own with its own preview.
  if (read.alsoTask2) {
    const id2 = `${id}_t2`;
    try {
      await db().collection(INBOX).doc(id2).create({ status: 'reading', source, createdAt: FieldValue.serverTimestamp() });
    } catch {
      return;
    }
    await offerQuestion(id2, source, { task: 'task2', question: read.alsoTask2, visual: 'none', canRedraw: false, panels: [], note: '', alsoTask2: '' });
  }
}

/** Saves one question read from a post (already claimed as `id`) and sends its preview, or says it is a duplicate. */
async function offerQuestion(id: string, source: InboxItem['source'], read: ReadPost): Promise<void> {
  if (read.task === 'none') return;
  const ref = db().collection(INBOX).doc(id);
  const dup = await isDuplicate(read.task, read.question, id);
  if (dup) {
    await ref.set({ status: 'duplicate', task: read.task, question: read.question }, { merge: true });
    await say(`♻️ Already ${dup === 'bank' ? 'in the bank' : 'waiting for you above'}, so skipped:\n<i>${esc(read.question.slice(0, 300))}</i>`);
    return;
  }

  const item: InboxItem = {
    status: read.task === 'task2' ? 'pending' : 'needs_image',
    task: read.task,
    question: read.question,
    visual: read.visual,
    note: read.note,
    source,
  };
  if (read.task === 'task1' && read.canRedraw) {
    try {
      const { full, thumb } = drawChart(read.panels);
      Object.assign(item, { chart: full, thumb, chartSource: 'redrawn', status: 'pending' });
    } catch (e) {
      console.error(`inbox: could not draw the chart of ${id}:`, e);
      item.note = [item.note, 'The chart could not be drawn.'].filter(Boolean).join(' ');
    }
  }
  await ref.set({ ...item, panels: read.panels, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await sendPreview(id, item);
}

// ── The preview ──────────────────────────────────────────────────────────────

const buttons = (id: string, canPublish: boolean) => ({
  inline_keyboard: [[
    ...(canPublish ? [{ text: '✅ Publish', callback_data: `qin:p:${id}` }] : []),
    { text: '⏭ Skip', callback_data: `qin:s:${id}` },
  ]],
});

export function previewHtml(item: InboxItem): string {
  const lines: string[] = [];
  if (item.task === 'task2') {
    lines.push('<b>📥 New Task 2 question</b>');
  } else if (item.status === 'needs_image') {
    lines.push(`<b>🖼 New Task 1 question: it needs a picture</b>`);
    lines.push(item.visual === 'diagram' || item.visual === 'map' || item.visual === 'process'
      ? `A ${VISUAL_LABEL[item.visual]} can't be redrawn automatically.`
      : 'The chart could not be read well enough to redraw.');
  } else {
    lines.push(`<b>📥 New Task 1 question</b> · ${VISUAL_LABEL[item.visual]} · ${item.chartSource === 'admin' ? 'your picture' : 'redrawn above'}`);
  }
  lines.push('', esc(item.question));
  if (item.note) lines.push('', `⚠️ <i>${esc(item.note)}</i>`);
  lines.push('', `<a href="${item.source.link}">Original post</a>`);
  if (item.status === 'needs_image') {
    lines.push('↩️ Reply to this message with your own picture of it to publish it.');
  } else {
    lines.push(item.task === 'task1'
      ? '↩️ Reply with a picture to use it as the chart, or with text to change the question.'
      : '↩️ Reply with text to change the question.');
  }
  return lines.join('\n');
}

async function sendPreview(id: string, item: InboxItem): Promise<void> {
  const chatId = reviewChatId();
  if (!chatId) {
    console.error('inbox: neither QUESTION_REVIEW_CHAT_ID nor CHAT_ID is set; the question waits in question_inbox');
    return;
  }
  let replyTo: number | undefined;
  if (item.chart) {
    const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(item.chart);
    if (m) {
      const sent = await tgUpload<{ message_id: number }>(
        'sendPhoto',
        { chat_id: chatId, caption: item.chartSource === 'admin' ? 'Your picture' : 'Redrawn chart — check the numbers against the original' },
        { field: 'photo', name: `chart-${id}.${m[1] === 'image/png' ? 'png' : 'jpg'}`, type: m[1], data: Buffer.from(m[2], 'base64') },
      );
      replyTo = sent.message_id;
    }
  }
  const html = previewHtml(item);
  const sent = await tg<{ message_id: number }>('sendMessage', {
    chat_id: chatId,
    text: html,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {}),
    reply_markup: buttons(id, item.status === 'pending'),
  });
  await db().collection(INBOX).doc(id).set({
    review: { chatId: String(chatId), buttonMessageId: sent.message_id, buttonHtml: html },
  }, { merge: true });
}

/** Rewrites a preview with what happened and takes its buttons away. */
async function closePreview(chatId: number | string, messageId: number, html: string | undefined, label: string): Promise<void> {
  try {
    if (html) {
      await tg('editMessageText', { chat_id: chatId, message_id: messageId, text: `${html}\n\n<b>${esc(label)}</b>`, parse_mode: 'HTML', disable_web_page_preview: true });
    } else {
      await tg('editMessageReplyMarkup', { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } });
    }
  } catch (e) {
    if (!(e instanceof TelegramError && e.code === 400)) console.error('inbox: could not update the preview:', e);
  }
}

// ── Publish / Skip ───────────────────────────────────────────────────────────

export function readInboxPress(data: string | undefined): { action: 'publish' | 'skip'; id: string } | null {
  const m = /^qin:([ps]):([\w-]{1,80})$/.exec(data ?? '');
  return m ? { action: m[1] === 'p' ? 'publish' : 'skip', id: m[2] } : null;
}

type Outcome = { label: string };

async function applyPress(action: 'publish' | 'skip', id: string): Promise<Outcome> {
  const store = db();
  const ref = store.collection(INBOX).doc(id);
  return store.runTransaction(async (tx): Promise<Outcome> => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { label: '⚠️ This question is no longer in the inbox' };
    const item = snap.data() as InboxItem;
    if (item.status === 'published') return { label: '✅ Already published' };
    if (item.status === 'skipped') return { label: '⏭ Already skipped' };
    if (item.status !== 'pending' && item.status !== 'needs_image') return { label: `⚠️ ${item.status}` };
    const now = FieldValue.serverTimestamp();
    if (action === 'skip') {
      tx.set(ref, { status: 'skipped', updatedAt: now }, { merge: true });
      return { label: '⏭ Skipped' };
    }
    if (item.status !== 'pending' || (item.task === 'task1' && !item.chart)) return { label: '🖼 Reply with a picture first' };

    const collection = item.task === 'task1' ? TASK1 : TASK2;
    // The same check Admin → Prompts makes, in case it was added there meanwhile.
    const same = await tx.get(store.collection(collection).where('report', '==', item.question).limit(1));
    if (!same.empty) {
      tx.set(ref, { status: 'duplicate', updatedAt: now }, { merge: true });
      return { label: '♻️ Already in the bank, so not added again' };
    }
    const bankRef = store.collection(collection).doc();
    tx.create(bankRef, item.task === 'task1'
      ? { report: item.question, thumb: item.thumb ?? '', createdAt: new Date(), source: 'telegram' }
      : { report: item.question, createdAt: new Date(), source: 'telegram' });
    if (item.task === 'task1') tx.set(store.collection(CHARTS).doc(bankRef.id), { data: item.chart, updatedAt: new Date() });
    // Students' browsers fetch the prompt list again (src/lib/promptCache.ts).
    tx.set(store.collection('config').doc('featureFlags'), { promptsVersion: String(Date.now()) }, { merge: true });
    tx.set(ref, { status: 'published', bankId: bankRef.id, publishedAt: now, updatedAt: now, chart: FieldValue.delete(), thumb: FieldValue.delete() }, { merge: true });
    return { label: '✅ Published · students get it now' };
  });
}

async function handlePress(cb: InboxCallback): Promise<boolean> {
  const press = readInboxPress(cb.data);
  if (!press) return false;
  const answer = (text: string) => tg('answerCallbackQuery', { callback_query_id: cb.id, text }).catch(() => {});
  const chatId = cb.message?.chat.id;
  if (!inboxAllowed(chatId, cb.from.id)) {
    console.error(`inbox: refused a press from ${cb.from.id} in chat ${chatId}`);
    await answer('Not allowed.');
    return true;
  }
  let outcome: Outcome;
  try {
    outcome = await applyPress(press.action, press.id);
  } catch (e) {
    console.error(`inbox: ${press.action} on ${press.id} failed:`, e);
    await answer('Something went wrong. Try again.');
    return true;
  }
  const snap = await db().collection(INBOX).doc(press.id).get().catch(() => null);
  const html = snap?.exists ? snap.get('review.buttonHtml') : undefined;
  if (cb.message && !outcome.label.startsWith('🖼')) await closePreview(cb.message.chat.id, cb.message.message_id, typeof html === 'string' ? html : undefined, outcome.label);
  await answer(outcome.label);
  return true;
}

// ── A reply to a preview: a new picture or new wording ──────────────────────

async function handleReply(message: TgPost): Promise<boolean> {
  const admin = reviewChatId();
  const replyTo = message.reply_to_message?.message_id;
  if (!admin || !replyTo || !inboxAllowed(message.chat.id, message.from?.id)) return false;
  const found = await db().collection(INBOX).where('review.buttonMessageId', '==', replyTo).limit(5).get();
  const doc = found.docs.find((d) => d.get('review.chatId') === admin);
  if (!doc) return false;
  const item = doc.data() as InboxItem;
  if (item.status !== 'pending' && item.status !== 'needs_image') {
    await say('That question is already published or skipped.');
    return true;
  }

  const picture = pictureOf(message);
  const text = (message.caption ?? message.text ?? '').trim();
  const update: Partial<InboxItem> = {};
  if (picture) {
    if (item.task !== 'task1') {
      await say('A Task 2 question has no picture. Reply with text to change the question.');
      return true;
    }
    const data = await download(picture.fileId);
    if (data.length > MAX_CHART_BYTES) {
      await say('That picture is too big to store. Send it as a photo (not a file) so Telegram makes it smaller.');
      return true;
    }
    const { full, thumb } = pictureToChart(data, picture.mime);
    Object.assign(update, { chart: full, thumb, chartSource: 'admin', status: 'pending' });
  }
  // A picture's caption, or a text reply, is the new wording.
  if (text) {
    if (text.length < 20) {
      await say('That is too short for a question. Reply with the whole question text.');
      return true;
    }
    update.question = text;
    const dup = await isDuplicate(item.task as 'task1' | 'task2', text, doc.id);
    if (dup) {
      await say(`♻️ That wording is already ${dup === 'bank' ? 'in the bank' : 'waiting in another preview'}.`);
      return true;
    }
  }
  if (!Object.keys(update).length) return true;

  const next = { ...item, ...update };
  await doc.ref.set({ ...update, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await closePreview(admin, replyTo, item.review?.buttonHtml, '↪️ Updated: see the new preview below');
  await sendPreview(doc.id, next);
  return true;
}

// ── Entry point ──────────────────────────────────────────────────────────────

/**
 * Handles an update sent to @writeready_bot and says whether it was the
 * inbox's. Anything else (someone writing to the bot) is ignored.
 */
export async function handleInboxUpdate(update: InboxUpdate, ask: () => AskModel): Promise<boolean> {
  if (update.channel_post) {
    await handleChannelPost(update.channel_post, ask);
    return true;
  }
  if (update.callback_query && readInboxPress(update.callback_query.data)) return handlePress(update.callback_query);
  if (update.message?.reply_to_message) return handleReply(update.message);
  return false;
}
