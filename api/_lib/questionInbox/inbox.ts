import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../db.js';
import { timingSafeEqual } from 'crypto';
import { botApi, esc, TelegramError } from '../telegramApi.js';
import { drawChart, pictureToChart } from './chart.js';
import { peekPost, readKey, readPost, ReadError, type AskModel, type ReadPost, type Visual } from './read.js';
import { overLimit, readActiveLimit, sameKey } from '../questionPoolRules.js';
import { layoutTask2 } from '../questionLayout.js';
import { publishToReportsSite, readExam, sourceOf, SOURCE_LABEL, type Exam, type Provider, type Source } from './reportsSite.js';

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
 *      the numbers. A picture is first only looked at for its question, by the
 *      cheap model; the numbers are read only when the bank does not have it.
 *   2. A chart is redrawn in WriteReady's style (./chart.ts), so the bank never
 *      holds another channel's picture with its name and watermark on it.
 *   3. A question already waiting here is skipped. One already in the bank still
 *      gets a preview: publishing marks it as appeared again (`appearedAt`), so
 *      it is recent for students and back from the archive, without a copy.
 *      One that is only alike (other years, a word changed) still gets a
 *      preview, with the alike question shown above the buttons.
 *   4. It waits in question_inbox and a preview goes to the admin's chat
 *      with @writeready_bot (reviewChatId) with ✅ Publish / ⏭ Skip.
 *
 * The preview's publish buttons say where the exam was taken (IDP, British
 * Council, both, not sure). One tap saves the question to the bank and to
 * reports.writeready.uz (./reportsSite.ts) with the post's date and city.
 *
 * Publish saves it to the bank the way Admin → Prompts does: task1_reports or
 * task2_reports (active, with `archived: false`; see questionPoolRules.ts), the chart in task1_images, and a new promptsVersion so
 * students' browsers fetch the list again (src/lib/promptCache.ts).
 *
 * The admin can reply to a preview: with a picture to use it as the chart
 * (the only way a diagram, map or process gets one), or with text to replace
 * the question. A new preview follows.
 */

const INBOX = 'question_inbox';
const TASK1 = 'task1_reports';
const TASK2 = 'task2_reports';
const CHARTS = 'task1_images';
/** Running total of what reading posts has cost: bot_costs/question_inbox. Only api/ touches it. */
const COSTS = 'bot_costs';
/** What the AI answered for a post, so the same post is never paid for twice: bot_reads/{readKey}. */
const READS = 'bot_reads';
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
  chartSource?: 'redrawn' | 'admin' | 'bank';
  source: { chatId: string; messageId: number; link: string };
  review?: { chatId: string; buttonMessageId: number; buttonHtml: string };
  bankId?: string;
  /** The closest question already in the bank or the inbox, when it is alike but not the same. */
  similar?: Similar | null;
  /** For the reports site; missing on items made before it was added. */
  exam?: Exam;
  essayType?: string;
  themes?: string[];
  /** Which channel the reports site credits; the preview's button changes it. */
  origin?: Source;
  /** The bank already has it (as bankId), so publishing records that it appeared again. */
  inBank?: boolean;
  /** Set once the reports site has it. */
  onSite?: boolean;
  /** The AI's price for reading the post this came from. */
  costUsd?: number | null;
}

interface Similar { where: 'bank' | 'inbox'; question: string; percent: number }

// ── Telegram shapes (only what is read here) ────────────────────────────────

interface PhotoSize { file_id: string; file_unique_id?: string; width: number; height: number; file_size?: number }
interface TgPost {
  message_id: number;
  chat: { id: number; type: string; title?: string };
  from?: { id: number };
  text?: string;
  caption?: string;
  photo?: PhotoSize[];
  document?: { file_id: string; file_unique_id?: string; mime_type?: string; file_size?: number };
  reply_to_message?: { message_id: number };
  /** Set by Telegram on a forwarded post. */
  forward_origin?: { type?: string; chat?: { username?: string } };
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
function inboxAllowed(chatId: number | string | undefined, fromId: number | string | undefined): boolean {
  const chat = reviewChatId();
  if (!chat || chatId === undefined || fromId === undefined || !same(String(chatId), chat)) return false;
  const admins = (process.env.TELEGRAM_ADMIN_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  return same(String(fromId), chat) || admins.includes(String(fromId));
}

/** A link the admin can open: t.me/c/<id>/<post> for a private channel they are in. */
function postLink(chatId: number, messageId: number): string {
  const id = String(chatId).replace(/^-100/, '');
  return `https://t.me/c/${id}/${messageId}`;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

/** The post's picture: the largest size of a photo, or an image sent as a file. */
function pictureOf(post: TgPost): { fileId: string; uniqueId?: string; mime: ImageType } | null {
  if (post.photo?.length) {
    const best = [...post.photo].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return { fileId: best.file_id, uniqueId: best.file_unique_id, mime: 'image/jpeg' };
  }
  const mime = post.document?.mime_type as ImageType | undefined;
  if (post.document && mime && IMAGE_TYPES.includes(mime)) return { fileId: post.document.file_id, uniqueId: post.document.file_unique_id, mime };
  return null;
}

/**
 * A short notice in the review chat. Silent by default (no phone buzz): these
 * are logs of what happened, not something to act on. The setup hint is loud.
 */
const say = (text: string, loud = false) => {
  const chat = reviewChatId();
  return chat
    ? tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: !loud }).catch((e) => console.error('inbox: could not message the admin:', e))
    : Promise.resolve();
};

const VISUAL_LABEL: Record<Visual, string> = {
  line: 'line graph', bar: 'bar chart', pie: 'pie chart', table: 'table', mixed: 'mixed chart',
  diagram: 'diagram', map: 'map', process: 'process', none: 'no picture',
};

// ── Duplicates ───────────────────────────────────────────────────────────────

/**
 * Sentences every question of a kind carries, so they say nothing about which
 * question it is. Taken out before two questions are compared.
 */
const BOILERPLATE = [
  /you should spend about \d+ minutes on this task\.?/g,
  /summari[sz]e the information by selecting and reporting the main features,? and make comparisons where relevant\.?/g,
  /write at least \d+ words\.?/g,
  /give reasons for your answer and include any relevant examples from your own knowledge or experience\.?/g,
  /to what extent do you agree or disagree( with this (opinion|statement|view))?\??/g,
  /discuss both (these )?views and give your (own )?opinion\.?/g,
  /do (you think )?(the )?advantages outweigh (the )?disadvantages\??/g,
];

/** Small words and words nearly every question uses. */
const COMMON = new Set((
  'the and for are that this with from have has had its their they them these those which what who how why when where ' +
  'some many more most other than then there into over under about such been being was were will would should could can ' +
  'not but also any all each very own one two your you our it is in on of to a an as at by or be do does did ' +
  'below above shows show shown given gives give information graph graphs chart charts table tables diagram diagrams map maps ' +
  'pie bar line lines figure figures illustrates illustrate compares compare provides provide presents present describes ' +
  'people person think believe some others opinion view views agree disagree extent reasons answer examples'
).split(' '));

/** The words that make a question this question, with a plural "s" taken off. */
function contentWords(text: string): Set<string> {
  let t = text.toLowerCase();
  for (const sentence of BOILERPLATE) t = t.replace(sentence, ' ');
  const words = t.replace(/[^a-z0-9]+/g, ' ').split(' ')
    .filter((w) => w.length > 2 && !COMMON.has(w))
    .map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
  return new Set(words);
}

/** How alike two questions are, 0 to 1: the share of their own words they have in common. */
function likeness(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return (2 * shared) / (a.size + b.size);
}

/** From this likeness on, a question is shown to the admin as alike. */
const ALIKE = 0.6;

type Match = { where: 'bank' | 'inbox'; exact: boolean; question: string; score: number; bankId?: string };

/**
 * The question closest to this one in the bank or waiting in the inbox (not
 * counting `except`): the same one, or else the most alike from ALIKE on.
 * No AI: the words are compared here, on the reads the exact check made anyway.
 */
async function findMatch(task: 'task1' | 'task2', question: string, except?: string): Promise<Match | null> {
  const key = sameKey(question);
  if (!key) return null;
  const words = contentWords(question);
  const bank = await db().collection(task === 'task1' ? TASK1 : TASK2).select('report').get();
  const waiting = await db().collection(INBOX).where('status', 'in', ['pending', 'needs_image']).select('question', 'task').get();
  const others: { where: 'bank' | 'inbox'; question: string; bankId?: string }[] = [
    ...bank.docs.map((d) => ({ where: 'bank' as const, question: String(d.get('report') ?? ''), bankId: d.id })),
    ...waiting.docs
      .filter((d) => d.id !== except && d.get('task') === task)
      .map((d) => ({ where: 'inbox' as const, question: String(d.get('question') ?? '') })),
  ];
  let best: Match | null = null;
  for (const other of others) {
    if (sameKey(other.question) === key) return { ...other, exact: true, score: 1 };
    const score = likeness(words, contentWords(other.question));
    if (score >= ALIKE && (!best || score > best.score)) best = { ...other, exact: false, score };
  }
  return best;
}

const toSimilar = (m: Match | null): Similar | null =>
  m && !m.exact ? { where: m.where, question: m.question, percent: Math.round(m.score * 100) } : null;

// ── What it costs ────────────────────────────────────────────────────────────

/** Adds one read to the running total. A failure only leaves the total short. */
async function addCost(usd: number | null | undefined): Promise<void> {
  if (!usd) return;
  await db().collection(COSTS).doc('question_inbox')
    .set({ totalUsd: FieldValue.increment(usd), posts: FieldValue.increment(1) }, { merge: true })
    .catch((e) => console.error('inbox: could not add the cost:', e));
}

/** The lines under a published preview: this post's price and the total so far. '' when not known. */
async function costLines(usd: unknown): Promise<string> {
  if (typeof usd !== 'number') return '';
  const total = await db().collection(COSTS).doc('question_inbox').get().catch(() => null);
  const sum = total?.get('totalUsd');
  const lines = [`💵 AI cost of this post (both tasks together): $${usd.toFixed(3)}`];
  if (typeof sum === 'number') lines.push(`💰 All posts so far: $${sum.toFixed(3)} (${total?.get('posts')} posts)`);
  return `\n${lines.join('\n')}`;
}

/** The chart the bank holds for a Task 1, when it is a picture; '' for none, or a PDF. */
async function bankChart(bankId: string): Promise<string> {
  const data = String((await db().collection(CHARTS).doc(bankId).get()).get('data') ?? '');
  return data.startsWith('data:image/') ? data : '';
}

/**
 * Whether every question of the post is here already, so reading its chart
 * would be money for nothing. A bank Task 1 counts only with a usable chart.
 */
async function alreadyHave(read: ReadPost): Promise<boolean> {
  if (read.task === 'none' || !read.question) return false;
  const asked: ['task1' | 'task2', string][] = [[read.task, read.question]];
  if (read.alsoTask2) asked.push(['task2', read.alsoTask2]);
  for (const [task, question] of asked) {
    const match = await findMatch(task, question);
    if (!match?.exact) return false;
    if (task === 'task1' && match.bankId && !(await bankChart(match.bankId))) return false;
  }
  return true;
}

/**
 * Reads the post, or takes the answer kept from the last time this very post
 * came in (costUsd 0). Only answers that held a question are kept, so a post
 * that failed can be forwarded again to retry.
 */
async function readOnce(picture: ReturnType<typeof pictureOf>, text: string, ask: () => AskModel): Promise<ReadPost> {
  // A picture without Telegram's id cannot be recognised again.
  const ref = picture && !picture.uniqueId ? null : db().collection(READS).doc(readKey(text, picture?.uniqueId ?? ''));
  const kept = ref ? (await ref.get().catch(() => null))?.get('read') : undefined;
  if (typeof kept === 'string') return { ...(JSON.parse(kept) as ReadPost), costUsd: 0 };
  const image = picture ? { data: await download(picture.fileId), mime: picture.mime } : undefined;
  const model = ask();
  let looked = 0;
  if (image) {
    // A failed first look only means the full read happens, as it always did.
    const peek = await peekPost({ image, text }, model).catch((e) => {
      console.error('inbox: the first look failed:', e);
      return null;
    });
    looked = peek?.costUsd ?? 0;
    if (peek && (await alreadyHave(peek))) return peek;
  }
  const read = await readPost({ image, text }, model);
  if (ref && read.task !== 'none' && read.question) {
    await ref.set({ read: JSON.stringify(read), at: FieldValue.serverTimestamp() })
      .catch((e) => console.error('inbox: could not keep the answer:', e));
  }
  return typeof read.costUsd === 'number' ? { ...read, costUsd: read.costUsd + looked } : read;
}

// ── A post in the channel ────────────────────────────────────────────────────

async function handleChannelPost(post: TgPost, ask: () => AskModel): Promise<void> {
  const expected = channelId();
  if (!expected) {
    // Not set up yet: tell the admin which id to use, so they need not look it up.
    await say(`📥 A post came in from the channel <b>${esc(post.chat.title ?? 'untitled')}</b>.\nTo take questions from it, add <code>QUESTION_CHANNEL_ID=${post.chat.id}</code> in Vercel and redeploy.`, true);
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
    read = await readOnce(picture, text, ask);
  } catch (e) {
    console.error(`inbox: could not read post ${id}:`, e);
    await ref.set({ status: 'failed', error: String(e instanceof ReadError ? e.message : e).slice(0, 300) }, { merge: true });
    await say(`⚠️ Could not read <a href="${source.link}">this post</a>${e instanceof ReadError ? `: ${esc(e.message)}` : ''}. Forward it to the channel again to retry.`, true);
    return;
  }

  await addCost(read.costUsd);

  if (read.task === 'none' || !read.question) {
    await ref.set({ status: 'not_question', task: 'none', question: '' }, { merge: true });
    await say(`🤷 <a href="${source.link}">This post</a> has no IELTS Writing question in it, so it was skipped.`);
    return;
  }

  const origin = sourceOf(post.forward_origin);
  await offerQuestion(id, source, read, origin);

  // The same post's Task 2, as an inbox item of its own with its own preview.
  if (read.alsoTask2) {
    const id2 = `${id}_t2`;
    try {
      await db().collection(INBOX).doc(id2).create({ status: 'reading', source, createdAt: FieldValue.serverTimestamp() });
    } catch {
      return;
    }
    await offerQuestion(id2, source, { ...read, task: 'task2', question: read.alsoTask2, themes: read.alsoThemes, visual: 'none', canRedraw: false, panels: [], note: '', alsoTask2: '' }, origin);
  }
}

/** Saves one question read from a post (already claimed as `id`) and sends its preview, or says it is a duplicate. */
async function offerQuestion(id: string, source: InboxItem['source'], read: ReadPost, origin: Source): Promise<void> {
  if (read.task === 'none') return;
  const ref = db().collection(INBOX).doc(id);
  const asRead = read.task === 'task2' ? layoutTask2(read.question) : read.question;
  const match = await findMatch(read.task, asRead, id);
  const exam = readExam(read.examDate, read.examCity);
  const inBank = Boolean(match?.exact && match.where === 'bank');
  // A repeat keeps the bank's wording, which the admin has already approved.
  const question = inBank && match ? match.question : asRead;
  if (match?.exact && !inBank) {
    await ref.set({ status: 'duplicate', task: read.task, question }, { merge: true });
    await say(`♻️ Already waiting for you above, so skipped:\n<i>${esc(question.slice(0, 300))}</i>`);
    return;
  }

  const item: InboxItem = {
    status: read.task === 'task2' ? 'pending' : 'needs_image',
    task: read.task,
    question,
    visual: read.visual,
    note: read.note,
    source,
    similar: toSimilar(match),
    exam,
    essayType: read.essayType,
    themes: read.themes,
    inBank,
    ...(inBank ? { bankId: match?.bankId } : {}),
    origin,
    costUsd: read.costUsd ?? null,
  };
  // A repeat keeps the chart the bank already has. A PDF one can't be sent as a
  // photo or redrawn for the reports site, so it is read from the post instead.
  const kept = read.task === 'task1' && item.bankId ? await bankChart(item.bankId) : '';
  if (kept) {
    Object.assign(item, { chart: kept, chartSource: 'bank', status: 'pending' });
  } else if (read.task === 'task1' && read.canRedraw) {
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

const buttons = (id: string, canPublish: boolean, origin?: Source) => {
  const press = (text: string, code: string) => ({ text, callback_data: `qin:${code}:${id}` });
  return {
    inline_keyboard: [
      ...(canPublish ? [[press('✅ IDP', 'i'), press('✅ British Council', 'b')], [press('✅ Both', 'a'), press('✅ Not sure', 'n')]] : []),
      ...(origin ? [[press(`🔁 Source: ${SOURCE_LABEL[origin]}`, 'c')]] : []),
      [press('⏭ Skip', 's')],
    ],
  };
};

function previewHtml(item: InboxItem): string {
  const lines: string[] = [];
  if (item.task === 'task2') {
    lines.push(`<b>📥 ${item.inBank ? 'Task 2 question again' : 'New Task 2 question'}</b>`);
  } else if (item.status === 'needs_image') {
    lines.push(`<b>🖼 New Task 1 question: it needs a picture</b>`);
    lines.push(item.visual === 'diagram' || item.visual === 'map' || item.visual === 'process'
      ? `A ${VISUAL_LABEL[item.visual]} can't be redrawn automatically.`
      : 'The chart could not be read well enough to redraw.');
  } else {
    lines.push(`<b>📥 ${item.inBank ? 'Task 1 question again' : 'New Task 1 question'}</b> · ${VISUAL_LABEL[item.visual]} · ${item.chartSource === 'admin' ? 'your picture' : item.chartSource === 'bank' ? 'the chart in the bank' : 'redrawn above'}`);
  }
  lines.push('', esc(item.question));
  if (item.note) lines.push('', `⚠️ <i>${esc(item.note)}</i>`);
  if (item.similar) {
    lines.push('', `🔁 <b>Alike question ${item.similar.where === 'bank' ? 'in the bank' : 'waiting in another preview'}</b> (${item.similar.percent}% alike):`);
    lines.push(`<i>${esc(item.similar.question.slice(0, 400))}</i>`);
    lines.push('Publish if it is a different question, Skip if it is the same.');
  }
  if (item.exam) {
    lines.push('', `📅 ${item.exam.date}${item.exam.dateFromPost ? '' : ' (no date in the post, today is used)'} · 📍 ${esc(item.exam.city || 'city not said')}`);
  }
  if (item.origin) lines.push(`🔗 Source: ${SOURCE_LABEL[item.origin]}`);
  if (item.inBank) lines.push('♻️ Already in the bank: publishing marks it as appeared again for students and adds it to the reports site.');
  if (item.status === 'pending') lines.push('<b>Where was this exam?</b> A tap publishes it.');
  lines.push('', `<a href="${item.source.link}">Original post</a>`);
  if (item.status === 'needs_image') {
    lines.push('↩️ Reply to this message with your own picture of it to publish it.');
  } else {
    lines.push(item.task === 'task1'
      ? item.inBank
        ? '↩️ Reply with text to change the question. A new picture would go to the reports site only.'
        : '↩️ Reply with a picture to use it as the chart, or with text to change the question.'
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
        { chat_id: chatId, caption: item.chartSource === 'admin' ? 'Your picture' : item.chartSource === 'bank' ? 'The chart in the bank' : 'Redrawn chart — check the numbers against the original' },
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
    reply_markup: buttons(id, item.status === 'pending', item.origin),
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

// ── The source button ────────────────────────────────────────────────────────

const SOURCE_ORDER: Source[] = ['cdi_report', 'tushgan_writing', 'own', 'other'];

/** Moves a waiting question on to the next source and rewrites its preview. */
async function handleSourcePress(cb: InboxCallback, id: string): Promise<void> {
  const ref = db().collection(INBOX).doc(id);
  const item = (await ref.get()).data() as InboxItem | undefined;
  const open = item && cb.message && (item.status === 'pending' || item.status === 'needs_image' || ((item.status === 'published' || item.status === 'duplicate') && item.exam && !item.onSite));
  if (!item || !cb.message || !open) {
    await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'This question is already done.' }).catch(() => {});
    return;
  }
  const origin = SOURCE_ORDER[(SOURCE_ORDER.indexOf(item.origin ?? 'other') + 1) % SOURCE_ORDER.length];
  const next = { ...item, origin };
  const html = previewHtml(next);
  await ref.set({ origin, review: { ...item.review, buttonHtml: html } }, { merge: true });
  await tg('editMessageText', {
    chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: html, parse_mode: 'HTML',
    disable_web_page_preview: true, reply_markup: buttons(id, item.status !== 'needs_image', origin),
  }).catch((e) => console.error('inbox: could not change the source:', e));
  await tg('answerCallbackQuery', { callback_query_id: cb.id, text: `Source: ${SOURCE_LABEL[origin]}` }).catch(() => {});
}

// ── Publish / Skip ───────────────────────────────────────────────────────────

/** "p" is the single Publish button of previews sent before the provider buttons. */
const PRESS_PROVIDERS: Record<string, Provider[]> = { i: ['idp'], b: ['bc'], a: ['idp', 'bc'], n: [], p: [] };

function readInboxPress(data: string | undefined): { action: 'publish' | 'skip' | 'source'; providers: Provider[]; id: string } | null {
  const m = /^qin:([ibanpsc]):([\w-]{1,80})$/.exec(data ?? '');
  return m ? { action: m[1] === 's' ? 'skip' : m[1] === 'c' ? 'source' : 'publish', providers: PRESS_PROVIDERS[m[1]] ?? [], id: m[2] } : null;
}

type Outcome = { label: string; publishedTo?: string };

const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v && typeof v.toMillis === 'function' ? (v.toMillis() as number) : undefined);

/** The day a repeat appeared: the exam's (Tashkent), or now for an item without one. */
const appearedOn = (exam: Exam | undefined) => (exam ? new Date(`${exam.date}T00:00:00+05:00`) : new Date());

async function applyPress(action: 'publish' | 'skip', id: string): Promise<Outcome> {
  const store = db();
  const ref = store.collection(INBOX).doc(id);
  // A preview sent before bankId was kept: find the bank's copy the way the post
  // was matched, since its spacing may differ from this item's.
  const early = action === 'publish' ? ((await ref.get()).data() as InboxItem | undefined) : undefined;
  const match = early?.inBank && !early.bankId && early.task !== 'none' ? await findMatch(early.task, early.question, id) : null;
  // Only the same question: an alike one is not a repeat.
  const older = match?.exact ? match.bankId : undefined;
  return store.runTransaction(async (tx): Promise<Outcome> => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { label: '⚠️ This question is no longer in the inbox' };
    const item = snap.data() as InboxItem;
    if (item.status === 'published') return { label: '✅ Already published' };
    if (item.status === 'skipped') return { label: '⏭ Already skipped' };
    if (item.status === 'duplicate') return { label: '♻️ Already in the bank' };
    if (item.status !== 'pending' && item.status !== 'needs_image') return { label: `⚠️ ${item.status}` };
    const now = FieldValue.serverTimestamp();
    if (action === 'skip') {
      tx.set(ref, { status: 'skipped', updatedAt: now }, { merge: true });
      return { label: '⏭ Skipped' };
    }
    if (item.status !== 'pending' || (item.task === 'task1' && !item.chart)) return { label: '🖼 Reply with a picture first' };

    const collection = item.task === 'task1' ? TASK1 : TASK2;
    // A preview made before questions were set out in paragraphs is set out here.
    const wording = item.task === 'task2' ? layoutTask2(item.question) : item.question;
    // In the bank already, found when the post was read or added there since:
    // the one copy is marked as appeared again instead of adding a second.
    const knownId = item.inBank ? item.bankId ?? older : undefined;
    const known = knownId ? await tx.get(store.collection(collection).doc(knownId)) : null;
    const found = known?.exists ? known : (await tx.get(store.collection(collection).where('report', '==', wording).limit(1))).docs[0];
    if (found) {
      const seen = appearedOn(item.exam);
      const last = millis(found.get('appearedAt'));
      const archived = found.get('archived') === true;
      tx.update(found.ref, { appearedAt: last !== undefined && last > seen.getTime() ? new Date(last) : seen, archived: false });
      tx.set(store.collection('config').doc('featureFlags'), { promptsVersion: String(Date.now()) }, { merge: true });
      tx.set(ref, { status: 'duplicate', bankId: found.id, updatedAt: now }, { merge: true });
      return {
        label: `♻️ Already in the bank · marked as appeared again${archived ? ', back from the archive' : ''}`,
        // Back from the archive, it counts towards the active limit again.
        ...(archived ? { publishedTo: collection } : {}),
      };
    }
    const bankRef = store.collection(collection).doc();
    tx.create(bankRef, item.task === 'task1'
      ? { report: wording, thumb: item.thumb ?? '', createdAt: new Date(), archived: false, source: 'telegram' }
      : { report: wording, createdAt: new Date(), archived: false, source: 'telegram' });
    if (item.task === 'task1') tx.set(store.collection(CHARTS).doc(bankRef.id), { data: item.chart, updatedAt: new Date() });
    // Students' browsers fetch the prompt list again (src/lib/promptCache.ts).
    tx.set(store.collection('config').doc('featureFlags'), { promptsVersion: String(Date.now()) }, { merge: true });
    tx.set(ref, { status: 'published', bankId: bankRef.id, publishedAt: now, updatedAt: now, chart: FieldValue.delete(), thumb: FieldValue.delete() }, { merge: true });
    return { label: '✅ Published · students get it now', publishedTo: collection };
  });
}

/**
 * Admin → Prompts can cap the active questions per task (activePromptLimit).
 * A question published here counts too: archive the oldest unlocked ones that
 * no longer fit, the same as adding one in the admin panel does. A failure
 * only leaves the pool a little over the limit until the next add.
 */
async function keepToActiveLimit(collection: string): Promise<void> {
  const store = db();
  const flags = (await store.collection('config').doc('featureFlags').get()).data();
  const limit = readActiveLimit(flags);
  if (!limit) return;
  const snap = await store.collection(collection).where('archived', '==', false).get();
  const active = snap.docs.map((d) => ({ id: d.id, createdAt: millis(d.get('createdAt')), activatedAt: millis(d.get('activatedAt')), appearedAt: millis(d.get('appearedAt')), locked: d.get('locked') === true }));
  const extra = overLimit(active, limit);
  if (extra.length === 0) return;
  const batch = store.batch();
  for (const q of extra) batch.update(store.collection(collection).doc(q.id), { archived: true, archivedAt: new Date() });
  batch.set(store.collection('config').doc('featureFlags'), { promptsVersion: String(Date.now()) }, { merge: true });
  await batch.commit();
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
  if (press.action === 'source') {
    await handleSourcePress(cb, press.id);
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
  if (outcome.publishedTo) {
    await keepToActiveLimit(outcome.publishedTo).catch((e) => console.error('inbox: could not apply the active limit:', e));
  }
  if (press.action === 'publish') {
    try {
      outcome = { label: outcome.label + (await addToSite(press.id, press.providers)) };
    } catch (e) {
      // The buttons stay, so another tap tries the reports site again.
      console.error(`inbox: could not add ${press.id} to the reports site:`, e);
      await say(`⚠️ ${esc(outcome.label)}, but the reports site did not take it: ${esc(String(e).slice(0, 200))}\nTap the button again to retry.`, true);
      await answer('Reports site failed. Tap again.');
      return true;
    }
  }
  const snap = await db().collection(INBOX).doc(press.id).get().catch(() => null);
  const html = snap?.exists ? snap.get('review.buttonHtml') : undefined;
  const cost = press.action === 'publish' ? await costLines(snap?.get('costUsd')) : '';
  if (cb.message && !outcome.label.startsWith('🖼')) await closePreview(cb.message.chat.id, cb.message.message_id, typeof html === 'string' ? html : undefined, outcome.label + cost);
  await answer(outcome.label);
  return true;
}

/**
 * The reports site's half of a publish, after the bank's. Returns what to add
 * to the preview's label, '' when there is nothing to do (skipped, waiting for
 * a picture, already there, or an item from before the reports site).
 */
async function addToSite(id: string, providers: Provider[]): Promise<string> {
  const ref = db().collection(INBOX).doc(id);
  const snap = await ref.get();
  const item = snap.data() as (InboxItem & { publishedAt?: unknown }) | undefined;
  if (!item?.exam || item.onSite || (item.status !== 'published' && item.status !== 'duplicate')) return '';
  if (item.task === 'none') return '';
  // The bank publish takes the chart off the inbox item; a second try reads it back.
  let chart = item.chart;
  if (!chart && item.task === 'task1' && item.bankId) chart = (await db().collection(CHARTS).doc(item.bankId).get()).get('data');
  const siblingId = id.endsWith('_t2') ? id.slice(0, -3) : `${id}_t2`;
  const sibling = (await db().collection(INBOX).doc(siblingId).get()).data() as InboxItem | undefined;
  const result = await publishToReportsSite({
    siblingText: sibling?.question,
    inboxId: id,
    task: item.task,
    text: item.task === 'task2' ? layoutTask2(item.question) : item.question,
    visual: item.visual,
    essayType: item.essayType ?? '',
    themes: item.themes ?? [],
    chart,
    exam: item.exam,
    providers,
    source: item.origin,
  });
  await ref.set({ onSite: true }, { merge: true });
  return result === 'added' ? ' · on the reports site' : ' · the reports site already had it';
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
    update.question = item.task === 'task2' ? layoutTask2(text) : text;
    const match = await findMatch(item.task as 'task1' | 'task2', text, doc.id);
    if (match?.exact) {
      await say(`♻️ That wording is already ${match.where === 'bank' ? 'in the bank' : 'waiting in another preview'}.`);
      return true;
    }
    update.similar = toSimilar(match);
    update.inBank = false;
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
