import { lazy, Suspense, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import type { WritingMode } from "@/components/writing/exam/ExamHeader";

// Only visitors who are not signed in need it, so it is its own download.
const BeforeYouStart = lazy(() => import("@/components/writing/exam/BeforeYouStart").then((m) => ({ default: m.BeforeYouStart })));

/**
 * Wraps a writing mode's page: a visitor who is not signed in gets the mode's
 * screen behind a "Before you start" card (BeforeYouStart.tsx); a signed-in
 * student goes straight into the mode. While the session is still being
 * restored the mode shows its own loader.
 */
export function WritingGate({ mode, children }: { mode: WritingMode; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (!loading && !user) {
    return (
      <Suspense fallback={null}>
        <BeforeYouStart mode={mode} />
      </Suspense>
    );
  }
  return <>{children}</>;
}
