import { lazy, Suspense, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import sitterArt from '@/assets/people/sitter.svg';
import { Header } from '@/components/layout/Header';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SkipLink } from '@/components/layout/SkipLink';
import { FaqAnswerStyles } from '@/components/ui/FaqAccordion';
import { ExamDemo } from '@/components/landing/home/ExamDemo';
import { ExamHour } from '@/components/landing/home/ExamHour';
import { Daily, Samples, SecondOpinion, Steps, Vocabulary, Ways } from '@/components/landing/home/Sections';
import { Blog, Videos } from '@/components/landing/home/Media';
import { Faq, LastCall, Pricing } from '@/components/landing/home/Bottom';
import { H2_SMALL, LIME_BTN, LIFT, SECTION, WRAP } from '@/components/landing/home/ui';
import { useReveal } from '@/components/landing/home/useReveal';
import { HomeResults } from '@/components/results/ResultsStrip';
import { LazyChatBot } from '@/components/ui/LazyChatBot';
import { useShowTelegramBot } from '@/hooks/useFeatureFlag';
import { useSiteStats, type SiteStats } from '@/lib/siteStats';

/*
 * The home page. WriteReady is a rehearsal for the IELTS Writing test: the page
 * opens on the exam screen itself, to try, then shows what students were asked
 * in recent exams and how the hour goes. The AI report is a second opinion,
 * well down the page.
 *
 * The prerendered summary of this page is in scripts/lib/publicPageContent.tsx
 * (homeSummary); keep the headline there in step with this one.
 */

// The map and its outline load after the first screen.
const RecentQuestions = lazy(() => import('@/components/landing/home/RecentQuestions'));

const TICKS = ['Free to write', '60 minutes, like the real test', 'No card needed'];

/** The two real figures (Admin → Settings), added to the ticks once they are known. */
function figures({ students, questions }: SiteStats): string[] {
  const n = (value: number) => value.toLocaleString('en-US');
  return [
    ...(students ? [`${n(students)} students signed up`] : []),
    ...(questions ? [`${n(questions)} exam questions`] : []),
  ];
}

function Hero() {
  const stats = useSiteStats();
  return (
    // Runs up behind the header (92px tall: 68px bar, 12px above and below), which is see-through until the page scrolls.
    <section id="hero" aria-labelledby="hero-title" className="-mt-[92px] overflow-x-clip pt-[92px] bg-[#4f46e5] text-white dark:bg-[#2e2880]">
      <div className={`${WRAP} pt-[clamp(28px,4.4vw,60px)]`}>
        <h1 id="hero-title" className="home-rise m-0 text-balance font-display text-[clamp(43px,7vw,98px)] font-extrabold leading-[0.99] tracking-[-0.045em] text-white max-[359px]:text-[36px]">
          Rehearse it <em className="font-accent text-[var(--lime)]">here,</em>
          <br />
          not in the exam room.
        </h1>
        <div className="home-rise mt-[clamp(24px,2.8vw,38px)] flex flex-col items-start gap-[26px]">
          <p className="m-0 max-w-[560px] text-[clamp(18px,1.45vw,20px)] leading-normal">
            Write real questions from recent IELTS exams, on a screen laid out like the computer-based test. When exam day comes,
            nothing on it is new.
          </p>
          <div className="flex w-full flex-col gap-3.5">
            <div className="flex flex-wrap gap-3">
              <Link to="/writing/mock" className={`${LIME_BTN} max-sm:w-full`}>Start a free mock exam</Link>
              <a href="#questions" className={`inline-flex min-h-[56px] items-center justify-center rounded-[14px] border border-solid border-white px-6 text-lg font-semibold text-white no-underline hover:bg-white/10 hover:text-white hover:no-underline max-sm:w-full ${LIFT} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white`}>
                See recent questions
              </a>
            </div>
            <ul className="m-0 flex max-w-[560px] list-none flex-wrap gap-x-[22px] gap-y-2 p-0 text-[15px]">
              {[...TICKS, ...figures(stats)].map((tick) => (
                <li key={tick} className="inline-flex items-center gap-2">
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--lime)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
                  {tick}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      {/* The exam screen stands half on the indigo, half on the page below it. */}
      <div className="relative mt-32 lg:mt-[clamp(36px,4vw,56px)]">
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[210px] bg-ds-bg" />
        <div className={`${WRAP} relative`}>
          <div aria-hidden="true" className="pointer-events-none absolute -top-[108px] right-[66px] z-[2] aspect-[1430/2249] h-[168px] lg:-top-[204px] lg:right-[calc(clamp(20px,5vw,64px)+24px)] lg:h-[320px] xl:-top-[243px] xl:right-[calc(clamp(20px,5vw,64px)+56px)] xl:h-[380px]">
            <p className="home-say absolute right-full top-[30%] m-0 whitespace-nowrap rounded-2xl bg-[var(--lime)] px-[13px] py-2 font-display text-[15px] font-extrabold tracking-[-0.01em] text-[#14132b] after:absolute after:-right-1.5 after:top-1/2 after:-mt-[7px] after:size-3.5 after:rotate-45 after:rounded-[2px] after:bg-[var(--lime)] after:content-[''] lg:bottom-full lg:right-1/2 lg:top-auto lg:mb-1 lg:translate-x-1/2 lg:px-[18px] lg:py-[11px] lg:text-[19px] lg:after:-bottom-1.5 lg:after:left-1/2 lg:after:right-auto lg:after:top-auto lg:after:-ml-[7px] lg:after:mt-0">
              Go on, write something.
            </p>
            <img src={sitterArt} alt="" className="block size-full" />
          </div>
          <ExamDemo />
          <p className="m-0 mt-4 text-center text-base font-semibold text-ds-ink">
            Try it now. Click the answer box and write: your 60 minutes start.
          </p>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  // Admin → Telegram bot: the bot is left off the page until the admin announces it.
  const botShown = useShowTelegramBot();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);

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

  return (
    <div ref={root} className="bg-ds-bg font-sans text-[17px] text-ds-ink">
      <SkipLink />
      <Header onHero />

      <main id="main-content" tabIndex={-1} className="outline-none">
        <Hero />

        <section id="questions" aria-labelledby="questions-title" className={SECTION}>
          <Suspense fallback={<div className="min-h-[640px]"><h2 id="questions-title" className="sr-only">Asked in recent exams.</h2></div>}>
            <RecentQuestions />
          </Suspense>
        </section>

        <section id="screen" aria-labelledby="screen-title" className={SECTION}>
          <ExamHour />
        </section>

        <Steps />
        <Ways />
        <Vocabulary />
        <Samples />
        {botShown && <Daily />}
        <SecondOpinion />

        {/* Admin → Results; nothing until the first is added. */}
        <HomeResults
          className={SECTION}
          heading={
            <>
              <h2 id="results-title" className={`${H2_SMALL} mb-2`}>Our students’ results.</h2>
              <p className="m-0 mb-7 text-ds-muted">They practised on WriteReady, then sat the real exam.</p>
            </>
          }
        />

        <Videos />
        <Blog />
        <Pricing />
        <Faq />
        <LastCall />
      </main>

      <SiteFooter />
      <FaqAnswerStyles />
      <LazyChatBot hideOverId="hero" />
    </div>
  );
}
