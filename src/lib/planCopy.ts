import type { Plan } from '../types';

/*
 * The words each plan is sold with, shared by the landing's pricing section
 * (a visitor's) and /pricing (a signed-in student's), so the two never differ.
 * Prices and report counts come from PLAN_INFO (lib/plans.ts).
 */

/** The plans sold on a price card (Lifetime and Customizable have none). */
export type CoveringPlan = Extract<Plan, 'free' | 'basic' | 'standard' | 'premium'>;

/** What each plan includes, word for word as the plans are sold. */
export const FEATURES: Record<CoveringPlan, string[]> = {
  free: ["1 full report every 30 days", "Every sentence corrected", "Vocabulary, grammar and a model answer", "All 4 writing modes", "Question bank + PDF download"],
  basic: [
    "5 essay reports a month",
    "Examiner-close band scores",
    "Every sentence corrected",
    "Feedback in Uzbek and English",
    "Vocabulary, grammar and a model answer",
    "AI checks on your practice sentences",
    "Task 1 and Task 2, PDF download",
  ],
  standard: ["12 essay reports a month", "Everything in Basic", "Last 3 reports kept as PDF"],
  premium: ["20 essay reports a month", "Everything in Standard", "Last 10 reports kept as PDF"],
};

export const TAGLINE: Record<CoveringPlan, string> = {
  free: "The full report, once a month",
  basic: "See what to fix in every sentence",
  standard: "Keep improving week after week",
  premium: "Practise almost every day",
};

export const PLAN_ORDER: CoveringPlan[] = ["free", "basic", "standard", "premium"];
