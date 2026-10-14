import { adminAuth } from '@/firebase/adminConfig';

/**
 * A learning center's invite link, from the browser (api/_lib/routes/centerInvite.ts).
 *
 * Two kinds of caller share these functions: the center portal and the admin
 * panel (staff, signed in on adminAuth) make, read and terminate the link; a
 * student opens it, signs in, and joins or leaves with their own sign-in.
 */

// ── what the server answers ──────────────────────────────────────────────

export type InviteState = 'active' | 'ended' | 'terminated';

export interface InviteJoined {
  uid: string;
  fullName: string;
  /** Milliseconds since the epoch, or null while the server is still stamping it. */
  joinedAt: number | null;
}

export interface InviteInfo {
  /** 12 characters; the link shows it in groups of four (inviteLink). */
  token: string;
  state: InviteState;
  createdAt: number;
  expiresAt: number;
  terminatedAt: number | null;
  joined: InviteJoined[];
}

export interface InviteStatus {
  invite: InviteInfo | null;
  placesUsed: number;
  placesLimit: number;
  /** Places bought on each plan, and taken on each. */
  seatPlans: { basic: number; standard: number; premium: number };
  usedByTier: { basic: number; standard: number; premium: number };
  /** The plan the next student to join is given, or null when every place is taken. */
  joinTier: 'basic' | 'standard' | 'premium' | null;
  /** The admin has not confirmed the center's payment yet, so links are off. */
  paymentPending: boolean;
  contractEnded: boolean;
  /** The server's clock when it answered, for a countdown that does not trust the browser's. */
  serverNow: number;
}

export interface PlanFacts {
  id: string;
  label: string;
  monthlyAnalyses: number;
}

/** A paid plan the student already has, which joining would replace (or, for Lifetime, leave alone). */
export interface OwnPlan extends PlanFacts {
  /** 'YYYY-MM-DD', or '' when it has no end. */
  until: string;
  lifetime: boolean;
  replaces: boolean;
}

export interface PeekMe {
  email: string;
  name: string;
  alreadyHere: boolean;
  otherCenterName: string | null;
  own: OwnPlan | null;
}

export type PeekBlock = 'ended' | 'stopped' | 'full' | 'contract';

export type Peek =
  | { state: 'unknown' }
  | {
      state: 'valid' | 'member' | PeekBlock;
      center: { name: string };
      plan: PlanFacts;
      /** The center's contract end, 'YYYY-MM-DD', or ''. */
      accessUntil: string;
      me: PeekMe | null;
      /** Seconds the link (or this browser's claim) has left; 'valid' only. */
      secondsLeft?: number;
      /** Running on the claim, past the link's own 10 minutes. */
      grace?: boolean;
      /** Proof this browser opened the link in time. Keep it and send it back. */
      claim?: string;
    };

export interface Joined {
  alreadyHere: boolean;
  centerName: string;
  plan: PlanFacts;
  accessUntil: string;
  keptOwnPlan: boolean;
}

export type Failure = { ok: false; error: string; code: string; status: number; extra: Record<string, unknown> };
export type Result<T> = ({ ok: true } & T) | Failure;

async function post<T>(body: Record<string, unknown>, idToken?: string): Promise<Result<T>> {
  try {
    const res = await fetch('/api/center-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const { error, code, ...extra } = data;
      return {
        ok: false,
        status: res.status,
        error: typeof error === 'string' ? error : 'Something went wrong. Try again.',
        code: typeof code === 'string' ? code : 'server',
        extra,
      };
    }
    return data as Result<T>;
  } catch {
    return { ok: false, status: 0, code: 'network', error: 'Could not reach the server. Check your connection and try again.', extra: {} };
  }
}

// ── center portal and admin panel ────────────────────────────────────────

async function staff<T>(body: Record<string, unknown>): Promise<Result<T>> {
  const idToken = await adminAuth.currentUser?.getIdToken().catch(() => undefined);
  if (!idToken) return { ok: false, status: 401, code: 'signin', error: 'Your session has expired. Sign in again.', extra: {} };
  return post<T>(body, idToken);
}

/** The center's current link and who joined with it. */
export const inviteStatus = (centerId: string) => staff<InviteStatus>({ action: 'status', centerId });

/** Makes a link that works for 10 minutes. The one before it stops. */
export const createInvite = (centerId: string) => staff<InviteStatus>({ action: 'create', centerId });

/** Chooses the plan new students go to ('' goes back to automatic). */
export const setJoinTier = (centerId: string, tier: string) => staff<InviteStatus>({ action: 'joinTier', centerId, tier });

/** Stops the current link before its time is up. */
export const terminateInvite = (centerId: string) => staff<InviteStatus>({ action: 'terminate', centerId });

// ── a student ────────────────────────────────────────────────────────────

/** What a link offers, whether it still works, and (signed in) what the student already has. */
export const peekInvite = (token: string, opts: { idToken?: string; claim?: string } = {}) =>
  post<Peek>({ action: 'peek', token, ...(opts.claim ? { claim: opts.claim } : {}) }, opts.idToken);

export const joinCenter = (
  token: string,
  input: { fullName: string; claim?: string; replacePlan?: boolean },
  idToken: string,
) => post<Joined>({ action: 'join', token, ...input }, idToken);

/** Leaves the center the signed-in student belongs to. They go back to the free plan. */
export const leaveCenter = (idToken: string) => post<{ left: boolean }>({ action: 'leave' }, idToken);

// ── the link itself ──────────────────────────────────────────────────────

/** `4KQ7-MX2D-9RVT`: groups of four, as it is shown and typed. */
export function groupToken(token: string): string {
  return token.match(/.{1,4}/g)?.join('-') ?? token;
}

/** The address a student opens. */
export function inviteLink(token: string): string {
  return `${window.location.origin}/join/${groupToken(token)}`;
}

/** The token in a `/join/<token>` path (what the sign-in page was asked to come back to), or null. */
export function tokenFromPath(path: string): string | null {
  const m = /^\/join\/([A-Za-z0-9-]{12,20})$/.exec(path);
  return m ? m[1] : null;
}

// ── the proof "I opened this link in time" ───────────────────────────────

// Kept in this browser so creating an account (which waits for an emailed
// code, maybe in another tab) does not lose the place if the 10 minutes run
// out meanwhile. The server signs it and ignores a forged or old one.
const CLAIM_KEY = 'wr_invite_claim';

export function savedClaim(token: string): string | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(CLAIM_KEY) ?? 'null') as { token?: string; claim?: string } | null;
    return saved?.token === token.toUpperCase().replace(/[\s-]/g, '') && typeof saved.claim === 'string' ? saved.claim : undefined;
  } catch {
    return undefined;
  }
}

export function saveClaim(token: string, claim: string): void {
  try {
    localStorage.setItem(CLAIM_KEY, JSON.stringify({ token: token.toUpperCase().replace(/[\s-]/g, ''), claim }));
  } catch { /* storage blocked: the 10 minutes still work, the grace does not */ }
}

export function forgetClaim(): void {
  try { localStorage.removeItem(CLAIM_KEY); } catch { /* nothing to forget */ }
}
