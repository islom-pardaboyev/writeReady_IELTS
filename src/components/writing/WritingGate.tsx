import { lazy, Suspense, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { useWritingAssistants } from "@/lib/writingAssistants";
import { modeLock, type ModeLock, type TwoTaskMode } from "@/lib/modeAccess";
import type { WritingMode } from "@/components/writing/exam/ExamHeader";

// Only visitors who are not signed in need it, so it is its own download.
const BeforeYouStart = lazy(() => import("@/components/writing/exam/BeforeYouStart").then((m) => ({ default: m.BeforeYouStart })));
// A student whose plan does not open Mock or Practice (src/lib/modeAccess.ts).
const ModeLocked = lazy(() => import("@/components/writing/exam/BeforeYouStart").then((m) => ({ default: m.ModeLocked })));
// Only students with a writing assistant installed ever see it.
const AssistantNotice = lazy(() => import("@/components/writing/AssistantNotice").then((m) => ({ default: m.AssistantNotice })));

/**
 * Wraps a writing mode's page: a visitor who is not signed in gets the mode's
 * screen behind a "Before you start" card (BeforeYouStart.tsx); a signed-in
 * student goes straight into the mode. While the session is still being
 * restored the mode shows its own loader.
 *
 * A student whose browser has a writing assistant on this page (Grammarly,
 * QuillBot and the like, see lib/writingAssistants) gets a card over the mode
 * asking them to turn it off (nothing reloads: the card closes on its own once
 * the tool is gone, and Cancel goes back to the dashboard). The mode is not mounted until the page is clear,
 * so it loads no questions and makes no API calls behind the card. If a tool
 * appears after the mode has opened, the mode stays mounted behind the card, so
 * nothing typed is lost. The card goes away on its own once the tool is off.
 */
export function WritingGate({ mode, children }: { mode: WritingMode; children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const lockRef = useRef<ModeLock | null | undefined>(undefined);
  const assistants = useWritingAssistants();
  const navigate = useNavigate();
  const entered = useRef(false);
  // The alert stays mounted while it fades out after the tool is turned off.
  const [noticeOn, setNoticeOn] = useState(false);
  // null: the live test is still running, so the mode waits (it shows nothing for up to a second).
  const on = assistants ?? [];
  if (on.length > 0 && !noticeOn) setNoticeOn(true);
  if (assistants !== null && assistants.length === 0) entered.current = true;
  if (!loading && !user) {
    return (
      <Suspense fallback={null}>
        <BeforeYouStart mode={mode} />
      </Suspense>
    );
  }
  // Decided once, when the mode opens: reports spent while writing must not
  // pull the page away from the essay.
  if (!loading && user && profile && (mode === "mock" || mode === "practice") && lockRef.current === undefined) {
    lockRef.current = modeLock(mode, profile);
  }
  if (lockRef.current) {
    return (
      <Suspense fallback={null}>
        <ModeLocked mode={mode as TwoTaskMode} lock={lockRef.current} />
      </Suspense>
    );
  }
  // The profile is still loading: wait, so a locked mode never flashes open.
  if ((mode === "mock" || mode === "practice") && user && !profile) return null;
  return (
    <>
      {entered.current && children}
      {noticeOn && (
        <Suspense fallback={null}>
          {/* Cancel and Escape leave the page: nobody writes with the tool on. */}
          <AssistantNotice open={on.length > 0} names={on} onCancel={() => navigate("/dashboard")} onExited={() => setNoticeOn(false)} />
        </Suspense>
      )}
    </>
  );
}
