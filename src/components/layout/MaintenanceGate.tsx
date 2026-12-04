import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { onAuthStateChanged } from 'firebase/auth';
import { adminAuth, staffSessionOf } from '@/firebase/adminConfig';
import { loadSiteStatus, type MaintenanceStatus } from '@/hooks/useFeatureFlag';
// Rarely shown, so its own download rather than part of every page's first load.
const MaintenancePage = lazy(() => import('@/pages/MaintenancePage').then((m) => ({ default: m.MaintenancePage })));

const STAFF_PATHS = new Set(['/admin', '/teacher-portal', '/center-admin']);

/**
 * Site-wide kill switch: when maintenance mode is on, students get the
 * maintenance page instead of the app. The staff portals stay reachable, and
 * an admin session bypasses it everywhere else, so the site keeps working
 * normally while you fix things.
 *
 * Status is checked once, when the visitor opens the site; tabs that are
 * already open pick up a change on their next reload. Maintenance mode is
 * rare, so the app renders right away instead of waiting behind a spinner for
 * that check; if it comes back enabled, the app is swapped for the
 * maintenance page a moment later, same as a flag flipping while a tab is open.
 */
export function MaintenanceGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [status, setStatus] = useState<MaintenanceStatus | null>(null);
  // Optimistic: an already-logged-in admin's browser has this set from a
  // prior /admin login, so they skip straight past the gate on other pages
  // too, instead of waiting on Firebase Auth to rehydrate. This is a display
  // bypass only — it doesn't gate any data access — so a spoofed value in
  // another visitor's console just shows them the (normal, public) site.
  const [isAdmin, setIsAdmin] = useState(() => localStorage.getItem('adminLoggedIn') === 'true');

  useEffect(() => {
    let cancelled = false;
    loadSiteStatus().then((s) => { if (!cancelled) setStatus(s); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    return onAuthStateChanged(adminAuth, async (user) => {
      if (!user) { setIsAdmin(false); return; }
      const session = await staffSessionOf(user);
      setIsAdmin(session?.role === 'admin');
    });
  }, []);

  // Staff tools stay open: /admin so maintenance can always be turned off,
  // and the partner portals so teachers and centers keep working. Score-card
  // verification stays open too: a card is shared and scanned whenever, and
  // "this site is closed" must never read as "this card is fake".
  // The sample-answer pages are static HTML that stays up whatever the
  // switch says, so the app shows them too rather than a spinner over them.
  // /admin/<section> counts as /admin (src/pages/writing/AdminPage.tsx).
  if (STAFF_PATHS.has(location.pathname.replace(/^\/admin\/[^/]+$/, '/admin')) || /^\/v(\/|$)/i.test(location.pathname) || /^\/questions(\/|$)/.test(location.pathname)) return <>{children}</>;
  if (isAdmin) return <>{children}</>;
  if (status?.enabled) return <Suspense fallback={null}><MaintenancePage startedAt={status.startedAt} endsAt={status.endsAt} /></Suspense>;
  return <>{children}</>;
}
