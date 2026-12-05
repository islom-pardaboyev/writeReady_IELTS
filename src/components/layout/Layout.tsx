import type { ReactNode } from 'react';
import { Header } from './Header';
import { SiteFooter } from './SiteFooter';
import { SkipLink } from './SkipLink';
import { LazyChatBot } from '../ui/LazyChatBot';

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
      <SiteFooter />
      <LazyChatBot />
    </div>
  );
}
