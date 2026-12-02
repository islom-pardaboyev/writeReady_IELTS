import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { importTopic } from '../vocab/admin.js';
import type { Article } from '../vocab/article.js';
import { generateArticle } from './article.js';
import { readImage } from '../routes/blogImage.js';
import { LOCK_MINUTES, SESSION_HOURS, loggedIn, readSession, tryPassword, usernameAllowed, writeSession } from './auth.js';
import { GenerateError, TARGET, costOf, generateTopic, type AskModel, type GeneratedTopic, type Progress } from './generate.js';

/**
 * Vocabulary topics from @writeready_bot's private chat.
 *
 *   /start             username check (./auth.ts), then the admin password
 *   🤖 AI vocab builder  then a picture with the topic name as its caption
 *                      (or the name and the picture one after the other)
 *   🚪 Sign out         forgets the login: the next /start asks again
 *   /cancel            forgets a name or picture sent so far
 *
 * The AI writes the topic (./generate.ts) while one message in the chat shows
 * how far it has got. The picture becomes the cover and everything is saved
 * as a draft in vocab_topics: Admin -> Vocabulary shows it at once, students
 * only after the admin presses Publish there.
 *
 * The question inbox (../questionInbox) handles the same bot's channel posts
 * and its preview replies first; only private messages it leaves come here.
 */

const SITE = 'https://www.writeready.uz';
const JOBS = 'vocab_bot_jobs';
/** blog_images keeps a picture under this (api/_lib/routes/blogImage.ts). */
const MAX_COVER_BYTES = 450_000;
/** A picture may arrive bigger than that: it is shrunk to WebP before it is kept (toWebp). */
const MAX_SOURCE_BYTES = 10_000_000;
/** The panel's tints (src/pages/writing/admin/vocabulary/draft.ts TINTS), taken in turn. */
const TINTS = ['#CFE8D6', '#DCE3FB', '#E4DDFB', '#FBDDE0', '#FBEBD0', '#E3E5EC'];
/** How often the loader message is redrawn. Telegram allows about one edit a second per chat. */
const LOADER_EVERY_MS = 3000;

export const BUILDER = '🤖 AI vocab builder';
export const SIGN_OUT = '🚪 Sign out';
/** The two buttons under the message box once logged in. */
const MENU = { keyboard: [[{ text: BUILDER }], [{ text: SIGN_OUT }]], resize_keyboard: true, is_persistent: true };
const NO_MENU = { remove_keyboard: true };

interface PhotoSize { file_id: string; width: number; height: number; file_size?: number }
export interface VocabMessage {
  message_id: number;
  chat: { id: number; type: string };
  from?: { id: number; username?: string; is_bot?: boolean };
  text?: string;
  caption?: string;
  photo?: PhotoSize[];
  document?: { file_id: string; mime_type?: string; file_size?: number };
}

export interface VocabDeps {
  fs: Firestore;
  tg: <T = unknown>(method: string, body: Record<string, unknown>) => Promise<T>;
  download: (fileId: string) => Promise<Buffer>;
  /** Made only when a topic is really written, so a login never needs the AI key. */
  ask: () => AskModel;
  now?: () => number;
  /** For checks: how often the loader is redrawn. */
  loaderEveryMs?: number;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const HOW_TO = [
  `<b>${BUILDER}</b>`,
  '',
  'Send a picture with the topic name as its caption, e.g. a photo captioned <i>Work &amp; Careers</i>. The picture becomes the cover.',
  '',
  `The AI writes ${TARGET.words} words, ${TARGET.abc} ABC questions, a story, ${TARGET.exam} exam questions and a short reading article that uses the words, and saves the topic as a <b>draft</b>. Students see it only after you check it in the admin panel and press Publish there.`,
  '',
  '/cancel forgets a name or picture you sent.',
].join('\n');

/** The biggest size of a photo the bot will shrink, or an image sent as a file. */
function coverOf(m: VocabMessage): { fileId: string } | 'too_big' | null {
  if (m.photo?.length) {
    const fits = m.photo.filter((p) => (p.file_size ?? 0) <= MAX_SOURCE_BYTES).sort((a, b) => b.width * b.height - a.width * a.height);
    return fits[0] ? { fileId: fits[0].file_id } : 'too_big';
  }
  if (m.document && /^image\/(jpeg|png|webp)$/.test(m.document.mime_type ?? '')) {
    return (m.document.file_size ?? 0) <= MAX_SOURCE_BYTES ? { fileId: m.document.file_id } : 'too_big';
  }
  return null;
}

/**
 * The picture as a WebP data URL, like the admin panel's uploads (src/lib/blogImage.ts):
 * turned upright, at most 1600 px on its long side, and smaller than blog_images allows.
 * Null when it is not a picture sharp can read.
 */
async function toWebp(bytes: Buffer): Promise<string | null> {
  try {
    const { default: sharp } = await import('sharp');
    let out: Buffer | null = null;
    for (const quality of [82, 70, 58, 45]) {
      out = await sharp(bytes).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer();
      if (out.length <= MAX_COVER_BYTES) break;
    }
    return out && out.length <= MAX_COVER_BYTES ? `data:image/webp;base64,${out.toString('base64')}` : null;
  } catch {
    return null;
  }
}

const lockedFor = (until: number, now: number) => `🔒 Too many wrong passwords. Try again in ${Math.ceil((until - now) / 60_000)} min.`;

type Say = (html: string, extra?: Record<string, unknown>) => Promise<{ message_id: number } | undefined>;

/**
 * Handles a private message to @writeready_bot and says whether it was this
 * feature's. Group and channel messages are left alone.
 */
export async function handleVocabMessage(m: VocabMessage, deps: VocabDeps): Promise<boolean> {
  if (m.chat.type !== 'private' || !m.from || m.from.is_bot) return false;
  const { fs, tg } = deps;
  const now = (deps.now ?? Date.now)();
  const chatId = m.chat.id;
  const userId = m.from.id;
  const say: Say = (html, extra = {}) =>
    tg<{ message_id: number }>('sendMessage', { chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true, ...extra })
      .catch((e) => { console.error('vocab-bot: could not reply:', e); return undefined; });

  // Check 1: the username. Strangers learn nothing about what the bot does.
  if (!usernameAllowed(m.from.username)) {
    await say('This bot is only for the WriteReady team.', { reply_markup: NO_MENU });
    return true;
  }

  const text = (m.text ?? '').trim();
  const command = /^\/([a-z]+)(@\w+)?$/i.exec(text)?.[1]?.toLowerCase();
  const session = await readSession(fs, userId);

  if (command === 'logout' || text === SIGN_OUT) {
    await writeSession(fs, userId, { stage: 'none', expiresAt: 0, pendingName: null, pendingPhoto: null, building: false });
    await say('👋 Signed out. Your login is forgotten: press /start to sign in again.', { reply_markup: NO_MENU });
    return true;
  }

  // Check 2: the password. Sent as the message after /start (or after any message while logged out).
  if (session.stage === 'password' && text && !command && text !== BUILDER) {
    // Off the screen before anything else, also when it is wrong.
    await tg('deleteMessage', { chat_id: chatId, message_id: m.message_id }).catch(() => {});
    if (session.lockedUntil > now) {
      await say(lockedFor(session.lockedUntil, now));
      return true;
    }
    const result = await tryPassword(fs, userId, text, now);
    if (result.ok) {
      console.log(`vocab-bot: @${m.from.username} (${userId}) signed in`);
      await say(`✅ Signed in for ${SESSION_HOURS} hours. Press <b>${BUILDER}</b> to make a topic.`, { reply_markup: MENU });
    } else if (result.locked) {
      console.error(`vocab-bot: @${m.from.username} (${userId}) locked out after wrong passwords`);
      await say(`❌ Wrong password. Signing in is locked for ${LOCK_MINUTES} minutes.`);
    } else {
      await say(`❌ Wrong password. ${result.triesLeft} ${result.triesLeft === 1 ? 'try' : 'tries'} left.`);
    }
    return true;
  }

  if (!loggedIn(session, now)) {
    if (session.lockedUntil > now) {
      await say(lockedFor(session.lockedUntil, now), { reply_markup: NO_MENU });
      return true;
    }
    await writeSession(fs, userId, { stage: 'password', building: false, pendingName: null, pendingPhoto: null });
    await say(`${session.stage === 'in' ? '⌛ Your sign-in has ended.\n\n' : ''}🔐 Send the admin password. The message is deleted right away.`, { reply_markup: NO_MENU });
    return true;
  }

  // ── Signed in ──────────────────────────────────────────────────────────
  if (text === BUILDER) {
    await writeSession(fs, userId, { building: true, pendingName: null, pendingPhoto: null });
    await say(HOW_TO, { reply_markup: MENU });
    return true;
  }
  if (command === 'cancel') {
    await writeSession(fs, userId, { pendingName: null, pendingPhoto: null });
    await say('Forgotten.', { reply_markup: MENU });
    return true;
  }
  if (command || !session.building) {
    await say(`Signed in. Press <b>${BUILDER}</b> to make a topic, or <b>${SIGN_OUT}</b> to sign out.`, { reply_markup: MENU });
    return true;
  }

  const cover = coverOf(m);
  if (cover === 'too_big') {
    await say('That picture is too big to keep. Send it as a photo (not as a file) so Telegram makes it smaller.');
    return true;
  }
  const name = (m.caption ?? m.text ?? '').trim().replace(/\s+/g, ' ');
  if (name && (name.length < 2 || name.length > 60)) {
    await say('A topic name is 2 to 60 characters, e.g. <i>Work &amp; Careers</i>.');
    return true;
  }

  const photo = cover?.fileId ?? session.pendingPhoto ?? null;
  const topicName = name || session.pendingName || '';
  if (!photo || !topicName) {
    await writeSession(fs, userId, { pendingName: topicName || null, pendingPhoto: photo });
    await say(photo
      ? '🖼 Got the picture. Now send the topic name.'
      : `📝 Topic: <b>${esc(topicName)}</b>. Now send a picture for its cover.`);
    return true;
  }

  // Telegram sends an update again when the answer is slow; the first one claims it.
  try {
    await fs.collection(JOBS).doc(`${userId}_${m.message_id}`).create({ name: topicName, startedAt: FieldValue.serverTimestamp() });
  } catch {
    return true;
  }
  await writeSession(fs, userId, { pendingName: null, pendingPhoto: null });
  await makeTopic(topicName, photo, { ...deps, say, chatId });
  return true;
}

// ── The loader ─────────────────────────────────────────────────────────────

type Step = Progress['stage'] | 'article' | 'saving';
const STEPS: { key: Step; label: (p: Progress) => string }[] = [
  { key: 'thinking', label: () => 'Planning the topic' },
  { key: 'words', label: (p) => `Words ${Math.min(p.words, TARGET.words)}/${TARGET.words}` },
  { key: 'abc', label: (p) => `ABC questions ${Math.min(p.abc, TARGET.abc)}/${TARGET.abc}` },
  { key: 'stories', label: () => 'Story' },
  { key: 'exam', label: () => 'Exam questions' },
  { key: 'article', label: () => 'Reading article' },
  { key: 'saving', label: () => 'Saving to the database' },
];

/** About how far along, for the bar: the words are the longest part. */
function percentOf(step: Step, p: Progress): number {
  switch (step) {
    case 'thinking': return 5;
    case 'words': return 10 + Math.round((40 * Math.min(p.words, TARGET.words)) / TARGET.words);
    case 'abc': return 50 + Math.round((25 * Math.min(p.abc, TARGET.abc)) / TARGET.abc);
    case 'stories': return 78;
    case 'exam': return 82;
    case 'article': return 90;
    case 'saving': return 97;
  }
}

const SPIN = ['◐', '◓', '◑', '◒'];

/** The loader's text: a bar, the steps ticked off, and the time so far. */
export function loaderHtml(name: string, step: Step, p: Progress, seconds: number): string {
  const percent = percentOf(step, p);
  const filled = Math.round(percent / 10);
  const at = STEPS.findIndex((s) => s.key === step);
  const lines = STEPS.map((s, i) => `${i < at ? '✅' : i === at ? SPIN[seconds % SPIN.length] : '▫️'} ${esc(s.label(p))}`);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return [
    `⏳ <b>Making “${esc(name)}”</b>`,
    '',
    `${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)} ${percent}%`,
    '',
    ...lines,
    '',
    `<i>${clock} · usually 1–2 minutes</i>`,
  ].join('\n');
}

async function makeTopic(name: string, photoId: string, deps: VocabDeps & { say: Say; chatId: number }) {
  const { fs, tg, say, chatId } = deps;
  const started = Date.now();
  let step: Step = 'thinking';
  let progress: Progress = { stage: 'thinking', words: 0, abc: 0 };
  let shown = '';
  let drawing: Promise<unknown> = Promise.resolve();

  const sent = await say(loaderHtml(name, step, progress, 0));
  const loaderId = sent?.message_id;
  /** Redraws the loader when its text changed; never two edits at once. */
  const draw = () => {
    const html = loaderHtml(name, step, progress, Math.floor((Date.now() - started) / 1000));
    if (!loaderId || html === shown) return drawing;
    shown = html;
    drawing = drawing.then(() => tg('editMessageText', { chat_id: chatId, message_id: loaderId, text: html, parse_mode: 'HTML' }).catch(() => {}));
    return drawing;
  };
  const timer = setInterval(() => {
    void draw();
    void tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
  }, deps.loaderEveryMs ?? LOADER_EVERY_MS);
  void tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});

  /** The loader becomes the result, so the chat keeps one message per topic. */
  const finish = async (html: string, extra: Record<string, unknown> = {}) => {
    clearInterval(timer);
    await drawing;
    const edited = loaderId
      ? await tg('editMessageText', { chat_id: chatId, message_id: loaderId, text: html, parse_mode: 'HTML', disable_web_page_preview: true, ...extra }).then(() => true, () => false)
      : false;
    if (!edited) await say(html, extra);
  };

  let topic: GeneratedTopic;
  let coverId: string | null = null;
  try {
    const image = await toWebp(await deps.download(photoId));
    const valid = image ? readImage(image) : null;
    if (!valid) {
      await finish('That picture could not be used. Send a JPG, PNG or WebP photo.');
      return;
    }
    topic = await generateTopic(name, deps.ask(), (p) => {
      progress = p;
      step = p.stage;
    });
    // The article uses the words just written. If it fails the topic is still saved: the admin
    // panel's Article tab can make it again.
    let article: Article | null = null;
    let articleNotes: string[] = [];
    let articleUsage = { input: 0, output: 0 };
    step = 'article';
    void draw();
    try {
      const made = await generateArticle(name, topic.words.map((w) => ({ word: w.word, pos: w.part_of_speech, meaning: w.meaning })), deps.ask());
      article = made.article;
      articleNotes = made.notes;
      articleUsage = made.usage;
    } catch (e) {
      console.error(`vocab-bot: no article for "${name}":`, e);
      articleNotes = [`The article could not be written (${e instanceof GenerateError ? e.message : 'an error'}). Press Generate in the admin panel's Article tab.`];
    }
    step = 'saving';
    void draw();
    const coverRef = fs.collection('blog_images').doc();
    await coverRef.set({ image, bytes: valid.bytes.length, createdAt: FieldValue.serverTimestamp(), source: 'vocab-bot' });
    coverId = coverRef.id;

    const existing = await fs.collection('vocab_topics').select().get();
    // No order is sent: importTopic puts a new topic first in the list and the app.
    const colour = existing.size;
    const saved = await importTopic(fs, {
      topic: {
        name,
        description: topic.description,
        level: topic.level,
        tint: TINTS[colour % TINTS.length],
        cover_image_url: `/api/blog-image?id=${coverId}`,
      },
      words: topic.words as unknown as Record<string, unknown>[],
      abc: topic.abc as unknown as (Record<string, unknown> & { word: number | null })[],
      stories: topic.stories as unknown as Record<string, unknown>[],
      exam: topic.exam as unknown as Record<string, unknown>[],
      article,
    });
    const usage = { input: topic.usage.input + articleUsage.input, output: topic.usage.output + articleUsage.output };
    const cost = costOf(usage);
    const seconds = Math.round((Date.now() - started) / 1000);
    console.log(`vocab-bot: made "${saved.slug}" in ${seconds}s (${usage.input} in / ${usage.output} out tokens, $${cost.toFixed(4)}${article ? '' : ', no article'})`);

    const lines = [
      `✅ <b>${esc(saved.name)}</b> is saved as a <b>draft</b>.`,
      `${esc(saved.level)} · ${saved.counts.words} words · ${saved.counts.abc} ABC · ${saved.counts.stories} story · ${saved.counts.exam} exam · ${article ? 'article' : 'no article'}`,
      '',
      `<i>${esc(topic.words.map((w) => w.word).join(', '))}</i>`,
    ];
    const notes = [...topic.notes, ...articleNotes];
    if (notes.length) lines.push('', ...notes.slice(0, 6).map((n) => `⚠️ ${esc(n)}`));
    lines.push('', `AI cost: $${cost.toFixed(3)} (${usage.input.toLocaleString('en')} in · ${usage.output.toLocaleString('en')} out tokens) · ${seconds}s`);
    lines.push('Students see it only after you check it in the admin panel and press <b>Publish</b>.');
    await finish(lines.join('\n'), {
      reply_markup: { inline_keyboard: [[{ text: 'Open in admin panel', url: `${SITE}/admin/vocabulary/${saved.slug}` }]] },
    });
  } catch (e) {
    console.error(`vocab-bot: could not make "${name}":`, e);
    if (coverId) await fs.collection('blog_images').doc(coverId).delete().catch(() => {});
    const why = e instanceof GenerateError ? `: ${e.message}` : '';
    await finish(`⚠️ Could not make <b>${esc(name)}</b>${esc(why)}. Nothing was saved. Send the picture and name again to retry.`);
  } finally {
    clearInterval(timer);
  }
}
