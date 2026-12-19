import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Filter reflow. Put the returned ref on a grid or list whose children carry a
 * `data-flip="<stable id>"`. When `key` changes (the filter), every child that
 * was there before and still is glides from its old spot to its new one
 * instead of snapping. New children are left to their own entrance.
 * FLIP: measure first, let React move things, then play the difference.
 */
export function useFlip<T extends HTMLElement>(key: unknown): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const before = useRef<Map<string, DOMRect>>(new Map());

  // Runs on every render, after the last one's layout: remember where each child is now.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const map = new Map<string, DOMRect>();
    el.querySelectorAll<HTMLElement>('[data-flip]').forEach((c) => map.set(c.dataset.flip!, c.getBoundingClientRect()));
    before.current = map;
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    const prev = before.current;
    el.querySelectorAll<HTMLElement>('[data-flip]').forEach((c) => {
      const from = prev.get(c.dataset.flip!);
      if (!from) return;
      const to = c.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (!dx && !dy) return;
      c.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    });
    // Only the filter changing should move things.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return ref;
}

/**
 * Underline sweep. Put the ref on a tab list, mark the open tab with
 * `aria-selected="true"` (or `aria-current`), and add the `sweep-tabs` class.
 * The bar's position and width are written as CSS variables, so the bar slides
 * between tabs (transition in index.css) instead of blinking.
 */
export function useSweepTabs<T extends HTMLElement>(active: unknown): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const place = () => {
    const el = ref.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="page"], [aria-pressed="true"]');
    if (!el || !on) return;
    el.style.setProperty('--sw-x', `${on.offsetLeft}px`);
    el.style.setProperty('--sw-w', `${on.offsetWidth}px`);
    el.dataset.ready = 'true';
  };
  // After every render: the tab list may only appear once its data has loaded.
  useLayoutEffect(place, [active]);
  useLayoutEffect(() => { place(); });
  useEffect(() => {
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);
  return ref;
}

/**
 * Scroll reveal stagger. Put the ref on a container, give its children
 * `data-st`, and each fades up one after another as the container
 * scrolls into view (once). Without IntersectionObserver or with reduced
 * motion the children simply show.
 */
export function useStagger<T extends HTMLElement>(step = 70): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  // Layout effect: the children are hidden before the first paint, never a flash of them.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const kids = Array.from(el.querySelectorAll<HTMLElement>('[data-st]'));
    if (reducedMotion() || typeof IntersectionObserver === 'undefined') return;
    kids.forEach((k, i) => k.style.setProperty('--st-delay', `${i * step}ms`));
    el.dataset.stagger = 'armed';
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      el.dataset.stagger = 'in';
      io.disconnect();
    }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, [step]);
  return ref;
}

/** True once the page has scrolled past `at` pixels. For the bar that compacts. */
export function useScrolled(at = 8): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > at);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [at]);
  return scrolled;
}

/**
 * Spotlight border. One listener for the whole page: any element with the
 * `spotlight` class gets --mx / --my (the pointer, in its own pixels), which
 * the CSS turns into a light that traces the border. Called once from main.tsx.
 */
export function initSpotlight(): void {
  if (typeof window === 'undefined' || !window.matchMedia('(hover: hover)').matches) return;
  window.addEventListener('pointermove', (e) => {
    const card = (e.target as Element | null)?.closest?.('.spotlight') as HTMLElement | null;
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
}
