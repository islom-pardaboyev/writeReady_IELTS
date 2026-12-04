import type { BeforeSendEvent } from '@vercel/analytics/react';

/**
 * Vercel Web Analytics gets each page's address. Some addresses carry
 * something private in them, so the part after the route is replaced with
 * ":id" before anything leaves the browser:
 *
 *   /feedback/<id>     the student's whole essay, encoded
 *   /setup/<token>     a teacher's or centre's one-time password link
 *   /join/<token>      a centre's invite link
 *   /tg/<code>         a Telegram "connect my account" link
 *   /v/<code>          a score-card verification code
 *   /human-review/<id> a Human Check
 *
 * The query string and #hash are dropped everywhere: they can hold sign-in
 * and link codes too, and the page counts do not need them.
 */
const PRIVATE_ROUTES = /^\/(feedback|setup|join|tg|v|human-review)\/[^/]+/i;

export function redactAnalyticsUrl(raw: string): string {
  try {
    const url = new URL(raw);
    const path = url.pathname.replace(PRIVATE_ROUTES, '/$1/:id');
    return `${url.origin}${path}`;
  } catch {
    return '';
  }
}

export function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = redactAnalyticsUrl(event.url);
  return url ? { ...event, url } : null;
}
