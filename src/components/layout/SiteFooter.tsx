import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Heart } from 'lucide-react';
import { INSTAGRAM_URL, REPORTS_URL, TELEGRAM_BOT_URL, TELEGRAM_CHANNEL_URL } from '@/lib/links';
// A plain address (a file in public/), so the build's Node render of the sample pages can load this footer too.
const Logo = '/logo.svg';

/*
 * The one footer of the public site, from the landing handoff: the logo and a
 * line about WriteReady, Telegram and Instagram, three columns of links and the
 * legal row. The home page, the blog, the sample answers, FAQ, results, legal
 * pages and the public pricing all end with it (Layout.tsx, QuestionsShell.tsx).
 */

const external = { target: '_blank', rel: 'noopener noreferrer' } as const;
const NEW_TAB = <span className="sr-only"> (opens in a new tab)</span>;

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * Admin → Telegram bot, as useShowTelegramBot reads it, but loaded from inside an
 * effect: the build renders this footer in Node for the sample-answer pages, where
 * the Firebase setup behind the flag must not load.
 */
function useBotShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('preview') === 'telegramBot') {
      setShown(true);
      return;
    }
    let cancelled = false;
    import('@/hooks/useFeatureFlag')
      .then((m) => m.loadSiteStatus())
      .then((status) => { if (!cancelled) setShown(status.showTelegramBot === true); })
      .catch(() => { /* the bot stays out of the footer */ });
    return () => { cancelled = true; };
  }, []);
  return shown;
}

type FooterLink = { to: string; label: string } | { href: string; label: string };

export function SiteFooter() {
  // Admin → Telegram bot: the bot is left out until the admin announces it.
  const botShown = useBotShown();
  const columns: { title: string; links: FooterLink[] }[] = [
    {
      title: 'Practice',
      links: [
        { to: '/writing/mock', label: 'Mock exam' },
        { to: '/writing/practice', label: 'Practice' },
        { to: '/writing/quick', label: 'Quick write' },
        { to: '/writing/relax', label: 'Relax' },
        { to: '/level-test', label: 'Level test' },
        { to: '/band-calculator', label: 'Band calculator' },
      ],
    },
    {
      title: 'Learn',
      links: [
        { to: '/questions', label: 'Sample answers' },
        { to: '/sample-report', label: 'Sample report' },
        { to: '/blog', label: 'Blog' },
        { to: '/results', label: 'Student results' },
        { to: '/faq', label: 'FAQ' },
      ],
    },
    {
      title: 'Check your writing',
      links: [
        { to: '/ielts-writing-task-2-checker', label: 'Task 2 essay checker' },
        { to: '/ielts-writing-task-1-checker', label: 'Task 1 checker' },
        { to: '/ielts-writing-uzbekistan', label: 'For students in Uzbekistan' },
        { to: '/how-scoring-works', label: 'How scoring works' },
      ],
    },
    {
      title: 'Company',
      links: [
        { to: '/#pricing', label: 'Pricing' },
        { to: '/support-the-project', label: 'Support the project' },
        { href: REPORTS_URL, label: 'WriteReady Reports' },
        ...(botShown ? [{ href: TELEGRAM_BOT_URL, label: 'Telegram bot' }] : []),
        { to: '/support', label: 'Contact' },
      ],
    },
  ];

  return (
    <footer className="bg-ds-cta px-6 pb-8 pt-[72px] text-white dark:border-t dark:border-ds-border dark:bg-[#0b0b14]">
      <div className="mx-auto max-w-[1160px]">
        {/* Two columns of links on a phone; the brand and all four in one row on a wide screen. */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 border-b border-white/[0.12] pb-12 sm:gap-x-10 md:grid-cols-4 lg:grid-cols-[1.7fr_1fr_1fr_1.25fr_1fr]">
          <div className="col-span-2 flex min-w-0 flex-col gap-4 md:col-span-4 lg:col-span-1">
            <Link to="/" className="flex items-center gap-2.5 text-lg font-extrabold text-white no-underline hover:text-white hover:no-underline">
              <img src={Logo} alt="" width={32} height={32} loading="lazy" decoding="async" className="size-8" />
              <span className="font-display">
                WriteReady <span className="font-medium opacity-70">IELTS</span>
              </span>
            </Link>
            <p className="m-0 max-w-[320px] text-sm leading-[1.6] text-white/[0.72]">
              IELTS Writing practice with band scores and clear feedback, built for students in Uzbekistan and beyond.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {[
                { href: TELEGRAM_CHANNEL_URL, label: 'WriteReady on Telegram', Icon: TelegramIcon },
                { href: INSTAGRAM_URL, label: 'WriteReady on Instagram', Icon: InstagramIcon },
              ].map(({ href, label, Icon }) => (
                <a
                  key={href}
                  href={href}
                  {...external}
                  aria-label={`${label} (opens in a new tab)`}
                  className="grid size-11 place-items-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lime)]"
                >
                  <Icon />
                </a>
              ))}
            </div>
            <Link
              to="/support-the-project"
              className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-4 py-2.5 text-sm font-bold text-white no-underline transition-colors hover:bg-white/[0.12] hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lime)]"
            >
              <Heart aria-hidden="true" className="size-4 text-[#ff6b70]" fill="currentColor" />
              Support the project
            </Link>
          </div>
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title} className="flex flex-col gap-3 text-sm">
              <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-[var(--lime)]">{col.title}</p>
              {col.links.map((l) =>
                'href' in l ? (
                  <a key={l.label} href={l.href} {...external} className="text-white/[0.78] no-underline hover:text-white hover:underline">
                    {l.label}
                    {NEW_TAB}
                  </a>
                ) : (
                  <Link key={l.label} to={l.to} className="text-white/[0.78] no-underline hover:text-white hover:underline">
                    {l.label}
                  </Link>
                ),
              )}
            </nav>
          ))}
        </div>
        <div className="flex flex-wrap justify-between gap-4 pt-6 text-[13px] text-white/60">
          <p className="m-0">
            © {new Date().getFullYear()} WriteReady. Band scores are AI estimates. Not affiliated with IELTS, the British Council, IDP or
            Cambridge.
          </p>
          <nav aria-label="Legal" className="flex flex-wrap gap-5">
            <Link to="/privacy" className="text-white/60 no-underline hover:text-white hover:underline">
              Privacy
            </Link>
            <Link to="/terms" className="text-white/60 no-underline hover:text-white hover:underline">
              Terms
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
