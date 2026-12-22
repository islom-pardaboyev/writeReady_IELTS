import { useId } from 'react';

const HEART = 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z';

/**
 * A heart that fills like a glass: the liquid rises, rocks and settles
 * (.liquid-* in src/index.css). `live` switches the movement on, so a post that
 * was already liked shows a full heart without replaying it on every visit.
 */
export function LiquidHeart({ full, live }: { full: boolean; live: boolean }) {
  const clip = `heart-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" className="liquid-heart" data-full={full || undefined} data-live={live || undefined} aria-hidden="true">
      <clipPath id={clip}><path d={HEART} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <g className="liquid-tilt">
          <g className="liquid-level">
            {/* Wider than the heart by two waves, so it can run sideways without a gap. */}
            <path className="liquid-wave" fill="currentColor" d="M-30 3q3-1.6 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0V32H-30Z" />
          </g>
        </g>
      </g>
      <path d={HEART} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
