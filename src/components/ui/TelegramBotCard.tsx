import { useState } from 'react';
import { ArrowUpRight, Send, X } from 'lucide-react';
import { Card } from './Card';
import { TELEGRAM_BOT_URL } from '@/lib/links';
import { useShowTelegramBot } from '@/hooks/useFeatureFlag';

const HIDDEN_KEY = 'telegramBotCardHidden';

function wasHidden(): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Tells a signed-in student about the Telegram bot (api/_lib/studentBot.ts).
 * They can hide it; that choice is kept in this browser only.
 *
 * `paidPlan`: the bot's weekly check comes on top of a paid plan, while on
 * the free plan it is the site's own weekly report, so only paid plans are
 * told about it.
 *
 * `compact`: the narrow dashboard column, where the card stacks and says less.
 */
export function TelegramBotCard({ paidPlan, compact = false, variant }: { paidPlan: boolean; compact?: boolean; variant?: 'dashboard' }) {
  const [hidden, setHidden] = useState(wasHidden);
  // Admin -> Telegram bot: hidden from the site until the admin announces it.
  const botShown = useShowTelegramBot();
  if (hidden || !botShown) return null;

  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      /* it shows again on the next visit */
    }
  };

  if (variant === 'dashboard') {
    return (
      <section aria-labelledby="tg-card-title" className="gs-db-stat flex items-start gap-[12px] rounded-[16px] border border-ds-telegram-border bg-ds-telegram-bg p-[16px]">
        <span aria-hidden="true" className="grid size-[36px] shrink-0 place-items-center rounded-full bg-ds-telegram text-white">
          <Send size={19} className="-translate-x-px translate-y-px" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="tg-card-title" className="m-0 text-[14px] font-bold text-ds-ink">Check essays from Telegram</h2>
          <p className="m-0 mt-[2px] text-[13px] leading-[1.45] text-ds-telegram-text">
            {paidPlan ? '1 free check a week, plus a daily Writing question.' : 'Check an essay from your phone, plus a daily Writing question.'}
          </p>
          <a
            href={TELEGRAM_BOT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-[8px] inline-block text-[13px] font-bold text-ds-telegram-link no-underline hover:underline"
          >
            Open the bot ↗<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
        <button
          type="button"
          onClick={hide}
          title="Dismiss"
          aria-label="Hide this card"
          className="grid size-[28px] shrink-0 cursor-pointer place-items-center rounded-[6px] border-0 bg-transparent text-ds-telegram-close transition-colors hover:bg-ds-telegram-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </section>
    );
  }

  if (compact) {
    return (
      <Card className="relative flex flex-col gap-3 rounded-3xl p-5 pr-12">
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#229ED9] text-white" aria-hidden="true">
            <Send size={20} className="-translate-x-px translate-y-px" />
          </div>
          <h2 className="text-base font-bold leading-tight text-[var(--text-primary)]">WriteReady is on Telegram</h2>
        </div>
        <p className="text-pretty text-sm leading-relaxed text-[var(--text-secondary)]">
          Check an essay from your phone{paidPlan ? ', with 1 free check a week on top of your plan' : ''}, and get a
          30-second IELTS Writing question every day.
        </p>
        <a
          href={TELEGRAM_BOT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[var(--ink-blue-solid)] px-5 text-sm font-semibold text-white no-underline transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
        >
          Open the bot
          <ArrowUpRight size={16} aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <button
          type="button"
          onClick={hide}
          aria-label="Hide this card"
          className="absolute right-2 top-2 inline-flex size-9 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </Card>
    );
  }

  return (
    <Card className="relative mb-10 flex flex-wrap items-center gap-x-5 gap-y-4 py-5 pl-6 pr-12">
      <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#229ED9] text-white" aria-hidden="true">
        <Send size={22} className="-translate-x-px translate-y-px" />
      </div>
      <div className="min-w-[220px] flex-1">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">WriteReady is on Telegram</h2>
        <p className="mt-1 text-pretty text-sm leading-relaxed text-[var(--text-secondary)]">
          Check an essay from your phone and get your band in about 20 seconds
          {paidPlan ? ', with 1 free check a week on top of your plan' : ''}. You also get a 30-second Writing question
          every day: words, common mistakes, paraphrasing, linking words and Task 1 language. Connect your account in the bot with /account, and the essays you check there are
          saved here.
        </p>
      </div>
      <a
        href={TELEGRAM_BOT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--ink-blue-solid)] px-5 font-semibold text-white no-underline transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
      >
        Open the bot
        <ArrowUpRight size={16} aria-hidden="true" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      <button
        type="button"
        onClick={hide}
        aria-label="Hide this card"
        className="absolute right-2 top-2 inline-flex size-9 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </Card>
  );
}
