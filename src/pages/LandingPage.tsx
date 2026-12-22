import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ArrowUpRight } from 'lucide-react';
import { REPORTS_URL, TELEGRAM_BOT_URL } from '@/lib/links';
import { TELEGRAM_CONTACT_URL } from '@/lib/legal';
import { useSiteStats } from '@/lib/siteStats';
import { useShowTelegramBot } from '@/hooks/useFeatureFlag';
import { Header } from '@/components/layout/Header';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SkipLink } from '@/components/layout/SkipLink';
import { FaqAnswerStyles } from '@/components/ui/FaqAccordion';
import { MockScreen, PracticeScreen, QuickScreen, RelaxScreen } from '@/components/landing/ModeScreens';
import { AccuracySheets } from '@/components/landing/AccuracySheets';
import { ModeTimePicker, type TimeFit } from '@/components/landing/ModeTimePicker';
import { SentenceFix } from '@/components/landing/SentenceFix';
import { VideoPlayer } from '@/components/landing/VideoPlayer';
import { HomeResults } from '@/components/results/ResultsStrip';
import { HOME_QUESTIONS } from '@/lib/faq';
import { FEATURES, PLAN_ORDER, TAGLINE } from '@/lib/planCopy';
import { PLAN_INFO } from '@/lib/plans';
import { formatSum } from '@/lib/money';
import type { CoveringPlan } from '@/lib/planCopy';
import type { BlogPost } from '@/types/blog';
import { LazyChatBot } from '../components/ui/LazyChatBot';

/*
 * The home page, built from the landing handoff (design_handoff_writeready_landing):
 * its layout, sizes and copy, in the site's own fonts and colours (--ds-* and the
 * field colours, so dark mode follows), with the site's real figures, results,
 * questions, posts and videos in place of the handoff's placeholders. Every mode
 * button opens the mode itself; a visitor who is not signed in meets its
 * "Before you start" card there (components/writing/WritingGate.tsx).
 */

// The four bands of one sample report, also drawn on the sign-in page (components/landing/ReportSample.tsx).
const SCORE_FIELDS = [
  { name: 'Task Response', band: 6.5, text: 'Did you answer every part of the question with a clear position?', field: 'bg-ds-primary-soft text-ds-ink' },
  { name: 'Coherence & Cohesion', band: 7, text: 'Are your ideas logically ordered and well linked?', field: 'bg-field-amber text-field-ink' },
  { name: 'Lexical Resource', band: 6.5, text: 'How wide and precise is your vocabulary?', field: 'bg-field-mint text-field-ink' },
  { name: 'Grammatical Range', band: 6, text: 'Are complex sentences accurate, not just present?', field: 'bg-field-lilac text-field-ink' },
];
/** The mean of the four, to the nearest half band. */
const SAMPLE_OVERALL = Math.round((SCORE_FIELDS.reduce((sum, f) => sum + f.band, 0) / SCORE_FIELDS.length) * 2) / 2;

/** Each fix stays true of the free plan. */
const PAINS = [
  {
    pain: 'I write essay after essay but my score never moves.',
    fix: 'See which of the four criteria is holding you back, and the exact sentences behind it.',
  },
  {
    pain: 'My teacher says “good” but doesn’t tell me my band.',
    fix: 'Get a band on all four criteria for every answer, not just a general comment.',
  },
  {
    pain: 'I never finish Task 2 in time.',
    fix: 'Practise with a real exam timer. After each mock you see how long each task took.',
  },
  {
    pain: 'I don’t know what a Band 7 answer actually looks like.',
    fix: 'Read answers to real exam questions, each with an outline, vocabulary in Uzbek and grammar notes.',
  },
];

const MODE_SCREENS = { mock: MockScreen, practice: PracticeScreen, quick: QuickScreen, relax: RelaxScreen } as const;

const MODES = [
  {
    name: 'Mock exam',
    time: '60 min',
    field: 'bg-ds-primary-soft',
    shot: 'mock',
    desc: 'Task 1 and Task 2 back to back, timed exactly like test day. Free to write; AI feedback on it uses 2 reports.',
    badges: ['Free to write'],
    cta: 'Start mock',
    href: '/writing/mock',
  },
  {
    name: 'Practice',
    time: 'no timer',
    field: 'bg-field-mint',
    shot: 'practice',
    desc: 'Both tasks at your own pace, with a plan before each one and a new question whenever you want one.',
    badges: ['Paid plans'],
    cta: 'Start practising',
    href: '/writing/practice',
  },
  {
    name: 'Quick write',
    time: 'one task',
    field: 'bg-field-amber',
    shot: 'quick',
    desc: 'One Task 1 or Task 2 question for a short session, with a timer or without. Your free report works here.',
    badges: ['Start here', 'Free to write'],
    cta: 'Quick write',
    href: '/writing/quick',
  },
  {
    name: 'Relax',
    time: 'any question',
    field: 'bg-field-lilac',
    shot: 'relax',
    desc: 'Paste any question you like, add its chart, and write with no countdown. Your free report works here.',
    badges: ['Free to write'],
    cta: 'Write relaxed',
    href: '/writing/relax',
  },
] as const;

/** How many essays a week each plan covers, as on /pricing's "how often do you write" picker. */
const PLAN_FIT: Record<CoveringPlan, string> = {
  free: '1 essay a month',
  basic: '1 a week',
  standard: '3 a week',
  premium: '5 a week',
};

const DEMO_VIDEOS = [
  {
    id: 'website',
    title: 'The website, step by step',
    desc: 'From choosing a task to reading your report.',
    src: '/WriteReady_website_video_EN_v4.mp4',
    poster: '/video-website-poster-v4.jpg',
  },
  {
    id: 'bot',
    title: 'Check your essay in Telegram',
    desc: 'Send the bot your essay and get your result back in the chat.',
    src: '/WriteReady_telegram_bot_video_EN_v4.mp4',
    poster: '/video-telegram-bot-poster-v4.jpg',
  },
];

const BLOG_TAG: Record<string, string> = {
  'Writing tips': 'bg-field-lilac',
  Writing: 'bg-field-lilac',
  Vocabulary: 'bg-field-mint',
  'Band score': 'bg-ds-primary-soft',
  Grammar: 'bg-field-amber',
  News: 'bg-field-mint',
};

// Shown until real posts load (or when there are none yet): what the blog covers.
const BLOG_TOPICS = [
  { category: 'Writing tips', title: 'How to plan and structure a Task 2 essay', note: 'Task 1 and Task 2', desc: 'A plan you can write in five minutes.' },
  { category: 'Vocabulary', title: 'Words that sound natural in IELTS essays', note: 'With Uzbek translations', desc: 'Natural word pairs, with example sentences.' },
  { category: 'Band score', title: 'How your band is really marked', note: 'The four criteria', desc: 'What each criterion asks for, in plain words.' },
];

// Sizes from the handoff. Section tops are 112px on a laptop, a little less on a phone.
const WRAP = 'mx-auto max-w-[1160px]';
const SECTION = 'px-6 pt-20 lg:pt-28';
const H2 = 'm-0 font-display text-[clamp(32px,4vw,48px)] font-extrabold leading-[1.05] tracking-[-0.03em] text-balance text-ds-ink';
const ACCENT = 'font-accent text-ds-primary-text';
const LEAD = 'm-0 max-w-[420px] text-base leading-[1.6] text-pretty text-ds-muted';
const EYEBROW = 'text-[12px] font-extrabold uppercase tracking-[0.06em]';
const FOCUS = 'focus-ring-ds focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg';
const LIME_BTN =
  'inline-flex items-center justify-center rounded-[14px] bg-[var(--lime)] px-[26px] py-[18px] text-base font-bold text-[#14132b] no-underline transition-colors hover:bg-[var(--lime-hover)] hover:text-[#14132b] hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700';
const INK_PILL =
  'inline-flex items-center rounded-full bg-ds-inverse px-[18px] py-3 text-sm font-bold whitespace-nowrap text-ds-inverse-text no-underline transition-colors hover:bg-ds-inverse-hover hover:text-ds-inverse-text hover:no-underline focus-ring-ds focus-visible:ring-offset-2';
const external = { target: '_blank', rel: 'noopener noreferrer' } as const;
const NEW_TAB = <span className="sr-only"> (opens in a new tab)</span>;

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** A section's heading row: the title on the left, a short line or a link on the right. */
function SectionHead({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-8 [&>:first-child]:min-w-0 [&>:first-child]:flex-[1_1_520px] [&>:last-child:not(:first-child)]:flex-[0_1_auto]">
      {children}
      {aside}
    </div>
  );
}

/** The four little pictures of the writing modes: the real screen drawn small. */
function ModeShot({ kind, field, dim }: { kind: (typeof MODES)[number]['shot']; field: string; dim?: boolean }) {
  const Screen = MODE_SCREENS[kind];
  return (
    <div className={`h-[140px] overflow-hidden px-6 pt-5 transition-opacity duration-300 ${field} ${dim ? 'opacity-35 saturate-50' : ''}`}>
      <div
        data-mode-frame
        className="overflow-hidden rounded-t-xl border border-b-0 border-ds-border shadow-[0_18px_34px_-18px_rgb(20_19_43/0.5)] dark:shadow-[0_18px_34px_-18px_rgb(0_0_0/0.9)]"
      >
        <Screen />
      </div>
    </div>
  );
}

/** The criteria as the marked essay tags them, each in its colour on the score cards below. */
const CRITERION_TAG = {
  TR: { name: 'Task Response', field: 'bg-ds-primary-soft' },
  CC: { name: 'Coherence & Cohesion', field: 'bg-field-amber' },
  LR: { name: 'Lexical Resource', field: 'bg-field-mint' },
  GRA: { name: 'Grammatical Range', field: 'bg-field-lilac' },
} as const;
type CriterionCode = keyof typeof CRITERION_TAG;

/** One marked phrase: highlighted in its criterion's colour, with the criterion raised after it. */
function Marked({ code, children }: { code: CriterionCode; children: ReactNode }) {
  const { name, field } = CRITERION_TAG[code];
  return (
    <>
      <mark data-mark className={`rounded-[5px] px-1 py-px text-field-ink ${field}`}>{children}</mark>
      <sup
        title={name}
        className={`ml-0.5 rounded px-1 py-px align-super font-mono text-[9.5px] font-bold tracking-[0.02em] text-field-ink ${field}`}
      >
        {code}
      </sup>
    </>
  );
}

const ESSAY_NOTES: { code: CriterionCode; band: number; phrase: string; note: ReactNode }[] = [
  { code: 'GRA', band: 6, phrase: 'Technology have', note: <>One subject, so <b>has</b>: “technology has changed”.</> },
  { code: 'GRA', band: 6, phrase: 'have became', note: <>After have/has comes the past participle: “has <b>become</b>”.</> },
  { code: 'CC', band: 7, phrase: 'However', note: <>A clear turn to your own view. Keep it.</> },
  { code: 'LR', band: 7, phrase: 'dramatically', note: <>Strong and precise. “Considerably” would vary it.</> },
];

/** The hero's picture: a few sentences of a Task 2 answer, marked the way a report marks every sentence. */
function MarkedEssay() {
  return (
    <figure data-card className="relative m-0 min-w-0 lg:rotate-[1.2deg]">
      <span
        aria-hidden="true"
        className="absolute -right-2 -top-4 z-10 rotate-[6deg] rounded-full bg-[var(--lime)] px-3.5 py-2 font-mono text-sm font-bold text-[#14132b] shadow-[0_10px_24px_-10px_rgb(0_0_0/0.5)] sm:-right-5"
      >
        Band 6.5
      </span>
      <div className="overflow-hidden rounded-[22px] bg-ds-surface text-ds-ink shadow-[0_40px_80px_-30px_rgb(10_8_40/0.65)] ring-1 ring-black/5 dark:ring-white/10">
        <div className="border-b border-ds-border-soft px-5 py-3.5">
          <p className={`m-0 ${EYEBROW} text-ds-subtle`}>Task 2 · your answer</p>
        </div>
        <p className="m-0 px-5 py-5 text-[15px] leading-[2] text-ds-ink-2">
          <Marked code="GRA">Technology have</Marked> changed the way we live and work. Some people say that daily life{' '}
          <Marked code="GRA">have became</Marked> more stressful as a result. <Marked code="CC">However</Marked>, I believe it has{' '}
          <Marked code="LR">dramatically</Marked> simplified most everyday tasks, from paying bills to studying for exams.
        </p>
        <ol className="m-0 flex list-none flex-col gap-2 border-t border-ds-border-soft bg-ds-bg px-5 py-4">
          {ESSAY_NOTES.map(({ code, band, phrase, note }) => (
            <li key={phrase} className="flex items-start gap-3 text-[13px] leading-snug">
              <span className={`min-w-[46px] flex-none rounded-md px-1.5 py-0.5 text-center font-mono text-[11px] font-bold text-field-ink ${CRITERION_TAG[code].field}`}>
                {code} {band}
              </span>
              <span className="min-w-0 text-ds-muted">
                <span className="font-semibold text-ds-ink">“{phrase}”</span> · {note}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <figcaption className="mt-3 text-[12px] text-white/70">Sample marking. Every report marks every sentence, the free one too.</figcaption>
    </figure>
  );
}

/** The larger marked excerpt below the hero: each note says what was marked, why, and what to change. */
const EXCERPT_NOTES: { code: CriterionCode; band: number; kind: string; head: ReactNode; text: string }[] = [
  {
    code: 'GRA',
    band: 6,
    kind: 'Agreement slip',
    head: <>“have been cut” → “has been cut”</>,
    text: 'The subject is “the budget”, which is singular. One slip is fine; the same slip in every paragraph pulls the band down.',
  },
  {
    code: 'CC',
    band: 7,
    kind: 'Clear turn',
    head: <>“However”</>,
    text: 'Moves from the other view to yours in one word. Keep it, just don’t open every paragraph with it.',
  },
  {
    code: 'LR',
    band: 7,
    kind: 'Natural word pairs',
    head: <>“sense of belonging”, “invests heavily”</>,
    text: 'Collocations an examiner expects to see at Band 7, used naturally.',
  },
  {
    code: 'TR',
    band: 6,
    kind: 'Idea not developed',
    head: <>“In my country, culture is good for tourists.”</>,
    text: 'A claim with no reason or example. Name the city, what happened there, and why it matters.',
  },
];

function MarkedExcerpt() {
  return (
    <section aria-labelledby="excerpt-title" className={SECTION}>
      <div className={WRAP}>
        <SectionHead
          aside={
            <p className={LEAD}>
              Every report marks every sentence and says which criterion it touches, so you know what to change before the next essay.
            </p>
          }
        >
          <h2 id="excerpt-title" className={H2}>
            Stop losing marks <em className={ACCENT}>on the same mistake.</em>
          </h2>
        </SectionHead>
        <div className="grid gap-px overflow-hidden rounded-[24px] border border-ds-border bg-ds-border lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <div className="bg-ds-surface p-[clamp(24px,4vw,48px)]">
            <div className="mb-6 flex items-center justify-between gap-4 text-[13px] text-ds-subtle">
              <p className="m-0">Task 2 · sample excerpt</p>
              <p className="m-0 font-mono font-bold text-ds-ink">Overall 6.5</p>
            </div>
            <div className="flex flex-col gap-5 text-[17px] leading-[2] text-ds-ink-2">
              <p className="m-0">
                Many governments today spend most of their money on roads and hospitals, and the budget for the arts{' '}
                <Marked code="GRA">have been cut</Marked> again and again. <Marked code="CC">However</Marked>, I believe this is a mistake,
                because museums and theatres give people a <Marked code="LR">sense of belonging</Marked> that new roads cannot.
              </p>
              <p className="m-0">
                <Marked code="TR">In my country, culture is good for tourists.</Marked> When a city <Marked code="LR">invests heavily</Marked> in
                culture, visitors come, and the money they spend often pays back more than the original cost.
              </p>
            </div>
          </div>
          <ol className="m-0 flex list-none flex-col gap-7 bg-ds-surface p-[clamp(24px,4vw,48px)]">
            {EXCERPT_NOTES.map(({ code, band, kind, head, text }) => (
              <li key={kind} className="flex flex-col gap-2">
                <p className="m-0 flex flex-wrap items-center gap-2.5 text-[13px] font-semibold text-ds-muted">
                  <span title={CRITERION_TAG[code].name} className={`rounded-md px-2 py-0.5 font-mono text-[12px] font-bold text-field-ink ${CRITERION_TAG[code].field}`}>
                    {code} {band}
                  </span>
                  {kind}
                </p>
                <p className="m-0 font-display text-[17px] font-extrabold leading-snug text-ds-ink">{head}</p>
                <p className="m-0 text-[15px] leading-[1.6] text-ds-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px] text-ds-muted">
          <p className="m-0">Sample excerpt written for this page. Your own essay is marked the same way, sentence by sentence.</p>
          <Link to="/sample-report" className="font-bold text-ds-primary-text no-underline hover:underline">
            See a full sample report →
          </Link>
        </div>
      </div>
    </section>
  );
}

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

  // Arriving from another page at /#pricing, /#results and so on: go to that
  // section. Tried again a moment later, because results and blog posts load
  // after the page and move the sections below them down.
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const go = () => document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
    go();
    const again = window.setTimeout(go, 500);
    return () => window.clearTimeout(again);
  }, [hash]);

  const root = useRef<HTMLDivElement>(null);
  // "How much time do you have?" above the modes: the picked time, or none.
  const [timeFit, setTimeFit] = useState<TimeFit | null>(null);
  // On a phone the picked card moves to the top of the list; the scroll reveals
  // must learn its new place, or it waits there unrevealed.
  useEffect(() => {
    ScrollTrigger.refresh();
  }, [timeFit]);

  // All of the page's motion is GSAP: the hero entrance, the scroll reveals, the
  // reading-progress bar and each mode picture drawing itself in. With reduced
  // motion none of it runs and the page simply stands as laid out.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const once = (trigger: Element | string, start = 'top 88%') => ({ trigger, start, once: true });

        gsap.to('[data-progress]', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
        const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
        intro
          .from('[data-site-header]', { y: -60, opacity: 0, duration: 0.8, clearProps: 'transform,opacity' }, 0)
          .from('#hero-title', { scale: 0.9, y: 24, opacity: 0.02, duration: 0.6, transformOrigin: '50% 60%', clearProps: 'transform,opacity' }, 0)
          .from('#hero-title em', { scale: 0.4, opacity: 0, rotate: -4, duration: 0.6, stagger: 0.15, transformOrigin: '50% 60%', ease: 'back.out(1.7)', clearProps: 'transform,opacity' }, 0.35)
          .from('[data-hero]:not(#hero-title)', { y: 36, opacity: 0.02, duration: 0.55, stagger: 0.08, clearProps: 'transform,opacity' }, 0.1)
          .from('[data-figure]', { y: 30, opacity: 0, duration: 0.6, stagger: 0.08, clearProps: 'transform,opacity' }, 0.3)
          .from('[data-card]', { y: 80, opacity: 0, scale: 0.94, duration: 0.8, stagger: 0.1, transformOrigin: '50% 100%', clearProps: 'transform,opacity' }, 0.35);

        gsap.from('[data-score]', { y: 44, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.08, scrollTrigger: once('[data-score-list]', 'top 92%') });
        // The 18 essays of the accuracy test drop in one by one, a group at a time.
        gsap.from('[data-sheet]', { y: -28, opacity: 0, duration: 0.4, ease: 'back.out(1.6)', stagger: 0.05, scrollTrigger: once('[data-sheets]', 'top 85%') });

        // Every block of the sections after the hero rises in as it is reached.
        gsap.utils
          .toArray<HTMLElement>('main > section:not(:first-child) > * > *:not([data-mode-list]):not([data-score-list])')
          .forEach((el) => gsap.from(el, { y: 36, opacity: 0, duration: 0.7, ease: 'power3.out', scrollTrigger: once(el) }));

        // Each mode: the card rises, then its screen is drawn.
        gsap.utils.toArray<HTMLElement>('[data-mode]').forEach((card, i) => {
          const q = (sel: string) => card.querySelectorAll(sel);
          gsap
            .timeline({ scrollTrigger: once(card, 'top 90%'), delay: i * 0.08 })
            .from(card, { y: 48, opacity: 0, duration: 0.75, ease: 'power3.out', clearProps: 'transform,opacity' })
            .from(q('[data-pop]'), { opacity: 0, scale: 0.94, transformOrigin: '50% 50%', duration: 0.45, stagger: 0.09, ease: 'back.out(1.5)' }, '-=0.35')
            .from(q('[data-bar]'), { scaleY: 0, transformOrigin: '50% 100%', duration: 0.65, stagger: 0.035, ease: 'power2.out' }, '<')
            .from(q('[data-line]'), { scaleX: 0, transformOrigin: '0% 50%', duration: 0.45, stagger: 0.09, ease: 'power2.out' }, '<0.2')
            .from(q('[data-wipe]'), { attr: { width: 0 }, duration: 1.4, ease: 'none' }, '<');
          gsap.to(q('[data-caret]'), { opacity: 0, duration: 0.5, repeat: -1, yoyo: true, ease: 'steps(1)' });
        });
      });
      // The hero button leans toward a mouse pointer, its label a little further.
      mm.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
        const button = root.current?.querySelector<HTMLElement>('[data-magnet]');
        const label = button?.querySelector<HTMLElement>('[data-magnet-label]');
        if (!button || !label) return;
        const ease = { duration: 0.35, ease: 'power3.out' };
        const bx = gsap.quickTo(button, 'x', ease);
        const by = gsap.quickTo(button, 'y', ease);
        const lx = gsap.quickTo(label, 'x', ease);
        const ly = gsap.quickTo(label, 'y', ease);
        const lean = (e: PointerEvent) => {
          const r = button.getBoundingClientRect();
          // Measured from where the button rests, not from where it has leaned to.
          const cx = r.left + r.width / 2 - Number(gsap.getProperty(button, 'x'));
          const cy = r.top + r.height / 2 - Number(gsap.getProperty(button, 'y'));
          const dx = gsap.utils.clamp(-1, 1, (e.clientX - cx) / (r.width / 2));
          const dy = gsap.utils.clamp(-1, 1, (e.clientY - cy) / (r.height / 2));
          bx(dx * 6); by(dy * 6); lx(dx * 3); ly(dy * 3);
        };
        const rest = () => { bx(0); by(0); lx(0); ly(0); };
        button.addEventListener('pointermove', lean);
        button.addEventListener('pointerleave', rest);
        button.addEventListener('blur', rest);
        return () => {
          button.removeEventListener('pointermove', lean);
          button.removeEventListener('pointerleave', rest);
          button.removeEventListener('blur', rest);
        };
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  // The question count comes from the database and counts up once it is known.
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
    { scope: root, dependencies: [stats.questions] },
  );

  const figures: { value: ReactNode; label: string }[] = [
    { value: '94%', label: 'within half a band of the real score' },
    ...(stats.loading || stats.questions !== null
      ? [
          {
            value:
              stats.questions === null ? (
                <span aria-hidden="true" className="inline-block h-8 w-20 animate-pulse rounded-lg bg-white/20 align-middle motion-reduce:animate-none" />
              ) : (
                <span data-count={stats.questions}>{stats.questions.toLocaleString('en-US')}</span>
              ),
            label: 'real exam questions to practise',
          },
        ]
      : []),
    { value: '4', label: 'official criteria scored' },
  ];

  return (
    <div ref={root} className="bg-ds-bg font-sans text-ds-ink">
      <div aria-hidden="true" data-progress className="fixed inset-x-0 top-0 z-[60] h-[3px] origin-left scale-x-0 bg-[var(--lime)]" />
      <SkipLink />
      <Header onBrand />

      <main id="main-content" tabIndex={-1} className="outline-none">
        {/* ── 1. Hero ── */}
        {/* At least the screen below the 92px header, so the next section starts under the fold. */}
        <section id="hero" aria-labelledby="hero-title" className="flex min-h-[calc(100svh-92px)] flex-col justify-center overflow-x-clip bg-brand-700 px-6 pb-[88px] text-white dark:bg-brand-900">
          <div className={`${WRAP} grid w-full items-center gap-x-14 gap-y-12 pt-10 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)]`}>
            <div className="flex min-w-0 flex-col items-start">
              <p
                data-hero
                className="m-0 inline-flex max-w-full items-center gap-2 rounded-full bg-white/[0.12] py-1.5 pl-2 pr-3.5 text-[13px] font-semibold"
              >
                <span className="rounded-full bg-[var(--lime)] px-2 py-0.5 text-[11px] font-extrabold text-[#14132b]">IELTS</span>
                Academic Writing · Task 1 + Task 2
              </p>
              <h1
                id="hero-title"
                data-hero
                className="mb-[22px] mt-6 font-display text-[clamp(38px,5.6vw,76px)] font-extrabold leading-[1.04] tracking-[-0.035em] lg:text-[clamp(38px,calc((100vw-620px)/8.4),72px)]"
              >
                {/* Beside the essay card the column is narrow, so from 1024px the size follows its width. */}
                <span className="block whitespace-nowrap">Same band again?</span>
                <span className="block">
                  Here’s <em className="font-accent inline-block pr-1 text-[var(--lime)]">why.</em>
                </span>
              </h1>
              <p data-hero className="mb-[34px] mt-0 max-w-[520px] text-lg leading-[1.6] text-pretty text-white/[0.88]">
                Stop guessing. Sit a timed mock on a screen like the real exam, and minutes later you know which of the four criteria
                is holding your band down, and what to work on next.
              </p>
              {/* One action only: the mock. A single essay is one click away in the modes below. */}
              <div data-hero className="flex w-full flex-wrap gap-3">
                <Link data-magnet to="/writing/mock" className={`${LIME_BTN} max-sm:w-full`}>
                  <span data-magnet-label className="inline-block">Start a free mock exam →</span>
                </Link>
              </div>
              <ul data-hero className="m-0 mt-[22px] flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-[13px] text-white/80">
                <li>✓ No card needed</li>
                <li>✓ 60 minutes, like the real test</li>
                <li>✓ One free full report every 30 days</li>
              </ul>
            </div>

            <MarkedEssay />
          </div>

          {/* The figures, divided by hairlines */}
          <div className={`${WRAP} mt-16 grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-px overflow-hidden rounded-[20px] bg-white/[0.18]`}>
            {figures.map(({ value, label }) => (
              <div key={label} data-figure className="bg-brand-700 px-6 py-[22px] dark:bg-brand-900">
                <p className="m-0 font-mono text-[34px] font-bold leading-tight tabular-nums">{value}</p>
                <p className="m-0 mt-1 text-[13px] text-white/80">{label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── 1b. A marked excerpt, larger: the essay on the left, what each mark means on the right ── */}
        <MarkedExcerpt />

        {/* ── 2. Sound familiar? ── */}
        <section aria-labelledby="pain-title" className={SECTION}>
          <div className={WRAP}>
            <SectionHead aside={<p className={LEAD}>Another essay won’t help much until you know what is holding your score back.</p>}>
              <h2 id="pain-title" className={H2}>
                Sound <em className={ACCENT}>familiar?</em>
              </h2>
            </SectionHead>
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {PAINS.map(({ pain, fix }, i) => (
                <li
                  key={pain}
                  className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-px overflow-hidden rounded-[20px] border border-ds-border bg-ds-border"
                >
                  <div className="flex items-start gap-3.5 bg-ds-surface px-[26px] py-[22px]">
                    <span aria-hidden="true" className="flex-none pt-[3px] font-mono text-[13px] font-bold text-ds-faint-2">
                      0{i + 1}
                    </span>
                    <p className="m-0 text-base leading-[1.55] text-ds-ink-2">“{pain}”</p>
                  </div>
                  <div className="bg-ds-panel px-[26px] py-[22px]">
                    <p className={`m-0 mb-1.5 ${EYEBROW} text-ds-primary-text`}>With WriteReady</p>
                    <p className="m-0 text-base font-semibold leading-[1.55]">{fix}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── 3. Know your band before exam day ── */}
        <section id="how" aria-labelledby="how-title" className={`${SECTION} scroll-mt-24`}>
          <div className={WRAP}>
            <SectionHead
              aside={<p className={LEAD}>Every answer is scored on the same four criteria real examiners use, so you see which one is pulling you down.</p>}
            >
              <h2 id="how-title" className={H2}>
                Know your band <em className={ACCENT}>before</em> exam day.
              </h2>
            </SectionHead>
            {/* From 1024px the overall card is wider (its label and sum stay on one
                line each), and the four criteria share rows (subgrid), so a title on
                two lines, like Coherence & Cohesion, does not push its text below the
                others. */}
            <ul data-score-list className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-3 p-0 lg:grid-cols-[minmax(0,1.35fr)_repeat(4,minmax(0,1fr))] lg:grid-rows-[auto_auto_1fr]">
              <li data-score className="flex min-h-[220px] flex-col justify-between gap-4 rounded-[22px] bg-ds-cta p-[26px] text-white lg:row-span-3 lg:min-h-0 dark:ring-1 dark:ring-white/10">
                <p className="m-0 text-[13px] font-semibold text-white/70">Overall band · sample report</p>
                <p className="m-0 font-mono text-[80px] font-bold leading-none text-[var(--lime)]">{SAMPLE_OVERALL.toFixed(1)}</p>
                <p className="m-0 flex flex-col gap-1 text-[13px] leading-normal text-white/75">
                  <span className="font-mono text-[12.5px] text-white/80">
                    <span className="whitespace-nowrap">({SCORE_FIELDS.map((f) => f.band).join(' + ')})</span>{' '}
                    <span className="whitespace-nowrap">÷ 4 = <span className="text-[var(--lime)]">{SAMPLE_OVERALL.toFixed(1)}</span></span>
                  </span>
                  Average of the four criteria, rounded the IELTS way.
                </p>
              </li>
              {SCORE_FIELDS.map(({ name, band, text, field }) => (
                <li key={name} data-score className={`flex flex-col gap-2.5 rounded-[22px] p-6 lg:row-span-3 lg:grid lg:grid-rows-subgrid lg:content-start lg:gap-y-2.5 ${field}`}>
                  <p className="m-0 font-mono text-[36px] font-bold leading-none">{band.toFixed(1)}</p>
                  <h3 className="m-0 text-base font-extrabold">{name}</h3>
                  <p className="m-0 text-sm leading-normal opacity-80">{text}</p>
                </li>
              ))}
            </ul>
            <AccuracySheets />
          </div>
        </section>

        {/* ── 4. The modes ── */}
        <section id="practice" aria-labelledby="practice-title" className={`${SECTION} scroll-mt-24`}>
          <div className={WRAP}>
            <SectionHead
              aside={<p className={LEAD}>Got an hour? Sit a full mock. Short on time? Write one task. Every mode gives you a band score.</p>}
            >
              <h2 id="practice-title" className={`${H2} max-w-[560px]`}>
                Practise in <em className={ACCENT}>whatever time you’ve got.</em>
              </h2>
            </SectionHead>
            <ModeTimePicker picked={timeFit} onPick={setTimeFit} />
            <ul data-mode-list className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,250px),1fr))] gap-4 p-0">
              {MODES.map((m) => {
                const fits = timeFit ? (timeFit.modes as readonly string[]).includes(m.shot) : null;
                return (
                <li key={m.name} data-mode className={`relative ${fits ? 'max-sm:-order-1' : ''}`}>
                  {fits && (
                    <span className="pointer-events-none absolute right-4 top-[118px] z-10 -rotate-3 rounded-[10px] bg-[var(--lime)] px-3 py-1.5 text-[13px] font-extrabold text-[#14132b] shadow-[0_6px_14px_rgb(20_20_43/0.22)]">
                      {timeFit!.sticker}
                    </span>
                  )}
                  <Link
                    to={m.href}
                    className={`group flex h-full flex-col overflow-hidden rounded-[22px] border bg-ds-surface text-ds-ink no-underline transition-[transform,box-shadow,border-color] duration-300 hover:text-ds-ink hover:no-underline motion-reduce:transition-none ${
                      fits
                        ? '-translate-y-2.5 border-ds-primary shadow-[0_22px_40px_-22px_rgb(20_20_43/0.35)] outline outline-1 outline-ds-primary motion-reduce:translate-y-0 dark:shadow-[0_22px_40px_-22px_rgb(0_0_0/0.8)]'
                        : 'border-ds-border hover:-translate-y-[3px] hover:shadow-[0_18px_40px_-20px_rgba(40,30,140,.35)] motion-reduce:hover:translate-y-0 dark:hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,.8)]'
                    } ${FOCUS}`}
                  >
                    <ModeShot kind={m.shot} field={m.field} dim={fits === false} />
                    <div className="flex flex-1 flex-col gap-2.5 p-[22px]">
                      <h3 className="m-0 flex items-center justify-between gap-3">
                        <span className="font-display text-[19px] font-extrabold">{m.name}</span>
                        <span className="font-mono text-[13px] font-bold text-ds-subtle">{m.time}</span>
                      </h3>
                      {m.badges.length > 0 && (
                        <span className="flex flex-wrap gap-1.5">
                          {m.badges.map((badge) => (
                            <span key={badge} className={`w-fit rounded-full px-2.5 py-0.5 text-[12px] font-bold ${badge === 'Start here' ? 'bg-[var(--lime)] text-[#14132b]' : 'bg-ds-chip text-ds-subtle'}`}>{badge}</span>
                          ))}
                        </span>
                      )}
                      <p className="m-0 flex-1 text-sm leading-[1.55] text-ds-muted">{m.desc}</p>
                      <span className="text-sm font-bold text-ds-primary-text">{m.cta} →</span>
                    </div>
                  </Link>
                </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ── 5. Our students' results (admin → Results); nothing until the first is added ── */}
        <HomeResults
          heading={
            <SectionHead aside={<p className={LEAD}>Real certificates from students who practised with WriteReady before their exam.</p>}>
              <h2 id="results-title" className={H2}>
                Our students’ <em className={ACCENT}>results.</em>
              </h2>
            </SectionHead>
          }
        />

        {/* ── 6. The report, sample answers, WriteReady Reports ── */}
        <section aria-labelledby="report-title" className={SECTION}>
          <div className={`${WRAP} flex flex-col gap-4`}>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] items-center gap-10 rounded-[28px] bg-field-amber p-[clamp(24px,4vw,48px)] text-field-ink">
              <div className="flex flex-col items-start gap-4">
                <span className={`${EYEBROW} rounded-full bg-field-ink px-2.5 py-[5px] text-field-amber`}>How it works</span>
                <h2 id="report-title" className="m-0 font-display text-[clamp(30px,3.6vw,44px)] font-extrabold leading-[1.05] tracking-[-0.03em]">
                  Know exactly what to fix next.
                </h2>
                <p className="m-0 max-w-[460px] text-base leading-[1.6] text-pretty opacity-85">
                  Every report, the free one too, shows your band on each of the four criteria and corrects every sentence, in Uzbek
                  and English, with better words, grammar notes and a model answer.
                </p>
                <Link
                  to="/sample-report"
                  className="rounded-xl bg-field-ink px-5 py-3.5 text-[15px] font-bold text-field-amber no-underline transition-opacity hover:text-field-amber hover:no-underline hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-field-ink focus-visible:ring-offset-2 focus-visible:ring-offset-field-amber"
                >
                  Open a sample report →
                </Link>
              </div>
              <SentenceFix />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-5 rounded-[22px] bg-field-lilac px-7 py-6 text-field-ink">
              <div>
                <h2 className="m-0 mb-1 font-display text-[19px] font-extrabold">See what a good answer looks like</h2>
                <p className="m-0 text-sm opacity-85">Answers to real exam questions, each with an outline, vocabulary in Uzbek and grammar notes. No account needed.</p>
              </div>
              <Link
                to="/questions"
                className="rounded-full bg-field-ink px-[18px] py-3 text-sm font-bold text-field-lilac no-underline transition-opacity hover:text-field-lilac hover:no-underline hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-field-ink focus-visible:ring-offset-2 focus-visible:ring-offset-field-lilac"
              >
                Browse sample answers →
              </Link>
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-6 rounded-[22px] border border-ds-border bg-ds-surface px-7 py-6 max-sm:grid-cols-1">
              <div className="flex flex-col items-start gap-2">
                <span className={`${EYEBROW} rounded-full bg-field-mint px-2.5 py-[5px] text-field-ink`}>New</span>
                <h2 className="m-0 font-display text-[19px] font-extrabold">WriteReady Reports: questions from recent exams</h2>
                <p className="m-0 max-w-[56ch] text-sm leading-[1.55] text-ds-muted">
                  Questions students saw in recent IELTS exams, collected in one place. Pick one and write it here on the exam screen.
                  The video shows how, in 44 seconds (in Uzbek).
                </p>
                <a href={REPORTS_URL} {...external} className={`${INK_PILL} mt-2 gap-1.5`}>
                  Open WriteReady Reports <ArrowUpRight className="size-4" aria-hidden="true" />
                  {NEW_TAB}
                </a>
              </div>
              <div className="w-[150px] overflow-hidden rounded-2xl ring-1 ring-ds-border max-sm:mx-auto">
                <VideoPlayer portrait src="/WriteReady_reports_reel_v1.mp4" poster="/video-reports-reel-poster-v1.jpg" title="How to use WriteReady Reports" />
              </div>
            </div>
          </div>
        </section>

        {/* ── 7. When you want more than the AI ── */}
        <section aria-labelledby="more-title" className="mt-20 bg-ds-primary-soft/70 px-6 py-20 lg:mt-28 lg:py-24">
          <div className={`${WRAP} grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] items-start gap-12`}>
            <div>
              <h2 id="more-title" className={`${H2} mb-4`}>
                When you want <em className={ACCENT}>more than the AI.</em>
              </h2>
              <p className={LEAD}>A second opinion from a real teacher, or a band score straight in Telegram.</p>
            </div>
            <ul className="m-0 flex list-none flex-col gap-3.5 p-0 text-field-ink">
              {[
                {
                  title: 'Human check',
                  text: 'A real IELTS teacher marks your essay. You see the price before you pay.',
                  field: 'bg-field-amber',
                  action: { href: '/writing/quick', label: 'Write an essay' },
                },
                ...(botShown
                  ? [
                      {
                        title: 'Telegram bot',
                        text: 'Send your essay in Telegram and get your band score right in the chat. No account needed.',
                        field: 'bg-field-mint',
                        action: { href: TELEGRAM_BOT_URL, label: 'Open bot' },
                      },
                    ]
                  : []),
              ].map((c) => (
                <li key={c.title} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-5 rounded-[22px] px-[26px] py-6 ${c.field}`}>
                  <div>
                    <h3 className="m-0 mb-1.5 font-display text-[19px] font-extrabold">{c.title}</h3>
                    <p className="m-0 text-sm leading-[1.55] opacity-85">{c.text}</p>
                  </div>
                  <a
                    href={c.action.href}
                    {...(c.action.href.startsWith('http') ? external : {})}
                    className="rounded-full bg-field-ink px-4 py-2.5 text-sm font-bold whitespace-nowrap text-ds-inverse-text no-underline transition-opacity hover:text-ds-inverse-text hover:no-underline hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-field-ink focus-visible:ring-offset-2"
                  >
                    {c.action.label}
                    {c.action.href.startsWith('http') && NEW_TAB}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── 8. Read before you write ── */}
        <section aria-labelledby="blog-title" className={SECTION}>
          <div className={WRAP}>
            <SectionHead
              aside={
                <Link to="/blog" className="text-[15px] font-bold text-ds-primary-text no-underline hover:underline">
                  All articles →
                </Link>
              }
            >
              <h2 id="blog-title" className={H2}>
                Read before <em className={ACCENT}>you write.</em>
              </h2>
            </SectionHead>
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-4 p-0">
              {(blogPosts.length > 0 ? blogPosts : BLOG_TOPICS).map((item) => {
                const post = 'slug' in item ? item : null;
                const topic = post ? null : (item as (typeof BLOG_TOPICS)[number]);
                const category = post ? post.category : topic!.category;
                const title = post ? post.title : topic!.title;
                const read = post ? `${Math.max(1, Math.ceil(post.content.split(' ').length / 200))} min read` : topic!.note;
                const desc = post ? post.excerpt : topic!.desc;
                const box = 'flex h-full flex-col gap-3 rounded-[22px] border border-ds-border bg-ds-surface p-6 text-ds-ink no-underline';
                const body = (
                  <>
                    <span className="flex items-center gap-2.5 text-[12px]">
                      <span className={`rounded-full px-2.5 py-1 font-extrabold text-field-ink ${BLOG_TAG[category] ?? 'bg-field-lilac'}`}>{category}</span>
                      <span className="text-ds-subtle">{read}</span>
                    </span>
                    <span className="font-display text-[19px] font-extrabold leading-[1.3] tracking-[-0.01em] text-balance">{title}</span>
                    {desc && <span className="line-clamp-3 flex-1 text-sm leading-[1.55] text-ds-muted">{desc}</span>}
                    {post && <span className="text-sm font-bold text-ds-primary-text">Read →</span>}
                  </>
                );
                return (
                  <li key={post ? post.id : title}>
                    {post ? (
                      <Link to={`/blog/${post.slug}`} className={`${box} transition-colors hover:border-ds-primary hover:text-ds-ink hover:no-underline ${FOCUS}`}>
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

        {/* ── 9. See it working ── */}
        <section id="videos" aria-labelledby="videos-title" className={`${SECTION} scroll-mt-24`}>
          <div className={`${WRAP} rounded-[28px] bg-brand-700 p-[clamp(24px,4vw,44px)] text-white dark:bg-brand-900`}>
            <h2 id="videos-title" className="m-0 mb-8 font-display text-[clamp(32px,4vw,48px)] font-extrabold leading-[1.05] tracking-[-0.03em] text-white">
              See it <em className="font-accent text-[var(--lime)]">working.</em>
            </h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-4">
              {DEMO_VIDEOS.map((v) => (
                <div key={v.id} className="flex flex-col gap-3.5">
                  <div className="overflow-hidden rounded-[18px]">
                    <VideoPlayer src={v.src} poster={v.poster} title={v.title} />
                  </div>
                  <div>
                    <h3 className="m-0 font-display text-[17px] font-extrabold text-white">{v.title}</h3>
                    <p className="m-0 mt-1 text-sm text-white/80">{v.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 10. Plans: the four of them side by side, Standard picked out, no buttons. Payment is on /pricing once signed in. ── */}
        <section id="pricing" aria-labelledby="pricing-title" className={`${SECTION} scroll-mt-24`}>
          <div className={WRAP}>
            <SectionHead
              aside={<p className={LEAD}>Start free with one full report every 30 days. Pay for one month only when you want to write more.</p>}
            >
              <h2 id="pricing-title" className={H2}>
                Pay by the month. <em className={ACCENT}>Nothing to cancel.</em>
              </h2>
            </SectionHead>
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-px overflow-hidden rounded-[24px] border border-ds-border bg-ds-border p-0">
              {PLAN_ORDER.map((id) => {
                const picked = id === 'standard';
                const info = PLAN_INFO[id];
                return (
                  <li
                    key={id}
                    className={`flex flex-col gap-5 p-7 ${picked ? 'bg-ds-cta text-white dark:bg-brand-900' : 'bg-ds-surface text-ds-ink'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="m-0 font-display text-xl font-extrabold">{info.label}</h3>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${
                          picked ? 'bg-[var(--lime)] text-[#14132b]' : 'bg-ds-chip text-ds-muted'
                        }`}
                      >
                        {PLAN_FIT[id]}
                      </span>
                    </div>
                    <p className="m-0 flex flex-col gap-1.5">
                      <span className="font-mono text-[38px] font-bold leading-none tracking-[-0.03em] tabular-nums">
                        {formatSum(info.monthlyPriceUZS)}
                      </span>
                      <span className={`text-[13px] ${picked ? 'text-white/70' : 'text-ds-subtle'}`}>UZS / month</span>
                    </p>
                    <p className={`m-0 text-sm font-semibold ${picked ? 'text-white/85' : 'text-ds-ink-2'}`}>{TAGLINE[id]}</p>
                    <ul
                      className={`m-0 flex list-none flex-col gap-2.5 border-t p-0 pt-5 text-sm leading-snug ${
                        picked ? 'border-white/15 text-white/85' : 'border-ds-border-soft text-ds-muted'
                      }`}
                    >
                      {FEATURES[id].map((f) => (
                        <li key={f} className="flex gap-2.5">
                          <span aria-hidden="true" className={picked ? 'text-[var(--lime)]' : 'text-ds-faint-2'}>
                            —
                          </span>
                          {f}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
            <p className="m-0 mt-5 max-w-[760px] text-[13px] leading-[1.6] text-ds-muted">
              Paid plans last one month, are paid by card transfer and never renew on their own. Once you sign in, the plans page also
              has report packs, a plan with your own number of reports and promo codes.
            </p>
          </div>
        </section>

        {/* ── 11. Questions people ask the most: one open at a time, the first open ── */}
        <section aria-labelledby="faq-title" className={SECTION}>
          <div className={`${WRAP} grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] items-start gap-12`}>
            <div className="flex flex-col items-start gap-4">
              <h2 id="faq-title" className={H2}>
                Questions people ask <em className={ACCENT}>the most.</em>
              </h2>
              <p className="m-0 text-base leading-[1.6] text-ds-muted">Something else? Write to us on Telegram, a real person answers.</p>
              <a href={TELEGRAM_CONTACT_URL} {...external} className={INK_PILL}>
                Ask on Telegram
                {NEW_TAB}
              </a>
              <Link to="/faq" className="text-sm font-bold text-ds-primary-text no-underline hover:underline">
                All questions and answers →
              </Link>
            </div>
            <div className="faq-accordion flex flex-col border-t border-ds-border">
              {HOME_QUESTIONS.map((item, i) => (
                <details key={item.q} name="home-faq" open={i === 0} className="group border-b border-ds-border">
                  <summary
                    className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded py-5 text-left text-[17px] font-bold text-ds-ink marker:content-none [&::-webkit-details-marker]:hidden ${FOCUS}`}
                  >
                    <span className="text-pretty">{item.q}</span>
                    <span aria-hidden="true" className="grid size-7 flex-none place-items-center rounded-lg bg-ds-primary-soft text-base">
                      <span className="group-open:hidden">+</span>
                      <span className="hidden group-open:inline">−</span>
                    </span>
                  </summary>
                  <div className="faq-answer pb-5 pr-11 text-[15px] leading-[1.65] text-pretty text-ds-muted">{item.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ── 12. Rehearse it here ── */}
        <section aria-labelledby="cta-title" className="px-6 pb-24 pt-20 lg:pt-28">
          <div
            className={`${WRAP} flex flex-wrap items-center justify-between gap-8 rounded-[32px] bg-brand-700 p-[clamp(36px,6vw,72px)] text-white dark:bg-brand-900`}
          >
            <h2 id="cta-title" className="m-0 max-w-[620px] font-display text-[clamp(32px,4.4vw,56px)] font-extrabold leading-[1.02] tracking-[-0.035em] text-balance">
              Rehearse it <em className="font-accent text-[var(--lime)]">here,</em> not in the exam room.
            </h2>
            <div className="flex flex-col items-start gap-3">
              <Link to="/writing/mock" className={LIME_BTN}>
                Start a free mock exam →
              </Link>
              <p className="m-0 text-[13px] text-white/80">Free · 60 minutes · Task 1 + Task 2</p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <FaqAnswerStyles />
      <LazyChatBot hideOverId="hero" />
    </div>
  );
}
