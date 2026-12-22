import { cn } from '@/lib/utils';

/** Checkmark draw: the circle closes, then the tick draws itself (.draw-check in index.css). */
export function DrawCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn('draw-check size-6 shrink-0', className)}>
      <circle cx="12" cy="12" r="10" pathLength="1" transform="rotate(-90 12 12)" />
      <path d="M7.5 12.5l3 3 6-6.5" pathLength="1" />
    </svg>
  );
}
