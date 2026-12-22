import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Filter reflow. Put the returned ref on a grid or list whose children carry a
 * `data-flip="<stable id>"`. When `key` changes (the filter), every child that
 * was there before and still is glides from its old spot to its new one
 * instead of snapping. New children are left to their own entrance.
 * Spots are measured inside the grid (offsetLeft/Top), so scrolling and an
 * animation still running do not shift them.
 */
export function useFlip<T extends HTMLElement>(key: unknown): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const before = useRef<Map<string, { x: number; y: number }>>(new Map());
  const lastKey = useRef(key);

  useLayoutEffect(() => {
    const changed = lastKey.current !== key;
    lastKey.current = key;
    const el = ref.current;
    // An empty list is not drawn at all: forget the old spots with it.
    if (!el) { before.current = new Map(); return; }
    const now = new Map<string, { x: number; y: number }>();
    el.querySelectorAll<HTMLElement>('[data-flip]').forEach((c) => {
      const inside = c.offsetParent === el;
      const to = { x: c.offsetLeft - (inside ? 0 : el.offsetLeft), y: c.offsetTop - (inside ? 0 : el.offsetTop) };
      now.set(c.dataset.flip!, to);
      const from = before.current.get(c.dataset.flip!);
      if (!changed || !from || reducedMotion()) return;
      const dx = from.x - to.x;
      const dy = from.y - to.y;
      if (!dx && !dy) return;
      c.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    });
    before.current = now;
  });

  return ref;
}

/**
 * The sliding mark under or behind the chosen tab. Put the returned ref on a
 * tab list (or radio group) with the `sweep-tabs` class (a bar under it) or the
 * `glide` class (a pill behind it, whose front edge moves first and back edge
 * catches up). The chosen item is found by aria-selected, aria-checked,
 * aria-pressed or aria-current; its box is written as CSS variables and the
 * movement is in index.css.
 */
export function useGlide<T extends HTMLElement>(): (node: T | null) => void {
  const [el, setEl] = useState<T | null>(null);
  const place = useCallback(() => {
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], [aria-current="page"]');
    if (!el || !on || !on.offsetWidth) return;
    const x = on.offsetLeft;
    const prev = el.dataset.x;
    if (prev !== undefined && Number(prev) !== x) el.dataset.dir = x > Number(prev) ? 'right' : 'left';
    el.dataset.x = String(x);
    const vars = {
      '--sw-x': x, '--sw-w': on.offsetWidth,
      '--gl-l': x, '--gl-r': el.clientWidth - x - on.offsetWidth,
      '--gl-t': on.offsetTop, '--gl-h': on.offsetHeight,
    };
    for (const [name, value] of Object.entries(vars)) el.style.setProperty(name, `${value}px`);
    el.dataset.ready = 'true';
  }, [el]);

  // After every render: the choice, a label or a count may have changed.
  useLayoutEffect(() => { place(); });
  useEffect(() => {
    if (!el) return;
    const watch = new ResizeObserver(place);
    watch.observe(el);
    // Movement is switched on a frame later, so the mark does not slide in from the corner.
    const frame = requestAnimationFrame(() => { el.dataset.live = 'true'; });
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, [el, place]);

  return setEl;
}

/**
 * Magnetic button: it leans towards the cursor, and its `.magnetic-label`
 * leans further. Mouse and trackpad only, never with reduced motion. Give the
 * element the `magnetic` class.
 */
export function useMagnetic<T extends HTMLElement>(): (node: T | null) => void {
  const [el, setEl] = useState<T | null>(null);
  useEffect(() => {
    if (!el || reducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let x = 0;
    let y = 0;
    const set = (nx: number, ny: number) => {
      x = nx; y = ny;
      el.style.setProperty('--mg-x', `${x}px`);
      el.style.setProperty('--mg-y', `${y}px`);
    };
    const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      // Measured from where the button rests, not from where it has leaned to.
      set(clamp((e.clientX - (r.left + r.width / 2 - x)) * 0.18, 8), clamp((e.clientY - (r.top + r.height / 2 - y)) * 0.3, 5));
    };
    const leave = () => set(0, 0);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); leave(); };
  }, [el]);
  return setEl;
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

/**
 * True once the page has scrolled, for a bar that compacts. It turns on past
 * `on` pixels and off only under `off`: a shrinking bar shortens the page, and
 * with one threshold that could flip it back and forth.
 */
export function useScrolled(on = 24, off = 4): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const check = () => setScrolled((was) => window.scrollY > (was ? off : on));
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [on, off]);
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
