/**
 * The free allowance: one full AI report, and the next one 30 days after it.
 * The site and the Telegram bot spend the same one for a connected account.
 *
 * Kept on users/{uid}.freeUsage.at (ms), a field only the server writes. A
 * profile without it (new, or last used under the old weekly allowance) has
 * its report ready.
 *
 * No imports: the site uses this same file through @shared.
 */
export const FREE_EVERY_DAYS = 30;
export const FREE_EVERY_MS = FREE_EVERY_DAYS * 24 * 3600 * 1000;

/** Free reports a day across the whole site, so a flood of new accounts cannot run up the AI bill. */
export const FREE_REPORTS_PER_DAY = 100;

export interface FreeUsage {
  at?: number;
}

/** When the free report was last spent, or 0 for never. */
export function lastFreeAt(free: unknown): number {
  const at = (free as FreeUsage | null | undefined)?.at;
  return typeof at === 'number' && Number.isFinite(at) && at > 0 ? at : 0;
}

/** When the next free report is ready, or 0 when it is ready now. */
export function nextFreeReportAt(free: unknown, now = Date.now()): number {
  const at = lastFreeAt(free);
  return at && at + FREE_EVERY_MS > now ? at + FREE_EVERY_MS : 0;
}
