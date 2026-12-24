/**
 * How long the report page waits on the server, and what it says when the
 * connection fails (src/pages/FeedbackPage.tsx).
 *
 * A dropped connection used to reach the student as the browser's own words
 * ("Failed to fetch" in Chrome, "Load failed" in Safari), and a connection that
 * simply stalled left the spinner turning until the browser gave up. Both are
 * said plainly here instead, with what happened to their report.
 */

/** api/pre-check.ts is stopped at 30 seconds (vercel.json). */
export const PRE_CHECK_TIMEOUT_MS = 35_000;

/**
 * The report is streamed, so a reply is judged by silence, not by total time:
 * a long essay may write for four minutes without a problem. The server sends
 * nothing until the AI's first words (up to a minute or so for an essay whose
 * bands are locked, which are held back until they are known), and after that
 * a pause this long means the connection is dead.
 */
export const FIRST_WORDS_TIMEOUT_MS = 180_000;
export const STREAM_SILENCE_MS = 90_000;

/** The request never reached the server, or its answer never came back. */
export const COULD_NOT_REACH_MESSAGE =
  'Could not reach the server. Check your internet connection and try again. Nothing is charged for a report that did not finish.';

/**
 * The connection was lost while the report was being written. The server may
 * have gone on writing it: a finished report is saved and opens for free, and
 * one that did not finish is given back, so the advice is the same either way.
 */
export const CONNECTION_LOST_MESSAGE =
  'The connection was lost while your report was being written. Wait a minute, then press Try again: a finished report opens for free, and one that did not finish is not charged.';

/**
 * Ends a request that has gone quiet. `watch(ms)` starts (or restarts) the
 * countdown; the request is aborted if nothing calls it again in time.
 * `stop()` ends it when the request is over.
 */
export function stallGuard() {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    signal: controller.signal,
    watch(ms: number) {
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), ms);
    },
    stop() {
      clearTimeout(timer);
    },
  };
}
