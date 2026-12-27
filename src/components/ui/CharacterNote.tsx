import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  /** A character drawing from src/assets/people (Open Peeps, CC0). */
  art: string;
  field?: 'bg-field-amber' | 'bg-field-mint' | 'bg-field-lilac';
  title: string;
  /** 'h1' when this is the whole page, 'h2' inside a page that has its own heading. */
  as?: 'h1' | 'h2';
  children?: ReactNode;
  /** The next thing to do: a link or a button. */
  action?: ReactNode;
  className?: string;
}

/**
 * The "nothing here yet" or "this cannot open" card: one character on a colour
 * field, what happened and what to do next. StateScreen is its whole-screen
 * version, for when the app itself cannot carry on.
 */
export function CharacterNote({ art, field = 'bg-field-lilac', title, as: Title = 'h2', children, action, className }: Props) {
  return (
    <div className={cn('mx-auto flex w-full max-w-[440px] flex-col overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] text-center', className)}>
      <div className={cn('flex justify-center px-4 pt-5', field)}>
        <img
          src={art}
          alt=""
          width={1010}
          height={1140}
          className="block h-40 w-auto max-w-full dark:drop-shadow-[0_0_2px_rgb(255_255_255/0.85)]"
        />
      </div>
      <div className="flex flex-col items-center gap-3 px-6 py-6">
        <Title className="m-0 text-balance font-display text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">{title}</Title>
        {children && <p className="m-0 text-pretty text-[15px] leading-relaxed text-[var(--text-secondary)]">{children}</p>}
        {action && <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div>}
      </div>
    </div>
  );
}
