import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router';

/**
 * Starts every page at the top. The window is the scroller, so without this a
 * new page opens at whatever offset the previous one was left at. Only the
 * path counts: filters and tabs that change the query string keep their place,
 * and a link to #section still scrolls to that section.
 */
export function RouteScroll() {
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    if (hash) return;
    // "instant" skips the smooth scrolling set on the root element.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash]);

  return null;
}
