import { useState, type ReactNode } from 'react';
import { PenUnderline } from '@/components/landing/PenUnderline';
import { cn } from '@/lib/utils';
import Logo from '/logo.svg';

const TELEGRAM_URL = 'https://t.me/writeready_admin';

interface Props {
  /** A character drawing from src/assets/people (Open Peeps, CC0). */
  art: string;
  /** The colour field behind the character. */
  field?: 'bg-field-amber' | 'bg-field-mint' | 'bg-field-lilac';
  /** The headline, without its underlined last words. */
  title: string;
  /** The words the examiner's pen underlines. */
  marked: string;
  lead: string;
  /** Text after the Telegram link in the footer. */
  helpNote?: string;
  children?: ReactNode;
}

/**
 * The whole-page message for when the app cannot carry on as usual (a crash,
 * no network): one character on a colour field, one headline, what to do next.
 * No router links here, because it also shows when the router is what broke.
 */
export function StateScreen({ art, field = 'bg-field-amber', title, marked, lead, helpNote, children }: Props) {
  // A drawing that was never cached cannot load while offline: drop its field
  // rather than show an empty one.
  const [artFailed, setArtFailed] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-card)] text-[var(--text-primary)] dark:bg-[var(--bg-base)]">
      <header className="mx-auto flex w-full max-w-[1280px] shrink-0 items-center gap-2 px-5 py-[clamp(0.5rem,2dvh,1rem)] sm:px-6">
        <img src={Logo} width={40} height={40} className="size-9 sm:size-10" alt="" />
        <span className="font-display text-lg font-extrabold">
          WriteReady <span className="text-[var(--ink-blue)]">IELTS</span>
        </span>
      </header>

      <main
        className={cn(
          'mx-auto grid w-full flex-1 content-center items-center gap-6 px-5 pb-8 pt-2 sm:px-6',
          artFailed ? 'max-w-[560px]' : 'max-w-[520px] md:max-w-[960px] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-12',
        )}
      >
        {!artFailed && (
          <div className={cn('flex justify-center overflow-hidden rounded-[2rem] px-4 pt-4', field)}>
            <img
              src={art}
              alt=""
              width={1010}
              height={1140}
              onError={() => setArtFailed(true)}
              className="block h-[clamp(9rem,30dvh,22rem)] w-auto max-w-full dark:drop-shadow-[0_0_2px_rgb(255_255_255/0.85)]"
            />
          </div>
        )}

        <div className={cn('text-center', !artFailed && 'md:text-left')}>
          <h1 className="m-0 text-balance font-display text-[clamp(2rem,min(5.5vw,8dvh),3.25rem)] font-extrabold leading-[1.08] tracking-[-0.035em]">
            {title}{' '}
            <span className="relative inline-block whitespace-nowrap">
              {marked}
              <PenUnderline />
            </span>
          </h1>
          <p className="mt-5 text-pretty text-[1.0625rem] leading-relaxed text-[var(--text-secondary)]">{lead}</p>
          {children}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[1280px] shrink-0 border-t border-[var(--border-color)] px-5 py-[clamp(0.625rem,2.2dvh,1.25rem)] text-center text-sm text-[var(--text-secondary)] sm:px-6">
        Need help?{' '}
        <a
          href={TELEGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-blue)] hover:decoration-current"
        >
          Message us on Telegram
        </a>
        {helpNote ? ` ${helpNote}` : '.'}
      </footer>
    </div>
  );
}
