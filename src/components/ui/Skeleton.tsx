import { cn } from '@/lib/utils';

/**
 * A grey placeholder for something still loading, shaped like what will replace it so the page
 * does not jump. Hidden from screen readers; a page announces "loading" itself where it matters.
 * Stands still under reduced motion.
 */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('block animate-pulse rounded-md bg-[var(--border-color)] motion-reduce:animate-none dark:bg-[var(--border-strong)]/60', className)} />;
}
