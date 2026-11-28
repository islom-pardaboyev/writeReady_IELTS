/**
 * The promo-code rules the site and the API share (no imports, so the browser
 * can load it through @shared). The Firestore side is ./promo.ts.
 */

export const PROMO_CODES = 'promo_codes';
export const REDEMPTIONS = 'redemptions';

export const CODE_PATTERN = /^[A-Z0-9]{3,20}$/;
export const MAX_PROMO_REPORTS = 20;
export const MAX_PROMO_PERCENT = 90;
/** Wrong codes a student may try in a day, so codes cannot be guessed. */
export const MAX_TRIES_PER_DAY = 10;

export type PromoKind = 'reports' | 'percent';

/**
 * Who may use a code: anyone, only students who have never paid (to win them
 * over), or only students who have paid before (to bring them back).
 */
export type PromoAudience = 'anyone' | 'new' | 'paid';

export interface PromoCode {
  kind: PromoKind;
  value: number;
  /** Uses allowed in all; null for no cap. */
  maxUses: number | null;
  uses: number;
  /** Last moment the code works (ms); null when it never ends. */
  expiresAt: number | null;
  active: boolean;
  /** Only this account may use it; null for anyone. */
  onlyUid: string | null;
  audience: PromoAudience;
}

export interface PromoDiscount {
  code: string;
  percent: number;
  at: number;
}

export type PromoProblem =
  | 'bad-code'
  | 'not-found'
  | 'off'
  | 'expired'
  | 'used-up'
  | 'not-yours'
  | 'only-new'
  | 'only-paid'
  | 'already-used'
  | 'has-discount'
  | 'too-many-tries'
  | 'no-account';

/** What the student is told, plainly. */
export const PROBLEM_TEXT: Record<PromoProblem, string> = {
  'bad-code': 'Codes are 3 to 20 letters and numbers.',
  'not-found': 'That code does not exist. Check the spelling.',
  off: 'That code is no longer active.',
  expired: 'That code has expired.',
  'used-up': 'That code has been used the most times it can be.',
  'not-yours': 'That code was made for another account.',
  'only-new': 'That code is only for students who have not bought a plan or pack before.',
  'only-paid': 'That code is only for students who have bought a plan or pack before.',
  'already-used': 'You have already used this code.',
  'has-discount': 'You already have a discount waiting. Use it on your next payment first.',
  'too-many-tries': 'Too many tries today. Try again tomorrow.',
  'no-account': 'Your account is not set up yet. Reload the page and try again.',
};

export class PromoError extends Error {
  readonly problem: PromoProblem;
  constructor(problem: PromoProblem) {
    super(PROBLEM_TEXT[problem]);
    this.problem = problem;
  }
}

/** Upper case, spaces and dashes gone; null when it cannot be a code. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.toUpperCase().replace(/[\s-]/g, '');
  return CODE_PATTERN.test(code) ? code : null;
}

/** A stored code read safely: anything odd makes it unusable rather than generous. */
export function readCode(data: Record<string, unknown> | undefined): PromoCode | null {
  if (!data) return null;
  const kind = data.kind === 'reports' || data.kind === 'percent' ? data.kind : null;
  const value = typeof data.value === 'number' && Number.isInteger(data.value) ? data.value : NaN;
  if (!kind) return null;
  const max = kind === 'reports' ? MAX_PROMO_REPORTS : MAX_PROMO_PERCENT;
  if (!(value >= 1 && value <= max)) return null;
  const maxUses = typeof data.maxUses === 'number' && Number.isInteger(data.maxUses) && data.maxUses > 0 ? data.maxUses : null;
  return {
    kind,
    value,
    maxUses,
    uses: typeof data.uses === 'number' && data.uses > 0 ? data.uses : 0,
    expiresAt: typeof data.expiresAt === 'number' && Number.isFinite(data.expiresAt) ? data.expiresAt : null,
    active: data.active === true,
    onlyUid: typeof data.onlyUid === 'string' && data.onlyUid ? data.onlyUid : null,
    audience: data.audience === 'new' || data.audience === 'paid' ? data.audience : 'anyone',
  };
}

/** Why this student cannot use this code now, or null when they can. */
export function promoProblem(
  code: PromoCode | null,
  { uid, now, redeemed, account, paidBefore = false }: {
    uid: string; now: number; redeemed: boolean; account: Record<string, unknown>;
    /** Has paid before (paidBefore() plus their pack and payment records); only read for codes with an audience. */
    paidBefore?: boolean;
  },
): PromoProblem | null {
  if (!code) return 'not-found';
  if (!code.active) return 'off';
  if (code.expiresAt !== null && now > code.expiresAt) return 'expired';
  if (code.onlyUid !== null && code.onlyUid !== uid) return 'not-yours';
  if (redeemed) return 'already-used';
  if (code.audience === 'new' && paidBefore) return 'only-new';
  if (code.audience === 'paid' && !paidBefore) return 'only-paid';
  if (code.maxUses !== null && code.uses >= code.maxUses) return 'used-up';
  if (code.kind === 'percent' && readDiscount(account.promoDiscount)) return 'has-discount';
  return null;
}

const PAID_PLANS = ['basic', 'standard', 'premium', 'custom', 'forever', 'pro'];

/**
 * What the profile alone says about having paid: a paid plan now, a plan that
 * ran out (its end date stays), a learning center's place, or the everPaid
 * mark the admin panel sets with every paid plan or pack. A plan an admin
 * switched back to Free by hand leaves no trace here, so ./promo.ts also
 * looks for pack orders and payments in the admin log.
 */
export function paidBefore(account: Record<string, unknown>): boolean {
  if (account.everPaid === true) return true;
  if (typeof account.plan === 'string' && PAID_PLANS.includes(account.plan)) return true;
  if (account.subscription === 'forever') return true;
  if (typeof account.expiresAt === 'string' && account.expiresAt) return true;
  return typeof account.centerId === 'string' && account.centerId.length > 0;
}

export function readDiscount(value: unknown): PromoDiscount | null {
  const d = value as Partial<PromoDiscount> | null | undefined;
  if (!d || typeof d.code !== 'string' || typeof d.percent !== 'number' || d.percent <= 0) return null;
  return { code: d.code, percent: d.percent, at: typeof d.at === 'number' ? d.at : 0 };
}

/** A price with the discount taken off, rounded down to 500 so'm the way the site's prices are. */
export function discounted(price: number, percent: number): number {
  return Math.floor((price * (100 - percent)) / 100 / 500) * 500;
}
