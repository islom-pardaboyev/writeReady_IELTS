import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import type { UserProfile } from '../types';
import { daysBetween, type StudyGoal } from '@shared/studyGoal';

/**
 * The student's goal, asked in two short steps after sign-up (/welcome,
 * src/pages/WelcomePage.tsx): the band they need and when their exam is. The
 * dashboard measures them against it. Kept on users/{uid} as `goal`, which
 * firestore.rules lets the student write and nothing else with it.
 */
export { TARGET_BANDS, readGoal, targetBandValue, type TargetBand, type StudyGoal } from '@shared/studyGoal';

/** Accounts made from this day on are asked; older students are never interrupted. */
const ASK_SINCE = new Date('2026-12-05T00:00:00+05:00').getTime();

const localKey = (uid: string) => `wr-goal-${uid}`;

/**
 * True when this student still has the two welcome steps to see: a new
 * account (not a learning centre's) with no goal yet. A goal saved only in this
 * browser (the save to the server failed) counts as done, so a failure can
 * never send them round in a loop.
 */
export function needsGoal(profile: UserProfile | null): boolean {
  if (!profile || profile.goal || profile.centerId) return false;
  const created = profile.createdAt instanceof Date ? profile.createdAt.getTime() : NaN;
  if (!(created >= ASK_SINCE)) return false;
  try {
    if (localStorage.getItem(localKey(profile.uid))) return false;
  } catch {
    /* storage blocked: ask; the save below still ends it */
  }
  return true;
}

/** Saves the goal (a skip too). Remembered in this browser first, so a failed save does not ask again. */
export async function saveGoal(uid: string, goal: StudyGoal): Promise<void> {
  try {
    localStorage.setItem(localKey(uid), JSON.stringify(goal));
  } catch {
    /* fine: the server copy is the real one */
  }
  await updateDoc(doc(db, 'users', uid), { goal });
}

/** Whole days from today (Tashkent's calendar day in the browser) to the exam; null when unknown or past. */
export function daysToExam(examDate: string | null, now = new Date()): number | null {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return daysBetween(today, examDate);
}

/**
 * Time left until the exam day begins in the browser's own time (only the date
 * is stored, not the hour). Null once that moment has passed.
 */
export function timeToExam(examDate: string, now = Date.now()): { days: number; hours: number; minutes: number } | null {
  const left = Date.parse(`${examDate}T00:00:00`) - now;
  if (!(left > 0)) return null;
  const total = Math.floor(left / 60_000);
  return { days: Math.floor(total / 1440), hours: Math.floor(total / 60) % 24, minutes: total % 60 };
}
