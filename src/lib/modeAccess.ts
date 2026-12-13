import type { UserProfile } from '@/types';
import { isPaidPlan } from './plans';

/**
 * Who can open Practice and who can get a mock exam marked. One report marks
 * one essay (the server takes one credit per task, api/pre-check.ts).
 *
 * - Mock exam: anyone signed in can write it, for the exam experience. AI
 *   feedback on it takes a paid plan or bonus reports (a pack, a promo code,
 *   an admin's gift). The free report is for Quick write and Relax.
 * - Practice: opens with a paid plan or bonus reports, as Practice.tsx's
 *   hasAccess() has always allowed.
 *
 * This only decides what the page lets them do; the credits themselves are
 * still counted by the server.
 */

/** Reports that can be spent right now: the plan's month, then bonus ones. The free report is left out. */
export function reportsLeft(profile: UserProfile | null): number {
  if (!profile) return 0;
  const bonus = Math.max(0, profile.bonusAnalyses ?? 0);
  if (profile.plan === 'forever') return Infinity;
  if (!isPaidPlan(profile.plan)) return bonus;
  return Math.max(0, (profile.usage?.limit ?? 0) - (profile.usage?.count ?? 0)) + bonus;
}

/** True when this student cannot open Practice. */
export function practiceLocked(profile: UserProfile | null): boolean {
  return !profile || (!isPaidPlan(profile.plan) && (profile.bonusAnalyses ?? 0) <= 0);
}
