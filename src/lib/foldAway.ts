/**
 * Delete collapse. Folds the row marked `data-fold="<id>"` to nothing, so the
 * list closes the gap, then resolves. Call it after the server has confirmed
 * the delete and before taking the row out of state; it stays folded until
 * React removes it. Resolves at once if the row is not on screen or the
 * student asked for less motion.
 */
export function foldAway(id: string): Promise<void> {
  const el = document.querySelector<HTMLElement>(`[data-fold="${CSS.escape(id)}"]`);
  if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  const gap = parseFloat(getComputedStyle(el.parentElement!).rowGap) || 0;
  el.style.overflow = 'hidden';
  const fold = el.animate(
    [
      { height: `${el.offsetHeight}px`, opacity: 1, marginBottom: '0px' },
      { height: '0px', opacity: 0, paddingTop: 0, paddingBottom: 0, borderTopWidth: 0, borderBottomWidth: 0, minHeight: 0, marginBottom: `${-gap}px` },
    ],
    { duration: 260, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' },
  );
  // A hidden tab may never report the end.
  return Promise.race([fold.finished.then(() => {}), new Promise<void>((done) => window.setTimeout(done, 450))]);
}
