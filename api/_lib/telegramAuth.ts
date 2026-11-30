import { createHash, createHmac, timingSafeEqual } from 'crypto';

/**
 * Checks that a Telegram user really is who the browser says, for the Mini
 * App (api/_lib/routes/tgApp.ts). Telegram signs what it hands the page with
 * a key made from the bot's token, which only this server holds, so a page
 * cannot invent or change a Telegram id.
 *
 *   Mini App (Telegram.WebApp.initData): key = HMAC-SHA256("WebAppData", token)
 *   Login widget on the site:            key = SHA-256(token)
 *
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * https://core.telegram.org/widgets/login#checking-authorization
 */

export interface TelegramIdentity {
  id: string;
  firstName: string;
  username: string;
  /** When Telegram signed it, in seconds. */
  authDate: number;
}

/** How old a signature may be. The Mini App asks again each time it opens; the widget right before signing in. */
export const MINI_APP_MAX_AGE_S = 24 * 3600;
export const LOGIN_MAX_AGE_S = 10 * 60;

function sameHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(a) || !/^[0-9a-f]{64}$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

const fresh = (authDate: number, maxAgeS: number, nowS: number) =>
  Number.isInteger(authDate) && authDate > 0 && authDate <= nowS + 60 && nowS - authDate <= maxAgeS;

/** The Mini App's initData query string, checked. Null when it is not from Telegram, or too old. */
export function verifyInitData(initData: string, botToken: string, nowS = Math.floor(Date.now() / 1000)): TelegramIdentity | null {
  if (typeof initData !== 'string' || initData.length > 8192 || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash') ?? '';
  params.delete('hash');
  const check = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const key = createHmac('sha256', 'WebAppData').update(botToken).digest();
  if (!sameHex(createHmac('sha256', key).update(check).digest('hex'), hash)) return null;
  const authDate = Number(params.get('auth_date'));
  if (!fresh(authDate, MINI_APP_MAX_AGE_S, nowS)) return null;
  try {
    const user = JSON.parse(params.get('user') ?? 'null') as { id?: number; first_name?: string; username?: string; is_bot?: boolean } | null;
    if (!user || !Number.isSafeInteger(user.id) || user.is_bot) return null;
    return { id: String(user.id), firstName: user.first_name ?? '', username: user.username ?? '', authDate };
  } catch {
    return null;
  }
}

/** What the login widget hands the page (id, first_name, ..., auth_date, hash), checked. */
export function verifyLoginWidget(data: Record<string, unknown>, botToken: string, nowS = Math.floor(Date.now() / 1000)): TelegramIdentity | null {
  if (!data || typeof data !== 'object' || !botToken) return null;
  const fields = ['auth_date', 'first_name', 'id', 'last_name', 'photo_url', 'username'];
  const check = fields
    .filter((k) => data[k] !== undefined && data[k] !== null && data[k] !== '')
    .map((k) => `${k}=${String(data[k])}`)
    .join('\n');
  const key = createHash('sha256').update(botToken).digest();
  if (!sameHex(createHmac('sha256', key).update(check).digest('hex'), String(data.hash ?? ''))) return null;
  const authDate = Number(data.auth_date);
  if (!fresh(authDate, LOGIN_MAX_AGE_S, nowS)) return null;
  const id = Number(data.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return { id: String(id), firstName: String(data.first_name ?? ''), username: String(data.username ?? ''), authDate };
}
