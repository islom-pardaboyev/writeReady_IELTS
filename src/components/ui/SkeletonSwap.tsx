import { useEffect, useState, type AnimationEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const SWAP_FALLBACK_MS = 700;

function reduceMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Shows `skeleton` while `loading`, then one edge sweeps across: it wipes the
 * skeleton away and uncovers the real content in the same place, so nothing
 * jumps. Both sit in one grid cell for the 500ms of the swap; after that only the content is left.
 *
 * Content that is ready on the first render (cached data) shows at once, with
 * no sweep. Under reduced motion the swap is instant.
 *
 * `as="span"` for use inside text (a heading). `stretch` makes the content
 * fill the cell's height, for cards in a row that should stay level.
 */
export function SkeletonSwap({
  loading,
  skeleton,
  children,
  as: Tag = 'div',
  className,
  stretch = false,
}: {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  as?: 'div' | 'span';
  className?: string;
  stretch?: boolean;
}) {
  const [prev, setPrev] = useState(loading);
  const [swapping, setSwapping] = useState(false);
  // Decided during render, not in an effect, so the first frame of the
  // content is already the start of the fade rather than a flash of it.
  if (prev !== loading) {
    setPrev(loading);
    setSwapping(prev && !loading && !reduceMotion());
  }

  // In case the fade never reports its end (the tab was hidden, say).
  useEffect(() => {
    if (!swapping) return;
    const t = window.setTimeout(() => setSwapping(false), SWAP_FALLBACK_MS);
    return () => window.clearTimeout(t);
  }, [swapping]);

  const onFadedOut = (e: AnimationEvent) => {
    if (e.target === e.currentTarget) setSwapping(false);
  };

  const cell = cn('min-w-0 [grid-area:1/1]', stretch && 'grid grid-cols-[minmax(0,1fr)]');

  return (
    <Tag className={cn('grid grid-cols-[minmax(0,1fr)]', className)}>
      {(loading || swapping) && (
        <Tag
          key="skeleton"
          aria-hidden={swapping || undefined}
          className={cn(cell, swapping && 'skeleton-swap-out pointer-events-none')}
          onAnimationEnd={swapping ? onFadedOut : undefined}
        >
          {skeleton}
        </Tag>
      )}
      {!loading && (
        <Tag key="content" className={cn(cell, swapping && 'skeleton-swap-in')}>
          {children}
        </Tag>
      )}
    </Tag>
  );
}
