import { createHash } from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
import type { Panel, PanelKind } from './chart.js';
import { ESSAY_TYPES, THEMES } from './reportsSite.js';
import { callCostUsd } from '../aiUsage.js';

/**
 * Reads one forwarded post (a picture, its caption, or text alone) into a
 * question for the bank: which task, the question as the site stores it, and
 * for a Task 1 chart the numbers to redraw it from (./chart.ts).
 *
 * A post with a picture is first only looked at by Claude Haiku 5.5 (peekPost):
 * the question's words, no chart numbers. When the bank already has it, that is
 * all. A new one is then read in full by Claude Sonnet 5.5 (about 2–3 US cents),
 * which reads chart numbers well. A text-only post goes to Haiku once, about
 * twenty times cheaper. The models can be changed with QUESTION_READER_MODEL
 * and QUESTION_TEXT_MODEL.
 */

const DEFAULT_MODEL = 'claude-sonnet-5-5';
const model = () => (process.env.QUESTION_READER_MODEL ?? '').trim() || DEFAULT_MODEL;
const textModel = () => (process.env.QUESTION_TEXT_MODEL ?? '').trim() || 'claude-haiku-5-5';

export type Visual = 'line' | 'bar' | 'pie' | 'table' | 'mixed' | 'diagram' | 'map' | 'process' | 'none';

export interface ReadPost {
  task: 'task1' | 'task2' | 'none';
  question: string;
  visual: Visual;
  /** False for a diagram, map or process, or a chart too unclear to read. */
  canRedraw: boolean;
  panels: Panel[];
  /** How many charts the picture prints side by side; 0 when not known. */
  perRow: number;
  /** Anything the admin should check: a value that was hard to read, a cut-off picture. */
  note: string;
  /** A Task 2 question in the same post as a Task 1 (exam-day posts often list both); empty otherwise. */
  alsoTask2: string;
  /** The exam day as the post gives it, "MM-DD" or "YYYY-MM-DD"; empty when it has none. */
  examDate: string;
  examCity: string;
  /** Kind of the Task 2 essay, whether it is `question` or `alsoTask2`; empty without one. */
  essayType: string;
  themes: string[];
  alsoThemes: string[];
  /** What reading the post cost in US dollars (one call, both tasks); null when not known. */
  costUsd?: number | null;
}

/** More charts than this are not redrawn at all: a chart with some missing is worse than none. */
const MAX_PANELS = 12;

const KINDS: PanelKind[] = ['line', 'bar', 'pie', 'table'];
const VISUALS: Visual[] = ['line', 'bar', 'pie', 'table', 'mixed', 'diagram', 'map', 'process', 'none'];

const SYSTEM = `You turn a post from an IELTS exam-questions Telegram channel into one question for a question bank. The post is a picture of the question, a caption, or both.

Ignore everything that is not the exam question: channel names and @handles, logos, watermarks, "subscribe" or advertising text, dates, hashtags, emojis, and the page header ("WRITING TASK 1", "You should spend about 20 minutes on this task"). None of these go into the question; the exam's date and city are reported separately (examDate, examCity).

task: "task1" for a chart, table, diagram, map or process question; "task2" for an essay question; "none" when the post holds no IELTS Writing question.

question, written exactly as the exam words it (keep the original spelling, fix only obvious typing errors):
- Task 1: only the sentence or sentences that describe the visual, e.g. "The graph below gives information about sugar production and consumption in India from 2001 to 2011." Leave out "Summarise the information by selecting and reporting the main features, and make comparisons where relevant." and "Write at least 150 words."
- Task 2: the statement and the question to answer, as paragraphs separated by a blank line. Leave out "Give reasons for your answer and include any relevant examples from your own knowledge or experience." and "Write at least 250 words."
- "none": an empty string.

visual: what the Task 1 picture shows ("mixed" for two kinds together, e.g. a pie chart and a table); "none" for Task 2 or when there is no picture.

canRedraw: true only for line graphs, bar charts (side by side or stacked), pie charts and tables (or a mix of these as separate panels) whose values you can read. False for diagrams, maps, processes and anything else; for one chart that draws bars and a line in the same plot, or has a second value axis on the right; and when the picture is missing, cut off or too blurry to read.

panels (empty unless canRedraw is true): one per chart or table in the picture, row by row from the top, left to right in each row. Include every one, however many there are: a picture with six pies gives six panels.
- kind: "line", "bar", "pie" or "table".
- title: the chart's own title, as printed; empty if it has none. Never a channel name.
- xLabel, yLabel: the axis titles as printed; empty when there is none. unit: the unit of the values, e.g. "%", "million tonnes", "$"; empty when none.
- horizontal: true only for bar charts whose bars run left to right.
- categories: line and bar: the x-axis labels in order (for horizontal bars, the labels down the side, top first). pie: the slice names in the chart's order, clockwise from the top.
- series: line and bar: one entry per line or bar colour, named as in the legend (empty name when there is no legend), with one value per category; use null where a value is missing. pie: exactly one series whose values are the slice values in the same order as categories.
- columns, rows: tables only: the header row, and each body row as text, exactly as printed. Empty for the other kinds.
- yMin, yMax: line and bar only: the lowest and the highest number printed on the value axis, exactly as printed. Many exam charts do not start at 0 (an axis from 57 to 64 shows small differences); give that axis as it is, e.g. 57 and 64, never 0 and 80. null when the axis has no printed numbers, and for pies and tables.
- stacked: bar only: true when each category has one bar split into coloured parts piled on each other (or end to end), false when the bars stand side by side. False for the other kinds.
- pieLabels: pie only: "inside" when the values are printed inside the slices (the slice names are then usually in a legend); "outside" when each slice has its name and value printed next to it, often with a short line. Use "inside" for the other kinds.
- Read every value as precisely as the gridlines and printed labels allow. Read each bar or point against the printed axis numbers, not against its height in the picture: on an axis from 57 to 64, a bar halfway up is 60.5. When a value is printed on the chart, use it exactly. Do not round to make the numbers tidy.
- Several charts of the same thing (two pies for two years, a bar chart for men and one for women) use the same slice or category names in every panel, spelled the same, so they get the same colour.

perRow: how many charts the picture prints side by side in a full row (six pies in three rows of two: 2); 1 when they are under each other, 0 when panels is empty.

note: one short sentence for the person checking your work when something is uncertain (a value you could not read well, a legend you guessed); otherwise empty.

alsoTask2: some posts hold both tasks of one exam day, e.g. a Task 1 chart with a caption that lists the Task 1 and the Task 2 question. Then task is "task1", everything above describes Task 1, and alsoTask2 holds the Task 2 question worded as described for Task 2. Otherwise an empty string.

examDate: the day the exam was held, when the post says it (e.g. "NOVEMBER 29"): "MM-DD", or "YYYY-MM-DD" when the year is written. Empty when the post gives no date. Never guess.

examCity: the city or country where the exam was held, when the post says it (e.g. "SAMARKAND"). Only the place, not IDP or British Council. Empty when not said.

essayType: the kind of the Task 2 question (in question or in alsoTask2): ${ESSAY_TYPES.join(', ')}. Never empty when alsoTask2 or a Task 2 question is given ("Discuss both views" is discussion). Empty only when there is no Task 2.

themes: the topics of question, any of: ${THEMES.join(', ')}. Empty when none fits. alsoThemes: the same for alsoTask2.`;

const str = { type: 'string' };
const obj = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const READ_SCHEMA = obj({
  task: { type: 'string', enum: ['task1', 'task2', 'none'] },
  question: str,
  visual: { type: 'string', enum: VISUALS },
  canRedraw: { type: 'boolean' },
  panels: {
    type: 'array',
    items: obj({
      kind: { type: 'string', enum: KINDS },
      title: str,
      xLabel: str,
      yLabel: str,
      unit: str,
      horizontal: { type: 'boolean' },
      categories: { type: 'array', items: str },
      series: { type: 'array', items: obj({ name: str, values: { type: 'array', items: { anyOf: [{ type: 'number' }, { type: 'null' }] } } }) },
      columns: { type: 'array', items: str },
      rows: { type: 'array', items: { type: 'array', items: str } },
      yMin: { anyOf: [{ type: 'number' }, { type: 'null' }] },
      yMax: { anyOf: [{ type: 'number' }, { type: 'null' }] },
      stacked: { type: 'boolean' },
      pieLabels: { type: 'string', enum: ['inside', 'outside'] },
    }),
  },
  perRow: { type: 'integer' },
  note: str,
  alsoTask2: str,
  examDate: str,
  examCity: str,
  essayType: { type: 'string', enum: ['', ...ESSAY_TYPES] },
  themes: { type: 'array', items: { type: 'string', enum: THEMES } },
  alsoThemes: { type: 'array', items: { type: 'string', enum: THEMES } },
});

interface PostInput {
  image?: { data: Buffer; mime: 'image/jpeg' | 'image/png' | 'image/webp' };
  text: string;
}

export function buildReadRequest(post: PostInput) {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (post.image) {
    content.push({ type: 'image', source: { type: 'base64', media_type: post.image.mime, data: post.image.data.toString('base64') } });
  }
  content.push({
    type: 'text',
    text: post.text.trim()
      ? `The post's ${post.image ? 'caption' : 'text'}:\n<post>\n${post.text.trim().slice(0, 6000)}\n</post>`
      : 'The post has a picture and no caption.',
  });
  return {
    model: post.image ? model() : textModel(),
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: 'user' as const, content }],
    output_config: { effort: 'medium' as 'low' | 'medium', format: { type: 'json_schema' as const, schema: READ_SCHEMA } },
    // If Sonnet 5.5 declines (it should not for a chart), Sonnet 5 answers instead.
    ...(post.image ? { betas: ['server-side-fallback-2026-06-01'], fallbacks: [{ model: 'claude-sonnet-5' }] } : {}),
  };
}

/** The full instructions without the part about reading a chart's numbers. */
const PEEK_SYSTEM = SYSTEM.slice(0, SYSTEM.indexOf('\ncanRedraw:')) + SYSTEM.slice(SYSTEM.indexOf('\nalsoTask2:'));

const { canRedraw: _canRedraw, panels: _panels, perRow: _perRow, note: _note, ...PEEK_FIELDS } = READ_SCHEMA.properties as Record<string, unknown>;
const PEEK_SCHEMA = obj(PEEK_FIELDS);

/** The cheap first look at a picture: which question it is, not what its chart says. */
export function buildPeekRequest(post: PostInput) {
  const { betas: _betas, fallbacks: _fallbacks, ...full } = buildReadRequest(post);
  return {
    ...full,
    model: textModel(),
    max_tokens: 4000,
    system: PEEK_SYSTEM,
    output_config: { effort: 'low' as const, format: { type: 'json_schema' as const, schema: PEEK_SCHEMA } },
  };
}

/**
 * The same for two posts that would be read the same way: their words, their
 * picture (Telegram's file_unique_id survives forwarding) and the instructions.
 * A change to the instructions or the answer's shape reads everything afresh.
 */
export function readKey(text: string, pictureId: string): string {
  return createHash('sha256').update(JSON.stringify([SYSTEM, READ_SCHEMA, text.trim(), pictureId])).digest('hex');
}

export type AskModel = (request: ReturnType<typeof buildReadRequest>) => Promise<{ text: string; stopReason: string | null; costUsd?: number | null }>;

/** The real call. Checks run with a fake one instead, so they cost nothing. */
export function claudeReader(apiKey: string): AskModel {
  const client = new Anthropic({ apiKey });
  return async (request) => {
    const message = await client.beta.messages.create(request as unknown as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming);
    const text = message.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const u = message.usage;
    const counts = {
      input: u.input_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0, output: u.output_tokens ?? 0,
    };
    return { text, stopReason: message.stop_reason, costUsd: callCostUsd(message.model, counts) ?? callCostUsd(request.model, counts) };
  };
}

export class ReadError extends Error {}

/** Sends one request and checks the reply. */
async function answer(request: ReturnType<typeof buildReadRequest>, ask: AskModel): Promise<ReadPost> {
  const { text, stopReason, costUsd } = await ask(request);
  if (stopReason === 'refusal') throw new ReadError('the AI declined to read this post');
  if (stopReason === 'max_tokens') throw new ReadError('the AI reply was cut off');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new ReadError('the AI reply had no JSON');
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new ReadError('the AI reply was not valid JSON');
  }
  return { ...cleanRead(raw), costUsd: costUsd ?? null };
}

export const readPost = (post: PostInput, ask: AskModel) => answer(buildReadRequest(post), ask);

/** Like readPost, but with no chart: canRedraw is false and panels are empty. */
export const peekPost = (post: PostInput, ask: AskModel) => answer(buildPeekRequest(post) as ReturnType<typeof buildReadRequest>, ask);

// ── Checking what came back ──────────────────────────────────────────────────

const s = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * Makes the reply safe to draw: every series as long as its categories,
 * numbers finite, sizes capped. A chart left with nothing to draw is
 * marked as not redrawable, so it goes to the admin as "needs a picture".
 */
function cleanRead(raw: unknown): ReadPost {
  const r = (raw ?? {}) as Record<string, unknown>;
  const task = r.task === 'task1' || r.task === 'task2' ? r.task : 'none';
  const visual = VISUALS.includes(r.visual as Visual) ? (r.visual as Visual) : 'none';
  const panels: Panel[] = arr(r.panels, MAX_PANELS).map((p0) => {
    const p = (p0 ?? {}) as Record<string, unknown>;
    const kind = KINDS.includes(p.kind as PanelKind) ? (p.kind as PanelKind) : 'bar';
    const categories = arr(p.categories, 40).map((c) => s(c, 80));
    const series = arr(p.series, kind === 'pie' ? 1 : 10).map((x0) => {
      const x = (x0 ?? {}) as Record<string, unknown>;
      const values = categories.map((_, i) => num(arr(x.values, 40)[i]));
      return { name: s(x.name, 80), values };
    });
    return {
      kind,
      title: s(p.title, 200),
      xLabel: s(p.xLabel, 80),
      yLabel: s(p.yLabel, 80),
      unit: s(p.unit, 30),
      horizontal: p.horizontal === true,
      categories,
      series,
      columns: arr(p.columns, 10).map((c) => s(c, 80)),
      rows: arr(p.rows, 30).map((row) => arr(row, 10).map((c) => s(c, 80))),
      // An axis that is upside down or empty is dropped: the drawing then works one out.
      yMin: num(p.yMin) !== null && num(p.yMax) !== null && (p.yMin as number) < (p.yMax as number) ? (p.yMin as number) : null,
      yMax: num(p.yMin) !== null && num(p.yMax) !== null && (p.yMin as number) < (p.yMax as number) ? (p.yMax as number) : null,
      stacked: kind === 'bar' && p.stacked === true,
      pieLabels: p.pieLabels === 'outside' ? 'outside' : 'inside',
    };
  });
  const drawable = panels.length > 0 && panels.every((p) => (p.kind === 'table'
    ? p.rows.length > 0
    : p.categories.length > 0 && p.series.some((x) => x.values.some((v) => v !== null))));
  const tooMany = Array.isArray(r.panels) && r.panels.length > MAX_PANELS;
  const canRedraw = task === 'task1' && r.canRedraw === true && drawable && !tooMany;
  return {
    task,
    question: s(r.question, 2000),
    visual,
    canRedraw,
    panels: canRedraw ? panels : [],
    perRow: canRedraw ? num(r.perRow) ?? 0 : 0,
    note: s(r.note, 300),
    alsoTask2: task === 'task1' ? s(r.alsoTask2, 2000) : '',
    examDate: s(r.examDate, 10),
    examCity: s(r.examCity, 60),
    essayType: s(r.essayType, 30),
    themes: arr(r.themes, 6).map((t) => s(t, 20)),
    alsoThemes: arr(r.alsoThemes, 6).map((t) => s(t, 20)),
  };
}
