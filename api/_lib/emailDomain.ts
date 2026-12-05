import { promises as dns } from 'dns';
import mailchecker from 'mailchecker';

/**
 * Server-only checks on where an emailed code would go, made before the code
 * is counted or sent (api/_lib/emailCode.ts):
 *
 *  - throwaway inbox services (10minutemail and the like), from the
 *    `mailchecker` list (pinned; about 55,000 domains, a plain list, no
 *    network). A sub-domain of one counts too.
 *  - a domain that cannot take mail at all: no mail server (MX) and no address.
 *
 * Whether one inbox (name@gmail.com) exists cannot be asked: Gmail and most
 * services refuse to say. The emailed code is what proves that.
 */

const DISPOSABLE = mailchecker.blacklist();

export function isDisposable(domain: string): boolean {
  let d = domain.toLowerCase();
  for (;;) {
    if (DISPOSABLE.has(d)) return true;
    const dot = d.indexOf('.');
    if (dot === -1) return false;
    d = d.slice(dot + 1);
  }
}

/** The big services never need a lookup. */
const KNOWN_GOOD = new Set([
  'gmail.com', 'googlemail.com', 'mail.ru', 'yandex.ru', 'yandex.com', 'inbox.ru', 'bk.ru', 'list.ru', 'rambler.ru',
  'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'yahoo.com', 'proton.me', 'protonmail.com',
]);

const LOOKUP_MS = 2500;

const withTimeout = <T>(p: Promise<T>): Promise<T | 'timeout'> =>
  Promise.race([p, new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), LOOKUP_MS))]);

/**
 * False only when DNS says plainly that the domain does not exist or has
 * nowhere to deliver mail. A slow or broken lookup lets the address through:
 * a student is never locked out over a DNS hiccup.
 */
export async function receivesMail(domain: string): Promise<boolean> {
  if (KNOWN_GOOD.has(domain)) return true;
  const mx = await withTimeout(dns.resolveMx(domain)).catch((e: { code?: string }) => e);
  if (mx === 'timeout') return true;
  if (Array.isArray(mx)) {
    // A "null MX" (RFC 7505): the domain says it takes no mail.
    return mx.some((r) => r.exchange && r.exchange !== '.');
  }
  const code = (mx as { code?: string }).code;
  if (code === 'ENOTFOUND') return false;
  if (code !== 'ENODATA') return true;
  // No MX record: mail may still go to the domain's own address (RFC 5321).
  const a = await withTimeout(dns.resolve4(domain)).catch(() => null);
  return a === 'timeout' || (Array.isArray(a) && a.length > 0);
}

/**
 * Why a code should not be sent to `email`, or null to go ahead. Called after
 * emailProblem (api/_lib/emailShape.ts) passed.
 */
export async function mailboxProblem(email: string): Promise<string | null> {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  if (isDisposable(domain)) {
    return 'Temporary email addresses cannot be used. Please use your own email, for example Gmail, so you can get your reports and sign in later.';
  }
  if (!(await receivesMail(domain))) {
    return `Email cannot be delivered to “${domain}”. Check the address for a typo.`;
  }
  return null;
}
