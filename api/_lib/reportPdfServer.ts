import { readFile } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import { buildFeedbackPdf, FONT_FILES, type FK, type PdfImage } from '../../src/lib/feedbackPdfDoc.js';
import { toFeedbackResult, withRealQuotes } from '../../src/lib/feedbackResult.js';
import { extractJson } from './bandScore.js';
import type { TaskType } from './savedReports.js';

/**
 * The feedback report PDF made on the server, for the Telegram bot. It is
 * drawn by the same code as the site's download (src/lib/feedbackPdfDoc.ts),
 * so the two are one design. The fonts and the logo are read from public/
 * (vercel.json includes them in the function).
 */

/** Largest side of the chart inside the PDF, as in src/lib/loadImageForPdf.ts. */
const MAX_SIDE = 1800;

const file = (...path: string[]) => readFile(join(process.cwd(), 'public', ...path));

async function loadFonts(): Promise<Record<FK, string>> {
  const pairs = await Promise.all((Object.keys(FONT_FILES) as FK[]).map(
    async (k) => [k, (await file('fonts', `${FONT_FILES[k]}.ttf`)).toString('base64')] as const,
  ));
  return Object.fromEntries(pairs) as Record<FK, string>;
}

async function toImage(data: Buffer, format: 'jpeg' | 'png'): Promise<PdfImage> {
  let img = sharp(data).rotate().resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true });
  img = format === 'jpeg' ? img.flatten({ background: '#ffffff' }).jpeg({ quality: 90 }) : img.png();
  const out = await img.toBuffer({ resolveWithObject: true });
  return { data: `data:image/${format};base64,${out.data.toString('base64')}`, w: out.info.width, h: out.info.height };
}

/** The chart as the bot holds it: a data URL. */
async function loadImage(src: string): Promise<PdfImage | null> {
  const base64 = /^data:image\/[a-z]+;base64,(.+)$/.exec(src)?.[1];
  if (!base64) return null;
  return toImage(Buffer.from(base64, 'base64'), 'jpeg').catch((e) => {
    console.error('report pdf: could not read the chart:', e);
    return null;
  });
}

export interface ServerReport {
  /** The model's JSON, as the site stores a report. */
  raw: string;
  taskType: TaskType;
  question: string;
  essay: string;
  chartImage?: string;
  /** Where the closing "Practise your mistakes online" box links to. */
  reportUrl?: string;
}

export async function renderReportPdf(r: ServerReport): Promise<Buffer> {
  const feedback = toFeedbackResult(extractJson(r.raw), false, r.taskType);
  if (!feedback) throw new Error('the report has no scores');
  const [fonts, logo] = await Promise.all([loadFonts(), file('logo.png').then((b) => toImage(b, 'png'))]);
  const doc = await buildFeedbackPdf({
    feedback: withRealQuotes(feedback, r.essay),
    taskNum: r.taskType === 'Task 1' ? 1 : 2,
    question: r.question,
    imageSrc: r.chartImage ?? null,
    essay: r.essay,
    reportUrl: r.reportUrl ?? null,
  }, {
    fonts,
    logo,
    loadImage,
    date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tashkent' }),
  });
  return Buffer.from(doc.output('arraybuffer'));
}
