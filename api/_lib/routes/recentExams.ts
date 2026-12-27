import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setCors } from '../cors.js';
import { ttlCache } from '../ttlCache.js';

/**
 * GET /api/recent-exams: the home page's "Asked in recent exams" map.
 *
 * Reads the published reports of WriteReady Reports (a separate Firebase
 * project, `writeready-reports`) over Firestore's public REST API, so it needs
 * no key, and answers with one card per city: how many exams were reported
 * there and the newest one's two questions. Nothing about any student.
 *
 * Kept by the CDN for an hour, so the reports project is read about once an
 * hour however many visitors the home page has.
 */

const DOCS = 'https://firestore.googleapis.com/v1/projects/writeready-reports/databases/(default)/documents';
/** The newest exams read. Far above what the site holds today. */
const MAX_REPORTS = 500;

/** The spellings students use, folded into one name. Keep in step with the reports repo's src/lib/catalog.ts. */
const ALIASES: Record<string, string> = {
  toshkent: 'Tashkent', samarqand: 'Samarkand', buxoro: 'Bukhara', namangan: 'Namangan', andijon: 'Andijan',
  fargona: 'Fergana', qoqon: 'Kokand', margilon: 'Margilan', guliston: 'Gulistan', jizzax: 'Jizzakh',
  qarshi: 'Karshi', termiz: 'Termez', navoiy: 'Navoi', urganch: 'Urgench', olmaota: 'Almaty', chimkent: 'Shymkent',
};

export function cityName(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!text) return '';
  const key = text.toLowerCase().replace(/[‘’ʻʼ'`´]/g, '');
  return ALIASES[key] ?? text.charAt(0).toUpperCase() + text.slice(1);
}

type Value = {
  stringValue?: string;
  arrayValue?: { values?: Value[] };
  mapValue?: { fields?: Record<string, Value> };
};

export interface ExamTask { id: string; type: string; text: string }
export interface Exam { id: string; date: string; city: string; providers: string[]; task1: ExamTask | null; task2: ExamTask | null }
export interface City { name: string; count: number; latest: Exam }
export interface RecentExams { total: number; week: number; asOf: string; cities: City[] }

function task(value: Value | undefined): ExamTask | null {
  const f = value?.mapValue?.fields;
  const id = f?.id?.stringValue ?? '';
  const text = f?.text?.stringValue?.trim() ?? '';
  return id && text ? { id, type: f?.type?.stringValue ?? '', text: text.slice(0, 1200) } : null;
}

export function toExam(name: string, fields: Record<string, Value> | undefined): Exam | null {
  const date = fields?.appeared_date?.stringValue ?? '';
  const id = name.split('/').pop() ?? '';
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const exam: Exam = {
    id,
    date,
    city: cityName(fields?.location?.stringValue ?? ''),
    providers: (fields?.providers?.arrayValue?.values ?? []).map((v) => v.stringValue ?? '').filter((p) => p === 'idp' || p === 'bc'),
    task1: task(fields?.task1),
    task2: task(fields?.task2),
  };
  return exam.task1 || exam.task2 ? exam : null;
}

/** `exams` newest first. Exams are in Uzbekistan, so "this week" is counted in Tashkent. */
export function summarise(exams: Exam[], now = new Date()): RecentExams {
  const day = (ms: number) => new Date(ms + 5 * 3_600_000).toISOString().slice(0, 10);
  const today = day(now.getTime());
  const weekAgo = day(now.getTime() - 6 * 86_400_000);
  const cities = new Map<string, City>();
  for (const exam of exams) {
    if (!exam.city) continue;
    const seen = cities.get(exam.city);
    if (!seen) cities.set(exam.city, { name: exam.city, count: 1, latest: exam });
    else {
      seen.count += 1;
      // A newest report with one task gives way to one of the same day that has both.
      if (seen.latest.date === exam.date && !(seen.latest.task1 && seen.latest.task2) && exam.task1 && exam.task2) seen.latest = exam;
    }
  }
  return {
    total: exams.length,
    week: exams.filter((e) => e.date >= weekAgo && e.date <= today).length,
    asOf: today,
    cities: [...cities.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}

async function load(): Promise<RecentExams> {
  const res = await fetch(`${DOCS}:runQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'reports' }],
        // Only what the map shows: a report's chart thumbnails stay where they are.
        select: {
          fields: [
            'appeared_date', 'location', 'providers',
            'task1.id', 'task1.type', 'task1.text', 'task2.id', 'task2.type', 'task2.text',
          ].map((fieldPath) => ({ fieldPath })),
        },
        where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'published' } } },
        orderBy: [{ field: { fieldPath: 'appeared_date' }, direction: 'DESCENDING' }],
        limit: MAX_REPORTS,
      },
    }),
  });
  if (!res.ok) throw new Error(`Reports request failed: ${res.status}`);
  const rows = (await res.json()) as { document?: { name: string; fields?: Record<string, Value> } }[];
  const exams = rows.flatMap((row) => {
    const exam = row.document ? toExam(row.document.name, row.document.fields) : null;
    return exam ? [exam] : [];
  });
  return summarise(exams);
}

const cached = ttlCache<RecentExams>(15 * 60_000);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res, 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const body = await cached.get(load, (value) => value.total > 0);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(body);
  } catch (e) {
    console.error('recent-exams: read failed:', e);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'The recent questions could not be read.' });
  }
}
