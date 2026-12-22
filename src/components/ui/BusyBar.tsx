import { useEffect, useState } from 'react';

/**
 * The button becomes the bar, then turns back. Put it inside a button that has
 * `relative isolate overflow-hidden`: while `busy` the button's face fills, and
 * when the work ends the fill runs to the end and fades. No percent, because
 * building a PDF does not report one (.busy-bar in src/index.css).
 */
export function BusyBar({ busy }: { busy: boolean }) {
  const [was, setWas] = useState(busy);
  const [done, setDone] = useState(false);
  if (was !== busy) {
    setWas(busy);
    setDone(!busy);
  }
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(false), 500);
    return () => window.clearTimeout(timer);
  }, [done]);
  return busy || done ? <span aria-hidden="true" className="busy-bar" data-done={done || undefined} /> : null;
}
