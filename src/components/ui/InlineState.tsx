import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The buttons that go with a state: ink on a colour field, in both themes. */
export const STATE_ACTION =
  'inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-[#14132b] px-4 font-[inherit] text-[14px] font-bold text-white no-underline transition-opacity hover:text-white hover:no-underline hover:opacity-90 focus-ring-ds focus-visible:ring-offset-2 dark:bg-white dark:text-[#14132b] dark:hover:text-[#14132b]';

interface Props {
  /** 'failed' is amber and announced; 'empty' is lilac. */
  tone: 'failed' | 'empty';
  title: string;
  children?: ReactNode;
  /** The next thing to do: a link or a button with STATE_ACTION. */
  action?: ReactNode;
  className?: string;
}

/**
 * "Could not load" or "nothing yet" inside a card or a section. For a whole page use CharacterNote.
 */
export function InlineState({ tone, title, children, action, className }: Props) {
  return (
    <div
      role={tone === 'failed' ? 'alert' : undefined}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-[16px] p-4 text-field-ink',
        tone === 'failed' ? 'bg-field-amber' : 'bg-field-lilac',
        className,
      )}
    >
      <div className="min-w-0 flex-[1_1_220px]">
        <p className="m-0 font-display text-[16px] font-extrabold tracking-[-0.01em]">{title}</p>
        {children && <p className="m-0 mt-1 text-[13px] leading-[1.5] text-field-ink/80">{children}</p>}
      </div>
      {action}
    </div>
  );
}
