// Students' IELTS results: the shape, the choices the admin form offers and the
// small helpers the cards use. Kept apart from src/firebase/studentResults.ts so
// the home page can draw a card without loading Firestore up front.

export const RESULTS_COLLECTION = 'studentResults';

/** How many results the home page shows: the newest one large, then a grid of six. */
export const RESULTS_ON_HOME = 7;

export const RESULT_SKILLS = ['Writing', 'Overall', 'Listening', 'Reading', 'Speaking'] as const;
export type ResultSkill = (typeof RESULT_SKILLS)[number];

export const RESULT_TESTS = ['IELTS Academic', 'IELTS General Training'] as const;
export type ResultTest = (typeof RESULT_TESTS)[number];

/** Bands an IELTS score can take, highest first. */
export const BANDS = ['9.0', '8.5', '8.0', '7.5', '7.0', '6.5', '6.0', '5.5', '5.0', '4.5', '4.0'];

export interface StudentResult {
  id: string;
  name: string;
  /** The band shown big on the card, e.g. "6.0". */
  band: string;
  /** Which score that band is. */
  skill: ResultSkill;
  test: ResultTest;
  /** The test date, YYYY-MM-DD. */
  testDate: string;
  /** A small label above the name, e.g. "First user". Empty for none. */
  badge: string;
  /** "/api/blog-image?id=…" */
  imageUrl: string;
  visible: boolean;
  createdAt?: string;
}

export function resultFromDoc(id: string, d: Record<string, unknown>): StudentResult {
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const created = d.createdAt as { toDate?: () => Date } | undefined;
  return {
    id,
    name: str(d.name),
    band: str(d.band),
    skill: (RESULT_SKILLS as readonly string[]).includes(str(d.skill)) ? (d.skill as ResultSkill) : 'Writing',
    test: (RESULT_TESTS as readonly string[]).includes(str(d.test)) ? (d.test as ResultTest) : 'IELTS Academic',
    testDate: str(d.testDate),
    badge: str(d.badge),
    imageUrl: str(d.imageUrl),
    visible: d.visible === true,
    createdAt: created?.toDate?.()?.toISOString?.(),
  };
}

/** Newest test first; on the same day, the one added last first. */
export const byNewest = (a: StudentResult, b: StudentResult) =>
  b.testDate.localeCompare(a.testDate) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '');

/** "12 November 2026" from "2026-11-12"; the raw text if it is not a date. */
export function formatTestDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
