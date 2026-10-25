import type { FirebaseApp } from 'firebase/app';
import type { Analytics } from 'firebase/analytics';
import { analyticsAllowed } from './consent';
import { SITE_URL } from './questionData';

/**
 * Google Analytics 4, through Firebase Analytics on the same project and
 * measurement ID as src/firebase/config.ts.
 *
 * Nothing loads until the visitor chooses "Accept all" (analyticsAllowed).
 * The library's own automatic page view is switched off: it would send the
 * full address of the page, and some addresses carry a report's id or a join
 * link's token. trackPageView sends the page's pattern instead (analyticsPath
 * in ./pageSeo).
 */

let lib: typeof import('firebase/analytics') | null = null;
let instance: Analytics | null = null;
let starting: Promise<void> | null = null;
/** The page the app is showing now, sent as soon as analytics is ready. */
let current: { path: string; title: string } | null = null;

export function startAnalytics(app: FirebaseApp): Promise<void> {
  if (!starting) {
    if (!analyticsAllowed()) return Promise.resolve();
    starting = import('firebase/analytics')
      .then(async (mod) => {
        if (!(await mod.isSupported())) return;
        lib = mod;
        instance = mod.initializeAnalytics(app, { config: { send_page_view: false } });
        send();
      })
      .catch(() => {});
  }
  return starting;
}

export function trackPageView(path: string, title: string): void {
  current = { path, title };
  send();
}

function send(): void {
  if (!lib || !instance || !current) return;
  lib.logEvent(instance, 'page_view', {
    page_path: current.path,
    page_location: `${SITE_URL}${current.path}`,
    page_title: current.title,
  });
}
