import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, Copy, Keyboard, Mail, Megaphone, Search, Send } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/layout/AppShell';
import { Layout } from '../components/layout/Layout';
import { FaqAnswerStyles } from '../components/ui/FaqAccordion';
import { GROUPS } from '../lib/faq';
import { LEGAL, TELEGRAM_CONTACT_URL } from '../lib/legal';
import { TELEGRAM_CHANNEL_URL } from '../lib/links';

/**
 * Help & support (design_handoff_writeready_app, Help.dc.html): search the
 * site's own answers (src/lib/faq.ts, the same ones /faq shows), filter them
 * by topic, then reach a person on Telegram. Signed-in students see it inside
 * the app, with their login ready to copy so the admin can find the account.
 */

/** Short topic names for the pills, from the FAQ group titles. */
const TOPIC: Record<string, string> = {
  'Getting started': 'Getting started',
  'Plans and payment': 'Payments',
  'Feedback and marking': 'Scores',
  'Accounts and privacy': 'Account',
};
const topicOf = (group: string) => TOPIC[group] ?? group;
const FAQS = GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, cat: topicOf(g.title) })));
const CATS = ['All', ...GROUPS.map((g) => topicOf(g.title))];

export function SupportPage() {
  const { user, profile } = useAuth();
  const account = profile?.studentLogin ? `@${profile.studentLogin}` : user?.email ?? null;
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');
  const [open, setOpen] = useState<number>(0);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQS.filter((f) => (cat === 'All' || f.cat === cat) && (!q || `${f.q} ${f.plain}`.toLowerCase().includes(q)));
  }, [query, cat]);

  const body = (
    <div className="min-h-screen bg-ds-bg px-4 pb-[48px] pt-[24px] leading-[normal] text-ds-ink sm:p-[32px]">
      <div className="mx-auto flex max-w-[880px] flex-col gap-[20px]">
        <header>
          <h1 className="m-0 font-display text-[32px] font-extrabold tracking-[-0.03em]">Help &amp; support</h1>
          <p className="m-0 mt-[6px] text-[15px] text-ds-muted">
            Search the answers first. If you're still stuck, a real person from WriteReady will reply.
          </p>
        </header>

        <section className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-[24px] rounded-[16px] border border-ds-border bg-ds-surface p-[24px]">
          <div className="flex flex-col gap-[12px]">
            <div className="flex items-center gap-[12px]">
              <span aria-hidden="true" className="grid size-[44px] shrink-0 place-items-center rounded-full bg-ds-telegram text-white">
                <Send className="size-[22px] -translate-x-px translate-y-px" />
              </span>
              <div>
                <h2 className="m-0 text-[17px] font-extrabold">Message support</h2>
                <div className="text-[13px] text-ds-subtle">@{LEGAL.telegram} on Telegram</div>
              </div>
            </div>
            <a
              href={TELEGRAM_CONTACT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-[42px] items-center gap-[6px] self-start rounded-[10px] bg-ds-primary px-[18px] text-[14px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover hover:text-white hover:no-underline"
            >
              Open Telegram <ArrowUpRight className="size-[18px]" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            {LEGAL.email && (
              <a href={`mailto:${LEGAL.email}`} className="flex items-center gap-[6px] text-[13px] font-medium text-ds-primary-text no-underline hover:underline">
                <Mail className="size-[16px]" aria-hidden="true" /> Or email {LEGAL.email}
              </a>
            )}
          </div>
          <div className="rounded-[12px] bg-ds-panel p-[16px]">
            <h3 className="m-0 mb-[10px] text-[13px] font-bold">To help us answer faster, include</h3>
            <div className="flex flex-col gap-[8px] text-[13px] text-ds-muted">
              <div className="flex flex-wrap items-center gap-[8px]">
                Your account{!account && ' (the email or login you sign in with)'}
                {account && <CopyChip value={account} />}
              </div>
              <div>What you were doing and what went wrong</div>
              <div>A screenshot, if something looks wrong</div>
              <div>For payments: date, amount and payment method</div>
            </div>
          </div>
        </section>

        <label className="flex h-[48px] items-center gap-[10px] rounded-[12px] border border-ds-border bg-ds-surface px-[14px] focus-within:border-ds-primary">
          <Search className="size-[20px] shrink-0 text-ds-faint" aria-hidden="true" />
          <span className="sr-only">Search the answers</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(0);
            }}
            placeholder="Search, e.g. refund, band score, PDF"
            className="flex-1 border-0 bg-transparent font-[inherit] text-[15px] text-ds-ink outline-none placeholder:text-ds-faint"
          />
        </label>

        <div role="group" aria-label="Topics" className="flex flex-wrap gap-[8px]">
          {CATS.map((c) => {
            const on = c === cat;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setCat(c);
                  setOpen(0);
                }}
                className={`h-[34px] cursor-pointer rounded-full border border-solid px-[14px] font-[inherit] text-[13px] font-semibold transition-colors focus-ring-ds ${
                  on ? 'border-ds-ink bg-ds-ink text-ds-bg' : 'border-ds-border bg-ds-surface text-ds-ink-2 hover:border-ds-border-hover'
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>

        <section aria-label="Answers" className="faq-answer-host overflow-hidden rounded-[16px] border border-ds-border bg-ds-surface">
          {list.map((f, i) => {
            const isOpen = open === i;
            return (
              <div key={f.q} className="border-b border-ds-border-soft last:border-b-0">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? -1 : i)}
                  className="flex w-full cursor-pointer items-center gap-[12px] border-0 bg-transparent px-[20px] py-[16px] text-left font-[inherit] text-ds-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary"
                >
                  <span className="shrink-0 rounded-[6px] bg-ds-chip px-[8px] py-[3px] text-[11px] font-bold text-ds-subtle">{f.cat}</span>
                  <span className="flex-1 text-[15px] font-semibold">{f.q}</span>
                  {isOpen ? <ChevronUp className="size-[22px] shrink-0 text-ds-faint" aria-hidden="true" /> : <ChevronDown className="size-[22px] shrink-0 text-ds-faint" aria-hidden="true" />}
                </button>
                <div className="mx-collapse" data-open={isOpen || undefined} inert={!isOpen}>
                  <div>
                    <div className="mx-collapse-inner">
                      <div className="faq-answer max-w-[680px] px-[20px] pb-[18px] text-[14px] leading-[1.6] text-ds-muted">{f.a}</div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {list.length === 0 && (
            <div className="px-[20px] py-[28px] text-center text-[14px] text-ds-subtle">No answers match that. Message us above and we'll help.</div>
          )}
        </section>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-[12px]">
          <LinkCard href={TELEGRAM_CHANNEL_URL} icon={<Megaphone className="size-[20px]" />} title="Telegram channel ↗" text="News and new features" />
          <LinkCard to="/account?tab=shortcuts" icon={<Keyboard className="size-[20px]" />} title="Keyboard shortcuts" text="See and change them in My account" />
        </div>

        <p className="m-0 text-[12px] text-ds-faint">
          See also the <Link to="/terms" className="text-ds-primary-text">Terms of Service</Link> and the <Link to="/privacy" className="text-ds-primary-text">Privacy Policy</Link>.
        </p>
      </div>
      <FaqAnswerStyles />
    </div>
  );

  return user ? <AppShell>{body}</AppShell> : <Layout>{body}</Layout>;
}

function CopyChip({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the value is on screen to copy by hand.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="flex h-[26px] max-w-full cursor-pointer items-center gap-[6px] rounded-[6px] border border-ds-input-border bg-ds-surface px-[8px] font-mono text-[12px] text-ds-ink hover:border-ds-primary focus-ring-ds"
    >
      <span className="truncate">{value}</span>
      {copied ? <Check className="size-[15px] shrink-0 text-ds-success-text" aria-hidden="true" /> : <Copy className="size-[15px] shrink-0 text-ds-subtle" aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

function LinkCard({ to, href, icon, title, text }: { to?: string; href?: string; icon: ReactNode; title: string; text: string }) {
  const inner = (
    <>
      <span aria-hidden="true" className="grid size-[40px] shrink-0 place-items-center rounded-[10px] bg-ds-chip text-ds-ink">{icon}</span>
      <span>
        <span className="block text-[14px] font-bold">{title}</span>
        <span className="block text-[13px] text-ds-subtle">{text}</span>
        {href && <span className="sr-only">(opens in a new tab)</span>}
      </span>
    </>
  );
  const cls = 'flex items-center gap-[12px] rounded-[14px] border border-ds-border bg-ds-surface p-[16px] text-ds-ink no-underline transition-colors hover:border-ds-primary hover:no-underline';
  return to ? (
    <Link to={to} className={cls}>{inner}</Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
  );
}
