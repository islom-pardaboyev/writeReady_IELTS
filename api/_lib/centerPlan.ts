/**
 * What a learning center sells its students, read from its document
 * (learningCenters/{id}).
 *
 * Shared by api/center-student.ts (the admin adding a student by hand) and
 * api/_lib/routes/centerInvite.ts (a student joining through a link), so the
 * two always read a center's plan, contract end and places the same way.
 * No imports: the invite tests (scripts/test-center-invite.ts) run on it
 * offline.
 */

export type CenterData = Record<string, unknown>;

// What a center can sell its students. Same as centerPlanOf in
// src/lib/centerPricing.ts: anything else, including the old "pro", is the
// premium allowance every center had before plans existed.
export const CENTER_PLANS = ['basic', 'standard', 'premium'];
export const DEFAULT_CENTER_PLAN = 'premium';
// Same default as the center portal and the admin panel.
export const DEFAULT_STUDENT_LIMIT = 30;

export function centerPlan(c: CenterData): string {
  return typeof c.plan === 'string' && CENTER_PLANS.includes(c.plan) ? c.plan : DEFAULT_CENTER_PLAN;
}

/** The contract's last day ('YYYY-MM-DD'), or '' when there is none. */
export function centerEndsAt(c: CenterData): string {
  return typeof c.expiresAt === 'string' ? c.expiresAt : '';
}

/** When the center's students lose access: the end of the contract's last day, as api/_lib/shared.ts reads it. */
export function studentExpiry(c: CenterData): string {
  const ends = centerEndsAt(c);
  return ends ? `${ends}T23:59:59` : '';
}

export function contractEnded(c: CenterData, now: Date = new Date()): boolean {
  const expiry = studentExpiry(c);
  if (!expiry) return false;
  const end = new Date(expiry);
  return !Number.isNaN(end.getTime()) && end < now;
}

/** The places the center bought. Same reading as the portal (`studentLimit ?? 30`). */
export function studentLimit(c: CenterData): number {
  const n = Number(c.studentLimit ?? DEFAULT_STUDENT_LIMIT);
  return Number.isFinite(n) ? n : DEFAULT_STUDENT_LIMIT;
}
