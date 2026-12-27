import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { ArrowRight, X, ZoomIn } from 'lucide-react';
import levelArt from '@/assets/people/level.svg';
import crew1Art from '@/assets/people/crew1.svg';
import { TELEGRAM_CONTACT_URL } from '@/lib/legal';
import { RESULTS_ON_HOME, type StudentResult } from '@/lib/studentResults';

/** The grid under the big card; the rest are on /results. */
const IN_GRID = RESULTS_ON_HOME - 1;

/** Score tile colours, in turn. They follow the theme (index.css). */
const TINTS = ['bg-field-mint', 'bg-field-amber', 'bg-[var(--field-lilac)]', 'bg-[color-mix(in_srgb,var(--lime)_55%,var(--bg-card))] dark:bg-[color-mix(in_srgb,var(--lime)_22%,var(--bg-card))]'];

const MONO = "font-mono";

/**
 * The home page's results: the newest certificate on an indigo card with its
 * band, and a dashed card asking for the next one. The section heading is the
 * page's (LandingPage.tsx). Nothing until the first result is added.
 */
export function HomeResults({ heading, className }: { heading: ReactNode; className: string }) {
  const [results, setResults] = useState<StudentResult[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    // Loaded after the page is up, so Firestore stays out of the first bundle.
    import('@/firebase/studentResults')
      .then((m) => m.getPublicResults())
      .then((all) => { if (!cancelled) setResults(all); })
      .catch(() => { /* no results section */ });
    return () => { cancelled = true; };
  }, []);

  const featured = results[0];
  if (!featured) return null;
  const button = 'inline-flex min-h-12 items-center rounded-xl px-5 font-semibold no-underline hover:no-underline';
  return (
    <section id="results" aria-labelledby="results-title" className={className}>
      {heading}
      <div className="grid gap-4 lg:grid-cols-[7fr_5fr]">
        <div className="relative min-w-0 overflow-hidden rounded-[32px] bg-[#4f46e5] p-[clamp(24px,3.4vw,44px)] text-white">
          <p className="m-0 font-semibold">{featured.badge || meta(featured, true)}</p>
          <p className="m-0 mb-5 mt-2.5 flex flex-col">
            <span className="font-mono text-[clamp(72px,8vw,112px)] font-semibold leading-none tracking-[-0.05em] text-[var(--lime)]">{featured.band}</span>
            <span className="font-semibold">IELTS Writing</span>
          </p>
          <h3 className="m-0 max-w-[62%] font-display text-[clamp(22px,2.2vw,30px)] font-extrabold tracking-[-0.02em] text-white">{featured.name}</h3>
          <p className="m-0 mb-[22px] mt-0.5 max-w-[62%] text-base text-[#e0e0ff]">{meta(featured, true)}</p>
          <div className="relative z-[1] flex flex-col items-start gap-2.5 sm:flex-row sm:flex-wrap">
            <button type="button" onClick={() => setOpen(true)} className={`${button} cursor-pointer border-0 bg-ds-surface font-[inherit] text-ds-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white`}>
              See the certificate
            </button>
            {results.length > 1 && (
              <Link to="/results" className={`${button} border border-solid border-white/40 text-white hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white`}>
                More results
              </Link>
            )}
          </div>
          <img src={levelArt} alt="" loading="lazy" decoding="async" className="pointer-events-none absolute bottom-0 right-1.5 h-[64%] w-auto max-w-[34%] object-contain object-bottom" />
        </div>
        <div className="flex min-w-0 items-end gap-2.5 overflow-hidden rounded-[32px] border-2 border-dashed border-[#a5a1ee] bg-ds-primary-soft text-ds-ink">
          <div className="min-w-0 max-w-[62%] flex-[1_0_auto] self-center py-7 pl-[clamp(20px,2.6vw,34px)]">
            <p className="m-0 font-display text-[30px] font-extrabold leading-[1.1] tracking-[-0.03em]">Yours next.</p>
            <p className="m-0 mb-5 mt-2.5 max-w-[260px]">Got your result? Send us your certificate and we will add it here.</p>
            <a href={TELEGRAM_CONTACT_URL} target="_blank" rel="noopener noreferrer" className={`${button} whitespace-nowrap bg-ds-inverse text-ds-inverse-text hover:text-ds-inverse-text focus-ring-ds`}>
              Share your result<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
          <img src={crew1Art} alt="" loading="lazy" decoding="async" className="ml-auto mr-1.5 mt-5 block h-[290px] w-auto min-w-0 max-w-[38%] flex-[0_1_auto] -scale-x-100 object-contain object-bottom" />
        </div>
      </div>
      {open && <Lightbox result={featured} onClose={() => setOpen(false)} />}
    </section>
  );
}

/** "12 Nov 2026" or "Nov 2026" from "2026-11-12". */
function shortDate(iso: string, withDay: boolean): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1];
  return [withDay ? String(+m[3]) : '', month, m[1]].filter(Boolean).join(' ');
}

const meta = (r: StudentResult, withDay: boolean) => [r.test, shortDate(r.testDate, withDay)].filter(Boolean).join(' · ');

/**
 * The section itself, for the results already loaded. On the home page it shows
 * the newest seven and links to /results; with `page` (the /results page) it
 * shows every one and its title is the page's h1.
 */
export function ResultsStripView({ results, page = false }: { results: StudentResult[]; page?: boolean }) {
  const [open, setOpen] = useState<StudentResult | null>(null);
  if (results.length === 0) return null;

  const [featured, ...rest] = results;
  const grid = page ? rest : rest.slice(0, IN_GRID);
  const more = !page && rest.length > IN_GRID;
  const Title = page ? 'h1' : 'h2';
  const Name = page ? 'h2' : 'h3';

  return (
    <section aria-labelledby="results-title" className={page ? 'px-4 py-8 sm:px-6 lg:py-12' : 'px-4 pt-20 sm:px-6 lg:pt-24'}>
      <div className="mx-auto flex max-w-[1232px] flex-col gap-8 rounded-[36px] bg-tint p-[clamp(24px,4vw,56px)]">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="flex max-w-[560px] flex-col gap-2.5">
            <p className={`m-0 ${MONO} text-[13px] font-semibold uppercase tracking-[.08em] text-[var(--ink-blue)]`}>Real certificates</p>
            <Title id="results-title" className="m-0 font-display text-[clamp(2rem,4.4vw,3.25rem)] font-black leading-none tracking-[-0.035em] text-[var(--text-primary)]">
              Our students' <em className="font-accent inline-block text-[var(--ink-blue)]">results</em>
            </Title>
            <p className="m-0 text-[17px] leading-normal text-pretty text-[var(--text-secondary)]">
              They practised on WriteReady, then sat the real exam. Personal details are hidden on every certificate.
            </p>
          </div>
          {more && (
            <Link to="/results" className="inline-flex items-center gap-1.5 text-[0.9375rem] font-bold text-[var(--text-primary)] underline-offset-4 hover:underline">
              See all {results.length} results <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
        </div>

        {/* Newest result, large */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] items-center gap-[clamp(20px,3vw,40px)] overflow-hidden rounded-[28px] bg-brand-700 p-[clamp(20px,3vw,36px)] text-white dark:bg-brand-900">
          <div className="flex items-center justify-center py-3">
            <button
              type="button"
              onClick={() => setOpen(featured)}
              className="cursor-zoom-in rounded-2xl bg-white p-2.5 shadow-[0_24px_48px_rgba(10,6,60,.35)] transition-transform duration-[250ms] [transform:rotate(-3deg)] hover:[transform:rotate(0deg)_scale(1.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lime)] motion-reduce:transition-none"
            >
              <img src={featured.imageUrl} alt={`${featured.name}'s IELTS certificate`} loading="lazy" decoding="async" className="block h-auto w-[220px] rounded-lg" />
            </button>
          </div>
          <div className="flex flex-col gap-[22px]">
            <div className={`flex flex-wrap items-center gap-2 ${MONO} text-xs font-semibold uppercase tracking-[.06em]`}>
              <span className="rounded-full bg-[var(--lime)] px-2.5 py-[5px] text-[#14132b]">{featured.badge || 'Latest'}</span>
              <span className="text-[#C9C2FF]">{meta(featured, true)}</span>
            </div>
            <Name className="m-0 font-display text-[clamp(1.75rem,3.4vw,2.625rem)] font-black leading-[1.05] tracking-[-0.03em] text-white">{featured.name}</Name>
            <div className="flex flex-wrap items-end gap-7">
              <p className="m-0 flex flex-col gap-1">
                <span className={`${MONO} text-[clamp(72px,9vw,112px)] font-extrabold leading-[.9] tracking-[-0.01em] text-[var(--lime)]`}>{featured.band}</span>
                <span className="text-base font-bold">IELTS Writing</span>
              </p>
              <button
                type="button"
                onClick={() => setOpen(featured)}
                className="mb-1.5 inline-flex items-center gap-2.5 rounded-full bg-white px-5 py-[13px] text-[15px] font-bold text-[#14132b] transition-colors hover:bg-[var(--lime)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lime)] focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700"
              >
                <ZoomIn className="size-4" aria-hidden="true" /> See the certificate
              </button>
            </div>
          </div>
        </div>

        {/* The next ones */}
        {grid.length > 0 && (
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-4 p-0">
            {grid.map((r, i) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setOpen(r)}
                  className="flex h-full w-full flex-col gap-3.5 rounded-[22px] bg-[var(--bg-card)] p-3.5 text-left text-[var(--text-primary)] shadow-[0_1px_0_rgba(14,19,48,.06)] transition-[transform,box-shadow] duration-200 hover:-translate-y-[3px] hover:shadow-[0_18px_36px_rgba(14,19,48,.10)] focus-ring motion-reduce:transition-none"
                >
                  <span className="grid grid-cols-[88px_1fr] gap-3.5">
                    <img src={r.imageUrl} alt="" loading="lazy" decoding="async" className="block h-[118px] w-full rounded-[10px] border border-[var(--border-color)] bg-white object-cover" />
                    <span className={`flex flex-col justify-end rounded-[14px] px-3.5 py-3 text-field-ink ${TINTS[i % TINTS.length]}`}>
                      <span className={`${MONO} text-[44px] font-extrabold leading-none tracking-[-0.01em]`}>{r.band}</span>
                      <span className="mt-1 text-[13px] font-bold">IELTS Writing</span>
                    </span>
                  </span>
                  <span className="flex flex-col gap-[3px] px-1 pb-1">
                    <span className="text-lg font-extrabold tracking-[-0.01em]">{r.name}</span>
                    <span className="text-sm text-[var(--text-secondary)]">{meta(r, false)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-color)] pt-6">
          <p className="m-0 text-[15px] text-[var(--text-secondary)]">Got your result? Send us your certificate and we'll add it here.</p>
          <a
            href={TELEGRAM_CONTACT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#14132b] px-5 py-[13px] text-[15px] font-bold text-white no-underline hover:bg-black hover:text-white dark:bg-white dark:text-[#14132b] dark:hover:bg-[var(--lime)] dark:hover:text-[#14132b]"
          >
            Share your result <ArrowRight className="size-4" aria-hidden="true" />
          </a>
        </div>
      </div>

      {open && <Lightbox result={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** A certificate full screen. Closes on a click anywhere or Esc; the page does not scroll behind it. */
function Lightbox({ result, onClose }: { result: StudentResult; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Focus moves to the close button and goes back where it was afterwards.
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => opener?.focus();
  }, []);
  useEffect(() => {
    // The close button is the only control, so Tab stays on it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') e.preventDefault();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  const caption = `${result.name} · ${result.band} Writing`;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={caption}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex cursor-zoom-out items-center justify-center overscroll-contain bg-[rgba(14,19,48,.72)] p-6 backdrop-blur-[6px]"
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Close certificate"
        className="absolute top-4 right-4 flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-white text-[#14132b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lime)]"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
      <div className="flex max-h-full flex-col items-center gap-3.5">
        <img src={result.imageUrl} alt={`${result.name}'s IELTS certificate`} className="block max-h-[80vh] w-auto max-w-[90vw] rounded-[14px] bg-white p-2.5" />
        <p className="m-0 text-base font-bold text-white">{caption}</p>
      </div>
    </div>,
    document.body,
  );
}
