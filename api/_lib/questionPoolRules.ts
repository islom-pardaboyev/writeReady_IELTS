/**
 * Rules for the pool of Task 1 / Task 2 questions shared by the site and the
 * server: the writing pages (src/lib/questionPool.ts), Admin → Prompts, and
 * the question inbox bot, which publishes from Telegram
 * (api/_lib/questionInbox/inbox.ts).
 *
 * A question in task1_reports / task2_reports has `archived: false` while
 * students get it. Archiving sets `archived: true`; the document stays, so
 * sample-answer pages and old reports that point at it keep working.
 * Bringing it back sets `activatedAt`, which then counts as its age, so it
 * returns as a new question. A `locked` question is never archived by the
 * automatic limit.
 */

export interface PoolItem {
  id: string;
  /** When the admin added it, in ms. */
  createdAt?: number;
  /** When it was last brought back from the archive, in ms. */
  activatedAt?: number;
}

/** The flag on config/featureFlags holding the most active questions per task; 0 or absent means no limit. */
export const ACTIVE_LIMIT_FLAG = 'activePromptLimit';

/** How new a question is for students: when it was added, or brought back from the archive. */
export function freshTime(q: PoolItem): number | undefined {
  const times = [q.createdAt, q.activatedAt].filter((t): t is number => typeof t === 'number');
  return times.length ? Math.max(...times) : undefined;
}

export function readActiveLimit(flags: Record<string, unknown> | undefined): number {
  const v = flags?.[ACTIVE_LIMIT_FLAG];
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

/**
 * With a limit on active questions, the ones to archive so the pool fits it:
 * the oldest that are not locked. Locked ones are never chosen, even if that
 * leaves the pool above the limit. A limit of 0 means no limit.
 */
export function overLimit<T extends PoolItem & { locked?: boolean }>(active: T[], limit: number): T[] {
  if (!(limit > 0) || active.length <= limit) return [];
  return active
    .filter((q) => !q.locked)
    .sort((a, b) => (freshTime(a) ?? 0) - (freshTime(b) ?? 0))
    .slice(0, active.length - limit);
}
