import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Header } from '@/components/layout/Header';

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

const footerLink = 'text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline';

export function QuestionsShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-base)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--bg-card)] focus:px-4 focus:py-2 focus:shadow-[var(--shadow-lg)]"
      >
        Skip to content
      </a>
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <footer className="border-t border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-6 text-center text-[0.8125rem] text-[var(--text-secondary)]">
        <nav aria-label="Legal" className="mb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <Link to="/questions" className={footerLink}>Sample answers</Link>
          <Link to="/faq" className={footerLink}>FAQ</Link>
          <Link to="/privacy" className={footerLink}>Privacy Policy</Link>
          <Link to="/terms" className={footerLink}>Terms of Service</Link>
        </nav>
        <p className="m-0">© {new Date().getFullYear()} WriteReady IELTS · Built for IELTS learners</p>
      </footer>
    </div>
  );
}
