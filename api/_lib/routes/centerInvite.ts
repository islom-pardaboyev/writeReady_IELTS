import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash } from 'node:crypto';
import { getFirestore, FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import {
  initFirebase, readStaffToken, isAdminToken, isCenterToken, getStudent, type StaffToken, type StudentToken,
} from '../shared.js';
import {
  CENTER_PLANS, centerEndsAt, centerSeatPlans, contractEnded, pickJoinTier, studentLimit, tierUsage, type SeatPlans,
} from '../centerPlan.js';
import {
  INVITE_MS, centerPlanFacts, cleanName, claimIssuedAt, inviteState, joinProfileFields,
  linkVerdict, makeToken, memberContext, normalizeToken, signClaim, type Block, type InviteRecord, type OwnPlan,
} from '../centerInvite.js';

/**
 * A learning center's invite link (src/components/staff/InviteLinkPanel.tsx
 * and src/pages/JoinPage.tsx). The rules themselves are in
 * api/_lib/centerInvite.ts, which scripts/test-center-invite.ts runs offline.
 *
 * Centers used to make an account for each student (a login and a password
 * they then had to hand out). Now a center makes one link that works for 10
 * minutes, and each student joins with their own sign-in.
 *
 *   Center portal or admin (staff sign-in):
 *     POST { action: 'create', centerId }      a new link; the previous one stops
 *     POST { action: 'status', centerId }      the current link and who joined with it
 *     POST { action: 'terminate', centerId }   stops it before its time is up
 *     POST { action: 'joinTier', centerId, tier }   which plan new students go to ('' for automatic)
 *
 *   Anyone with the link:
 *     POST { action: 'peek', token, claim? }   what the link offers, and whether it still works.
 *                                              A signed-in student also gets what they have already.
 *
 *   A signed-in student:
 *     POST { action: 'join', token, claim?, fullName, replacePlan? }
 *     POST { action: 'leave' }                 leave the center; they go back to the free plan
 *
 * Invites live in `centerInvites/{token}`, which no browser can read
 * (firestore.rules has no rule for it). A center's own document points at its
 * current link (`currentInvite`), so finding it needs no index. Joining makes
 * the student's profile and the center's record of them in one transaction
 * that also counts the places, the same way api/center-student.ts did when it
 * made accounts by hand.
 */

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

const MESSAGES: Record<Block | 'unknown', string> = {
  unknown: 'This link does not work. Check that you copied all of it, or ask your teacher for a new one.',
  ended: 'This link has ended. Invite links work for 10 minutes, so ask your teacher for a new one.',
  stopped: 'Your center stopped this link. Ask your teacher for a new one.',
  full: 'This center has no free places left.',
  contract: "This center's contract has ended.",
};

const STAFF_UNPAID = 'Your payment has not been confirmed yet, so new students cannot join. Contact WriteReady once you have paid.';
const STAFF_CONTRACT_ENDED = 'Your contract has ended, so a new student would get nothing. Contact WriteReady to renew it.';

/** The secret claims are signed with: derived from the server's own key, so no new setting is needed. */
function claimSecret(): string {
  return createHash('sha256').update(`writeready-invite-claim:${process.env.FIREBASE_PRIVATE_KEY ?? ''}`).digest('hex');
}

const ms = (v: unknown): number | null => {
  const t = v as { toMillis?: () => number } | null | undefined;
  return typeof t?.toMillis === 'function' ? t.toMillis() : null;
};

function toRecord(d: Record<string, unknown>): InviteRecord {
  return {
    centerId: typeof d.centerId === 'string' ? d.centerId : '',
    createdAt: ms(d.createdAt) ?? 0,
    expiresAt: ms(d.expiresAt) ?? 0,
    terminatedAt: ms(d.terminatedAt),
  };
}

type Db = Firestore;

/**
 * What the handler reaches for: the database and the two ways of knowing who
 * is calling. The route uses the real ones; scripts/test-center-invite-flow.ts
 * hands it an in-memory database and plain tokens.
 */
export interface Deps {
  init: () => void;
  db: () => Db;
  staff: (req: VercelRequest) => Promise<StaffToken | null>;
  student: (req: VercelRequest) => Promise<StudentToken>;
}

/** The current link of a center, with who joined, for the portal. */
async function staffStatus(db: Db, centerId: string, now: number) {
  const centerRef = db.collection('learningCenters').doc(centerId);
  const centerSnap = await centerRef.get();
  if (!centerSnap.exists) throw new HttpError(404, 'center', 'Center not found.');
  const c = centerSnap.data()!;
  const studentsRef = centerRef.collection('students');
  const studentDocs = await studentsRef.get();
  const used = studentDocs.size;
  const usedByTier = tierUsage(studentDocs.docs.map((d) => d.data()), c);

  const token = typeof c.currentInvite === 'string' ? c.currentInvite : '';
  let invite: null | {
    token: string;
    state: ReturnType<typeof inviteState>;
    createdAt: number;
    expiresAt: number;
    terminatedAt: number | null;
    joined: { uid: string; fullName: string; joinedAt: number | null }[];
  } = null;

  if (token) {
    const snap = await db.collection('centerInvites').doc(token).get();
    if (snap.exists && snap.data()!.centerId === centerId) {
      const rec = toRecord(snap.data()!);
      const joinedSnap = await studentsRef.where('inviteId', '==', token).get();
      const joined = joinedSnap.docs
        .map((d) => ({ uid: d.id, fullName: String(d.data().fullName ?? ''), joinedAt: ms(d.data().addedAt) }))
        .sort((a, b) => (b.joinedAt ?? 0) - (a.joinedAt ?? 0));
      invite = { token, state: inviteState(rec, now), createdAt: rec.createdAt, expiresAt: rec.expiresAt, terminatedAt: rec.terminatedAt, joined };
    }
  }

  return {
    invite,
    placesUsed: used,
    placesLimit: studentLimit(c),
    /** Places bought on each tier, and taken on each, for the portal's tier picker. */
    seatPlans: centerSeatPlans(c),
    usedByTier,
    joinTier: pickJoinTier(c, usedByTier),
    contractEnded: contractEnded(c, new Date(now)),
    paymentPending: c.paymentStatus === 'pending',
    /** For the countdown: the portal's clock may be a little off. */
    serverNow: now,
  };
}

async function staffAllowed(deps: Deps, req: VercelRequest, centerId: string): Promise<{ uid: string }> {
  const staff = await deps.staff(req);
  if (!staff) throw new HttpError(401, 'signin', 'Your session has expired. Sign in again.');
  if (!isAdminToken(staff) && !isCenterToken(staff, centerId)) throw new HttpError(403, 'forbidden', 'Not allowed.');
  return { uid: staff.uid };
}

export function createHandler(deps: Deps) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try { deps.init(); } catch (e) {
      console.error('center-invite: Firebase init failed:', e);
      return res.status(500).json({ error: 'The server could not start. Try again in a minute.', code: 'server' });
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    const db = deps.db();

    try {
      switch (action) {
        case 'create':
        case 'status':
        case 'terminate': {
          const centerId = typeof body.centerId === 'string' ? body.centerId : '';
          if (!centerId || centerId.includes('/')) throw new HttpError(400, 'center', 'centerId is required.');
          const staff = await staffAllowed(deps, req, centerId);
          const now = Date.now();
          if (action === 'status') return res.status(200).json({ ok: true, ...(await staffStatus(db, centerId, now)) });
          if (action === 'create') {
            await createInvite(db, centerId, staff.uid, now);
            return res.status(200).json({ ok: true, ...(await staffStatus(db, centerId, Date.now())) });
          }
          await terminateInvite(db, centerId, now);
          return res.status(200).json({ ok: true, ...(await staffStatus(db, centerId, Date.now())) });
        }
        case 'joinTier': {
          // Which block of places the next students who open the link go to.
          const centerId = typeof body.centerId === 'string' ? body.centerId : '';
          if (!centerId || centerId.includes('/')) throw new HttpError(400, 'center', 'centerId is required.');
          await staffAllowed(deps, req, centerId);
          const tier = typeof body.tier === 'string' ? body.tier : '';
          if (tier && !CENTER_PLANS.includes(tier)) throw new HttpError(400, 'tier', 'Choose Basic, Standard or Premium.');
          const ref = db.collection('learningCenters').doc(centerId);
          const snap = await ref.get();
          if (!snap.exists) throw new HttpError(404, 'center', 'Center not found.');
          await ref.update({ joinTier: tier ? tier : FieldValue.delete() });
          return res.status(200).json({ ok: true, ...(await staffStatus(db, centerId, Date.now())) });
        }
        case 'peek':
          return res.status(200).json({ ok: true, ...(await peek(db, deps, req, body)) });
        case 'join':
          return res.status(200).json({ ok: true, ...(await join(db, deps, req, body)) });
        case 'leave':
          return res.status(200).json({ ok: true, ...(await leave(db, deps, req)) });
        default:
          return res.status(400).json({ error: 'Unknown action.', code: 'action' });
      }
    } catch (e) {
      if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, code: e.code, ...e.extra });
      console.error('center-invite: unexpected failure:', e);
      return res.status(500).json({ error: 'Something went wrong. Try again.', code: 'server' });
    }
  };
}

export default createHandler({ init: initFirebase, db: getFirestore, staff: readStaffToken, student: getStudent });

// ── center side ──────────────────────────────────────────────────────────

async function createInvite(db: Db, centerId: string, staffUid: string, now: number): Promise<void> {
  const centerRef = db.collection('learningCenters').doc(centerId);
  const invites = db.collection('centerInvites');
  await db.runTransaction(async (tx) => {
    const centerSnap = await tx.get(centerRef);
    if (!centerSnap.exists) throw new HttpError(404, 'center', 'Center not found.');
    const c = centerSnap.data()!;
    if (contractEnded(c, new Date(now))) throw new HttpError(409, 'contract', STAFF_CONTRACT_ENDED);
    // Prepaid: a center added by the admin but not yet paid has no links.
    // Centers from before this field have none, and count as paid.
    if (c.paymentStatus === 'pending') throw new HttpError(409, 'unpaid', STAFF_UNPAID);
    const limit = studentLimit(c);
    const studentDocs = await tx.get(centerRef.collection('students'));
    const used = studentDocs.size;
    const usedByTier = tierUsage(studentDocs.docs.map((d) => d.data()), c);
    if (used >= limit || pickJoinTier(c, usedByTier) === null) {
      throw new HttpError(409, 'full', `You have used all ${limit} student places. Remove a student or contact WriteReady for more places.`);
    }

    const previous = typeof c.currentInvite === 'string' ? c.currentInvite : '';
    const previousSnap = previous ? await tx.get(invites.doc(previous)) : null;
    const token = makeToken();
    const ref = invites.doc(token);
    if ((await tx.get(ref)).exists) throw new HttpError(500, 'server', 'Could not make a link. Try again.');

    // One live link per center: making a new one stops the old one.
    if (previousSnap?.exists && previousSnap.data()!.terminatedAt == null) {
      tx.update(previousSnap.ref, { terminatedAt: Timestamp.fromMillis(now), endedReason: 'replaced' });
    }
    tx.set(ref, {
      centerId,
      createdBy: staffUid,
      createdAt: Timestamp.fromMillis(now),
      expiresAt: Timestamp.fromMillis(now + INVITE_MS),
      terminatedAt: null,
      endedReason: null,
      joinedCount: 0,
    });
    tx.update(centerRef, { currentInvite: token });
  });
}

async function terminateInvite(db: Db, centerId: string, now: number): Promise<void> {
  const centerRef = db.collection('learningCenters').doc(centerId);
  await db.runTransaction(async (tx) => {
    const centerSnap = await tx.get(centerRef);
    if (!centerSnap.exists) throw new HttpError(404, 'center', 'Center not found.');
    const token = typeof centerSnap.data()!.currentInvite === 'string' ? (centerSnap.data()!.currentInvite as string) : '';
    const snap = token ? await tx.get(db.collection('centerInvites').doc(token)) : null;
    if (!snap?.exists || snap.data()!.centerId !== centerId) {
      throw new HttpError(409, 'none', 'There is no link to terminate.');
    }
    const rec = toRecord(snap.data()!);
    if (inviteState(rec, now) !== 'active') throw new HttpError(409, 'none', 'This link has already ended.');
    tx.update(snap.ref, { terminatedAt: Timestamp.fromMillis(now), endedReason: 'terminated' });
  });
}

// ── student side ─────────────────────────────────────────────────────────

/** The signed-in student of a request, or null when there is none (the link page is open to everyone). */
async function optionalStudent(deps: Deps, req: VercelRequest): Promise<StudentToken | null> {
  if (!(req.headers.authorization ?? '').startsWith('Bearer ')) return null;
  try {
    const s = await deps.student(req);
    return s.isStaff ? null : s;
  } catch {
    return null;
  }
}

async function peek(db: Db, deps: Deps, req: VercelRequest, body: Record<string, unknown>) {
  const token = normalizeToken(body.token);
  if (!token) return { state: 'unknown' as const };
  const inviteSnap = await db.collection('centerInvites').doc(token).get();
  if (!inviteSnap.exists) return { state: 'unknown' as const };
  const invite = toRecord(inviteSnap.data()!);
  const centerRef = db.collection('learningCenters').doc(invite.centerId);
  const centerSnap = await centerRef.get();
  if (!centerSnap.exists) return { state: 'unknown' as const };
  const c = centerSnap.data()!;
  const studentDocs = await centerRef.collection('students').get();
  const used = studentDocs.size;
  const usedByTier: SeatPlans = tierUsage(studentDocs.docs.map((d) => d.data()), c);

  const now = Date.now();
  const secret = claimSecret();
  const claimAt = claimIssuedAt(secret, token, body.claim);

  const student = await optionalStudent(deps, req);
  let me: null | { email: string; name: string; alreadyHere: boolean; otherCenterName: string | null; own: OwnPlan | null } = null;
  if (student) {
    const userSnap = await db.collection('users').doc(student.uid).get();
    const m = memberContext(userSnap.exists ? userSnap.data()! : null, invite.centerId);
    me = { email: student.email, name: student.name, alreadyHere: m.alreadyHere, otherCenterName: m.otherCenterName, own: m.own };
  }

  const verdict = linkVerdict({ invite, center: c, used, usedByTier, now, claimIssuedAt: claimAt });
  const base = {
    center: { name: typeof c.name === 'string' && c.name ? c.name : 'Your learning center' },
    plan: centerPlanFacts(c, pickJoinTier(c, usedByTier)),
    accessUntil: centerEndsAt(c),
    me,
  };
  // Someone already in the center is told so, whatever state the link is in.
  if (me?.alreadyHere) return { state: 'member' as const, ...base };
  if (verdict.ok === false) return { state: verdict.block, ...base };

  // Opened in time: the browser keeps this proof for 15 more minutes, so
  // waiting for the emailed code at minute 9 does not lose the place.
  const issuedNow = claimAt === null && now < invite.expiresAt;
  const claim = claimAt !== null ? (body.claim as string) : issuedNow ? signClaim(secret, token, now) : undefined;
  return { state: 'valid' as const, ...base, secondsLeft: verdict.secondsLeft, grace: verdict.grace, claim };
}

async function join(db: Db, deps: Deps, req: VercelRequest, body: Record<string, unknown>) {
  let student: StudentToken;
  try { student = await deps.student(req); } catch {
    throw new HttpError(401, 'signin', 'Please sign in again.');
  }
  if (student.isStaff) throw new HttpError(403, 'forbidden', 'Staff accounts cannot join a center as a student.');

  const token = normalizeToken(body.token);
  if (!token) throw new HttpError(404, 'unknown', MESSAGES.unknown);
  const name = cleanName(body.fullName);
  if (!name) throw new HttpError(400, 'name', 'Enter your full name, 2 to 100 characters.');
  const replacePlan = body.replacePlan === true;
  const claimAt = claimIssuedAt(claimSecret(), token, body.claim);

  const inviteRef = db.collection('centerInvites').doc(token);
  const userRef = db.collection('users').doc(student.uid);

  return db.runTransaction(async (tx) => {
    const inviteSnap = await tx.get(inviteRef);
    if (!inviteSnap.exists) throw new HttpError(404, 'unknown', MESSAGES.unknown);
    const invite = toRecord(inviteSnap.data()!);
    const centerRef = db.collection('learningCenters').doc(invite.centerId);
    const studentsRef = centerRef.collection('students');
    const [centerSnap, userSnap, studentsSnap] = await Promise.all([tx.get(centerRef), tx.get(userRef), tx.get(studentsRef)]);
    if (!centerSnap.exists) throw new HttpError(404, 'unknown', MESSAGES.unknown);
    const c = centerSnap.data()!;
    const centerName = typeof c.name === 'string' && c.name ? c.name : 'your learning center';
    const user = userSnap.exists ? userSnap.data()! : null;
    const member = memberContext(user, invite.centerId);

    // Already in: joining twice (a double tap, a second tab) changes nothing.
    if (member.alreadyHere) return { alreadyHere: true, centerName, plan: centerPlanFacts(c), accessUntil: centerEndsAt(c), keptOwnPlan: false };

    const usedByTier = tierUsage(studentsSnap.docs.map((d) => d.data()), c);
    const verdict = linkVerdict({ invite, center: c, used: studentsSnap.size, usedByTier, now: Date.now(), claimIssuedAt: claimAt });
    if (verdict.ok === false) {
      const message = verdict.block === 'full' ? `${centerName} has no free places left.`
        : verdict.block === 'contract' ? `${centerName}'s contract has ended.`
        : MESSAGES[verdict.block];
      throw new HttpError(409, verdict.block, message, { centerName });
    }
    if (member.otherCenterName) {
      throw new HttpError(409, 'other_center', `Your account already belongs to ${member.otherCenterName}. Leave it first in My Account, then open this link again.`, { centerName, otherCenterName: member.otherCenterName });
    }
    if (member.own?.replaces && !replacePlan) {
      throw new HttpError(409, 'needs_confirm', 'You have a paid plan. Joining replaces it, so confirm first.', { centerName, own: member.own });
    }

    const keepOwn = member.own?.lifetime === true;
    // The verdict above only passes while some tier has a free place.
    const tier = pickJoinTier(c, usedByTier) ?? centerPlanFacts(c).id;
    tx.set(userRef, {
      ...joinProfileFields(c, invite.centerId, name, keepOwn, tier),
      joinedCenterAt: FieldValue.serverTimestamp(),
      // A profile that was not written yet (the first sign-in is still saving it).
      ...(user ? {} : { email: student.email, createdAt: FieldValue.serverTimestamp() }),
    }, { merge: true });
    // The center's own record of them. No login or password: they sign in
    // with their own email.
    tx.set(studentsRef.doc(student.uid), {
      fullName: name,
      uid: student.uid,
      email: student.email,
      addedAt: FieldValue.serverTimestamp(),
      joinedVia: 'link',
      inviteId: token,
      // The block of places this student sits in: the center can move them (api/center-student.ts, setTier).
      plan: tier,
    });
    // Every join writes the center's record, so two joins at once run one
    // after the other and the second counts the first (as when accounts were
    // made by hand, api/center-student.ts).
    tx.update(centerRef, { studentsChangedAt: FieldValue.serverTimestamp() });
    tx.update(inviteRef, { joinedCount: FieldValue.increment(1) });

    return {
      alreadyHere: false,
      centerName,
      plan: keepOwn && member.own ? { id: member.own.id, label: member.own.label, monthlyAnalyses: member.own.monthlyAnalyses } : centerPlanFacts(c, tier),
      accessUntil: keepOwn ? '' : centerEndsAt(c),
      keptOwnPlan: keepOwn,
    };
  });
}

async function leave(db: Db, deps: Deps, req: VercelRequest) {
  let student: StudentToken;
  try { student = await deps.student(req); } catch {
    throw new HttpError(401, 'signin', 'Please sign in again.');
  }
  if (student.isStaff) throw new HttpError(403, 'forbidden', 'Not allowed.');
  const userRef = db.collection('users').doc(student.uid);

  return db.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    const centerId = userSnap.exists && typeof userSnap.data()!.centerId === 'string' ? (userSnap.data()!.centerId as string) : '';
    if (!centerId) return { left: false };

    const centerRef = db.collection('learningCenters').doc(centerId);
    const studentsRef = centerRef.collection('students');
    // New students use their uid as the record's id; older ones carry it in a field.
    const byId = await tx.get(studentsRef.doc(student.uid));
    const records = byId.exists ? [byId.ref] : (await tx.get(studentsRef.where('uid', '==', student.uid))).docs.map((d) => d.ref);
    const centerSnap = await tx.get(centerRef);

    const u = userSnap.data()!;
    const ownLifetime = u.plan === 'forever' || u.subscription === 'forever';
    // The account stays, with its history, as an ordinary free account. A
    // lifetime plan they bought themselves is theirs to keep.
    tx.update(userRef, {
      ...(ownLifetime ? {} : { plan: 'free', expiresAt: '', subscriptionExpiresAt: null }),
      centerId: FieldValue.delete(),
      centerName: FieldValue.delete(),
    });
    for (const ref of records) tx.delete(ref);
    if (centerSnap.exists) tx.update(centerRef, { studentsChangedAt: FieldValue.serverTimestamp() });
    return { left: true };
  });
}

