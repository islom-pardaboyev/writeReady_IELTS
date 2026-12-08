import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import type { Visual } from './read.js';

/**
 * The second home of a published question: reports.writeready.uz (its own
 * Firebase project, writeready-reports). One exam is one `reports` document
 * with up to two `questions`; the shapes follow that repo's docs/DATA_MODEL.md
 * and firestore.rules, so the site's admin can still edit what the bot wrote.
 *
 * Signs in with REPORTS_FIREBASE_CLIENT_EMAIL / REPORTS_FIREBASE_PRIVATE_KEY,
 * or else with WriteReady's own service account, which then needs the
 * "Cloud Datastore User" role in the writeready-reports project.
 */

const PROJECT = 'writeready-reports';

export type Provider = 'idp' | 'bc';

/**
 * Where a post came from. The two channels agreed on the condition that the
 * site links to them; 'own' (not forwarded from a channel) and 'other' credit
 * nobody. Keep the ids in step with the reports repo's src/lib/sources.ts.
 */
export type Source = 'cdi_report' | 'tushgan_writing' | 'own' | 'other';

export const SOURCE_LABEL: Record<Source, string> = {
  cdi_report: 'CDI_Report', tushgan_writing: 'Tushgan_Writing', own: 'my own (no credit)', other: 'another channel (no credit)',
};

/** The source from the channel a post was forwarded from (its @name), or none. */
export function sourceOf(forwardedFrom: { type?: string; chat?: { username?: string } } | undefined): Source {
  if (forwardedFrom?.type !== 'channel') return 'own';
  const name = (forwardedFrom.chat?.username ?? '').toLowerCase();
  return name === 'cdi_report' || name === 'tushgan_writing' ? name : 'other';
}

export const ESSAY_TYPES = ['opinion', 'advantages-disadvantages', 'discussion', 'problem-solution', 'positive-negative', 'two-part'] as const;
export const THEMES = ['technology', 'environment', 'education', 'health', 'society', 'work'] as const;

/** What the post said about the exam. */
export interface Exam {
  /** YYYY-MM-DD. */
  date: string;
  /** False when the post had no date and the day it arrived is used. */
  dateFromPost: boolean;
  city: string;
}

const TASK1_TYPE: Record<Visual, string> = {
  line: 'line-graph', bar: 'bar-chart', pie: 'pie-chart', table: 'table', mixed: 'mixed',
  diagram: 'process', map: 'map', process: 'process', none: 'mixed',
};

/** The essay's kind from how it asks, for when the AI left it out. */
function essayTypeOf(text: string): string {
  const t = text.toLowerCase();
  if (/discuss both/.test(t)) return 'discussion';
  if (/outweigh|advantages and (the )?disadvantages/.test(t)) return 'advantages-disadvantages';
  if (/positive or (a )?negative/.test(t)) return 'positive-negative';
  if (/solution|solve|measures/.test(t)) return 'problem-solution';
  if (/agree or disagree|to what extent/.test(t)) return 'opinion';
  return 'two-part';
}

/** A Task 1 posted without its picture: the kind its own words name. */
function visualOf(text: string): Visual {
  const found = (['line', 'bar', 'pie', 'table', 'map', 'process', 'diagram'] as const)
    .filter((v) => new RegExp(`\\b${v === 'process' ? 'process' : v}s?\\b`, 'i').test(text));
  return found.length === 1 ? found[0] : found.length > 1 ? 'mixed' : 'none';
}

/**
 * The exam's day from "MM-DD" or "YYYY-MM-DD". A date without a year is its
 * latest occurrence that is not in the future. Exams are in Uzbekistan, so
 * "today" is Tashkent's.
 */
export function readExam(rawDate: string, rawCity: string, now = new Date()): Exam {
  const today = new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
  const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(rawDate.trim());
  let date = '';
  if (m) {
    const year = Number(m[1] ?? today.slice(0, 4));
    const real = (y: number) => {
      const iso = `${y}-${m[2]}-${m[3]}`;
      const d = new Date(`${iso}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : '';
    };
    date = real(year);
    if (!m[1] && (!date || date > today)) date = real(year - 1);
    if (date > today) date = '';
  }
  const city = rawCity.replace(/\s+/g, ' ').trim().slice(0, 60)
    .toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());
  return { date: date || today, dateFromPost: Boolean(date), city };
}

function reportsDb(): Firestore {
  let app = getApps().find((a) => a.name === 'reports');
  if (!app) {
    const clientEmail = process.env.REPORTS_FIREBASE_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = (process.env.REPORTS_FIREBASE_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY)?.replace(/\\n/g, '\n');
    if (!clientEmail || !privateKey) throw new Error('No service account for the reports project');
    app = initializeApp({ credential: cert({ projectId: PROJECT, clientEmail, privateKey }), projectId: PROJECT }, 'reports');
  }
  return getFirestore(app);
}

/** The chart as the reports site stores it: WebP, full size and card thumbnail, within its size rules. */
export async function reportImages(chart: string): Promise<{ data: string; thumb: string; width: number; height: number }> {
  const input = Buffer.from(chart.slice(chart.indexOf(',') + 1), 'base64');
  const encode = async (width: number, maxLength: number) => {
    for (const quality of [85, 70, 55, 40]) {
      const out = await sharp(input).resize({ width, withoutEnlargement: true }).webp({ quality }).toBuffer({ resolveWithObject: true });
      const url = `data:image/webp;base64,${out.data.toString('base64')}`;
      if (url.length <= maxLength) return { url, width: out.info.width, height: out.info.height };
    }
    throw new Error('The chart is too big for the reports site');
  };
  const full = await encode(1400, 900_000);
  const thumb = await encode(480, 60_000);
  return { data: full.url, thumb: thumb.url, width: full.width, height: full.height };
}

export interface SiteQuestion {
  /** The inbox id: "<post>" for the first question of a post, "<post>_t2" for its second. */
  inboxId: string;
  task: 'task1' | 'task2';
  text: string;
  visual: Visual;
  essayType: string;
  themes: string[];
  chart?: string;
  exam: Exam;
  providers: Provider[];
  source?: Source;
  /** The post's other question, when it has one: if the site already holds it, this one joins its exam. */
  siblingText?: string;
}

/**
 * Writes one question and puts it on its exam's report. Safe to run again: the
 * ids come from the post. Both tasks of one post share one report.
 * 'exists' means the site already has this question on that day.
 */
export async function publishToReportsSite(q: SiteQuestion, store: Firestore = reportsDb()): Promise<'added' | 'exists'> {
  const id = `tg_${q.inboxId}`;
  let reportRef = store.collection('reports').doc(`tg_${q.inboxId.replace(/_t2$/, '')}`);
  const questions = store.collection('questions');
  const same = await questions.where('text', '==', q.text).where('appeared_date', '==', q.exam.date).limit(1).get();
  if (!same.empty && same.docs[0].id !== id) return 'exists';

  const task = q.task === 'task1' ? 1 : 2;
  // The same post forwarded twice: the other task may sit on an earlier copy's exam.
  if (q.siblingText) {
    const sibling = await questions.where('text', '==', q.siblingText).where('appeared_date', '==', q.exam.date).limit(1).get();
    const reportId = sibling.docs[0]?.get('report_id');
    if (reportId) {
      const found = await store.collection('reports').doc(reportId).get();
      const taken = found.get(`task${task}`);
      if (found.exists && (!taken || taken.id === id)) reportRef = found.ref;
    }
  }
  const type = q.task === 'task1'
    ? TASK1_TYPE[q.visual === 'none' ? visualOf(q.text) : q.visual]
    : (ESSAY_TYPES as readonly string[]).includes(q.essayType) ? q.essayType : essayTypeOf(q.text);
  const images = q.task === 'task1' && q.chart ? await reportImages(q.chart) : null;
  const themes = q.themes.filter((t) => (THEMES as readonly string[]).includes(t));
  const examFields = { appeared_date: q.exam.date, providers: q.providers, location: q.exam.city || null, source: q.source ?? null };
  const summary = { id, task, type, themes, text: q.text, thumb: images?.thumb ?? null, has_image: Boolean(images) };

  await store.runTransaction(async (tx) => {
    const report = await tx.get(reportRef);
    const question = await tx.get(questions.doc(id));
    const now = FieldValue.serverTimestamp();
    const task1 = task === 1 ? summary : report.get('task1') ?? null;
    const task2 = task === 2 ? summary : report.get('task2') ?? null;
    tx.set(reportRef, {
      ...examFields,
      note: report.get('note') ?? null,
      status: 'published',
      task1,
      task2,
      task1_id: task1?.id ?? null,
      task2_id: task2?.id ?? null,
      tasks: [...(task1 ? [1] : []), ...(task2 ? [2] : [])],
      types: [task1?.type, task2?.type].filter(Boolean),
      created_at: report.get('created_at') ?? now,
      updated_at: now,
    });
    tx.set(questions.doc(id), {
      ...examFields,
      task,
      type,
      themes,
      text: q.text,
      thumb: summary.thumb,
      has_image: summary.has_image,
      image_width: images?.width ?? null,
      image_height: images?.height ?? null,
      report_id: reportRef.id,
      status: 'published',
      reliability: 'reported',
      reliability_note: report.get('note') ?? null,
      confirmation_count: 0,
      created_at: question.get('created_at') ?? now,
      updated_at: now,
    });
    // The other task of the same exam carries the same date, place and provider.
    const other = task === 1 ? task2 : task1;
    if (other) tx.update(questions.doc(other.id), { ...examFields, updated_at: now });
    if (images) tx.set(store.collection('question_images').doc(id), { data: images.data, width: images.width, height: images.height });
  });
  return 'added';
}
