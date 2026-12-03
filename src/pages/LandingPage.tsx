import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ArrowRight, ArrowUpRight, Bot, FileText, Send } from 'lucide-react';
import { REPORTS_URL, TELEGRAM_BOT_URL, TELEGRAM_CHANNEL_URL } from '@/lib/links';
import { TELEGRAM_CONTACT_URL } from '@/lib/legal';
import { useSiteStats } from '@/lib/siteStats';
import { useShowTelegramBot } from '@/hooks/useFeatureFlag';
import { Header } from '@/components/layout/Header';
import { SkipLink } from '@/components/layout/SkipLink';
import { FaqAccordion, FaqAnswerStyles } from '@/components/ui/FaqAccordion';
import { ExamRoomDemo } from '@/components/landing/ExamRoomDemo';
import { MockScreen, PracticeScreen, QuickScreen, RelaxScreen } from '@/components/landing/ModeScreens';
import { VideoPlayer } from '@/components/landing/VideoPlayer';
import { HOME_QUESTIONS } from '@/lib/faq';
import type { BlogPost } from '@/types/blog';
import { ChatBot } from '../components/ui/ChatBot';

// Students' results (admin → Results) load after the page is up: the card's dialog
// and Firestore stay out of the first download.
const ResultsStrip = lazy(() => import('@/components/results/ResultsStrip').then((m) => ({ default: m.ResultsStrip })));

// The four bands of the sample report on the first card. The same sample the
// sign-in page shows (src/components/landing/ReportSample.tsx).
const SAMPLE_BANDS: [string, number][] = [
  ['Task Response', 6.5],
  ['Coherence and Cohesion', 7],
  ['Lexical Resource', 6.5],
  ['Grammatical Range', 6],
];

const MODES = [
  {
    title: 'Mock Exam',
    badge: '60 min',
    field: 'bg-field-amber',
    spec: '60 min · Task 1 and 2',
    text: 'Both tasks against one clock, on a screen laid out like the computer-based test.',
    href: '/writing/mock',
    shot: 'mock',
  },
  {
    title: 'Practice',
    badge: 'No timer',
    field: 'bg-field-mint',
    spec: 'No timer · Task 1 and 2',
    text: 'Both tasks at your own pace, with a new question whenever you want one.',
    href: '/writing/practice',
    shot: 'practice',
  },
  {
    title: 'Quick Write',
    badge: 'One task',
    field: 'bg-field-lilac',
    spec: 'No timer · one task',
    text: 'A single Task 1 or Task 2 question for a short session. Easy to fit into every day.',
    href: '/writing/quick',
    shot: 'quick',
  },
  {
    title: 'Relax',
    badge: 'Any question',
    field: 'bg-accent',
    spec: 'Your own question',
    text: 'Paste any question you like, add a chart if you have one, and write.',
    href: '/writing/relax',
    shot: 'relax',
  },
] as const;

/** The four criteria of one sample report, each on its own colour field. */
const SCORE_FIELDS = [
  { name: 'Task Response', band: SAMPLE_BANDS[0][1], text: 'How fully you answer the question.', field: 'bg-accent text-[var(--text-primary)]' },
  { name: 'Coherence and Cohesion', band: SAMPLE_BANDS[1][1], text: 'How clearly your ideas are linked.', field: 'bg-field-amber text-field-ink' },
  { name: 'Lexical Resource', band: SAMPLE_BANDS[2][1], text: 'The range and precision of your words.', field: 'bg-field-mint text-field-ink' },
  { name: 'Grammatical Range', band: SAMPLE_BANDS[3][1], text: 'The range and accuracy of your grammar.', field: 'bg-field-lilac text-field-ink' },
];

/** The overall band of the sample report: the mean of the four, to the nearest half band. */
const SAMPLE_OVERALL = Math.round((SCORE_FIELDS.reduce((sum, f) => sum + f.band, 0) / SCORE_FIELDS.length) * 2) / 2;

const DEMO_VIDEOS = [
  {
    id: 'website',
    title: 'The website, step by step',
    desc: 'Sign up, find your level, pick a mode, write, read your AI report, add a teacher check and study sample answers.',
    src: '/WriteReady_website_video_EN_v4.mp4',
    poster: '/video-website-poster-v4.jpg',
  },
  {
    id: 'bot',
    title: 'Checking an essay in Telegram',
    desc: 'Send the bot your essay and it replies with a band score in the chat, without an account.',
    src: '/WriteReady_telegram_bot_video_EN_v4.mp4',
    poster: '/video-telegram-bot-poster-v4.jpg',
  },
];

const WRAP = 'mx-auto max-w-[1280px] px-4 sm:px-6';
const H2 = 'font-display text-[clamp(1.75rem,3.4vw,2.625rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-balance text-[var(--text-primary)]';
const LEAD = 'mt-3 max-w-[56ch] text-lg leading-relaxed text-[var(--text-secondary)]';
// Buttons: a 52px rounded rectangle, the same on the colour fields and on white.
const BTN =
  'inline-flex h-[52px] items-center justify-center gap-2 rounded-xl px-6 text-base font-bold no-underline transition-[transform,background-color] duration-150 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0';
const TEXT_LINK = 'font-semibold text-[var(--ink-blue)] no-underline hover:underline';
const external = { target: '_blank', rel: 'noopener noreferrer' } as const;

gsap.registerPlugin(useGSAP, ScrollTrigger);

const MODE_SCREENS = { mock: MockScreen, practice: PracticeScreen, quick: QuickScreen, relax: RelaxScreen } as const;

/** A mode's picture: its real screen drawn small, on the mode's own colour field. GSAP draws it in (see LandingPage). */
function ModeScreen({ kind, field }: { kind: (typeof MODES)[number]['shot']; field: string }) {
  const Screen = MODE_SCREENS[kind];
  return (
    <div className={`px-5 pb-0 pt-6 sm:px-6 ${field}`}>
      <div
        data-mode-frame
        className="overflow-hidden rounded-t-xl border border-b-0 border-[var(--border-color)] shadow-[0_18px_34px_-18px_rgb(20_19_43/0.5)] dark:shadow-[0_18px_34px_-18px_rgb(0_0_0/0.9)]"
      >
        <Screen />
      </div>
    </div>
  );
}

const CARD = 'rounded-[20px] border border-white/15 bg-brand-800/70 p-5 backdrop-blur-sm dark:bg-black/30';
const CARD_HEAD = 'm-0 mb-3 flex items-baseline justify-between gap-3 text-[0.8125rem] font-semibold text-white/80';

/** The width the exam demo is laid out at before it is shrunk to a card. */
const EXAM_NATURAL = 720;

/**
 * From 1280px the exam demo sits in a card the size of the two beside it: it is laid out at its
 * natural width and shrunk to fit, so it stays the real screen. Below that it runs at full width.
 */
function ScaledExam() {
  const wrap = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches);
  const [box, setBox] = useState<{ scale: number; height: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useLayoutEffect(() => {
    const w = wrap.current;
    const i = inner.current;
    if (!wide || !w || !i) return;
    const measure = () => {
      const scale = w.clientWidth / EXAM_NATURAL;
      setBox({ scale, height: i.offsetHeight * scale });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(w);
    ro.observe(i);
    return () => ro.disconnect();
  }, [wide]);

  if (!wide) return <ExamRoomDemo />;
  return (
    <div ref={wrap} className="w-full overflow-hidden" style={box ? { height: box.height } : undefined}>
      <div ref={inner} style={{ width: EXAM_NATURAL, transform: `scale(${box?.scale ?? 1})`, transformOrigin: '0 0' }}>
        <ExamRoomDemo />
      </div>
    </div>
  );
}

/** One figure of the hero's row: a number in Plex Mono over a plain label. `count` counts up when the page opens. */
function Figure({ value, count, label, pending = false }: { value?: string; count?: number; label: string; /** The number is still loading: hold its place with a soft bar. */ pending?: boolean }) {
  return (
    <div data-figure className="text-left">
      {pending ? (
        <p className="m-0 flex h-12 items-center" aria-hidden="true">
          <span className="h-8 w-20 animate-pulse rounded-lg bg-white/20 motion-reduce:animate-none" />
        </p>
      ) : (
        <p
          className="m-0 font-mono text-[clamp(2.25rem,4vw,3rem)] font-semibold leading-none tracking-[-0.02em] tabular-nums"
          {...(count !== undefined ? { 'data-count': count } : {})}
        >
          {value ?? count?.toLocaleString('en-US')}
        </p>
      )}
      <p className="m-0 mt-2 text-sm text-white/75">{label}</p>
    </div>
  );
}

const BLOG_TAG: Record<string, string> = {
  'Writing tips': 'bg-field-amber',
  Vocabulary: 'bg-field-mint',
  'Band score': 'bg-field-lilac',
  Grammar: 'bg-field-amber',
  News: 'bg-field-mint',
};

// Shown until real posts load (or when there are none yet): what the blog covers.
const BLOG_TOPICS = [
  { category: 'Writing tips', title: 'How to plan and structure a Task 2 essay', note: 'Task 1 and Task 2' },
  { category: 'Vocabulary', title: 'Words and phrases examiners like to see', note: 'With Uzbek translations' },
  { category: 'Band score', title: 'How your band is really marked', note: 'The four criteria' },
];

export function LandingPage() {
  const stats = useSiteStats();
  // Admin → Telegram bot: the bot is left off the page until the admin announces it.
  const botShown = useShowTelegramBot();
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  useEffect(() => {
    let cancelled = false;
    // Loaded after the page is up, so Firestore stays out of the first bundle.
    import('@/firebase/blog')
      .then((m) => m.getBlogPosts('published'))
      .then((posts) => { if (!cancelled) setBlogPosts(posts.slice(0, 3)); })
      .catch(() => { /* keep the topic list */ });
    return () => { cancelled = true; };
  }, []);

  const root = useRef<HTMLDivElement>(null);

  // All of the page's motion is GSAP: the hero entrance, the scroll reveals, the
  // reading-progress bar and each mode picture drawing itself in. With reduced
  // motion none of it runs and the page simply stands as laid out.
  const { contextSafe } = useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const once = (trigger: Element | string, start = 'top 88%') => ({ trigger, start, once: true });

        gsap.to('[data-progress]', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
        // The first screen arrives piece by piece, each its own way.
        const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
        intro
          .from('[data-site-header]', { y: -60, opacity: 0, duration: 0.8, clearProps: 'transform,opacity' }, 0) // from above
          .from('#hero-title', { scale: 0.88, y: 24, opacity: 0.02, duration: 0.6, transformOrigin: '50% 60%', clearProps: 'transform,opacity' }, 0) // small to big
          .from('#hero-title em', { scale: 0.4, opacity: 0, rotate: -4, duration: 0.6, stagger: 0.15, transformOrigin: '50% 60%', ease: 'back.out(1.7)', clearProps: 'transform,opacity' }, 0.35) // from the middle of the word
          .from('[data-hero]:not(#hero-title)', { y: 36, opacity: 0.02, duration: 0.55, stagger: 0.08, clearProps: 'transform,opacity' }, 0.1) // from below
          .from('[data-figure]', { y: 30, opacity: 0, duration: 0.6, stagger: 0.08, clearProps: 'transform,opacity' }, 0.3) // the figure row rises
          .from('[data-card]', { y: 80, opacity: 0, scale: 0.92, duration: 0.8, stagger: 0.1, transformOrigin: '50% 100%', clearProps: 'transform,opacity' }, 0.35) // rising and growing
          .from('[data-glow]', { opacity: 0, scale: 0.7, duration: 1.2, transformOrigin: '50% 100%' }, 0.2); // the glow swells up from nothing
        gsap.to('[data-glow]', { opacity: 0.55, duration: 4.5, delay: 1.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });

        gsap.from('[data-score]', { y: 44, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.1, scrollTrigger: once('[data-score-list]', 'top 92%') });

        // Every block of the sections after the hero rises in as it is reached.
        gsap.utils
          .toArray<HTMLElement>('main > section:not(:first-child) > *:not([data-mode-list])')
          .forEach((el) => gsap.from(el, { y: 36, opacity: 0, duration: 0.7, ease: 'power3.out', scrollTrigger: once(el) }));

        // How close the band is: the two figures and the note rise one after the other.
        gsap.from('[data-accuracy]', { y: 40, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.12, scrollTrigger: once('[data-accuracy]', 'top 92%') });

        // Each mode: the card rises, then its screen is drawn: controls pop, chart bars
        // grow, answer lines are written, the typed prompt wipes in, the cursor blinks.
        gsap.utils.toArray<HTMLElement>('[data-mode]').forEach((card, i) => {
          const q = (sel: string) => card.querySelectorAll(sel);
          gsap
            .timeline({ scrollTrigger: once(card, 'top 85%'), delay: i * 0.08 })
            .from(card, { y: 48, opacity: 0, duration: 0.75, ease: 'power3.out' })
            .from(q('[data-pop]'), { opacity: 0, scale: 0.94, transformOrigin: '50% 50%', duration: 0.45, stagger: 0.09, ease: 'back.out(1.5)' }, '-=0.35')
            .from(q('[data-bar]'), { scaleY: 0, transformOrigin: '50% 100%', duration: 0.65, stagger: 0.035, ease: 'power2.out' }, '<')
            .from(q('[data-line]'), { scaleX: 0, transformOrigin: '0% 50%', duration: 0.45, stagger: 0.09, ease: 'power2.out' }, '<0.2')
            .from(q('[data-wipe]'), { attr: { width: 0 }, duration: 1.4, ease: 'none' }, '<');
          gsap.to(q('[data-caret]'), { opacity: 0, duration: 0.5, repeat: -1, yoyo: true, ease: 'steps(1)' });
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  // The figures that come from the database count up once they are known.
  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
        const target = Number(el.dataset.count);
        const o = { v: 0 };
        el.textContent = '0';
        gsap.to(o, { v: target, duration: 1.6, delay: 0.3, ease: 'power2.out', onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString('en-US'); } });
      });
    },
    { scope: root, dependencies: [stats.students, stats.questions] },
  );

  // Hover: the picture lifts a little. Wrapped so GSAP cleans it up with the page.
  const lift = contextSafe((card: HTMLElement, up: boolean) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.to(card.querySelector('[data-mode-frame]'), { y: up ? -8 : 0, duration: 0.35, ease: 'power3.out', overwrite: 'auto' });
  });

  return (
    <div ref={root} className="bg-[var(--bg-card)] font-sans text-[var(--text-primary)] dark:bg-[var(--bg-base)]">
      <div aria-hidden="true" data-progress className="fixed inset-x-0 top-0 z-[60] h-[3px] origin-left scale-x-0 bg-[var(--ink-blue-solid)]" />
      <SkipLink />
      <Header onBrand />

      <main id="main-content" tabIndex={-1} className="outline-none">
        {/* ── Hero: centred, with the Mock Exam screen marking a sample answer ── */}
        <section aria-labelledby="hero-title">
          <div id="hero" className="relative isolate overflow-hidden bg-brand-700 text-white dark:bg-brand-900">
            {/* A lime glow rising behind the cards, with fine vertical lines fading out above it */}
            <div
              aria-hidden="true"
              data-glow
              className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[75%]"
              style={{ background: 'radial-gradient(ellipse 62% 58% at 50% 100%, rgb(200 245 40 / 0.34), transparent 70%)' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-1/2 -z-10 hidden h-[55%] w-[min(900px,70%)] -translate-x-1/2 opacity-60 md:block"
              style={{
                background: 'repeating-linear-gradient(90deg, transparent 0 11px, rgb(200 245 40 / 0.18) 11px 12px)',
                maskImage: 'linear-gradient(to top, #000, transparent 85%)',
                WebkitMaskImage: 'linear-gradient(to top, #000, transparent 85%)',
              }}
            />

            <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:pb-20">
              {/* min-w-0: the "New" pill truncates instead of widening the column past a phone screen */}
              <div className="min-w-0">
                <div className="text-center">
                  <a
                    href="#reports"
                    data-hero
                    className="group mx-auto mb-6 inline-flex max-w-full items-center gap-2.5 rounded-full border border-white/25 bg-white/10 py-1.5 pl-1.5 pr-4 text-sm font-semibold text-white no-underline backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span className="rounded-full bg-[var(--lime)] px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[#14132b]">New</span>
                    <span className="truncate">WriteReady Reports: questions from recent exams</span>
                    <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                  </a>
                  <h1
                    id="hero-title"
                    data-hero
                    className="mx-auto max-w-[24ch] font-display text-[clamp(2.375rem,5.4vw,4.375rem)] font-extrabold leading-[1.03] tracking-[-0.04em] text-balance"
                  >
                    Your <em className="font-accent inline-block text-[var(--lime)]">first</em> IELTS attempt should not be{' '}
                    <em className="font-accent inline-block text-[var(--lime)]">the real one</em>.
                  </h1>
                  <p data-hero className="mx-auto mt-6 max-w-[48ch] text-lg leading-relaxed text-pretty text-white/85 sm:text-[1.1875rem]">
                    You practise on Word. The exam isn&apos;t Word. Get the real split screen, timer and word count, then your band and a note on every sentence.
                  </p>
                  <div data-hero className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <Link
                      to="/writing/mock"
                      className={`${BTN} bg-[var(--lime)] text-[#14132b] hover:bg-[var(--lime-hover)] focus-visible:ring-white focus-visible:ring-offset-brand-700`}
                    >
                      Take a free mock exam
                      <ArrowRight className="size-[1.125rem]" aria-hidden="true" />
                    </Link>
                    <Link
                      to="/questions"
                      className={`${BTN} border border-white/35 text-white hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-brand-700`}
                    >
                      Read sample answers
                    </Link>
                    <Link
                      to="/sample-report"
                      className={`${BTN} border border-white/35 text-white hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-brand-700`}
                    >
                      See how you receive feedback
                    </Link>
                  </div>
                  <p data-hero className="mt-4 text-sm text-white/75">
                    Free: one band report every week.{' '}
                    <a href="#videos" className="font-semibold text-white underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                      See how it works
                    </a>
                  </p>
                </div>
              </div>

              {/* The four figures in one row under a hairline. A figure that cannot be read is left out. */}
              <div className="mx-auto mt-12 grid max-w-[1040px] grid-cols-2 gap-x-6 gap-y-8 border-t border-white/20 pt-8 sm:grid-cols-4">
                <Figure value="94%" label="Within half a band" />
                {(stats.loading || stats.students !== null) && <Figure count={stats.students ?? undefined} pending={stats.students === null} label="Students signed up" />}
                {(stats.loading || stats.questions !== null) && <Figure count={stats.questions ?? undefined} pending={stats.questions === null} label="Real exam questions" />}
                <Figure value="4" label="Ways to practise" />
              </div>

              {/* Three cards of one size: the modes, the exam screen, a sample answer. Below 1280px the exam screen
                  goes first, at full width, and the two other cards sit side by side under it. */}
              <div className="mt-14 grid items-stretch gap-4 md:grid-cols-2 lg:mt-16 xl:grid-cols-3">
                <div data-card className={`${CARD} order-2 flex flex-col xl:order-1`}>
                  <p className={CARD_HEAD}>
                    Four ways to practise <span className="text-[var(--lime)]">All marked the same</span>
                  </p>
                  <ul className="m-0 flex flex-1 list-none flex-col gap-2 p-0">
                    {MODES.map(({ title, spec, href }) => (
                      <li key={title} className="flex flex-1">
                        <Link
                          to={href}
                          className="flex min-h-[3rem] flex-1 items-center gap-2.5 rounded-xl bg-white/[0.07] px-3.5 py-2.5 text-[0.9375rem] font-semibold text-white no-underline transition-colors hover:bg-white/[0.13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[var(--lime)]" />
                          {title}
                          <span className="ml-auto text-[0.78rem] font-medium text-white/75">{spec}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div data-card className={`${CARD} order-1 text-left md:col-span-2 xl:order-2 xl:col-span-1 [&_figcaption]:text-white/75`}>
                  <p className={CARD_HEAD}>
                    The exam screen <span className="text-[var(--lime)]">Sample</span>
                  </p>
                  <ScaledExam />
                </div>

                <div data-card className={`${CARD} order-3 flex flex-col`}>
                  <Link to="/questions" className="flex flex-1 flex-col text-white no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                    <p className={CARD_HEAD}>
                      Sample answers <span className="text-[var(--lime)]">Free, no account</span>
                    </p>
                    <p className="m-0 font-display text-lg font-extrabold leading-snug">Physical Inactivity Rates by Age and Gender in Australia</p>
                    <div aria-hidden="true" className="mt-4 flex min-h-[90px] flex-1 items-end gap-1.5">
                      {[35, 45, 50, 62, 60, 75, 80, 100].map((h, i) => (
                        <i key={i} className={`block flex-1 rounded-t-[3px] ${i % 2 ? 'bg-white/25' : 'bg-[var(--lime)]'}`} style={{ height: `${h}%` }} />
                      ))}
                    </div>
                    <p className="m-0 mt-4 text-sm leading-relaxed text-white/80">
                      Real exam questions with an outline, vocabulary in Uzbek and grammar notes.
                    </p>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── A band you can trust: one sample report, then how close the AI band came to the real one ── */}
        <section aria-labelledby="trust-title" className={`${WRAP} pt-20 lg:pt-24`}>
          <div className="grid gap-4 lg:grid-cols-2 lg:items-end lg:gap-12">
            <h2 id="trust-title" className={`${H2} m-0`}>
              A band you can <em className="font-accent inline-block text-[var(--ink-blue)]">trust</em>
            </h2>
            <p className="m-0 max-w-[44ch] text-lg leading-relaxed text-[var(--text-secondary)]">
              We marked 18 essays whose real band was already known and compared the two.
            </p>
          </div>
          <div>
            <div className="mt-10 grid overflow-hidden rounded-3xl lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] dark:ring-1 dark:ring-[var(--border-color)]">
              <div data-score className="flex flex-col bg-[#14122e] px-6 py-8 text-white sm:px-8 lg:p-10">
                <p className="m-0 text-sm font-semibold text-white/70">Sample report</p>
                <p className="m-0 mt-auto pt-10 font-mono text-[clamp(4.5rem,8vw,7rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums">
                  {SAMPLE_OVERALL.toFixed(1)}
                </p>
                <p className="m-0 mt-3 font-display text-xl font-extrabold tracking-[-0.01em]">Overall band</p>
                <p className="m-0 mt-2 max-w-[32ch] text-[0.9375rem] leading-relaxed text-white/75">
                  A sample report: an essay marked on the four IELTS criteria.
                </p>
              </div>
              <ul data-score-list className="m-0 grid list-none p-0 sm:grid-cols-2">
                {SCORE_FIELDS.map(({ name, band, text, field }) => (
                  <li key={name} data-score className={`px-6 py-8 sm:px-8 ${field}`}>
                    <h3 className="m-0 flex flex-col-reverse">
                      <span className="mt-3 font-display text-base font-extrabold tracking-[-0.01em]">{name}</span>
                      <span className="font-mono text-[clamp(2.5rem,4vw,3.25rem)] font-semibold leading-none tracking-[-0.02em] tabular-nums">{band.toFixed(1)}</span>
                    </h3>
                    <p className="m-0 mt-1 max-w-[26ch] text-sm leading-relaxed opacity-80">{text}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-[auto_auto_minmax(0,1fr)] lg:items-end lg:gap-16">
              <div data-accuracy>
                <p className="m-0 font-display text-[clamp(3rem,6vw,4rem)] font-extrabold leading-none tracking-[-0.04em] text-[var(--ink-blue)]">94%</p>
                <p className="m-0 mt-2 font-display text-lg font-extrabold tracking-[-0.01em]">Within half a band</p>
                <p className="m-0 text-sm text-[var(--text-secondary)]">17 of 18 essays</p>
              </div>
              <div data-accuracy>
                <p className="m-0 font-display text-[clamp(3rem,6vw,4rem)] font-extrabold leading-none tracking-[-0.04em] text-[var(--ink-blue)]">56%</p>
                <p className="m-0 mt-2 font-display text-lg font-extrabold tracking-[-0.01em]">The exact same band</p>
                <p className="m-0 text-sm text-[var(--text-secondary)]">10 of 18 essays</p>
              </div>
              <p data-accuracy className="m-0 max-w-[50ch] text-sm leading-relaxed text-[var(--text-secondary)] sm:col-span-2 lg:col-span-1">
                18 essays is a small test, so treat it as a guide. The score is an estimate, not an official IELTS result. Free: all
                four bands; paid plans add a note on every sentence.{' '}
                <Link to="/pricing" className={TEXT_LINK}>
                  See the plans
                </Link>
              </p>
            </div>
          </div>
        </section>

        {/* ── Modes ── */}
        <section aria-labelledby="modes-title" className={`${WRAP} pb-20 pt-20 lg:pb-24 lg:pt-24`}>
          <div className="grid gap-4 lg:grid-cols-2 lg:items-end lg:gap-12">
            <h2 id="modes-title" className={H2}>Four ways to practise</h2>
            <p className="m-0 max-w-[40ch] text-lg leading-relaxed text-[var(--text-secondary)]">
              All four use the same marking. Pick the one that fits the time you have today.
            </p>
          </div>
          <ul data-mode-list className="m-0 mt-10 grid list-none gap-5 p-0 sm:grid-cols-2 xl:grid-cols-4">
            {MODES.map(({ title, badge, field, text, href, shot }) => (
              <li key={title} data-mode>
                <Link
                  to={href}
                  onMouseEnter={(e) => lift(e.currentTarget.closest('[data-mode]') as HTMLElement, true)}
                  onMouseLeave={(e) => lift(e.currentTarget.closest('[data-mode]') as HTMLElement, false)}
                  onFocus={(e) => lift(e.currentTarget.closest('[data-mode]') as HTMLElement, true)}
                  onBlur={(e) => lift(e.currentTarget.closest('[data-mode]') as HTMLElement, false)}
                  className="group flex h-full flex-col overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] no-underline transition-shadow duration-200 hover:shadow-[0_4px_16px_rgba(15,23,42,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)] dark:hover:shadow-[0_4px_16px_rgba(0,0,0,0.4)]"
                >
                  <ModeScreen kind={shot} field={field} />
                  <div className="flex flex-1 flex-col border-t border-[var(--border-color)] p-5 sm:p-6">
                    <h3 className="m-0 flex items-baseline justify-between gap-3">
                      <span className="font-display text-xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">{title}</span>
                      <span className="shrink-0 font-mono text-xs font-medium text-[var(--text-secondary)]">{badge}</span>
                    </h3>
                    <p className="m-0 mt-2 text-[0.9375rem] leading-relaxed text-[var(--text-secondary)]">{text}</p>
                    <span className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-bold text-[var(--ink-blue)]">
                      Open {title}
                      <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Students' results (admin → Results): the real certificates right after the accuracy figures ── */}
        <Suspense fallback={null}><ResultsStrip /></Suspense>

        {/* ── WriteReady Reports: the hero's "New" badge scrolls here ── */}
        <section id="reports" aria-labelledby="reports-title" className="scroll-mt-24 px-4 pb-4 pt-20 sm:px-6 lg:pt-24">
          <div className="mx-auto flex max-w-[1232px] flex-col gap-8 rounded-3xl bg-field-amber px-6 py-10 text-field-ink sm:px-10 sm:py-12 md:flex-row md:items-center md:justify-between md:gap-10 lg:px-14">
            <div className="md:max-w-[34rem]">
              <p className="mb-3 inline-block rounded-full bg-field-ink px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-field-amber">New</p>
              <h2 id="reports-title" className="font-display text-[clamp(1.5rem,3vw,2.125rem)] font-extrabold leading-[1.1] tracking-[-0.03em] text-balance">
                WriteReady Reports
              </h2>
              <p className="mt-2 max-w-[56ch] text-base leading-relaxed text-field-ink/80">
                Questions from recent IELTS exams, collected in one place. Pick one, write it here on the real exam screen, and get
                your band and a note on every sentence.
              </p>
              <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-field-ink/80">
                The video shows how: find a question, write it with a timer or without, or sit a full mock test with Part 1 and Part 2.
              </p>
              <a
                href={REPORTS_URL}
                {...external}
                className={`${BTN} mt-7 w-full bg-field-ink text-field-amber focus-visible:ring-field-ink focus-visible:ring-offset-field-amber sm:w-auto`}
              >
                Open WriteReady Reports
                <ArrowUpRight className="size-[1.125rem]" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </div>
            <figure className="m-0 mx-auto w-full max-w-[300px] shrink-0 md:mx-0">
              <div className="overflow-hidden rounded-3xl shadow-[0_24px_48px_-20px_rgb(20_19_43/0.55)] ring-1 ring-field-ink/15">
                <VideoPlayer
                  portrait
                  src="/WriteReady_reports_reel_v1.mp4"
                  poster="/video-reports-reel-poster-v1.jpg"
                  title="How to use WriteReady Reports"
                />
              </div>
              <figcaption className="mt-3 text-center text-sm font-semibold text-field-ink/75">How to use it, in 44 seconds (in Uzbek)</figcaption>
            </figure>
          </div>
        </section>

        {/* ── Sample answers: free to read, no account ── */}
        <section aria-labelledby="samples-title" className="px-4 pb-20 pt-20 sm:px-6 lg:pb-24 lg:pt-24">
          <div className="mx-auto flex max-w-[1232px] flex-col items-start gap-6 rounded-3xl bg-field-lilac px-6 py-10 text-field-ink sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
            <div>
              <h2 id="samples-title" className="font-display text-[clamp(1.5rem,3vw,2.125rem)] font-extrabold leading-[1.1] tracking-[-0.03em] text-balance">
                Read sample answers
              </h2>
              <p className="mt-2 max-w-[56ch] text-base leading-relaxed text-field-ink/80">
                Real exam questions with answers, each with an outline, vocabulary in Uzbek and grammar notes. Open to everyone,
                with no account needed.
              </p>
            </div>
            <Link
              to="/questions"
              className={`${BTN} w-full shrink-0 bg-field-ink text-field-lilac focus-visible:ring-field-ink focus-visible:ring-offset-field-lilac sm:w-auto`}
            >
              Browse sample answers
              <ArrowRight className="size-[1.125rem]" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* ── Beyond the AI ── */}
        <section aria-labelledby="more-title" className="bg-tint">
          <div className={`${WRAP} grid gap-10 py-20 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16 lg:py-24`}>
            <h2 id="more-title" className={H2}>When you want more than the AI</h2>
            <dl className="m-0 flex flex-col gap-4 text-field-ink">
              <div className="rounded-3xl bg-field-amber px-6 py-7 sm:px-8 sm:py-8">
                <dt className="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-extrabold leading-tight tracking-[-0.02em]">Human Check</dt>
                <dd className="m-0 mt-2 max-w-[50ch] text-base leading-relaxed text-field-ink/85">
                  A real teacher marks your essay. You see the price before you pay.
                </dd>
              </div>
              {botShown && (
                <div className="rounded-3xl bg-field-mint px-6 py-7 sm:px-8 sm:py-8">
                  <dt className="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-extrabold leading-tight tracking-[-0.02em]">The Telegram bot</dt>
                  <dd className="m-0 mt-2 max-w-[50ch] text-base leading-relaxed text-field-ink/85">
                    Send an essay to the bot and get a band score back in the chat. You don't need an account for it.{' '}
                    <a href={TELEGRAM_BOT_URL} {...external} className="font-bold text-field-ink underline underline-offset-4">
                      Open the bot<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </dd>
                </div>
              )}
              <div className="rounded-3xl bg-field-lilac px-6 py-7 sm:px-8 sm:py-8">
                <dt className="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-extrabold leading-tight tracking-[-0.02em]">For learning centres</dt>
                <dd className="m-0 mt-2 max-w-[50ch] text-base leading-relaxed text-field-ink/85">
                  Buy places for your students and see how much each one practises.{' '}
                  <a href={TELEGRAM_CONTACT_URL} {...external} className="font-bold text-field-ink underline underline-offset-4">
                    Ask us about places<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  {' · '}
                  <Link to="/center-admin" className="font-bold text-field-ink underline underline-offset-4">
                    Centre sign-in
                  </Link>
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* ── Blog ── */}
        <section aria-labelledby="blog-title" className="px-4 py-14 sm:px-6 lg:py-20">
          <div className="mx-auto grid max-w-[1232px] items-center gap-10 rounded-3xl bg-field-mint text-field-ink px-5 py-10 sm:px-10 sm:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14 lg:px-14 lg:py-16">
            <div>
              <h2 id="blog-title" className={`${H2} !text-field-ink`}>Read before you write</h2>
              <p className={`${LEAD} !text-field-ink/80`}>
                Writing tips, vocabulary, band score guides and grammar. Short enough to read on the bus, and free for everyone.
              </p>
              <Link
                to="/blog"
                className={`${BTN} mt-8 w-full bg-field-ink text-field-mint focus-visible:ring-field-ink focus-visible:ring-offset-field-mint sm:w-auto`}
              >
                Read the blog
                <ArrowRight className="size-[1.125rem]" aria-hidden="true" />
              </Link>
            </div>
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {(blogPosts.length > 0 ? blogPosts : BLOG_TOPICS).map((item) => {
                const post = 'slug' in item ? item : null;
                const category = post ? post.category : item.category;
                const title = post ? post.title : item.title;
                const note = post ? `${Math.max(1, Math.ceil(post.content.split(' ').length / 200))} min read` : (item as { note: string }).note;
                const body = (
                  <>
                    <span className="flex items-center gap-3 text-sm">
                      <span className={`rounded-full px-3 py-1 text-xs font-bold text-field-ink ${BLOG_TAG[category] ?? 'bg-field-lilac'}`}>{category}</span>
                      <span className="text-[var(--text-secondary)]">{note}</span>
                    </span>
                    <span className="mt-3 block font-display text-[1.375rem] font-extrabold leading-[1.2] tracking-[-0.02em] text-[var(--text-primary)] sm:text-2xl">
                      {title}
                    </span>
                    {post?.excerpt && (
                      <span className="mt-2 line-clamp-2 block text-base leading-relaxed text-[var(--text-secondary)]">{post.excerpt}</span>
                    )}
                  </>
                );
                const box = 'block rounded-[20px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6 no-underline shadow-[0_16px_40px_-24px_rgba(20,19,43,0.35)] sm:p-7';
                return (
                  <li key={post ? post.id : title}>
                    {post ? (
                      <Link to={`/blog/${post.slug}`} className={`${box} transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] motion-reduce:transition-none`}>
                        {body}
                      </Link>
                    ) : (
                      <div className={box}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ── Videos ── */}
        <section id="videos" aria-labelledby="videos-title" className="scroll-mt-24 px-4 py-14 sm:px-6 lg:py-20">
          <div className="mx-auto max-w-[1232px] rounded-3xl bg-brand-700 px-5 py-12 text-white sm:px-10 sm:py-16 dark:bg-brand-900">
            <h2 id="videos-title" className="font-display text-[clamp(1.75rem,3.4vw,2.625rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-balance text-white">
              See it <em className="font-accent inline-block text-[var(--lime)]">working</em>
            </h2>
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              {DEMO_VIDEOS.map((v) => (
                <div key={v.id} className="overflow-hidden rounded-3xl border border-white/15 bg-white/10">
                  <VideoPlayer src={v.src} poster={v.poster} title={v.title} />
                  <div className="p-5 sm:p-6">
                    <h3 className="font-display text-lg font-extrabold text-white">{v.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-white/80">{v.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Questions: two columns, a real person on Telegram on the left ── */}
        <section aria-labelledby="faq-title" className={`${WRAP} pb-20 pt-6 lg:pb-24 lg:pt-10`}>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <h2 id="faq-title" className={`${H2} m-0`}>
                Questions people ask <em className="font-accent inline-block text-[var(--ink-blue)]">first</em>
              </h2>
              <p className="m-0 mt-4 max-w-[36ch] text-base leading-relaxed text-[var(--text-secondary)]">
                Still unsure? Write to us on Telegram, a real person answers.
              </p>
              <a
                href={TELEGRAM_CONTACT_URL}
                {...external}
                className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--text-primary)] px-5 text-sm font-bold text-[var(--bg-card)] no-underline transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2"
              >
                Ask on Telegram
                <ArrowRight className="size-4" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              <p className="m-0 mt-5 text-sm">
                <Link to="/faq" className={`inline-flex items-center gap-1 ${TEXT_LINK}`}>
                  All questions and answers
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </p>
            </div>
            <FaqAccordion items={HOME_QUESTIONS} />
          </div>
        </section>

        {/* ── Close: one short band, the hero's button once more ── */}
        <section aria-labelledby="cta-title" className="px-4 pb-16 sm:px-6 lg:pb-20">
          <div className="mx-auto grid max-w-[1232px] items-center gap-8 rounded-3xl bg-brand-700 px-6 py-12 text-white sm:px-12 sm:py-14 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-12 dark:bg-brand-900">
            <h2 id="cta-title" className="m-0 max-w-[20ch] font-display text-[clamp(1.875rem,4vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-balance">
              Rehearse it <em className="font-accent inline-block text-[var(--lime)]">here</em>, not in the exam room.
            </h2>
            <div className="flex flex-col items-start gap-3 lg:items-end">
              <Link
                to="/writing/mock"
                className={`${BTN} bg-[var(--lime)] text-[#14132b] hover:bg-[var(--lime-hover)] focus-visible:ring-white focus-visible:ring-offset-brand-700`}
              >
                Take a free mock exam
                <ArrowRight className="size-[1.125rem]" aria-hidden="true" />
              </Link>
              <p className="m-0 text-sm text-white/75 lg:text-right">Takes 60 minutes. Free: one band report every week.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-color)] bg-tint px-6 py-8 text-center">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          {[
            { href: REPORTS_URL, label: 'WriteReady Reports', Icon: FileText },
            { href: TELEGRAM_CHANNEL_URL, label: 'Follow us on Telegram', Icon: Send },
            ...(botShown ? [{ href: TELEGRAM_BOT_URL, label: 'Essay checker bot', Icon: Bot }] : []),
          ].map(({ href, label, Icon }) => (
            <a
              key={href}
              href={href}
              {...external}
              className="group inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold text-[var(--text-primary)] no-underline transition-colors hover:bg-[var(--bg-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <Icon size={15} aria-hidden="true" />
              {label}
              <ArrowUpRight size={14} className="opacity-60 transition-opacity group-hover:opacity-100" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ))}
        </div>
        <nav aria-label="Legal" className="mb-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
          {[
            ['/level-test', 'Level test'],
            ['/questions', 'Sample answers'],
            ['/faq', 'FAQ'],
            ['/privacy', 'Privacy Policy'],
            ['/terms', 'Terms of Service'],
          ].map(([to, label]) => (
            <Link
              key={to}
              to={to}
              className="rounded text-[var(--text-secondary)] no-underline hover:text-[var(--text-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              {label}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-[var(--text-secondary)]">
          © {new Date().getFullYear()} WriteReady IELTS. Band scores are AI estimates. WriteReady is not connected to the British
          Council, IDP or Cambridge.
        </p>
      </footer>
      <FaqAnswerStyles />
      <ChatBot hideOverId="hero" />
    </div>
  );
}
