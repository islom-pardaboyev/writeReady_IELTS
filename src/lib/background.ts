/**
 * Saving in the background, like a like button on a social feed: the screen changes at once from what
 * the page already knows, and the server hears about it a moment later. Used by every screen that saves
 * something the student did (a word marked, a review rating, an answer, an exam question opened).
 *
 *  - One lane is one line of saves that must keep their order (all the words of one topic, say). Saves in
 *    the same lane go one after another; different lanes do not wait for each other.
 *  - A save that fails because there is no connection is tried again (1 s, 2 s, 4 s), also when the phone
 *    comes back online. A refusal from the server is not tried again: it would answer the same.
 *  - Only when every try has failed does `onFail` run, so the page can put the screen back and say so.
 *  - `whenSaved(lane)` lets a page wait for the saves that matter to its next request.
 */

const lanes = new Map<string, Promise<unknown>>();
let pending = 0;
const listeners = new Set<() => void>();

const offline = (e: unknown) => e instanceof Error && /no connection|too long|failed to fetch|network/i.test(e.message);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Resolves when the connection is back (or after `ms`, so a lost event never hangs a save). */
function whenOnline(ms: number): Promise<void> {
  if (typeof window === 'undefined' || navigator.onLine !== false) return wait(ms);
  return new Promise((resolve) => {
    const done = () => { window.removeEventListener('online', done); resolve(); };
    window.addEventListener('online', done, { once: true });
    setTimeout(done, ms * 4);
  });
}

export interface BackgroundOptions<T> {
  /** How many times to try in all. Default 4. */
  tries?: number;
  /** Runs once, after the last try failed; put the screen back here. */
  onFail?: (error: unknown) => void;
  /** Runs when the server accepted it. */
  onSaved?: (result: T) => void;
}

/** Starts the save and returns at once; the promise settles when it is saved or given up (never rejects). */
export function background<T>(lane: string, task: () => Promise<T>, options: BackgroundOptions<T> = {}): Promise<boolean> {
  const tries = options.tries ?? 4;
  pending += 1;
  listeners.forEach((l) => l());
  const run = async (): Promise<boolean> => {
    for (let attempt = 1; ; attempt++) {
      try {
        const result = await task();
        options.onSaved?.(result);
        return true;
      } catch (e) {
        if (!offline(e) || attempt >= tries) {
          options.onFail?.(e);
          return false;
        }
        await whenOnline(1000 * 2 ** (attempt - 1));
      }
    }
  };
  const next = (lanes.get(lane) ?? Promise.resolve()).then(run, run).finally(() => {
    pending -= 1;
    if (lanes.get(lane) === next) lanes.delete(lane);
    listeners.forEach((l) => l());
  });
  lanes.set(lane, next);
  return next;
}

/** Resolves when everything started so far in the lane has been saved or given up. */
export const whenSaved = (lane: string): Promise<unknown> => lanes.get(lane) ?? Promise.resolve();

export const unsavedCount = () => pending;

export function onUnsavedChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Closing the tab while something is still on its way: the browser asks before it goes.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (pending > 0) e.preventDefault();
  });
}
