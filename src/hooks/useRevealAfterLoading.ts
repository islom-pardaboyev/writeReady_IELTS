import { useEffect, useState } from 'react';

/**
 * The class for content that has just taken over from its loading placeholder:
 * `reveal-sweep` for one sweep's length after `loading` turns false, then
 * nothing, so content that remounts later (a filter, a tab) does not replay it.
 */
export function useRevealAfterLoading(loading: boolean): string {
  const [was, setWas] = useState(loading);
  const [sweeping, setSweeping] = useState(false);
  // Set while rendering, so the content never shows for a frame before the sweep.
  if (loading !== was) {
    setWas(loading);
    setSweeping(!loading);
  }
  useEffect(() => {
    if (!sweeping) return;
    const timer = window.setTimeout(() => setSweeping(false), 600);
    return () => window.clearTimeout(timer);
  }, [sweeping]);
  return sweeping ? 'reveal-sweep' : '';
}
