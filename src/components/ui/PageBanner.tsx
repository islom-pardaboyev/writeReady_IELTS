import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type BannerTone = 'indigo' | 'amber' | 'mint' | 'lilac';

const TONES: Record<BannerTone, string> = {
  indigo: 'bg-brand-600 text-white',
  amber: 'bg-field-amber text-field-ink',
  mint: 'bg-field-mint text-field-ink',
  lilac: 'bg-field-lilac text-field-ink',
};

interface Props {
  title: ReactNode;
  /** The one word or two that end the heading in the accent face. */
  accent?: string;
  /** The line under the heading. */
  children?: ReactNode;
  tone?: BannerTone;
  /** A character from src/assets/people, standing on the block's bottom edge. */
  art?: string;
  /** What the character says. */
  say?: string;
  actions?: ReactNode;
  /** The shorter block at the top of a staff screen. */
  compact?: boolean;
  as?: 'h1' | 'h2';
  className?: string;
}

/**
 * The colour block at the top of a page: the heading, one line about the page,
 * and one of the illustrated students. Every page outside the four writing
 * modes opens with it, so the site reads as one product.
 */
export function PageBanner({ title, accent, children, tone = 'indigo', art, say, actions, compact, as: Title = 'h1', className }: Props) {
  const indigo = tone === 'indigo';
  return (
    <header
      className={cn(
        'relative flex w-full items-stretch gap-5 overflow-hidden text-left print:hidden',
        compact ? 'rounded-[22px] px-5 sm:px-7' : 'rounded-[28px] px-6 sm:rounded-[32px] sm:px-10',
        TONES[tone],
        className,
      )}
    >
      <div className={cn('flex min-w-0 flex-1 flex-col justify-center', compact ? 'py-5 sm:min-h-[132px]' : 'py-7 sm:min-h-[208px] sm:py-9')}>
        <Title
          className={cn(
            'm-0 text-balance font-display font-extrabold tracking-[-0.035em] text-inherit',
            // The line height comes after the size: cn() drops one that comes before it.
            compact ? 'text-[26px] leading-[1.06] sm:text-[30px]' : 'text-[clamp(30px,4.6vw,50px)] leading-[1.06]',
          )}
        >
          {title}
          {accent && (
            <>
              {' '}
              <em className={cn('font-accent font-bold tracking-[-0.01em]', indigo && 'text-[var(--lime)]')}>{accent}</em>
            </>
          )}
        </Title>
        {children && (
          <div className={cn('mt-2 max-w-[56ch] text-pretty', compact ? 'text-sm leading-relaxed' : 'text-[15px] leading-relaxed sm:text-base', indigo ? 'text-white/90' : 'text-field-ink/80')}>
            {children}
          </div>
        )}
        {actions && <div className={cn('flex flex-wrap items-center gap-2', compact ? 'mt-3.5' : 'mt-5')}>{actions}</div>}
      </div>
      {art && (
        <div aria-hidden="true" className="hidden shrink-0 flex-col items-center justify-end gap-2 pt-4 sm:flex">
          {say && (
            <span className="relative whitespace-nowrap rounded-full bg-white px-3.5 py-1.5 font-display text-[13px] font-extrabold text-[#14132b] after:absolute after:left-1/2 after:top-full after:-translate-x-1/2 after:border-x-[6px] after:border-t-[7px] after:border-x-transparent after:border-t-white">
              {say}
            </span>
          )}
          <img
            src={art}
            alt=""
            className={cn('block w-auto', compact ? 'h-[112px]' : 'h-[150px] lg:h-[176px]', !indigo && 'dark:drop-shadow-[0_0_2px_rgb(255_255_255/0.85)]')}
          />
        </div>
      )}
    </header>
  );
}
