import { useCallback, useEffect, useState, type DependencyList } from 'react';

/**
 * Reads something once and says where that stands: still loading (`data` is null), failed, or loaded.
 * `retry` reads it again. An empty list answered while the browser is offline counts as failed, because
 * the database answers a query with nothing from its empty cache instead of refusing.
 */
export function useLoad<T>(load: () => Promise<T>, deps: DependencyList) {
  const [result, setResult] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setResult({ data: null, failed: false });
    load()
      .then((data) => {
        if (cancelled) return;
        const offlineEmpty = Array.isArray(data) && data.length === 0 && !navigator.onLine;
        setResult(offlineEmpty ? { data: null, failed: true } : { data, failed: false });
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setResult({ data: null, failed: true });
      });
    return () => { cancelled = true; };
  // The caller names what `load` depends on, as with useEffect.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { data: result.data, failed: result.failed, loading: result.data === null && !result.failed, retry };
}
