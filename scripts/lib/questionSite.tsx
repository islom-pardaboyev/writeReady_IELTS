/**
 * Builds the public sample-answer pages from the published samples. Pure: it
 * takes plain data and returns files. scripts/prerender-questions.tsx does the reading and
 * writing.
 */
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { AuthContext, type AuthContextValue } from '../../src/contexts/authContextDef';
import { QuestionsShell } from '../../src/components/questions/QuestionsShell';
import { QuestionView } from '../../src/components/questions/QuestionView';
import { QuestionList } from '../../src/components/questions/QuestionList';
import {
  LEVEL_TEST_DESCRIPTION, LEVEL_TEST_MINUTES as TEST_MINUTES, LEVEL_TEST_PATH, LEVEL_TEST_QUESTIONS as TEST_LENGTH, LEVEL_TEST_TITLE,
} from '../../src/lib/levelTestMeta';
import {
  EMBEDDED_DATA_ID, SITE_URL, essayTypeOf, excerptOf, fmtBand, pageDescription, pageTitle, questionDataPath, promptOf, questionPath, taskLabel, titleCase,
  type PublicSample, type PublicVocab, type QuestionImage, type QuestionIndexData, type QuestionPageData, type QuestionSummary, type QuestionTask,
} from '../../src/lib/questionData';
import type { PageSeo } from '../../src/lib/pageSeo';
import type { PageExtras } from './publicPageContent';

export interface RawSample {
  id: string;
  questionId: string;
  slug: string;
  taskType: QuestionTask;
  sourceType: 'student' | 'ai';
  band: number;
  criteria: PublicSample['criteria'];
  mode?: string;
  sampleAnswer: string;
  wordCount: number;
  outline: string[];
  vocabulary: PublicVocab[];
  grammarHighlights: string[];
  imageAlt?: string;
  sourceCredit?: string;
  publishedAt: Date | null;
  updatedAt: Date | null;
}

export interface RawQuestion {
  id: string;
  taskType: QuestionTask;
  text: string;
  slug: string;
  title: string;
  topic: string;
  chartType?: string;
  imageAlt?: string;
  /** The stored chart, a data URL (src/lib/task1Chart.ts). */
  chart: string | null;
  /** A question a student typed in Relax (customQuestions), not a bank question. */
  custom?: boolean;
}

export interface OutFile {
  /** Relative to dist/. */
  path: string;
  content: string | Buffer;
}

const INDEX_TITLE = 'Band 7+ IELTS Writing Sample Answers | WriteReady IELTS';
const INDEX_DESCRIPTION =
  'Band 7+ IELTS Writing Task 1 and Task 2 sample answers to real exam questions, with outlines, vocabulary in Uzbek and grammar notes.';
const DEFAULT_OG = { url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: 'WriteReady IELTS: practise IELTS Writing with AI feedback.' };

// ── Images ───────────────────────────────────────────────────────────────────

/** Width and height of a JPEG, PNG or WebP, read from its header. Null when it cannot tell. */
function imageSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length > 30 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    const chunk = bytes.toString('latin1', 12, 16);
    // VP8X keeps the size as 24-bit values minus one; VP8 (lossy) and VP8L (lossless) keep it in their frame headers.
    if (chunk === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
    if (chunk === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = bytes.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const length = bytes.readUInt16BE(i + 2);
      // Start-of-frame markers carry the size; C4, C8 and CC are other tables.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
      }
      i += 2 + length;
    }
  }
  return null;
}

function decodeChart(dataUrl: string | null): { bytes: Buffer; ext: 'jpg' | 'png' | 'webp' | 'pdf' } | null {
  const m = dataUrl ? /^data:([a-z]+\/[a-z0-9.+-]+);base64,(.+)$/is.exec(dataUrl.trim()) : null;
  if (!m) return null;
  const type = m[1].toLowerCase();
  const ext = type === 'application/pdf' ? 'pdf' : type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : type === 'image/jpeg' || type === 'image/jpg' ? 'jpg' : null;
  return ext ? { bytes: Buffer.from(m[2], 'base64'), ext } : null;
}

// ── Pages ────────────────────────────────────────────────────────────────────

const latest = (dates: (Date | null)[]) => new Date(Math.max(0, ...dates.map((d) => d?.getTime() ?? 0)));
const earliest = (dates: (Date | null)[]) => {
  const times = dates.map((d) => d?.getTime() ?? 0).filter(Boolean);
  return new Date(times.length ? Math.min(...times) : Date.now());
};

function summaryOf(p: QuestionPageData): QuestionSummary {
  return {
    slug: p.slug,
    taskType: p.taskType,
    title: p.title,
    topic: p.topic,
    ...(p.chartType ? { chartType: p.chartType } : {}),
    excerpt: promptOf(p.taskType, p.questionText),
    ...(p.taskType === 'task2' && essayTypeOf(p.questionText) ? { essayType: essayTypeOf(p.questionText) } : {}),
    ...(p.image?.kind === 'image' ? { image: { src: p.image.src, width: p.image.width, height: p.image.height } } : {}),
    bestBand: Math.max(...p.samples.map((s) => s.band)),
    sampleCount: p.samples.length,
    hasStudentSample: p.samples.some((s) => s.sourceType === 'student'),
  };
}

/** 3 to 5 others of the same task: same topic first, then (Task 1) the same chart type, then the rest. */
function relatedTo(p: QuestionPageData, all: QuestionSummary[]): QuestionSummary[] {
  const others = all.filter((q) => q.taskType === p.taskType && q.slug !== p.slug);
  const rank = (q: QuestionSummary) => (q.topic === p.topic ? 0 : p.chartType && q.chartType === p.chartType ? 1 : 2);
  return others
    .sort((a, b) => rank(a) - rank(b) || b.bestBand - a.bestBand || a.slug.localeCompare(b.slug))
    .slice(0, 5);
}

export interface BuiltSite {
  pages: QuestionPageData[];
  index: QuestionIndexData;
  images: OutFile[];
  warnings: string[];
}

export function buildPages(questions: RawQuestion[], samples: RawSample[], now = new Date()): BuiltSite {
  const warnings: string[] = [];
  const byQuestion = new Map<string, RawSample[]>();
  for (const s of samples) {
    if (!s.sampleAnswer.trim()) continue;
    byQuestion.set(s.questionId, [...(byQuestion.get(s.questionId) ?? []), s]);
  }
  const pages: QuestionPageData[] = [];
  const images: OutFile[] = [];
  const seenSlugs = new Set<string>();
  for (const q of questions) {
    const own = byQuestion.get(q.id);
    if (!own?.length) continue;
    const slug = q.slug || own.find((s) => s.slug)?.slug || '';
    if (!/^[a-z0-9-]{1,80}$/.test(slug) || seenSlugs.has(`${q.taskType}/${slug}`)) {
      warnings.push(`question ${q.id} has published samples but no usable slug yet; skipped until it gets one`);
      continue;
    }
    seenSlugs.add(`${q.taskType}/${slug}`);
    // Student answers first, then model answers; the best band first within each.
    const ordered = [...own].sort((a, b) =>
      (a.sourceType === b.sourceType ? 0 : a.sourceType === 'student' ? -1 : 1) || b.band - a.band || a.id.localeCompare(b.id));
    // The reviewed AI answer carries the fullest notes; a student answer's are used when there is no AI one.
    const notesFrom = (pick: (s: RawSample) => unknown[]) =>
      [...own].sort((a, b) => (a.sourceType === 'ai' ? -1 : 1) - (b.sourceType === 'ai' ? -1 : 1) || pick(b).length - pick(a).length)
        .find((s) => pick(s).length > 0);

    let image: QuestionImage | null = null;
    if (q.taskType === 'task1') {
      const chart = decodeChart(q.chart);
      if (chart) {
        const file = `question-images/${slug}.${chart.ext}`;
        images.push({ path: file, content: chart.bytes });
        const size = chart.ext === 'pdf' ? null : imageSize(chart.bytes);
        if (chart.ext !== 'pdf' && !size) warnings.push(`could not read the size of ${file}; using 1200x800`);
        const alt = q.imageAlt || own.find((s) => s.imageAlt)?.imageAlt
          || `${q.chartType ?? 'Chart'} for the IELTS Writing Task 1 question: ${titleCase(q.title || 'sample question').toLowerCase()}`;
        image = { src: `/${file}`, kind: chart.ext === 'pdf' ? 'pdf' : 'image', width: size?.width ?? 1200, height: size?.height ?? 800, alt };
      } else {
        warnings.push(`Task 1 question ${q.id} (${slug}) has no readable chart; its page has no image`);
      }
    }

    pages.push({
      questionId: q.id,
      slug,
      taskType: q.taskType,
      ...(q.custom ? { custom: true } : {}),
      title: q.title || excerptOf(q.text, 60),
      topic: q.topic || 'Other',
      ...(q.taskType === 'task1' && q.chartType ? { chartType: q.chartType } : {}),
      questionText: q.text,
      image,
      samples: ordered.map((s) => ({
        id: s.id,
        sourceType: s.sourceType,
        band: s.band,
        criteria: s.sourceType === 'student' ? s.criteria : null,
        ...(s.sourceType === 'student' && s.mode ? { mode: s.mode } : {}),
        sampleAnswer: s.sampleAnswer.trim(),
        wordCount: s.wordCount,
      })),
      outline: notesFrom((s) => s.outline)?.outline ?? [],
      vocabulary: notesFrom((s) => s.vocabulary)?.vocabulary ?? [],
      grammarHighlights: notesFrom((s) => s.grammarHighlights)?.grammarHighlights ?? [],
      related: [],
      ...(own.some((s) => s.sourceCredit) ? { sourceCredit: own.find((s) => s.sourceCredit)!.sourceCredit } : {}),
      publishedAt: earliest(own.map((s) => s.publishedAt)).toISOString(),
      updatedAt: latest(own.map((s) => s.updatedAt ?? s.publishedAt)).toISOString(),
    });
  }

  const summaries = pages.map(summaryOf).sort((a, b) =>
    a.taskType.localeCompare(b.taskType) || b.bestBand - a.bestBand || a.title.localeCompare(b.title));
  for (const p of pages) p.related = relatedTo(p, summaries);
  const topics = [...new Set(summaries.map((s) => s.topic))].sort((a, b) => (a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b)));
  return { pages, index: { questions: summaries, topics, generatedAt: now.toISOString() }, images, warnings };
}

// ── HTML ─────────────────────────────────────────────────────────────────────

const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** JSON inside a <script>: nothing in it can close the tag. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

interface Head {
  title: string;
  description: string;
  path: string;
  type: 'article' | 'website';
  image: { url: string; width: number; height: number; alt: string };
  jsonLd: unknown[];
  preloadImage?: string;
  embedded: unknown;
}

/**
 * The built index.html with this page's head and content. The site's own
 * title, description, canonical, Open Graph, Twitter and JSON-LD tags are
 * replaced, never duplicated; everything else (styles, scripts, the theme
 * script) stays as Vite built it.
 */
function pageHtml(template: string, head: Head, appHtml: string): string {
  let html = template
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="(?:description|keywords)"[\s\S]*?\/?>/gi, '')
    .replace(/<link\s+rel="canonical"[\s\S]*?\/?>/gi, '')
    .replace(/<meta\s+property="og:[^"]*"[\s\S]*?\/?>/gi, '')
    .replace(/<meta\s+name="twitter:[^"]*"[\s\S]*?\/?>/gi, '')
    .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, '');
  const url = `${SITE_URL}${head.path}`;
  const tags = [
    `<title>${escText(head.title)}</title>`,
    `<meta name="description" content="${escAttr(head.description)}" />`,
    `<link rel="canonical" href="${escAttr(url)}" />`,
    `<meta property="og:type" content="${head.type}" />`,
    `<meta property="og:url" content="${escAttr(url)}" />`,
    `<meta property="og:title" content="${escAttr(head.title)}" />`,
    `<meta property="og:description" content="${escAttr(head.description)}" />`,
    `<meta property="og:image" content="${escAttr(head.image.url)}" />`,
    `<meta property="og:image:width" content="${head.image.width}" />`,
    `<meta property="og:image:height" content="${head.image.height}" />`,
    `<meta property="og:image:alt" content="${escAttr(head.image.alt)}" />`,
    `<meta property="og:site_name" content="WriteReady IELTS" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escAttr(head.title)}" />`,
    `<meta name="twitter:description" content="${escAttr(head.description)}" />`,
    `<meta name="twitter:image" content="${escAttr(head.image.url)}" />`,
    `<meta name="twitter:image:alt" content="${escAttr(head.image.alt)}" />`,
    ...(head.preloadImage ? [`<link rel="preload" as="image" href="${escAttr(head.preloadImage)}" fetchpriority="high" />`] : []),
    ...head.jsonLd.map((ld) => `<script type="application/ld+json">${scriptJson(ld)}</script>`),
    `<script id="${EMBEDDED_DATA_ID}" type="application/json">${scriptJson(head.embedded)}</script>`,
  ].join('\n    ');
  html = html.replace(/<\/head>/i, `    ${tags}\n  </head>`);

  // The loading logo in #root becomes the page itself. React replaces it
  // with the same page when the app starts.
  const start = html.indexOf('<div id="root">');
  const bodyEnd = html.lastIndexOf('</body>');
  const rootEnd = html.lastIndexOf('</div>', bodyEnd);
  if (start < 0 || bodyEnd < 0 || rootEnd < start) throw new Error('index.html has no <div id="root"> to fill');
  return `${html.slice(0, start)}<div id="root">${appHtml}</div>${html.slice(rootEnd + '</div>'.length)}`;
}

// The page as a visitor who is not signed in sees it: the shared header needs an account context.
const noop = async () => {};
const visitor: AuthContextValue = {
  user: null, profile: null, loading: false,
  signIn: async () => 'signed-in', signInWithGoogle: noop, logOut: noop, refreshProfile: noop,
  updateDisplayName: noop, changePassword: noop, avatarUrl: null, accountPhoto: null, setAvatar: noop,
};

const render = (path: string, node: ReactNode) =>
  renderToString(
    <AuthContext.Provider value={visitor}>
      <StaticRouter location={path}><QuestionsShell>{node}</QuestionsShell></StaticRouter>
    </AuthContext.Provider>,
  );

function articleLd(p: QuestionPageData, title: string, description: string, imageUrl: string) {
  const url = `${SITE_URL}${questionPath(p.taskType, p.slug)}`;
  const org = { '@type': 'Organization', name: 'WriteReady IELTS', url: SITE_URL, logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.png` } };
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: title.length > 110 ? `${title.slice(0, 107)}…` : title,
      description,
      image: [imageUrl],
      datePublished: p.publishedAt,
      dateModified: p.updatedAt,
      author: org,
      publisher: org,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      inLanguage: 'en',
      articleSection: `IELTS Writing ${taskLabel(p.taskType)}`,
      about: p.topic,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Sample answers', item: `${SITE_URL}/questions` },
        { '@type': 'ListItem', position: 2, name: taskLabel(p.taskType), item: `${SITE_URL}/questions?task=${p.taskType}` },
        { '@type': 'ListItem', position: 3, name: titleCase(p.title), item: url },
      ],
    },
  ];
}

export function renderSite(template: string, site: BuiltSite): OutFile[] {
  const files: OutFile[] = [...site.images];
  for (const p of site.pages) {
    const path = questionPath(p.taskType, p.slug);
    const title = pageTitle(p);
    const description = pageDescription(p);
    const chart = p.image?.kind === 'image' ? p.image : null;
    const image = chart
      ? { url: `${SITE_URL}${chart.src}`, width: chart.width, height: chart.height, alt: chart.alt }
      : DEFAULT_OG;
    const html = pageHtml(template, {
      title,
      description,
      path,
      type: 'article',
      image,
      preloadImage: chart?.src,
      jsonLd: articleLd(p, title, description, image.url),
      embedded: { path, kind: 'question', data: p },
    }, render(path, <QuestionView data={p} />));
    files.push({ path: `questions/${p.taskType}/${p.slug}/index.html`, content: html });
    files.push({ path: questionDataPath(p.taskType, p.slug).slice(1), content: JSON.stringify(p) });
  }

  const indexHtml = pageHtml(template, {
    title: INDEX_TITLE,
    description: INDEX_DESCRIPTION,
    path: '/questions',
    type: 'website',
    image: DEFAULT_OG,
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'IELTS Writing sample answers',
      url: `${SITE_URL}/questions`,
      description: INDEX_DESCRIPTION,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: site.index.questions.map((q, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: `${SITE_URL}${questionPath(q.taskType, q.slug)}`,
          name: `${taskLabel(q.taskType)}: ${titleCase(q.title)}, Band ${fmtBand(q.bestBand)}`,
        })),
      },
    }],
    embedded: { path: '/questions', kind: 'index', data: site.index },
  }, render('/questions', <QuestionList data={site.index} />));
  files.push({ path: 'questions/index.html', content: indexHtml });
  files.push({ path: 'question-data/index.json', content: JSON.stringify(site.index) });
  return files;
}

/**
 * dist/level-test/index.html: the level test with its own title, description,
 * canonical and structured data in the HTML, so a search for "level check"
 * can show it without running any script. The text inside #root is what a
 * crawler (and a slow phone) reads first; React replaces it with the page.
 */
export function levelTestFile(template: string): OutFile {
  const url = `${SITE_URL}${LEVEL_TEST_PATH}`;
  const org = { '@type': 'Organization', name: 'WriteReady IELTS', url: SITE_URL, logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.png` } };
  const content = (
    <div className="mx-auto w-full max-w-[560px] px-4 pb-16 pt-6 sm:pt-10">
      <h1 className="text-balance font-display text-2xl font-extrabold leading-[1.15] tracking-[-0.025em]">English level check</h1>
      <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
        A free English level test with {TEST_LENGTH} multiple-choice questions, about {TEST_MINUTES} minutes. The questions start easy and get
        harder. At the end you see your level, from A1 to C2, on the CEFR scale. You do not need an account.
      </p>
      <p lang="uz" className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
        Ingliz tili darajangizni bepul aniqlang: {TEST_LENGTH} ta savol, taxminan {TEST_MINUTES} daqiqa.
      </p>
      <p className="mt-5">
        <a href={LEVEL_TEST_PATH} className="font-semibold text-[var(--ink-blue)]">Start the level check</a>
      </p>
    </div>
  );
  const html = pageHtml(template, {
    title: `${LEVEL_TEST_TITLE} | WriteReady IELTS`,
    description: LEVEL_TEST_DESCRIPTION,
    path: LEVEL_TEST_PATH,
    type: 'website',
    image: DEFAULT_OG,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'English level check',
        url,
        description: LEVEL_TEST_DESCRIPTION,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Any',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        inLanguage: 'en',
        publisher: org,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'WriteReady IELTS', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'English level check', item: url },
        ],
      },
    ],
    embedded: { path: LEVEL_TEST_PATH, kind: 'page', data: null },
  }, render(LEVEL_TEST_PATH, content));
  return { path: 'level-test/index.html', content: html };
}

/** A published blog post, as the build reads it from `blogPosts`. */
export interface RawPost {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  metaTitle: string;
  metaDescription: string;
  featuredImage: string;
  category: string;
  author: string;
  publishedAt: string | null;
  updatedAt: string | null;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };

/**
 * The post's words as plain paragraphs, for the HTML a crawler reads before
 * any script runs. HTML from the editor loses its tags; Markdown loses its
 * marks. Never the post's own HTML: nothing it holds is put into the page.
 */
export function postParagraphs(content: string): string[] {
  const html = content.trimStart().startsWith('<');
  const textOnly = html
    ? content
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|h[1-6]|li|blockquote|div|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e: string) => ENTITIES[e])
    : content
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/\*\*|__|`/g, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  return textOnly.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 200);
}

/** A post's picture as a full address, or null for one stored inline or missing. */
function postImage(src: string): string | null {
  if (/^https:\/\//.test(src)) return src;
  if (src.startsWith('/')) return `${SITE_URL}${src}`;
  return null;
}

/**
 * dist/blog/<slug>/index.html: the post's own title, description, canonical
 * and BlogPosting data in the HTML, and its text inside #root, so search
 * engines list it without running the app. A post published after the build
 * still opens: vercel.json sends any /blog/<slug> to the app.
 */
export function blogPostFile(template: string, post: RawPost): OutFile {
  const path = `/blog/${post.slug}`;
  const url = `${SITE_URL}${path}`;
  const title = post.metaTitle.trim() || `${post.title} | WriteReady IELTS`;
  const description = (post.metaDescription.trim() || post.excerpt.trim() || post.title).slice(0, 300);
  const image = postImage(post.featuredImage);
  const content = renderToString(
    <article className="mx-auto w-full max-w-[720px] px-4 pb-16 pt-10">
      <p className="text-sm text-[var(--text-secondary)]"><a href="/blog">IELTS Writing Blog</a>{post.category ? ` · ${post.category}` : ''}</p>
      <h1 className="mt-2 text-balance font-display text-3xl font-extrabold leading-[1.15] tracking-[-0.025em]">{post.title}</h1>
      {post.excerpt ? <p className="mt-3 text-lg leading-relaxed text-[var(--text-secondary)]">{post.excerpt}</p> : null}
      {postParagraphs(post.content).map((para, i) => <p key={i} className="mt-4 text-base leading-relaxed">{para}</p>)}
    </article>,
  );
  const org = { '@type': 'Organization', name: 'WriteReady IELTS', url: SITE_URL, logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.png` } };
  const html = pageHtml(template, {
    title,
    description,
    path,
    type: 'article',
    // Telegram and others get the site picture: a post's own picture has no known size.
    image: DEFAULT_OG,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title.slice(0, 110),
        description,
        url,
        mainEntityOfPage: url,
        ...(image ? { image: [image] } : {}),
        ...(post.publishedAt ? { datePublished: post.publishedAt } : {}),
        ...(post.updatedAt || post.publishedAt ? { dateModified: post.updatedAt || post.publishedAt } : {}),
        author: post.author ? { '@type': 'Person', name: post.author } : org,
        publisher: org,
        inLanguage: 'en',
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Blog', item: `${SITE_URL}/blog` },
          { '@type': 'ListItem', position: 2, name: post.title, item: url },
        ],
      },
    ],
    embedded: { path, kind: 'page', data: null },
  }, content);
  return { path: `blog/${post.slug}/index.html`, content: html };
}

/**
 * dist/404.html, which Vercel serves (with a 404 status) for a file that does
 * not exist: a question page that was never built or was taken down. It is
 * the app itself, so the visitor gets the site's own "not found" screen with
 * links back, instead of Vercel's plain-text one. Kept out of search results.
 */
export function notFoundHtml(template: string): string {
  return template
    .replace(/<meta\s+name="robots"[\s\S]*?\/?>/gi, '')
    .replace(/<\/head>/i, '    <meta name="robots" content="noindex" />\n  </head>');
}

/**
 * dist/<path>/index.html for the other public pages (pricing, FAQ, blog, the
 * legal pages): the page's own title, description and canonical address in the
 * HTML, and its name and description as text inside #root, so a search engine
 * that does not run scripts still reads what the page is about. React replaces
 * the text when the app starts.
 */
export function staticPageFile(template: string, page: PageSeo, extras: PageExtras | null = null): OutFile {
  const url = `${SITE_URL}${page.path}`;
  const content = renderToString(
    <div className="mx-auto w-full max-w-[720px] px-4 pb-16 pt-10">
      <h1 className="text-balance font-display text-3xl font-extrabold leading-[1.15] tracking-[-0.025em]">{page.title}</h1>
      <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">{page.description}</p>
      {extras?.body}
    </div>,
  );
  const html = pageHtml(template, {
    title: `${page.title} | WriteReady IELTS`,
    description: page.description,
    path: page.path,
    type: 'website',
    image: DEFAULT_OG,
    jsonLd: [
      page.tool
        ? {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: page.title,
          url,
          description: page.description,
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Any',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          inLanguage: 'en',
          publisher: { '@type': 'Organization', name: 'WriteReady IELTS', url: SITE_URL },
        }
        : {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: page.title,
          url,
          description: page.description,
          isPartOf: { '@type': 'WebSite', name: 'WriteReady IELTS', url: SITE_URL },
        },
      ...(extras?.jsonLd ?? []),
    ],
    embedded: { path: page.path, kind: 'page', data: null },
  }, content);
  return { path: `${page.path.slice(1)}/index.html`, content: html };
}

/**
 * dist/index.html with the home page in words inside #root (homeSummary),
 * for readers that do not run scripts. The loading logo stays what visitors
 * see: index.html's own style hides #wr-seo unless scripts are off, and React
 * clears #root when it starts. Every app address shares this file, and those
 * are kept out of search (robots.txt, X-Robots-Tag in vercel.json, RouteTitle).
 */
export function homeFile(template: string, summary: ReactNode): OutFile {
  const bodyEnd = template.lastIndexOf('</body>');
  const rootEnd = template.lastIndexOf('</div>', bodyEnd);
  if (template.indexOf('<div id="root">') < 0 || rootEnd < 0) throw new Error('index.html has no <div id="root"> to fill');
  const html = `${template.slice(0, rootEnd)}  <div id="wr-seo">${renderToString(summary)}</div>\n    ${template.slice(rootEnd)}`;
  return { path: 'index.html', content: html };
}

// ── Sitemap ──────────────────────────────────────────────────────────────────

/**
 * The site's own pages (public/sitemap.xml, moved to the www address the site
 * answers on) plus /questions and every question page, with the chart of each
 * Task 1 page as an image entry.
 */
export function sitemapXml(staticSitemap: string, site: BuiltSite, posts: RawPost[] = []): string {
  const blocks = (staticSitemap.match(/<url>[\s\S]*?<\/url>/g) ?? [])
    .map((b) => b.replace(/https:\/\/writeready\.uz/g, SITE_URL))
    .filter((b) => !b.includes(`<loc>${SITE_URL}/questions`));
  const day = (iso: string) => iso.slice(0, 10);
  const lastUpdate = site.pages.reduce((max, p) => (p.updatedAt > max ? p.updatedAt : max), site.index.generatedAt);
  blocks.push(`<url>\n    <loc>${SITE_URL}/questions</loc>\n    <lastmod>${day(lastUpdate)}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>`);
  for (const p of site.pages) {
    const image = p.image?.kind === 'image'
      ? `\n    <image:image>\n      <image:loc>${escText(`${SITE_URL}${p.image.src}`)}</image:loc>\n    </image:image>`
      : '';
    blocks.push(`<url>\n    <loc>${escText(`${SITE_URL}${questionPath(p.taskType, p.slug)}`)}</loc>\n    <lastmod>${day(p.updatedAt)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>${image}\n  </url>`);
  }
  for (const post of posts) {
    const changed = post.updatedAt || post.publishedAt;
    blocks.push(`<url>\n    <loc>${escText(`${SITE_URL}/blog/${post.slug}`)}</loc>${changed ? `\n    <lastmod>${day(changed)}</lastmod>` : ''}\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n  ${blocks.join('\n  ')}\n</urlset>\n`;
}
