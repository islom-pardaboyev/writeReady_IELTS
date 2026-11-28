import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, Check, Copy, HelpCircle, Mail, Megaphone, Send } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/layout/AppShell';
import { Layout } from '../components/layout/Layout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LEGAL, TELEGRAM_CONTACT_URL } from '../lib/legal';
import { TELEGRAM_CHANNEL_URL } from '../lib/links';

/**
 * Help & support: how to reach a person. Telegram is the one channel today
 * (LEGAL.telegram); the email row appears once LEGAL.email is filled in.
 * Signed-in students see it inside the app, with their login ready to copy so
 * the admin can find the account without asking.
 */
export function SupportPage() {
  const { user, profile } = useAuth();
  const account = profile?.studentLogin ? `@${profile.studentLogin}` : user?.email ?? null;

  const body = (
    <div className="min-h-[calc(100vh-120px)] bg-[var(--bg-base)] py-8 sm:py-10">
      <div className="mx-auto max-w-[760px] px-4 sm:px-6">
        <h1 className="font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2rem]">
          Help &amp; support
        </h1>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-[var(--text-secondary)]">
          Stuck, found a bug, or a payment didn't go through? Write to us and a person from WriteReady will answer.
        </p>

        <Card className="mt-6 rounded-3xl p-6">
          <div className="flex flex-wrap items-center gap-4">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-600 text-white">
              <Send className="size-5" />
            </span>
            <div className="min-w-[12rem] flex-1">
              <h2 className="font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">
                Message support on Telegram
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">@{LEGAL.telegram}</p>
            </div>
            <Button asChild className="w-full sm:w-auto">
              <a href={TELEGRAM_CONTACT_URL} target="_blank" rel="noopener noreferrer">
                Open Telegram
                <ArrowUpRight aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
          </div>

          <div className="mt-5 border-t border-[var(--border-color)] pt-5">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">So we can help faster, include</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
              <li>
                Your account{account ? ':' : ' (the email or login you sign in with)'}
                {account && <> <CopyChip value={account} /></>}
              </li>
              <li>What you were doing and what went wrong</li>
              <li>A screenshot, if something looks wrong on the screen</li>
              <li>For a payment: the date, the amount and how you paid</li>
            </ul>
          </div>

          {LEGAL.email && (
            <a
              href={`mailto:${LEGAL.email}`}
              className="mt-5 flex items-center gap-2 border-t border-[var(--border-color)] pt-5 text-sm font-medium text-[var(--ink-blue)] no-underline hover:underline"
            >
              <Mail className="size-4" aria-hidden="true" />
              Or email {LEGAL.email}
            </a>
          )}
        </Card>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <LinkCard to="/faq" icon={<HelpCircle className="size-5" />} title="Questions and answers" text="Plans, payments, scores and how the AI feedback works." />
          <LinkCard href={TELEGRAM_CHANNEL_URL} icon={<Megaphone className="size-5" />} title="Telegram channel" text="News and new features from WriteReady." />
        </div>
      </div>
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
      className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] px-2 py-0.5 align-middle font-mono text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--ink-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
      <span className="truncate">{value}</span>
      {copied ? <Check className="size-3.5 shrink-0 text-[var(--ink-blue)]" aria-hidden="true" /> : <Copy className="size-3.5 shrink-0" aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

function LinkCard({ to, href, icon, title, text }: { to?: string; href?: string; icon: ReactNode; title: string; text: string }) {
  const inner = (
    <>
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--bg-subtle)] text-[var(--text-primary)]">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-sm font-bold text-[var(--text-primary)]">
          {title}
          {href && <ArrowUpRight className="size-3.5 opacity-60" aria-hidden="true" />}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-[var(--text-secondary)]">{text}</span>
        {href && <span className="sr-only">(opens in a new tab)</span>}
      </span>
    </>
  );
  const cls =
    'flex items-start gap-3 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 no-underline transition-colors hover:border-[var(--ink-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]';
  return to ? (
    <Link to={to} className={cls}>{inner}</Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
  );
}
