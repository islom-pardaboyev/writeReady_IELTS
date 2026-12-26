import { readDiscount } from '@shared/promoRules';
import { isBorderId } from '@shared/avatarUnlock';
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  getCountFromServer,
  query,
  orderBy,
  limit,
  where,
  serverTimestamp,
  Timestamp,
  writeBatch,
  type Firestore, updateDoc,
} from 'firebase/firestore';
import { db } from './config';
import { customAnalysesOf, effectivePlan, monthlyLimitOf } from '../lib/plans';
import { nextRenewal, planCycle, usedThisCycle } from '@shared/planCycle';
import type { UsageRecord, UserProfile } from '../types';
import { readGoal } from '../lib/studyGoal';

function toDate(val: unknown): Date {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  // Plan end dates are stored as "YYYY-MM-DD" text. Falling through to "now"
  // made every "Access until" line show today's date.
  if (typeof val === 'string') {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const d = snap.data();
  const subscription: string = d.subscription ?? '';
  const centerId: string | undefined = typeof d.centerId === 'string' ? d.centerId : undefined;
  const expiresAt: string = d.expiresAt ?? '';

  // One rule for what the stored fields really grant — see src/lib/plans.ts.
  // It translates the legacy "pro" plan, honours a lifetime `subscription`,
  // and drops a plan whose end date has passed back to free. A learning-center
  // student carries their center's plan and the center's contract end date, so
  // they follow the same rule: when the contract ends, so does their plan.
  const plan = effectivePlan(d);

  return {
    uid,
    email: d.email,
    plan,
    subscription,
    subscriptionExpiresAt: expiresAt ? toDate(expiresAt) : null,
    createdAt: toDate(d.createdAt),
    bonusAnalyses: typeof d.bonusAnalyses === 'number' ? d.bonusAnalyses : 0,
    customAnalyses: plan === 'custom' ? customAnalysesOf(d) ?? undefined : undefined,
    freeUsage: d.freeUsage && typeof d.freeUsage === 'object'
      ? { at: d.freeUsage.at }
      : undefined,
    bonusReportAt: typeof d.bonusReportAt === 'number' ? d.bonusReportAt : undefined,
    notification: typeof d.notification === 'string' ? d.notification : '',
    centerId,
    centerName: typeof d.centerName === 'string' ? d.centerName : undefined,
    studentLogin: typeof d.studentLogin === 'string' ? d.studentLogin : undefined,
    balanceUZS: typeof d.balanceUZS === 'number' ? d.balanceUZS : 0,
    promoDiscount: readDiscount(d.promoDiscount) ?? undefined,
    goal: readGoal(d.goal),
    avatarId: typeof d.avatarId === 'string' ? d.avatarId : undefined,
    borderId: isBorderId(d.borderId) ? d.borderId : undefined,
    usage: usageOf(uid, d),
  };
}

/**
 * The same plan rules the server applies in api/pre-check.ts, so the number on
 * screen matches the number the student actually gets. A learning-center
 * student carries their center's plan and end date. The month is the plan's
 * own, from its end date (api/_lib/planCycle.ts).
 */
function usageOf(uid: string, d: Record<string, unknown>): UsageRecord {
  const expiresAt = d.expiresAt as string | undefined;
  const limit = monthlyLimitOf(d);
  return {
    uid,
    cycleKey: planCycle(expiresAt).key,
    count: usedThisCycle(d.usage as Parameters<typeof usedThisCycle>[0], expiresAt),
    limit,
    renewsAt: limit > 0 ? nextRenewal(expiresAt) : null,
    updatedAt: new Date(),
  };
}

export async function createUserProfile(uid: string, email: string): Promise<void> {
  // Don't overwrite existing profiles (e.g. learning center students already set up their doc)
  const existing = await getDoc(doc(db, 'users', uid));
  if (existing.exists()) return;
  await setDoc(doc(db, 'users', uid), {
    email,
    plan: 'free',
    subscriptionExpiresAt: null,
    createdAt: serverTimestamp(),
    notification: '🎁 Welcome! You get 1 free full AI report every 30 days. Give it a try!',
  });
}

/**
 * The avatar a student picked (src/lib/avatars.ts). Null, their Google photo or
 * initials, is saved as '' so that signing in does not give them a random one.
 */
export async function saveAvatarId(uid: string, id: string | null): Promise<void> {
  await updateDoc(doc(db, 'users', uid), { avatarId: id ?? '' });
}

// Wipes every Firestore record tied to a user (profile, feedback reports,
// saved reports, score-card verifications, submissions,
// notifications). A deleted verification makes its QR code read "not found".
// Score locks (score_locks) hold no account id, only the bands an exact text
// earned, so they stay. Does NOT remove the
// Firebase Auth account itself — that needs a server-side Admin SDK call,
// which this project doesn't have; the admin panel only has Firestore access.
// Takes an optional Firestore instance so the admin panel (which runs under
// its own isolated Firebase app/auth session, see adminConfig.ts) can pass its
// own `adminDb` instead of the main site's `db`.
export async function deleteUserAccount(uid: string, dbInstance: Firestore = db): Promise<void> {
  const uidFilteredCollections = ['feedback_reports', 'saved_reports', 'report_archive', 'score_verifications', 'submissions', 'humanReviews'];
  // Everything that goes with the account is found first, then deleted 400 at
  // a time in batches (one request each), not one request per document.
  const found = await Promise.all([
    ...uidFilteredCollections.map((col) => getDocs(query(collection(dbInstance, col), where('uid', '==', uid)))),
    getDocs(collection(dbInstance, 'notifications', uid, 'items')),
  ]);
  const refs = [
    ...found.flatMap((snap) => snap.docs.map((d) => d.ref)),
    // Photos students uploaded before the upload was removed; kept so they go with the account.
    doc(dbInstance, 'profile_photos', uid),
  ];
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(dbInstance);
    for (const ref of refs.slice(i, i + 400)) batch.delete(ref);
    await batch.commit();
  }

  // The profile goes last, so a failure above leaves it to try again from.
  await deleteDoc(doc(dbInstance, 'users', uid));
}

// Returns issues from the last N feedback reports (for error-pattern tracking)
export async function getFeedbackReportHistory(uid: string, n = 5): Promise<string[][]> {
  const q = query(
    collection(db, 'feedback_reports'),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(n)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => (d.data().issues as string[]) ?? []);
}

export interface FeedbackReport {
  id: string;
  taskType: string;
  topic: string;
  scores: Record<string, number>;
  createdAt: Date | null;
}

// The newest n reports, oldest first, for the dashboard progress chart. Capped
// because every report is one Firestore read on every dashboard visit, and a
// chart with more points than this is too crowded to read anyway.
export async function getProgressReports(uid: string, n = 30): Promise<FeedbackReport[]> {
  const q = query(
    collection(db, 'feedback_reports'),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(n)
  );
  const snap = await getDocs(q);
  return snap.docs.reverse().map((d) => {
    const data = d.data();
    return {
      id: d.id,
      taskType: data.taskType ?? 'task2',
      topic: data.topic ?? 'General',
      scores: data.scores ?? {},
      createdAt: toDate(data.createdAt),
    };
  });
}

// Every report the student has ever had, for the dashboard's "Essays checked".
// A count query costs one read however many reports there are.
export async function countFeedbackReports(uid: string): Promise<number> {
  const snap = await getCountFromServer(query(collection(db, 'feedback_reports'), where('uid', '==', uid)));
  return snap.data().count;
}

// Essays finished per local day, for the dashboard streak (written by
// src/lib/activity.ts). Empty when the student has none, or the read fails:
// the streak then falls back to checked reports alone.
export async function getActivityDays(uid: string): Promise<Record<string, number>> {
  try {
    const snap = await getDoc(doc(db, 'activity', uid));
    const days = snap.exists() ? snap.data().days : null;
    return days && typeof days === 'object' ? (days as Record<string, number>) : {};
  } catch (err) {
    console.error('Could not load writing activity:', err);
    return {};
  }
}

export type AnnouncementCategory = 'announcement' | 'update' | 'maintenance' | 'tip' | 'offer';

export interface Announcement {
  id: string;
  title: string;
  text: string;
  category: AnnouncementCategory;
  link?: string;
  linkLabel?: string;
  createdAt: Date | null;
  active: boolean;
}

// Every announcement the admin has switched on, newest first. Only the active
// ones are asked for: reading the newest 50 and dropping the switched-off ones
// here cost a read for each of those too. Sorted here rather than in the
// query, so it needs no composite index.
export async function getActiveAnnouncements(): Promise<Announcement[]> {
  const q = query(
    collection(db, 'announcements'),
    where('active', '==', true),
    limit(50)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: data.title ?? '',
        text: data.text ?? '',
        category: data.category ?? 'announcement',
        link: data.link ?? '',
        linkLabel: data.linkLabel ?? '',
        createdAt: toDate(data.createdAt),
        active: true,
      };
    })
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}
