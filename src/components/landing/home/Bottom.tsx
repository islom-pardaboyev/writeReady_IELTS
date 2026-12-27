import { Link } from 'react-router';
import crewArt from '@/assets/people/crew.svg';
import crew2Art from '@/assets/people/crew2.svg';
import { HOME_QUESTIONS } from '@/lib/faq';
import { TELEGRAM_CONTACT_URL } from '@/lib/legal';
import { PLAN_ORDER, type CoveringPlan } from '@/lib/planCopy';
import { PLAN_INFO } from '@/lib/plans';
import { formatSum } from '@/lib/money';
import { FOCUS, H2_SMALL, LIFT, SECTION, external } from './ui';

/* The end of the home page: the plans, the questions people ask and the last call. */

const sheets = (id: CoveringPlan) => (id === 'free' ? 1 : PLAN_INFO[id].monthlyAnalyses);

function Sheet() {
  return (
    <svg width="17" height="22" viewBox="0 0 17 22" className="flex-none">
      <path d="M1.5 3A1.5 1.5 0 0 1 3 1.5h8L15.500 6v13a1.500 1.500 0 0 1-1.500 1.500H3A1.500 1.500 0 0 1 1.500 19z" fill="#dcd0ff" stroke="#4f46e5" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M5 10h7M5 14h7" stroke="#4f46e5" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className={SECTION}>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <h2 id="pricing-title" className={H2_SMALL}>Writing is free.</h2>
        <p className="m-0 max-w-[420px] text-ds-muted">Plans add AI reports and Practice mode. Pay per month, no automatic renewal.</p>
      </div>
      <ul className="m-0 grid list-none gap-3.5 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {PLAN_ORDER.map((id) => {
          const info = PLAN_INFO[id];
          const free = id === 'free';
          return (
            <li key={id} data-reveal className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] content-start gap-x-4 rounded-[22px] border bg-ds-surface p-5 text-ds-ink sm:flex sm:flex-col sm:px-6 sm:py-[26px] ${id === 'standard' ? 'border-2 border-[#4f46e5]' : 'border-ds-border'}`}>
              <h3 className="m-0 font-display text-[22px] font-extrabold">{info.label}</h3>
              <p className="col-start-2 row-span-2 row-start-1 m-0 text-right sm:mt-2.5 sm:text-left">
                <span className="block font-mono text-[26px] font-semibold tracking-[-0.02em] tabular-nums sm:text-[40px]">{formatSum(info.monthlyPriceUZS)}</span>
                <span className="block text-[15px] text-ds-muted">UZS a month</span>
              </p>
              <div aria-hidden="true" className="col-span-2 mt-3 grid grid-cols-[repeat(10,17px)] content-start gap-[5px] sm:mt-5 sm:min-h-[49px]">
                {Array.from({ length: sheets(id) }, (_, i) => <Sheet key={i} />)}
              </div>
              <p className="col-span-2 m-0 mb-4 mt-3 text-base font-semibold sm:mb-5">
                {free ? '1 report every 30 days' : `${info.monthlyAnalyses} reports, Practice mode`}
              </p>
              <Link
                to={free ? '/auth?mode=signup' : '/auth?mode=signup&next=/pricing'}
                className={`col-span-2 mt-auto flex min-h-12 items-center justify-center rounded-xl border-2 border-solid font-semibold no-underline hover:no-underline ${free ? 'border-[#4f46e5] bg-[#4f46e5] text-white hover:text-white' : 'border-ds-ink text-ds-ink hover:text-ds-ink'} ${LIFT} ${FOCUS}`}
              >
                {free ? 'Start free' : `Choose ${info.label}`}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="m-0 mt-[18px] max-w-[760px] text-[15px] leading-relaxed text-ds-muted">
        Paid plans last one month, are paid by card transfer and never renew on their own. Once you sign in, the plans page also has report packs and promo codes.
      </p>
      <p className="m-0 mt-2">
        Learning center?{' '}
        <Link to="/support" className="font-semibold text-ds-primary-text">Add your students and follow their results.</Link>
      </p>
    </section>
  );
}

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className={`${SECTION} pb-[clamp(64px,5.6vw,80px)]`}>
      <div className="grid items-start gap-x-16 gap-y-6 md:grid-cols-2">
        <div className="flex flex-col items-start gap-3.5">
          <h2 id="faq-title" className={H2_SMALL}>Before you start.</h2>
          <p className="m-0 text-ds-muted">Still not sure? Write to us on Telegram.</p>
          <a href={TELEGRAM_CONTACT_URL} {...external} className={`inline-flex min-h-12 items-center rounded-xl border-2 border-solid border-ds-ink px-5 font-semibold text-ds-ink no-underline hover:text-ds-ink hover:no-underline ${LIFT} ${FOCUS}`}>
            Ask a question<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <Link to="/faq" className={`inline-flex min-h-11 items-center font-semibold text-ds-primary-text ${FOCUS}`}>All questions and answers</Link>
          <img src={crew2Art} alt="" loading="lazy" decoding="async" className="ml-9 mt-1 h-[300px] w-auto max-md:hidden" />
        </div>
        <div className="faq-accordion border-t border-ds-border">
          {HOME_QUESTIONS.map((item) => (
            <details key={item.q} name="home-faq" className="group border-b border-ds-border">
              <summary className={`flex min-h-[58px] cursor-pointer list-none items-center justify-between gap-4 rounded py-3 font-semibold text-ds-ink marker:content-none [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                <span>{item.q}</span>
                <span aria-hidden="true" className="text-[26px] font-normal leading-none transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
              </summary>
              <div className="faq-answer pb-[18px] text-ds-muted">{item.a}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LastCall() {
  return (
    <section aria-labelledby="cta-title" className="bg-[#c8f528] text-[#14132b]">
      <div className="mx-auto grid max-w-[1240px] items-end gap-x-12 gap-y-7 px-5 pt-[clamp(56px,5.4vw,80px)] sm:px-8 md:grid-cols-2">
        <div className="flex flex-col items-start gap-8 self-center pb-[clamp(0px,4vw,56px)]">
          <h2 id="cta-title" className="m-0 text-balance font-display text-[clamp(42px,5.6vw,80px)] font-extrabold leading-none tracking-[-0.045em] text-[#14132b]">
            Your next exam should feel <em className="font-accent text-[#4f46e5]">familiar.</em>
          </h2>
          <Link to="/writing/mock" className={`inline-flex min-h-[62px] items-center justify-center rounded-[14px] bg-[#14132b] px-[30px] text-[19px] font-bold text-white no-underline hover:text-white hover:no-underline max-md:w-full ${LIFT} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14132b]`}>
            Start a free mock exam
          </Link>
        </div>
        <img src={crewArt} alt="" loading="lazy" decoding="async" className="block h-auto w-full" />
      </div>
    </section>
  );
}
