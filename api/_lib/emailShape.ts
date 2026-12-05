/**
 * Is this a whole email address, and is it the one the student meant? Checked
 * the same way on the sign-in page (through @shared) and on the server before
 * a code is sent (api/_lib/emailCode.ts), so a typo is caught on the form and
 * never spends one of the address's codes or the site's email allowance.
 *
 * No imports, so it adds nothing to the page. The list of throwaway inbox
 * services and the check that the domain takes mail are server-only
 * (api/_lib/emailDomain.ts).
 */

const SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The usual mail services here, by the name people type before the dot. */
const PROVIDERS: Record<string, string> = {
  gmail: 'gmail.com',
  googlemail: 'googlemail.com',
  mail: 'mail.ru',
  yandex: 'yandex.ru',
  inbox: 'inbox.ru',
  bk: 'bk.ru',
  list: 'list.ru',
  rambler: 'rambler.ru',
  outlook: 'outlook.com',
  hotmail: 'hotmail.com',
  live: 'live.com',
  icloud: 'icloud.com',
  yahoo: 'yahoo.com',
};

/** Misspelt domains seen often enough to name the right one. */
const TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.om': 'gmail.com',
  'gmail.comm': 'gmail.com', 'gmail.cmo': 'gmail.com', 'gmali.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'gmaul.com': 'gmail.com', 'gmeil.com': 'gmail.com', 'gimail.com': 'gmail.com', 'g.mail.com': 'gmail.com',
  'gmail.ru': 'gmail.com', 'gmail.uz': 'gmail.com',
  'mail.r': 'mail.ru', 'mial.ru': 'mail.ru', 'mail.ry': 'mail.ru', 'mai.ru': 'mail.ru', 'mail.ri': 'mail.ru',
  'yandex.r': 'yandex.ru', 'yandx.ru': 'yandex.ru', 'yandeks.ru': 'yandex.ru', 'yadex.ru': 'yandex.ru',
  'yandex.com.ru': 'yandex.ru',
  'outlok.com': 'outlook.com', 'outlook.co': 'outlook.com', 'hotmal.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'iclod.com': 'icloud.com', 'icloud.co': 'icloud.com', 'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.com',
};

/**
 * What is wrong with `email`, in words the student can act on, or null when
 * it looks right. Naming the likely address ("Did you mean …@gmail.com?")
 * when the ending is missing or misspelt.
 */
export function emailProblem(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (!email) return 'Enter your email address.';
  if (email.length > 254) return 'This email address is too long.';
  const at = email.lastIndexOf('@');
  const name = at > 0 ? email.slice(0, at) : '';
  const host = at > 0 ? email.slice(at + 1) : '';
  if (!name || !host || /\s/.test(email)) return 'This email address is not complete. Check it, for example name@gmail.com.';

  const missing = PROVIDERS[host];
  if (missing) return `This address is missing its ending. Did you mean ${name}@${missing}?`;
  const typo = TYPOS[host];
  if (typo) return `Check the address: did you mean ${name}@${typo}?`;
  if (!SHAPE.test(email) || host.startsWith('.') || host.endsWith('.') || host.includes('..')) {
    return 'This email address is not complete. Check it, for example name@gmail.com.';
  }
  return null;
}
