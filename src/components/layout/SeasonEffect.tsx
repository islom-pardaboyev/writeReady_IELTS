import { Component, lazy, Suspense, useSyncExternalStore, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { useSeasonVibe } from '@/hooks/useFeatureFlag';
import { useTheme } from '@/hooks/useTheme';

// Loaded only when a season is on, so the site carries no extra code while it is off.
const FallingLeaves = lazy(() => import('falling-leaves/react').then((m) => ({ default: m.FallingLeaves })));
const Snowfall = lazy(() => import('falling-snow/react').then((m) => ({ default: m.Snowfall })));

// Above the page and its header, below dialogs, menus and popups (z-50 and up),
// so nothing falls across a dialog the visitor is reading.
const LAYER = 45;

const REDUCED = '(prefers-reduced-motion: reduce)';
const subscribeReduced = (fn: () => void) => {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener('change', fn);
  return () => mq.removeEventListener('change', fn);
};
const useReducedMotion = () =>
  useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => true);

// It is only decoration: if it fails (say its code cannot load after a new
// deploy), it quietly shows nothing instead of taking the page down with it.
class QuietBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The season decoration from Admin -> Settings: falling leaves in autumn mode,
 * falling snow in winter mode. Shown on every page except the writing modes
 * (everything under /writing/), which stay clean for the exam, and the
 * Telegram Mini App's home (/app). It never takes
 * clicks, screen readers skip it, and visitors who ask their device for less
 * motion get none at all.
 */
export function SeasonEffect() {
  const vibe = useSeasonVibe();
  const { pathname } = useLocation();
  const reduced = useReducedMotion();
  const { resolvedTheme } = useTheme();

  // The Telegram Mini App (/app) stays clean too: the falling flakes hurt its readability (handoff "design_handoff_mini_app").
  // Nor the sign-in page and the welcome steps after it: flakes fell over the
  // fields and the text there and made them hard to read (owner's review, 2026-12-05).
  if (vibe === 'off' || reduced || pathname.startsWith('/writing/') || pathname === '/app' || pathname === '/auth' || pathname === '/welcome') return null;

  return (
    <QuietBoundary>
      <Suspense fallback={null}>
        {vibe === 'autumn' ? (
          <FallingLeaves
            fullScreen
            count={14}
            size={[16, 28]}
            speed={[0.5, 1.1]}
            shapes={['maple', 'oak', 'birch']}
            opacity={resolvedTheme === 'dark' ? 0.75 : 0.9}
            zIndex={LAYER}
          />
        ) : (
          <Snowfall
            fullScreen
            count={60}
            size={[5, 16]}
            speed={0.7}
            // White flakes vanish on the light theme, so they turn a soft blue there.
            colors={resolvedTheme === 'dark' ? ['#ffffff', '#eaf4ff'] : ['#9db6da', '#8aa6d0']}
            opacity={resolvedTheme === 'dark' ? [0.35, 0.9] : [0.55, 1]}
            zIndex={LAYER}
          />
        )}
      </Suspense>
    </QuietBoundary>
  );
}
