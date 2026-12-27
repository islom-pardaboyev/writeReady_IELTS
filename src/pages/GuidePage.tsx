import { PageBanner } from '@/components/ui/PageBanner';
import writeArt from '@/assets/people/write.svg';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { GUIDE_PAGES, guidePageFor, type GuidePage as Guide } from '@/lib/guidePages';
import { NotFoundPage } from './NotFoundPage';
import { LEGAL } from '@/lib/legal';

// One guide page (src/lib/guidePages.ts): the checker pages and how scoring
// works. The build writes the same words into the page's HTML for readers that
// run no scripts (scripts/lib/publicPageContent.tsx), with its FAQPage data.

const H2 = 'm-0 font-display text-[1.625rem] font-extrabold leading-tight tracking-[-0.03em] text-[var(--text-primary)]';
const BODY = 'text-[1.0625rem] leading-[1.75] text-[var(--text-secondary)]';

function Cta({ to, label, lime }: { to: string; label: string; lime?: boolean }) {
  return (
    <Link
      to={to}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-bold no-underline transition-colors hover:no-underline focus-ring-ds focus-visible:ring-offset-2 ${lime ? 'bg-[var(--lime)] text-[#14132b] hover:bg-[var(--lime-hover)] hover:text-[#14132b]' : 'bg-ds-primary text-white hover:bg-ds-primary-hover hover:text-white'}`}
    >
      {label}
      <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  );
}

export function GuidePage({ page }: { page: Guide }) {
  useEffect(() => {
    document.title = `${page.title} | ${LEGAL.service}`;
  }, [page.title]);

  const others = GUIDE_PAGES.filter((p) => p.path !== page.path);

  return (
    <Layout>
      <article className="mx-auto w-full max-w-[760px] px-6 py-12">
        <PageBanner art={writeArt} title={page.h1} actions={<Cta to={page.cta.to} label={page.cta.label} lime />} className="lg:-mx-16 lg:w-auto">
          {page.lead}
        </PageBanner>

        {page.sections.map((s) => (
          <section key={s.heading} className="mt-12" lang={s.uz ? 'uz' : undefined}>
            <h2 className={H2}>{s.heading}</h2>
            {s.paragraphs?.map((p) => <p key={p} className={`mt-3 ${BODY}`}>{p}</p>)}
            {s.bullets ? (
              <ul className={`mt-3 list-disc space-y-2 pl-5 ${BODY}`}>
                {s.bullets.map((b) => <li key={b}>{b}</li>)}
              </ul>
            ) : null}
          </section>
        ))}

        <section className="mt-12">
          <h2 className={H2}>Questions</h2>
          {page.faqs.map((f) => (
            <div key={f.q} className="mt-6">
              <h3 className="m-0 text-[1.0625rem] font-bold text-[var(--text-primary)]">{f.q}</h3>
              <p className={`mt-1.5 ${BODY}`}>{f.a}</p>
            </div>
          ))}
        </section>

        <section className="mt-12 rounded-2xl border border-ds-border bg-ds-surface p-6">
          <p className="m-0 font-display text-xl font-extrabold text-[var(--text-primary)]">Try it on your own essay</p>
          <p className={`mt-2 ${BODY}`}>
            See a <Link to="/sample-report" className="text-[var(--ink-blue)]">full sample report</Link> first, or read the{' '}
            <Link to="/questions" className="text-[var(--ink-blue)]">Band 7+ sample answers</Link>.
          </p>
          <div className="mt-4">
            <Cta to={page.cta.to} label={page.cta.label} />
          </div>
        </section>

        <nav aria-label="More guides" className="mt-10">
          <p className="m-0 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">More guides</p>
          <ul className="mt-2 list-none space-y-1.5 p-0">
            {others.map((p) => (
              <li key={p.path}>
                <Link to={p.path} className="text-[var(--ink-blue)]">{p.h1}</Link>
              </li>
            ))}
            <li><Link to="/band-calculator" className="text-[var(--ink-blue)]">IELTS band score calculator</Link></li>
            <li><Link to="/faq" className="text-[var(--ink-blue)]">Questions and answers</Link></li>
          </ul>
        </nav>
      </article>
    </Layout>
  );
}

/** The guide page for the current address (App.tsx lists the addresses, so the app's first bundle does not carry the words). */
export function GuideRoute() {
  const page = guidePageFor(useLocation().pathname.replace(/\/+$/, ''));
  return page ? <GuidePage page={page} /> : <NotFoundPage />;
}
