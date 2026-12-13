import { effectivePlan } from "./plans";
import { hasFreeReport } from "./freeAllowance";
import type { UserProfile } from "@/types";

// Shared by Quick and Relax: an active paid plan, an admin-granted bonus
// report, or an unused free report grants access to AI feedback. Mock exam
// and Practice mark two tasks and have their own rule (src/lib/modeAccess.ts).
//
// A learning-center student holds their center's plan and their center's
// contract end date, so effectivePlan() covers them: full access while the
// contract runs, and the free report once it ends.
export function hasAccess(data: Record<string, unknown>): boolean {
  if (effectivePlan(data) !== "free") return true;
  const bonus = typeof data.bonusAnalyses === "number" ? data.bonusAnalyses : 0;
  if (bonus > 0) return true;
  return hasFreeReport(data.freeUsage);
}

/** How long after a bonus report its exercises can still be checked (api/check-practice.ts). */
const BONUS_PRACTICE_MS = 14 * 86_400_000;

/**
 * Whether "Check with AI" in a report's Practice tab is open to this student:
 * a paid plan or bonus reports. The free report does not include it. The
 * server applies the same rule (api/check-practice.ts).
 */
export function canCheckPractice(profile: UserProfile | null | undefined, now = Date.now()): boolean {
  if (!profile) return false;
  if (profile.plan !== "free") return true;
  const legacy = profile.subscription;
  if (legacy === "forever" || (legacy && new Date(legacy).getTime() > now)) return true;
  if ((profile.bonusAnalyses ?? 0) > 0) return true;
  return typeof profile.bonusReportAt === "number" && now - profile.bonusReportAt < BONUS_PRACTICE_MS;
}
