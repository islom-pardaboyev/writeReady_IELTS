import { useEffect, type RefObject } from 'react';

/**
 * Lifts in each [data-reveal] block the first time it is scrolled to. The
 * blocks are visible without it, so nothing is lost when scripts are slow or
 * reduced motion is on.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || !window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        io.unobserve(entry.target);
        entry.target.animate?.(
          [{ transform: 'translateY(40px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }],
          { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' },
        );
      }
    }, { rootMargin: '0px 0px -60px 0px' });
    el.querySelectorAll('[data-reveal]').forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, [root]);
}
