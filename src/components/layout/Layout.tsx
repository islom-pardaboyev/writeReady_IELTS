import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Header } from './Header';
import { SkipLink } from './SkipLink';
import { ChatBot } from '../ui/ChatBot';

interface LayoutProps {
  children: ReactNode;
  noHeader?: boolean;
  /** The page opens on a brand-colour band: the header sits on it (see Header). */
  brandHeader?: boolean;
}

export function Layout({ children, noHeader, brandHeader }: LayoutProps) {
  return (
    <div className="flex flex-col min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)]">
      <SkipLink />
      {!noHeader && <Header onBrand={brandHeader} />}
      <main id="main-content" tabIndex={-1} className="outline-none flex-1 bg-[var(--bg-base)]">{children}</main>
      <footer className="border-t border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-6 text-center text-[0.8125rem] text-[var(--text-secondary)]">
        <nav aria-label="Legal" className="mb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <Link to="/level-test" className="rounded text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
            Level test
          </Link>
          <Link to="/questions" className="rounded text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
            Sample answers
          </Link>
          <Link to="/faq" className="rounded text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
            FAQ
          </Link>
          <Link to="/privacy" className="rounded text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
            Privacy Policy
          </Link>
          <Link to="/terms" className="rounded text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
            Terms of Service
          </Link>
        </nav>
        <p className="m-0">© {new Date().getFullYear()} WriteReady IELTS · Built for IELTS learners</p>
      </footer>
      <ChatBot />
    </div>
  );
}
