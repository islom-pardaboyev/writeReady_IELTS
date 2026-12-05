import { LEVEL_TEST_DESCRIPTION, LEVEL_TEST_PATH, LEVEL_TEST_TITLE } from './levelTestMeta';

/**
 * The search-facing title and description of each public page. The build
 * writes them into each page's HTML (scripts/lib/questionSite.tsx), and the app
 * sets the same values when a visitor moves between pages
 * (src/components/layout/RouteTitle.tsx). Plain data.
 */

export interface PageSeo {
  path: string;
  /** The page's own name. The site name follows it: " | WriteReady IELTS". */
  title: string;
  description: string;
  /** A free tool people use on the page (the band calculator): described to search engines as a web app. */
  tool?: boolean;
}

export const HOME_TITLE = 'WriteReady IELTS: AI Writing Coach for Uzbek Students';
export const HOME_DESCRIPTION =
  'Stuck on the same IELTS Writing band? Get AI feedback in Uzbek and English: band scores, grammar corrections and vocabulary for Task 1 and Task 2.';

export const PUBLIC_PAGES: PageSeo[] = [
  { path: '/', title: HOME_TITLE, description: HOME_DESCRIPTION },
  {
    path: '/pricing',
    title: 'IELTS Writing Feedback Plans and Prices',
    description: 'A free full IELTS Writing report every 30 days. Paid plans from 19,000 UZS a month for more reports, sentence corrections and vocabulary in Uzbek.',
  },
  {
    path: '/faq',
    title: 'IELTS Writing Feedback FAQ',
    description: 'Answers about WriteReady IELTS: how the AI band scores work, what the feedback covers, plans and payment, and how a teacher checks an essay.',
  },
  { path: LEVEL_TEST_PATH, title: LEVEL_TEST_TITLE, description: LEVEL_TEST_DESCRIPTION },
  {
    path: '/band-calculator',
    tool: true,
    title: 'IELTS Band Score Calculator',
    description: 'Free IELTS band score calculator: enter Listening, Reading, Writing and Speaking bands or raw marks and see your overall band. IELTS umumiy balini hisoblang.',
  },
  {
    path: '/questions',
    title: 'Band 7+ IELTS Writing Sample Answers',
    description: 'Band 7+ IELTS Writing Task 1 and Task 2 sample answers with outlines, vocabulary in Uzbek and grammar notes. Read one, then write your own.',
  },
  {
    path: '/sample-report',
    title: 'Sample IELTS Writing Feedback Report',
    description: 'See a full WriteReady feedback report on a sample IELTS Writing Task 2 essay: band scores for the four criteria, corrected sentences and vocabulary notes.',
  },
  {
    path: '/blog',
    title: 'IELTS Writing Blog',
    description: 'Practical IELTS Writing tips, band score explanations and practice advice from WriteReady, written in Uzbek and English.',
  },
  {
    path: '/results',
    title: "Our Students' IELTS Results",
    description: 'Real IELTS certificates from WriteReady students, newest first, with personal details hidden.',
  },
  {
    path: '/privacy',
    title: 'Privacy Policy',
    description: 'How WriteReady IELTS uses your data, what it keeps in your browser, and how Google Analytics runs only if you accept it.',
  },
  {
    path: '/terms',
    title: 'Terms of Service',
    description: 'The terms for using WriteReady IELTS: accounts, paid plans, AI reports, Human Check teacher reviews and shared sample answers.',
  },
];

/** Signed-in pages and the staff portals. Never listed by search engines. */
const APP_PATHS = [
  '/auth', '/welcome', '/dashboard', '/account', '/admin', '/center-admin', '/teacher-portal',
  '/writing/mock', '/writing/practice', '/writing/relax', '/writing/quick', '/writing/report-quick', '/writing/report-mock',
];

const trim = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname);

/** The PageSeo entry for a public page, or undefined for any other address. */
export function publicPageFor(pathname: string): PageSeo | undefined {
  const path = trim(pathname);
  return PUBLIC_PAGES.find((page) => page.path === path);
}

/**
 * Whether search engines may list an address: the public pages, sample
 * answers and blog posts. Signed-in pages, the staff portals, report and join
 * links, and unknown addresses are kept out.
 */
export function isIndexable(pathname: string): boolean {
  const path = trim(pathname);
  return !!publicPageFor(path) || /^\/questions\/(task1|task2)\/[a-z0-9-]+$/.test(path) || /^\/blog\/[^/]+$/.test(path);
}

// Addresses that carry a value in them: an essay's report id, a centre's invite
// token, a score code. Analytics gets the pattern, never the value.
const PATTERNS: [RegExp, string][] = [
  [/^\/feedback\/[^/]+$/, '/feedback/:id'],
  [/^\/human-review\/[^/]+$/, '/human-review/:id'],
  [/^\/join\/[^/]+$/, '/join/:token'],
  [/^\/setup\/[^/]+$/, '/setup/:token'],
  [/^\/tg\/[^/]+$/, '/tg/:code'],
  [/^\/v(\/[^/]+)?$/i, '/v/:code'],
  [/^\/blog\/[^/]+$/, '/blog/:slug'],
  [/^\/questions\/[^/]+\/[^/]+$/, '/questions/:task/:slug'],
];

/**
 * The address analytics may see for a page: its pattern, with any value taken
 * out. Unknown addresses are reported as "/other", so nothing typed into the
 * address bar reaches Google.
 */
export function analyticsPath(pathname: string): string {
  const path = trim(pathname);
  const pattern = PATTERNS.find(([re]) => re.test(path));
  if (pattern) return pattern[1];
  if (path === '/' || publicPageFor(path) || APP_PATHS.includes(path)) return path;
  return '/other';
}
