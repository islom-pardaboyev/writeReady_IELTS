import type { Dispatch, SetStateAction } from "react";
import type { Pilot } from "./pilot";
import type { Visits } from "@shared/visits";

export type AdminSection =
  | "home"
  | "task1"
  | "task2"
  | "blog"
  | "announcements"
  | "results"
  | "telegram"
  | "samples"
  | "vocabulary"
  | "users"
  | "pilot"
  | "promo"
  | "leaderboard"
  | "centers"
  | "teachers"
  | "usage"
  | "revenue"
  | "supporters"
  | "log"
  | "settings";

/** A request from another screen, e.g. Home asking Users to open a record. */
export interface Intent {
  section: AdminSection;
  action?: "new" | "search";
  id?: string;
  filter?: string;
}

/** A section that can reload itself says so; the top bar's Refresh then runs it. Returns the undo for an effect. */
export type RegisterRefresh = (section: AdminSection, refresh: () => void) => () => void;

export interface SectionProps {
  intent: Intent | null;
  clearIntent: () => void;
}

export interface UserRow {
  id: string;
  /** The exam date they set (YYYY-MM-DD), from their goal; absent when none. */
  examDate?: string;
  email: string;
  plan: string;
  subscription?: string;
  expiresAt?: string;
  createdAt?: string;
  balanceUZS?: number;
  /** When they were last on the site, as an ISO string. Empty if never seen. */
  lastActiveAt?: string;
  /** Days they were on the site, up to 90 (api/_lib/visits.ts). */
  visits?: Visits;
  /** This month's AI feedback usage against the plan's quota — see api/pre-check.ts. */
  usage?: { monthKey: string; count: number };
  /** Admin-granted full reports, spent after the plan's monthly quota runs out. */
  bonusAnalyses?: number;
  /** Reports a month on the Customizable plan; only read while `plan` is "custom". */
  customAnalyses?: number;
  /** A learning-center student: their plan is their center's, stamped on whenever the center is saved. */
  centerStudent?: boolean;
  /** The center that student belongs to; set together with centerStudent. */
  centerId?: string;
  /** When the free report was last spent (api/_lib/freeReport.ts). */
  freeUsage?: { at?: number };
  /** A discount from a promo code, waiting for their next payment (api/_lib/promo.ts). */
  promoDiscount?: { code: string; percent: number; at: number };
  /** A pilot contract, when this student has one (admin/pilot.ts). */
  pilot?: Pilot;
}


export interface PendingReview {
  id: string;
  requestedAt: Date | null;
  teacherId: string;
  teacherName: string;
  studentName: string;
}

export type SetState<T> = Dispatch<SetStateAction<T>>;
