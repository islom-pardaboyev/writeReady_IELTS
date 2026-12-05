import { inTelegram } from '@/lib/telegramWebApp';
import { isStaleBuildError } from '@/lib/staleBuild';

/**
 * Sends errors from this browser (website or Mini App) to /api/client-error,
 * which groups them and tells the admin. Crashes while rendering come through
 * ErrorBoundary; everything else through the two window events below.
 */

const MAX_PER_VISIT = 5;
const sent = new Set<string>();

/** Not the site's fault, or nothing to fix: lost connection, extensions, cross-origin scripts. */
const NOISE = /ResizeObserver loop|^Script error\.?$|Failed to fetch|NetworkError|Load failed|network-request-failed|AbortError|aborted|The operation was cancell?ed|Failed to get document because the client is offline|(chrome|moz|safari-web)-extension:/i;

export function reportClientError(error: unknown, note?: string): void {
  if (!import.meta.env.PROD) return;
  try {
    const e = error instanceof Error ? error : null;
    const message = e ? `${e.name}: ${e.message}` : String(error ?? '');
    const stack = [note, e?.stack].filter(Boolean).join('\n');
    if (!message || NOISE.test(message) || NOISE.test(stack) || (e && isStaleBuildError(e))) return;
    if (sent.has(message) || sent.size >= MAX_PER_VISIT) return;
    sent.add(message);
    void fetch('/api/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, stack, page: window.location.pathname, app: inTelegram() ? 'miniapp' : 'web' }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Reporting an error must never cause one.
  }
}

export function startErrorTracking(): void {
  window.addEventListener('error', (event) => {
    // An extension's own script is not ours.
    if (event.filename && !event.filename.startsWith(window.location.origin)) return;
    reportClientError(event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => reportClientError(event.reason));
}
