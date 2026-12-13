/**
 * The words the build puts into the HTML of the public pages, for search
 * engines and AI assistants that read a page without running its scripts
 * (scripts/lib/questionSite.tsx writes them; React replaces them once the app
 * starts). Plain text drawn from the same data the pages use (the FAQ, the
 * plans), so the two can never say different things. Pure: no reading or
 * writing here.
 */
import type { ReactNode } from 'react';
import { GROUPS, HOME_QUESTIONS, faqJsonLd } from '../../src/lib/faq';
import { PLAN_INFO } from '../../src/lib/plans';
import { FREE_EVERY_DAYS } from '../../api/_lib/freeReport';
import { LEGAL, TELEGRAM_CONTACT_URL } from '../../src/lib/legal';
import { INSTAGRAM_URL, TELEGRAM_BOT_URL, TELEGRAM_CHANNEL_URL } from '../../src/lib/links';
import { SITE_URL } from '../../src/lib/questionData';
import { SAMPLE_ESSAY, SAMPLE_FEEDBACK, SAMPLE_QUESTION } from '../../src/components/report/sampleReport';
import { formatTestDate } from '../../src/lib/studentResults';
import { guidePageFor } from '../../src/lib/guidePages';

/** A blog post as the blog list shows it. */
export interface PostLink {
  slug: string;
  title: string;
  excerpt: string;
}

/** A student result as /results shows it, without the student's name. */
export interface ResultLine {
  band: string;
  skill: string;
  test: string;
  /** YYYY-MM-DD */
  testDate: string;
}

/** What the build read from the database for the public pages. */
export interface PageData {
  posts?: PostLink[];
  results?: ResultLine[];
}

export interface PageExtras {
  /** Shown under the page's title and description. */
  body: ReactNode;
  /** Structured data added to the page's own. */
  jsonLd: unknown[];
}

const H2 = 'mt-8 font-display text-xl font-extrabold';
const P = 'mt-3 text-base leading-relaxed';
const uzs = (n: number) => `${n.toLocaleString('en-US')} UZS`;
const PAID = ['basic', 'standard', 'premium'] as const;

/** The site's own accounts, for the Organization in structured data. */
export const SAME_AS = [TELEGRAM_CHANNEL_URL, TELEGRAM_BOT_URL, INSTAGRAM_URL];

function faqExtras(): PageExtras {
  return {
    body: GROUPS.map((g) => (
      <section key={g.title}>
        <h2 className={H2}>{g.title}</h2>
        {g.items.map((item) => (
          <div key={item.q}>
            <h3 className="mt-5 text-base font-bold">{item.q}</h3>
            <p className="mt-1.5 text-base leading-relaxed">{item.plain}</p>
          </div>
        ))}
      </section>
    )),
    jsonLd: [JSON.parse(faqJsonLd())],
  };
}

function pricingExtras(): PageExtras {
  return {
    body: (
      <>
        <h2 className={H2}>Plans</h2>
        <ul className="mt-3 list-disc pl-5">
          <li className="mt-1.5">
            Free: 1 full AI feedback report every {FREE_EVERY_DAYS} days, the same report as on a paid plan. No card needed.
          </li>
          {PAID.map((id) => (
            <li key={id} className="mt-1.5">
              {PLAN_INFO[id].label}: {uzs(PLAN_INFO[id].monthlyPriceUZS)} a month for {PLAN_INFO[id].monthlyAnalyses} full AI reports,
              each with sentence-by-sentence notes, vocabulary with Uzbek meanings, grammar points and a model answer.
            </li>
          ))}
        </ul>
        <p className={P}>
          Each plan is paid for one month at a time and does not renew automatically. Report packs and a custom monthly plan are on this
          page too.
        </p>
      </>
    ),
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: 'WriteReady IELTS Writing feedback',
      serviceType: 'IELTS Writing feedback',
      url: `${SITE_URL}/pricing`,
      areaServed: 'UZ',
      provider: { '@type': 'Organization', name: LEGAL.service, url: SITE_URL },
      offers: [
        { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'UZS', description: `1 full report every ${FREE_EVERY_DAYS} days` },
        ...PAID.map((id) => ({
          '@type': 'Offer',
          name: PLAN_INFO[id].label,
          price: String(PLAN_INFO[id].monthlyPriceUZS),
          priceCurrency: 'UZS',
          description: `${PLAN_INFO[id].monthlyAnalyses} AI feedback reports a month`,
        })),
      ],
    }],
  };
}

/** What each average rounds to, as on the page's own table (src/pages/BandCalculatorPage.tsx). */
const ROUNDING: [string, string][] = [['6.125', '6.0'], ['6.25', '6.5'], ['6.375', '6.5'], ['6.625', '6.5'], ['6.75', '7.0'], ['6.875', '7.0']];

function bandCalculatorExtras(): PageExtras {
  return {
    body: (
      <>
        <h2 className={H2}>How IELTS rounds your band</h2>
        <p className={P}>
          IELTS adds your Listening, Reading, Writing and Speaking bands and divides by four. The average is then rounded to the nearest half
          band. If it lands exactly on a quarter, it rounds up: 6.25 becomes 6.5, and 6.75 becomes 7.0. But 6.125 drops to 6.0.
        </p>
        <ul className="mt-3 list-disc pl-5">
          {ROUNDING.map(([avg, band]) => <li key={avg}>Average {avg} → overall band {band}</li>)}
        </ul>
        <p className={P}>
          Example: Listening 6.5, Reading 6.5, Writing 5.5 and Speaking 6.0 add up to 24.5. Divided by four that is 6.125, so the overall band
          is 6.0.
        </p>
        <p lang="uz" className={P}>
          IELTS umumiy bali to‘rtta ko‘nikma balining o‘rtachasi bo‘lib, eng yaqin yarim ballgacha yaxlitlanadi.
        </p>
      </>
    ),
    jsonLd: [],
  };
}

function blogExtras(posts: PostLink[]): PageExtras | null {
  if (!posts.length) return null;
  return {
    body: (
      <ul className="mt-6 list-none p-0">
        {posts.map((p) => (
          <li key={p.slug} className="mt-5">
            <a href={`/blog/${p.slug}`} className="font-display text-lg font-extrabold text-[var(--ink-blue)]">{p.title}</a>
            {p.excerpt ? <p className="mt-1 text-base leading-relaxed">{p.excerpt}</p> : null}
          </li>
        ))}
      </ul>
    ),
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: 'WriteReady IELTS Writing Blog',
      url: `${SITE_URL}/blog`,
      publisher: { '@type': 'Organization', name: LEGAL.service, url: SITE_URL },
      blogPost: posts.map((p) => ({ '@type': 'BlogPosting', headline: p.title.slice(0, 110), url: `${SITE_URL}/blog/${p.slug}` })),
    }],
  };
}

/** A guide page (src/lib/guidePages.ts) in words, with its questions as FAQPage data. */
function guideExtras(path: string): PageExtras | null {
  const page = guidePageFor(path);
  if (!page) return null;
  return {
    body: (
      <>
        <p className={P}>{page.lead}</p>
        {page.sections.map((s) => (
          <section key={s.heading} lang={s.uz ? 'uz' : undefined}>
            <h2 className={H2}>{s.heading}</h2>
            {s.paragraphs?.map((x) => <p key={x} className={P}>{x}</p>)}
            {s.bullets ? <ul className="mt-3 list-disc pl-5">{s.bullets.map((b) => <li key={b} className="mt-1.5">{b}</li>)}</ul> : null}
          </section>
        ))}
        <h2 className={H2}>Questions</h2>
        {page.faqs.map((f) => (
          <div key={f.q}>
            <h3 className="mt-5 text-base font-bold">{f.q}</h3>
            <p className="mt-1.5 text-base leading-relaxed">{f.a}</p>
          </div>
        ))}
        <p className={P}><a href={page.cta.to}>{page.cta.label}</a> · <a href="/sample-report">See a sample report</a></p>
      </>
    ),
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: page.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    }],
  };
}

const CRITERION_NAMES = {
  taskAchievement: 'Task Response',
  coherenceCohesion: 'Coherence and Cohesion',
  lexicalResource: 'Lexical Resource',
  grammaticalRangeAccuracy: 'Grammatical Range and Accuracy',
} as const;

/** The made-up essay and its whole report, as words (src/components/report/sampleReport.ts). */
function sampleReportExtras(): PageExtras {
  const f = SAMPLE_FEEDBACK;
  const fixes = f.sentenceAnalysis.filter((s) => s.improved);
  return {
    body: (
      <>
        <p className={P}>
          This essay and its bands are made up to show what a WriteReady report contains. Nothing here comes from a real student. Your own
          report has the same parts, written about your essay.
        </p>
        <h2 className={H2}>The question (IELTS Writing Task 2)</h2>
        <p className={P}>{SAMPLE_QUESTION}</p>
        <h2 className={H2}>The essay ({f.wordCount} words)</h2>
        {SAMPLE_ESSAY.split('\n\n').map((para, i) => <p key={i} className={P}>{para}</p>)}

        <h2 className={H2}>Band scores: overall {f.scores.overall.toFixed(1)}</h2>
        <ul className="mt-3 list-disc pl-5">
          {(Object.keys(CRITERION_NAMES) as (keyof typeof CRITERION_NAMES)[]).map((k) => (
            <li key={k} className="mt-1.5">
              {CRITERION_NAMES[k]}: Band {f.scores[k].toFixed(1)}. Done well: {f.feedback[k].strengths.join(' ')} Next: {f.feedback[k].issues.join(' ')}
            </li>
          ))}
        </ul>
        {f.bandGapAnalysis ? <p className={P}>What stands between this essay and the next band: {f.bandGapAnalysis}</p> : null}

        <h2 className={H2}>Fix these first</h2>
        <ol className="mt-3 list-decimal pl-5">{f.priorityFixes.map((x) => <li key={x} className="mt-1.5">{x}</li>)}</ol>

        <h2 className={H2}>Sentence by sentence</h2>
        <p className={P}>Every sentence gets a note. These are the ones with a better version:</p>
        <ul className="mt-3 list-disc pl-5">
          {fixes.map((s) => (
            <li key={s.sentence} className="mt-3">
              Wrote: “{s.sentence}” Better: “{s.improved}” Why: {s.feedback}
            </li>
          ))}
        </ul>

        <h2 className={H2}>Grammar points</h2>
        <ul className="mt-3 list-disc pl-5">
          {f.grammar.map((g) => <li key={g.point} className="mt-1.5">{g.point}: {g.explanation} Correct: “{g.example}”</li>)}
        </ul>

        <h2 className={H2}>Vocabulary, with Uzbek meanings</h2>
        <ul className="mt-3 list-disc pl-5">
          {f.vocabulary.map((v) => <li key={v.word} className="mt-1.5">{v.word} (<span lang="uz">{v.uzbek}</span>): {v.english}</li>)}
          {f.topicCollocations.map((c) => <li key={c.collocation} className="mt-1.5">{c.collocation} (<span lang="uz">{c.uzbek}</span>): {c.english}. {c.example}</li>)}
        </ul>

        <h2 className={H2}>A band 8 answer to the same question</h2>
        {f.sampleResponse.split('\n\n').map((para, i) => <p key={i} className={P}>{para}</p>)}

        <p className={P}><a href="/writing/quick">Write your own essay and get a report like this</a>. One full report every {FREE_EVERY_DAYS} days is free.</p>
      </>
    ),
    jsonLd: [],
  };
}

const halfBand = (b: string) => Number.parseFloat(b);

/** Every result the admin has switched on, without names: the page keeps personal details out. */
function resultsExtras(results: ResultLine[]): PageExtras | null {
  if (!results.length) return null;
  const sevenPlus = results.filter((r) => halfBand(r.band) >= 7).length;
  return {
    body: (
      <>
        <p className={P}>
          {results.length} IELTS result{results.length === 1 ? '' : 's'} from students who practised with WriteReady
          {sevenPlus ? `, ${sevenPlus} of them Band 7 or higher` : ''}. Each one is a real test report form; the page shows the certificate
          with the student’s personal details hidden.
        </p>
        <ul className="mt-3 list-disc pl-5">
          {results.map((r, i) => (
            <li key={i} className="mt-1.5">
              {r.skill} Band {r.band}, {r.test}{r.testDate ? `, ${formatTestDate(r.testDate)}` : ''}
            </li>
          ))}
        </ul>
      </>
    ),
    jsonLd: [],
  };
}

/** Extra words and structured data for a public page, or null when its title and description say enough. */
export function pageExtras(path: string, data: PageData = {}): PageExtras | null {
  const guide = guideExtras(path);
  if (guide) return guide;
  switch (path) {
    case '/faq': return faqExtras();
    case '/pricing': return pricingExtras();
    case '/band-calculator': return bandCalculatorExtras();
    case '/blog': return blogExtras(data.posts ?? []);
    case '/sample-report': return sampleReportExtras();
    case '/results': return resultsExtras(data.results ?? []);
    default: return null;
  }
}

/** The modes as the home page describes them (src/pages/LandingPage.tsx, MODES). */
const MODES = [
  ['Mock exam', '60 minutes', 'Task 1 and Task 2 back to back, timed exactly like test day.'],
  ['Practice', 'no timer', 'Both tasks at your own pace, with a new question whenever you want one.'],
  ['Quick write', 'one task', 'One Task 1 or Task 2 question for a short session, with a timer or without.'],
  ['Relax', 'any question', 'Paste any question you like, add its chart, and write with no countdown.'],
] as const;

/**
 * The home page in words, for dist/index.html. Visitors never see it: the
 * page's own style hides it until the app replaces it (index.html, #wr-seo),
 * and it shows only when scripts are off. Readers that do not run scripts,
 * such as AI assistants, read it as the page.
 */
export function homeSummary(): ReactNode {
  return (
    <main className="mx-auto w-full max-w-[720px] px-4 pb-16 pt-10">
      <h1 className="font-display text-3xl font-extrabold">WriteReady IELTS: same band again? Here’s why.</h1>
      <p className={P}>
        Stop guessing. Sit a timed IELTS Writing mock on a screen like the real computer-based exam, and minutes later you know which of the
        four criteria is holding your band down, and what to work on next. Feedback is in Uzbek and English.
      </p>
      <p className={P}><a href="/writing/mock">Start a free mock exam</a>. No card needed. One free full report every {FREE_EVERY_DAYS} days.</p>

      <h2 className={H2}>Know your band before exam day</h2>
      <p className={P}>
        Every answer is scored on the four criteria IELTS examiners use: Task Achievement (Task Response in Task 2), Coherence and Cohesion,
        Lexical Resource, and Grammatical Range and Accuracy. The overall band is their average, rounded the IELTS way. WriteReady bands are
        estimates, not official IELTS results.
      </p>

      <h2 className={H2}>Practise in whatever time you’ve got</h2>
      <ul className="mt-3 list-disc pl-5">
        {MODES.map(([name, time, desc]) => <li key={name} className="mt-1.5">{name} ({time}): {desc}</li>)}
      </ul>

      <h2 className={H2}>Plans</h2>
      <p className={P}>
        Free: 1 full report every {FREE_EVERY_DAYS} days.{' '}
        {PAID.map((id) => `${PLAN_INFO[id].label}: ${uzs(PLAN_INFO[id].monthlyPriceUZS)} a month for ${PLAN_INFO[id].monthlyAnalyses} full reports.`).join(' ')}{' '}
        Nothing renews automatically. <a href="/pricing">See every plan</a>.
      </p>

      <h2 className={H2}>Questions</h2>
      {HOME_QUESTIONS.map((item) => (
        <div key={item.q}>
          <h3 className="mt-5 text-base font-bold">{item.q}</h3>
          <p className="mt-1.5 text-base leading-relaxed">{item.plain}</p>
        </div>
      ))}

      <h2 className={H2}>More</h2>
      <ul className="mt-3 list-disc pl-5">
        <li><a href="/ielts-writing-task-2-checker">IELTS Writing Task 2 essay checker</a></li>
        <li><a href="/ielts-writing-task-1-checker">IELTS Writing Task 1 checker</a></li>
        <li><a href="/ielts-writing-uzbekistan">IELTS Writing practice for students in Uzbekistan</a></li>
        <li><a href="/how-scoring-works">How the band score is worked out</a></li>
        <li><a href="/questions">Band 7+ IELTS Writing sample answers</a></li>
        <li><a href="/sample-report">A sample feedback report</a></li>
        <li><a href="/band-calculator">IELTS band score calculator</a></li>
        <li><a href="/level-test">Free English level check (A1 to C2)</a></li>
        <li><a href="/faq">Questions and answers</a></li>
        <li><a href="/blog">IELTS Writing blog</a></li>
        <li><a href={TELEGRAM_BOT_URL}>Check an essay in Telegram</a> · <a href={TELEGRAM_CONTACT_URL}>Message support</a></li>
      </ul>
    </main>
  );
}
