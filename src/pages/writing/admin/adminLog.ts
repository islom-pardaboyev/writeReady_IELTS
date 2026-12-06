import { addDoc, collection, serverTimestamp, type Firestore } from "firebase/firestore";

/**
 * The admin action log: one document in `admin_log` for every change an admin
 * makes to someone's money, plan or account. Nothing else records these, so
 * this is the only way to answer "who gave this person 50,000 UZS, and when?".
 *
 * Only admins can read or write it (the catch-all admin rule in
 * firestore.rules). Entries are never edited or deleted from the panel,
 * except a donation's: deleting that gift in Supporters removes it (api/_lib/support.ts).
 */

export type AdminActionKind =
  | "balance_add"
  | "balance_reset"
  | "plan_change"
  | "plan_renew"
  | "custom_count"
  | "bonus_set"
  | "pack_add"
  | "usage_adjust"
  | "user_delete"
  | "center_payment"
  | "center_delete"
  | "promo_create"
  | "promo_change"
  | "promo_redeem"
  | "discount_used"
  | "bot_message"
  | "settings"
  | "pilot_change"
  /** Written by the server (api/_lib/routes/staffSetup.ts). */
  | "setup_link"
  | "password_set"
  /** Written by the server when a gift from /support-the-project is confirmed (api/_lib/support.ts). */
  | "donation";

export const ACTION_LABELS: Record<AdminActionKind, string> = {
  balance_add: "Balance top-up",
  balance_reset: "Balance reset",
  plan_change: "Plan changed",
  plan_renew: "Plan renewed",
  custom_count: "Reports a month changed",
  bonus_set: "Bonus reports set",
  pack_add: "Report pack added",
  usage_adjust: "Monthly usage adjusted",
  user_delete: "User deleted",
  center_payment: "Center payment recorded",
  center_delete: "Center deleted",
  promo_create: "Promo code made",
  promo_change: "Promo code changed",
  promo_redeem: "Promo code used",
  discount_used: "Discount used",
  bot_message: "Telegram message sent",
  settings: "Setting changed",
  pilot_change: "Pilot contract changed",
  setup_link: "Setup link made",
  password_set: "Password set",
  donation: "Donation confirmed",
};

export interface AdminLogInput {
  kind: AdminActionKind;
  /** One plain sentence: what changed, with the numbers before and after. */
  summary: string;
  /** The user it was done to. */
  uid?: string;
  email?: string;
  /** The learning center it was done to. */
  centerId?: string;
  centerName?: string;
  /** The teacher it was done to. */
  teacherId?: string;
  teacherName?: string;
  /** Money involved, in UZS. */
  amountUZS?: number;
  /**
   * True when the money was paid to WriteReady (a top-up, a bought plan), so
   * the revenue page counts it. False for gifts and corrections.
   */
  income?: boolean;
}

export interface AdminLogEntry extends AdminLogInput {
  id: string;
  at: Date | null;
  /** The admin login that did it. */
  actor: string;
}

/** Firestore refuses `undefined` values, so they are left out. */
function cleanEntry(input: AdminLogInput, actor: string): Record<string, unknown> {
  const out: Record<string, unknown> = { actor };
  for (const [k, v] of Object.entries(input)) if (v !== undefined) out[k] = v;
  return out;
}

export function actorName(): string {
  try {
    return localStorage.getItem("adminUser") || "admin";
  } catch {
    return "admin";
  }
}

/**
 * Writes one entry. Never throws: the change itself has already been saved,
 * and a missing log line must not make the admin think it failed. Returns
 * false when the entry could not be written, so the caller can say so.
 */
export async function logAdminAction(db: Firestore, input: AdminLogInput): Promise<boolean> {
  try {
    await addDoc(collection(db, "admin_log"), { ...cleanEntry(input, actorName()), at: serverTimestamp() });
    return true;
  } catch (e) {
    console.error("admin_log write failed", e);
    return false;
  }
}

/** Reads one stored document back. Odd or missing fields become empty. */
export function entryFromDoc(id: string, data: Record<string, unknown>): AdminLogEntry {
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const at = (data.at as { toDate?: () => Date } | undefined)?.toDate?.() ?? null;
  const kind = (str(data.kind) ?? "settings") as AdminActionKind;
  return {
    id,
    at,
    actor: str(data.actor) ?? "admin",
    kind: kind in ACTION_LABELS ? kind : "settings",
    summary: str(data.summary) ?? "",
    uid: str(data.uid),
    email: str(data.email),
    centerId: str(data.centerId),
    centerName: str(data.centerName),
    teacherId: str(data.teacherId),
    teacherName: str(data.teacherName),
    amountUZS: typeof data.amountUZS === "number" && Number.isFinite(data.amountUZS) ? data.amountUZS : undefined,
    income: data.income === true,
  };
}
