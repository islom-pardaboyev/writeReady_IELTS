import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { Loader2 } from "lucide-react";

const EVENT = "writeready:opening";

const MODES: Record<string, string> = {
  "/writing/mock": "Mock Exam",
  "/writing/practice": "Practice",
  "/writing/quick": "Quick Write",
  "/writing/relax": "Relax",
};

/**
 * Tells the student a writing mode is on its way. The pages load on demand, so
 * a click can look like nothing happened for a moment. Call it where the
 * click, key or menu choice starts the move; the pill goes away by itself
 * once the page is there.
 */
export function announceOpening(path: string): void {
  const base = path.split("?")[0];
  if (MODES[base]) window.dispatchEvent(new CustomEvent(EVENT, { detail: base }));
}

export function OpeningToast() {
  const { pathname } = useLocation();
  const [target, setTarget] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const path = (e as CustomEvent<string>).detail;
      if (path === window.location.pathname) return;
      setTarget(path);
      // Never leaves the pill up if the move was cancelled.
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setTarget(null), 6000);
    };
    window.addEventListener(EVENT, onOpen);
    return () => {
      window.removeEventListener(EVENT, onOpen);
      window.clearTimeout(timer.current);
    };
  }, []);

  // The page arrived.
  useEffect(() => {
    if (target && pathname === target) setTarget(null);
  }, [pathname, target]);

  if (!target) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed left-1/2 top-4 z-[300] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--text-primary)] px-5 py-2.5 text-sm font-bold text-[var(--bg-card)] shadow-lg"
    >
      <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
      Opening {MODES[target]}…
    </div>
  );
}
