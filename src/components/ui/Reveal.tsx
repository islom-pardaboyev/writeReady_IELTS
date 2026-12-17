import type { ReactNode } from 'react';
import { useRevealAfterLoading } from '@/hooks/useRevealAfterLoading';

/** Holds a placeholder or the content that replaces it, and sweeps the content in. */
export function Reveal({ loading, className, children }: { loading: boolean; className?: string; children: ReactNode }) {
  const sweep = useRevealAfterLoading(loading);
  return <div className={[className, sweep].filter(Boolean).join(' ') || undefined}>{children}</div>;
}

/** A figure that is a placeholder bar until it is known, then sweeps in. */
export function Figure({ loading, children }: { loading: boolean; children: ReactNode }) {
  const sweep = useRevealAfterLoading(loading);
  if (loading) {
    return (
      <>
        <span aria-hidden="true" className="inline-block h-[0.8em] w-[2.5ch] animate-pulse rounded bg-[var(--bg-subtle)] align-middle motion-reduce:animate-none" />
        <span className="sr-only">Loading</span>
      </>
    );
  }
  return <span className={sweep ? `inline-block ${sweep}` : undefined}>{children}</span>;
}
