import { useCallback, useEffect, type MouseEvent } from 'react';

const LEAVE_MESSAGE = 'You have unsaved essay text that hasn’t been submitted. Leave this page?';
/** Marks the extra history entry that catches the browser's Back button. */
const GUARD = 'writereadyLeaveGuard';

// How many mounted pages currently hold unsaved essay text, so code outside
// those pages (keyboard shortcuts) can ask before navigating away.
let pagesWithUnsavedWork = 0;

/** Whether any open page holds essay text that has not been submitted. */
export function hasUnsavedWork(): boolean {
  return pagesWithUnsavedWork > 0;
}

/** For navigation that doesn't go through a page's own links. */
export function confirmLeaveUnsavedWork(): boolean {
  return pagesWithUnsavedWork === 0 || window.confirm(LEAVE_MESSAGE);
}

/**
 * Warns before unsaved essay text is lost. Covers reloads and tab close
 * (`beforeunload`) and returns a click handler for in-app links, since the app
 * uses a declarative <BrowserRouter> where `useBlocker` is unavailable.
 */
export function useUnsavedWork(hasUnsavedWork: boolean) {
  useEffect(() => {
    if (!hasUnsavedWork) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    pagesWithUnsavedWork++;

    // The browser's Back button. <BrowserRouter> has no useBlocker, so the
    // page keeps a copy of its own history entry on top: Back first lands on
    // the same address (nothing changes on screen), and that is when we ask.
    // Staying puts the copy back; leaving goes back once more, for real.
    // A page that opens on a copy already (Back from the next page) uses it
    // rather than stacking another.
    const here = window.location.href;
    const onCopy = () => (window.history.state as { [GUARD]?: boolean } | null)?.[GUARD] === true;
    if (!onCopy()) window.history.pushState({ ...(window.history.state ?? {}), [GUARD]: true }, '', here);
    let leaving = false;
    const onPop = () => {
      if (leaving || window.location.href !== here || onCopy()) return;
      if (window.confirm(LEAVE_MESSAGE)) {
        leaving = true;
        window.history.back();
      } else {
        window.history.pushState({ ...(window.history.state ?? {}), [GUARD]: true }, '', here);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('beforeunload', handler);
      window.removeEventListener('popstate', onPop);
      pagesWithUnsavedWork--;
    };
  }, [hasUnsavedWork]);

  return useCallback(
    (e: MouseEvent) => {
      if (hasUnsavedWork && !window.confirm(LEAVE_MESSAGE)) e.preventDefault();
    },
    [hasUnsavedWork],
  );
}
