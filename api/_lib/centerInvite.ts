import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { PLAN_LIMITS, resolvePaidStatus } from './shared.js';
import {
  type CenterData, type SeatPlans, centerEndsAt, centerPlan, contractEnded, pickJoinTier, studentExpiry, studentLimit,
} from './centerPlan.js';

/**
 * The rules of a learning center's invite link, with no database in them so
 * scripts/test-center-invite.ts can run every one offline.
 * api/_lib/routes/centerInvite.ts reads and writes Firestore around them.
 *
 * A center makes a link that works for 10 minutes. Anyone who opens it and
 * signs in joins the center (a place, the center's plan) until the time runs
 * out, the center terminates it, or the places are gone. A student who opened
 * it in time keeps 15 minutes to finish signing up (a claim), because
 * creating an account means waiting for an emailed code.
 */

export const INVITE_MS = 10 * 60_000;
/** How long after opening a link in time a student has to finish joining. */
export const CLAIM_GRACE_MS = 15 * 60_000;

// No I, L, O, 0 or 1: a link read out in a class or typed from a screen.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const TOKEN_LENGTH = 12;

/** A new link's secret: 12 characters (about 59 bits), picked with the system's random source. */
export function makeToken(pick: (max: number) => number = (max) => randomInt(max)): string {
  let out = '';
  for (let i = 0; i < TOKEN_LENGTH; i++) out += ALPHABET[pick(ALPHABET.length)];
  return out;
}

/** The token as stored, from what arrived (any case, with or without dashes), or null when it cannot be one. */
export function normalizeToken(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 40) return null;
  const t = raw.toUpperCase().replace(/[\s-]/g, '');
  if (t.length !== TOKEN_LENGTH) return null;
  for (const ch of t) if (!ALPHABET.includes(ch)) return null;
  return t;
}

/** `4KQ7-MX2D-9RVT`: how a token is shown and put in the link. */
export function groupToken(token: string): string {
  return token.match(/.{1,4}/g)?.join('-') ?? token;
}

// ── claims: "this browser opened the link in time" ───────────────────────

/** `<issuedAt>.<signature>`, signed with a secret only the server holds. */
export function signClaim(secret: string, token: string, issuedAt: number): string {
  const mac = createHmac('sha256', secret).update(`${token}.${issuedAt}`).digest('hex');
  return `${issuedAt}.${mac}`;
}

/** When the claim was issued, or null when it is missing, forged, or for another link. */
export function claimIssuedAt(secret: string, token: string, claim: unknown): number | null {
  if (typeof claim !== 'string' || claim.length > 100) return null;
  const m = /^(\d{10,15})\.([0-9a-f]{64})$/.exec(claim);
  if (!m) return null;
  const issuedAt = Number(m[1]);
  const expected = createHmac('sha256', secret).update(`${token}.${issuedAt}`).digest();
  const given = Buffer.from(m[2], 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return issuedAt;
}

// ── the link's own state ─────────────────────────────────────────────────

export interface InviteRecord {
  centerId: string;
  /** Milliseconds since the epoch. */
  createdAt: number;
  expiresAt: number;
  /** Set when the center terminated the link, or made a new one over it. */
  terminatedAt: number | null;
}

export type InviteState = 'active' | 'ended' | 'terminated';

export function inviteState(inv: InviteRecord, now: number): InviteState {
  if (inv.terminatedAt !== null) return 'terminated';
  return now < inv.expiresAt ? 'active' : 'ended';
}

// ── what a student is offered ────────────────────────────────────────────

export const PLAN_LABEL: Record<string, string> = {
  free: 'Free', basic: 'Basic', standard: 'Standard', premium: 'Premium', custom: 'Customizable', forever: 'Lifetime',
};

export interface PlanFacts {
  id: string;
  label: string;
  monthlyAnalyses: number;
}

/** The plan a center's students get, as the join page shows it. `tier` is the one a student was given, when the center sells several. */
export function centerPlanFacts(c: CenterData, tier?: string | null): PlanFacts {
  const id = tier ?? centerPlan(c);
  return { id, label: PLAN_LABEL[id] ?? id, monthlyAnalyses: PLAN_LIMITS[id] ?? 0 };
}

export interface OwnPlan extends PlanFacts {
  /** 'YYYY-MM-DD' of the paid plan's last day, or '' when it has none. */
  until: string;
  lifetime: boolean;
  /** Joining would replace this plan, so the student must agree first. */
  replaces: boolean;
}

export interface MemberContext {
  /** Already a student of this very center. */
  alreadyHere: boolean;
  /** The name of the other center they belong to, or null. */
  otherCenterName: string | null;
  /** A paid plan they have, or null when they are on the free plan. */
  own: OwnPlan | null;
}

function dateOnly(v: unknown): string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '';
}

/** What an account already has, read from its user document (null for a profile not written yet). */
export function memberContext(user: Record<string, unknown> | null, centerId: string): MemberContext {
  if (!user) return { alreadyHere: false, otherCenterName: null, own: null };
  const inCenter = typeof user.centerId === 'string' ? user.centerId : '';
  if (inCenter === centerId) return { alreadyHere: true, otherCenterName: null, own: null };
  if (inCenter) {
    const name = typeof user.centerName === 'string' && user.centerName ? user.centerName : 'another learning center';
    return { alreadyHere: false, otherCenterName: name, own: null };
  }
  const paid = resolvePaidStatus(user);
  if (paid.plan === 'forever') {
    return { alreadyHere: false, otherCenterName: null, own: { id: 'forever', label: PLAN_LABEL.forever, monthlyAnalyses: PLAN_LIMITS.forever, until: '', lifetime: true, replaces: false } };
  }
  if (paid.isPaidPlan) {
    return {
      alreadyHere: false,
      otherCenterName: null,
      own: { id: paid.plan, label: PLAN_LABEL[paid.plan] ?? paid.plan, monthlyAnalyses: paid.monthlyLimit, until: dateOnly(user.expiresAt), lifetime: false, replaces: true },
    };
  }
  return { alreadyHere: false, otherCenterName: null, own: null };
}

// ── can the link be used right now? ──────────────────────────────────────

/** Why a link cannot be used. 'stopped' is the center terminating it or making a new one. */
export type Block = 'ended' | 'stopped' | 'full' | 'contract';

export type Verdict =
  | { ok: true; /** Seconds the link, or this student's claim, has left. */ secondsLeft: number; /** Running on a claim, past the link's own 10 minutes. */ grace: boolean }
  | { ok: false; block: Block };

export function linkVerdict(a: {
  invite: InviteRecord;
  center: CenterData;
  /** Places taken now: the center's student records. */
  used: number;
  /** Places taken on each tier. When given, a link only works while some tier has a free place. */
  usedByTier?: SeatPlans;
  now: number;
  /** When this browser's claim was issued, from claimIssuedAt(); null when it has none. */
  claimIssuedAt: number | null;
}): Verdict {
  const { invite, center, used, now } = a;
  if (invite.terminatedAt !== null) return { ok: false, block: 'stopped' };

  let secondsLeft = 0;
  let grace = false;
  if (now < invite.expiresAt) {
    secondsLeft = Math.ceil((invite.expiresAt - now) / 1000);
  } else if (a.claimIssuedAt !== null && a.claimIssuedAt < invite.expiresAt && now <= a.claimIssuedAt + CLAIM_GRACE_MS) {
    secondsLeft = Math.ceil((a.claimIssuedAt + CLAIM_GRACE_MS - now) / 1000);
    grace = true;
  } else {
    return { ok: false, block: 'ended' };
  }

  if (contractEnded(center, new Date(now))) return { ok: false, block: 'contract' };
  if (used >= studentLimit(center)) return { ok: false, block: 'full' };
  if (a.usedByTier && pickJoinTier(center, a.usedByTier) === null) return { ok: false, block: 'full' };
  return { ok: true, secondsLeft, grace };
}

// ── what joining writes ──────────────────────────────────────────────────

/** A name as the center will see it: single spaces, no control characters, 2 to 100 characters. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // Control characters (line breaks, tabs, NUL) become spaces.
  const name = Array.from(raw, (ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? ' ' : ch)).join('').replace(/\s+/g, ' ').trim();
  return name.length >= 2 && name.length <= 100 ? name : null;
}

/**
 * The fields joining writes on the student's profile. A lifetime plan is kept
 * as it is (the center's plan would be a downgrade, the same rule as
 * applyPlanToStudents in src/pages/writing/admin/CentersSection.tsx), so only
 * the center's name goes on it.
 */
export function joinProfileFields(center: CenterData, centerId: string, name: string, keepOwnPlan: boolean, tier?: string | null) {
  const ends = centerEndsAt(center);
  return {
    fullName: name,
    centerId,
    centerName: typeof center.name === 'string' && center.name ? center.name : 'Center',
    ...(keepOwnPlan ? {} : { plan: tier ?? centerPlan(center), expiresAt: studentExpiry(center), subscriptionExpiresAt: ends || null }),
  };
}
