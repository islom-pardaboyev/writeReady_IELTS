/**
 * Builds the public sample-answer pages into dist/, after `vite build`:
 *
 *   dist/questions/index.html                       the list
 *   dist/questions/<task>/<slug>/index.html         one page per question
 *   dist/question-data/...json                      the same data, for the app
 *   dist/question-images/<slug>.jpg                 each Task 1 chart, public for good
 *   dist/blog/<slug>/index.html                     one page per published blog post
 *   dist/sitemap.xml                                public/sitemap.xml + every question and post
 *   dist/404.html                                   the app, for a question page that does not exist
 *   dist/index.html                                 the home page in words, for readers that run no scripts
 *
 * It reads the published samples with the Admin SDK (FIREBASE_PROJECT_ID,
 * FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, which Vercel also gives the
 * build). Run by `npm run build`; on its own:
 *
 *   npx tsx --tsconfig tsconfig.scripts.json scripts/prerender-questions.tsx
 *
 * Without those variables (a local build) it writes an empty list and moves
 * on. In a production build a failure stops the deploy instead, so the live
 * site keeps its pages rather than losing them all. QUESTIONS_PRERENDER=skip
 * builds without them on purpose.
 */
import { mkdir, readFile, writeFile } from 'fs/promises';
import { dirname, join } from 'path';
import { Timestamp } from 'firebase-admin/firestore';
import { blogPostFile, buildPages, homeFile, levelTestFile, notFoundHtml, renderSite, sitemapXml, staticPageFile, type BuiltSite, type RawPost, type RawQuestion, type RawSample } from './lib/questionSite';
import { homeSummary, pageExtras, type ResultLine } from './lib/publicPageContent';
import { PUBLIC_PAGES } from '../src/lib/pageSeo';
import type { QuestionTask } from '../src/lib/questionData';

const DIST = 'dist';
const production = process.env.VERCEL_ENV === 'production';

const asDate = (v: unknown): Date | null =>
  v instanceof Timestamp ? v.toDate() : v instanceof Date ? v : typeof v === 'number' ? new Date(v) : null;
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : []);

/** Published blog posts with a slug, newest first. A post the build cannot read is left to the app. */
async function loadPosts(): Promise<RawPost[]> {
  const { initFirebase } = await import('../api/_lib/shared.js');
  const { getFirestore } = await import('firebase-admin/firestore');
  initFirebase();
  const snap = await getFirestore().collection('blogPosts').where('status', '==', 'published').get();
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  const iso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : null);
  return snap.docs
    .map((d): RawPost => {
      const p = d.data();
      const seo = (p.seo && typeof p.seo === 'object' ? p.seo : {}) as Record<string, unknown>;
      return {
        slug: text(p.slug),
        title: text(p.title),
        excerpt: text(p.excerpt),
        content: text(p.content),
        metaTitle: text(seo.metaTitle),
        metaDescription: text(seo.metaDescription),
        featuredImage: text(p.featuredImage),
        category: text(p.category),
        author: text(p.author),
        publishedAt: iso(p.publishedAt),
        updatedAt: iso(p.updatedAt),
      };
    })
    .filter((p) => /^[a-z0-9][a-z0-9-]{0,120}$/.test(p.slug) && p.title.trim())
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
}

/**
 * Students' results the admin has switched on, newest first, for /results.
 * Band, skill, test and date only: the names stay out of the HTML.
 */
async function loadResults(): Promise<ResultLine[]> {
  const { initFirebase } = await import('../api/_lib/shared.js');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { RESULTS_COLLECTION, byNewest, resultFromDoc } = await import('../src/lib/studentResults');
  initFirebase();
  const snap = await getFirestore().collection(RESULTS_COLLECTION).where('visible', '==', true).get();
  return snap.docs
    .map((d) => resultFromDoc(d.id, d.data()))
    .filter((r) => r.band)
    .sort(byNewest)
    .map(({ band, skill, test, testDate }) => ({ band, skill, test, testDate }));
}

async function load(): Promise<{ questions: RawQuestion[]; samples: RawSample[] }> {
  const { initFirebase } = await import('../api/_lib/shared.js');
  const { getFirestore } = await import('firebase-admin/firestore');
  initFirebase();
  const db = getFirestore();

  const snap = await db.collection('samples').where('status', '==', 'published').get();
  const samples: RawSample[] = snap.docs.map((d): RawSample => {
    const s = d.data();
    return {
      id: d.id,
      questionId: String(s.questionId ?? ''),
      slug: typeof s.slug === 'string' ? s.slug : '',
      taskType: s.taskType === 'task1' ? 'task1' : 'task2',
      sourceType: s.sourceType === 'student' ? 'student' : 'ai',
      band: Number(s.band) || 0,
      criteria: s.criteria && typeof s.criteria === 'object' ? s.criteria : null,
      mode: typeof s.mode === 'string' ? s.mode : undefined,
      sampleAnswer: typeof s.sampleAnswer === 'string' ? s.sampleAnswer : '',
      wordCount: Number(s.wordCount) || 0,
      outline: strings(s.outline),
      vocabulary: Array.isArray(s.vocabulary) ? s.vocabulary.filter((v: Record<string, unknown>) => v && v.word && v.uz) : [],
      grammarHighlights: strings(s.grammarHighlights),
      imageAlt: typeof s.imageAlt === 'string' ? s.imageAlt : undefined,
      sourceCredit: typeof s.sourceCredit === 'string' ? s.sourceCredit : undefined,
      publishedAt: asDate(s.publishedAt),
      updatedAt: asDate(s.pageChangedAt ?? s.publishedAt),
    };
  }).filter((s) => s.questionId);

  // Only the questions that have something to show, each read once.
  const ids = new Map<string, QuestionTask>();
  for (const s of samples) ids.set(s.questionId, s.taskType);
  const questions: RawQuestion[] = [];
  const entries = [...ids.entries()];
  for (let i = 0; i < entries.length; i += 100) {
    const part = entries.slice(i, i + 100);
    // A student's own Relax question lives in customQuestions, with its chart;
    // a bank question in task1_reports / task2_reports, its chart in task1_images.
    const custom = (id: string) => id.startsWith('cq_');
    const [bank, metas, charts] = await Promise.all([
      db.getAll(...part.map(([id, t]) => db.collection(custom(id) ? 'customQuestions' : t === 'task1' ? 'task1_reports' : 'task2_reports').doc(id))),
      db.getAll(...part.map(([id]) => db.collection('questionMeta').doc(id))),
      Promise.all(part.map(([id, t]) => (t === 'task1' && !custom(id) ? db.collection('task1_images').doc(id).get() : Promise.resolve(null)))),
    ]);
    part.forEach(([id, taskType], j) => {
      const text = bank[j].exists ? bank[j].get(custom(id) ? 'text' : 'report') : undefined;
      if (typeof text !== 'string' || !text.trim()) {
        console.warn(`prerender: question ${id} is no longer in the bank; its samples are not shown`);
        return;
      }
      const m = metas[j].exists ? metas[j].data() ?? {} : {};
      const chart = custom(id) ? bank[j].get('chart') : charts[j]?.exists ? charts[j]!.get('data') : null;
      questions.push({
        id,
        taskType,
        ...(custom(id) ? { custom: true } : {}),
        text,
        slug: typeof m.slug === 'string' ? m.slug : '',
        title: typeof m.title === 'string' ? m.title : '',
        topic: typeof m.topic === 'string' ? m.topic : '',
        chartType: typeof m.chartType === 'string' ? m.chartType : undefined,
        imageAlt: typeof m.imageAlt === 'string' ? m.imageAlt : undefined,
        chart: typeof chart === 'string' ? chart : null,
      });
    });
  }
  return { questions, samples };
}

async function write(path: string, content: string | Buffer): Promise<void> {
  const full = join(DIST, path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, content);
}

async function main(): Promise<void> {
  const template = await readFile(join(DIST, 'index.html'), 'utf8');
  const staticSitemap = await readFile('public/sitemap.xml', 'utf8');

  let site: BuiltSite;
  let posts: RawPost[] = [];
  let results: ResultLine[] = [];
  const haveCredentials = !!(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY);
  if (process.env.QUESTIONS_PRERENDER === 'skip' || !haveCredentials) {
    if (production && process.env.QUESTIONS_PRERENDER !== 'skip') {
      throw new Error('FIREBASE_* variables are missing in this production build, so the sample-answer pages cannot be built. Set QUESTIONS_PRERENDER=skip to deploy without them.');
    }
    console.warn('prerender: no Firebase credentials (or QUESTIONS_PRERENDER=skip); building an empty question list');
    site = buildPages([], []);
  } else {
    const { questions, samples } = await load();
    site = buildPages(questions, samples);
    for (const w of site.warnings) console.warn(`prerender: ${w}`);
    // A blog that cannot be read costs its pages and sitemap entries, never the deploy: the app still shows every post.
    posts = await loadPosts().catch((e) => {
      console.warn('prerender: blog posts could not be read, so they are left out of the sitemap:', e);
      return [];
    });
    // The same for results: the page itself still loads them in the browser.
    results = await loadResults().catch((e) => {
      console.warn('prerender: student results could not be read, so /results has no list in its HTML:', e);
      return [];
    });
  }

  // The home page is dist/index.html itself; /questions and /level-test have their own builders above.
  const otherPages = PUBLIC_PAGES.filter((page) => !['/', '/questions', '/level-test'].includes(page.path));
  const files = [
    ...renderSite(template, site),
    levelTestFile(template),
    ...otherPages.map((page) => staticPageFile(template, page, pageExtras(page.path, { posts, results }))),
    ...posts.map((post) => blogPostFile(template, post)),
  ];
  for (const f of files) await write(f.path, f.content);
  await write('sitemap.xml', sitemapXml(staticSitemap, site, posts));
  await write('404.html', notFoundHtml(template));
  // Last: every other page above was built from the plain index.html.
  const home = homeFile(template, homeSummary());
  await write(home.path, home.content);
  console.log(`prerender: ${site.pages.length} question pages, ${posts.length} blog posts, ${site.images.length} chart images, sitemap with ${site.pages.length + posts.length + 1} new entries`);
}

main().then(
  // firebase-admin keeps sockets open; the build should not wait for them.
  () => process.exit(0),
  (e) => {
    console.error('prerender: failed:', e);
    process.exit(1);
  },
);
