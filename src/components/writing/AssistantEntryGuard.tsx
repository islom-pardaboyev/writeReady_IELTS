import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { announceOpening } from "@/components/layout/OpeningToast";
import { blockWritingEntry, isWritingPath, probeAssistants, watchAssistants, WRITING_ENTRY_BLOCKED } from "@/lib/writingAssistants";

const AssistantNotice = lazy(() => import("@/components/writing/AssistantNotice").then((m) => ({ default: m.AssistantNotice })));

/**
 * Stops a writing mode from opening while a writing assistant (Grammarly and
 * the like) is on the page. The check happens at the press: a click on any
 * link to a mode, or a shortcut / command-palette jump (they call
 * blockWritingEntry) with the tool's traces on the page runs the live test
 * (lib/writingAssistants). If the tool is on, the "turn it off" card shows and
 * the student stays where they are: the mode's page is never opened, so it
 * loads no questions. If the traces are only leftovers, the mode opens. Once
 * the tool is off the card closes by itself and the chosen mode opens, with no
 * reload. Cancel and Escape close the card and keep them where they are.
 * WritingGate is the second line: it covers a mode opened by address or reload.
 */
export function AssistantEntryGuard() {
  const navigate = useNavigate();
  const [target, setTarget] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      if (a.origin !== window.location.origin || !isWritingPath(a.pathname)) return;
      if (!blockWritingEntry(a.pathname + a.search + a.hash)) return;
      // Before the router or any other handler sees the click.
      e.preventDefault();
      e.stopPropagation();
    };
    // Traces were found at the press: the live test decides. Off (leftovers
    // only) → the mode opens as if nothing happened; on → the alert.
    const onBlocked = (e: Event) => {
      const { to } = (e as CustomEvent<{ to: string }>).detail;
      const root = document.documentElement;
      root.style.cursor = "progress";
      void probeAssistants().then((on) => {
        root.style.cursor = "";
        if (on.length === 0) {
          announceOpening(to);
          navigate(to);
          return;
        }
        setTarget(to);
        setNames(on);
        setOpen(true);
      });
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener(WRITING_ENTRY_BLOCKED, onBlocked);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(WRITING_ENTRY_BLOCKED, onBlocked);
    };
  }, [navigate]);

  // While the card is up, watch the page: the moment the tool is gone the card
  // closes and the mode the student chose opens. Nothing reloads.
  useEffect(() => {
    if (!open || !target) return;
    return watchAssistants((now) => {
      setNames(now);
      if (now.length === 0) {
        setOpen(false);
        announceOpening(target);
        navigate(target);
      }
    });
  }, [open, target, navigate]);

  if (!target) return null;
  return (
    <Suspense fallback={null}>
      <AssistantNotice open={open} names={names} onCancel={() => setOpen(false)} onExited={() => setTarget(null)} />
    </Suspense>
  );
}
