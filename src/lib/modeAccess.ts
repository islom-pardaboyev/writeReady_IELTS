import type { UserProfile } from '@/types';
import { isPaidPlan } from './plans';

/**
 * Who can open the two-task modes. One report marks one essay (the server
 * takes one credit per task, api/pre-check.ts), so a mock exam is two reports.
 *
 * - Mock exam: paid plans only, and only with 2 reports to spend, so a student
 *   never writes for an hour and then cannot get both tasks marked. The free
 *   report covers one task: Quick write or Relax.
 * - Practice: a paid plan, or bonus reports (a promo code, a pack, an admin's
 *   gift), as Practice.tsx's hasAccess() has always allowed.
 *
 * This only decides what the page lets them open; the credits themselves are
 * still counted by the server.
 */
export type TwoTaskMode = 'mock' | 'practice';
export type ModeLock = 'plan' | 'reports';

/** Reports that can be spent right now: the plan's month, then bonus ones. The free report is left out (it marks one task). */
export function reportsLeft(profile: UserProfile | null): number {
  if (!profile) return 0;
  const bonus = Math.max(0, profile.bonusAnalyses ?? 0);
  if (profile.plan === 'forever') return Infinity;
  if (!isPaidPlan(profile.plan)) return bonus;
  return Math.max(0, (profile.usage?.limit ?? 0) - (profile.usage?.count ?? 0)) + bonus;
}

/** Why this student cannot open the mode, or null when they can. */
export function modeLock(mode: TwoTaskMode, profile: UserProfile | null): ModeLock | null {
  if (!profile) return 'plan';
  if (mode === 'mock') {
    if (!isPaidPlan(profile.plan)) return 'plan';
    return reportsLeft(profile) >= 2 ? null : 'reports';
  }
  return isPaidPlan(profile.plan) || (profile.bonusAnalyses ?? 0) > 0 ? null : 'plan';
}
