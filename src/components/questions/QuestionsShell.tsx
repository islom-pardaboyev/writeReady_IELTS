import type { ReactNode } from 'react';
import { Header } from '@/components/layout/Header';
import { SiteFooter } from '@/components/layout/SiteFooter';

/**
 * The frame of the public sample-answer pages. It is light on purpose: the
 * build renders it to static HTML (scripts/prerender-questions.tsx), so it
 * reads nothing from the browser or Firebase, and the app renders the same
 * frame for visitors, so nothing on the page moves when it takes over. A
 * signed-in student gets the app's own layout instead (src/pages/questions/QuestionPages.tsx).
 *
 * Its header is the site's one header (src/components/layout/Header.tsx), not a
 * copy. It needs an AuthContext around it: the app has one, and the build wraps
 * the page in a signed-out one (scripts/lib/questionSite.tsx).
 */

export function QuestionsShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-base)] text-[var(--text-primary)] [--sticky-top:68px]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--bg-card)] focus:px-4 focus:py-2 focus:shadow-[var(--shadow-lg)]"
      >
        Skip to content
      </a>
      {/* The header floats over the page, so anything sticky in it stops under the pill (--sticky-top). */}
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <SiteFooter />
    </div>
  );
}
