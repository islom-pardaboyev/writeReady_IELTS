import { doc, getDoc, increment, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/firebase/config";
import { countWords, MIN_WORDS } from "@/lib/wordCount";
import { localDayKey } from "@/lib/dashboardStats";
import type { WrittenQuestions } from "@/lib/questionPool";

// The dashboard's day streak counts the days a student wrote. A checked essay
// leaves a report behind, but a Free student gets one check a month, so a
// report alone could never make a streak longer than a day. Finishing an
// essay (saving its PDF) counts too, and is recorded here: one document per
// student, activity/{uid}, holding essays finished per local day,
// { days: { "2026-09-28": 2 } }. The dashboard reads it with the reports.

interface FinishedTask {
  taskNum: 1 | 2;
  answer: string;
  /** The bank question it answers; absent for a student's own question (Relax). */
  questionId?: string;
}

// Answers already counted in this visit, so pressing Finish twice on the same
// essay counts it once.
const counted = new Set<string>();

/**
 * Counts the essays a student just saved towards their streak. Only answers
 * that reach the task's minimum (150 words for Task 1, 250 for Task 2) count,
 * so an empty page cannot keep a streak alive. Never throws and never delays
 * the PDF: a failed write only means that day is missing from the streak.
 */
export function recordFinishedEssays(uid: string | undefined, tasks: FinishedTask[]): void {
  if (!uid) return;
  const freshTasks = tasks
    .filter((t) => countWords(t.answer) >= MIN_WORDS[t.taskNum])
    .map((t) => ({ t, key: `${uid}:${t.taskNum}:${t.answer.trim()}` }))
    .filter(({ key }) => !counted.has(key));
  const fresh = freshTasks.map(({ key }) => key);
  if (fresh.length === 0) return;

  recordWrittenQuestions(
    uid,
    freshTasks.flatMap(({ t }) => (t.questionId && isBankId(t.questionId) ? [t.questionId] : [])),
  );

  fresh.forEach((key) => counted.add(key));
  setDoc(
    doc(db, "activity", uid),
    { days: { [localDayKey(new Date())]: increment(fresh.length) }, updatedAt: serverTimestamp() },
    { merge: true },
  ).catch((err) => {
    fresh.forEach((key) => counted.delete(key));
    console.error("Could not record the finished essay for the streak:", err);
  });
}

// ── Questions a student has written ───────────────────────────────────────
//
// So the writing pages stop handing a student a question they already wrote
// (src/lib/questionPool.ts), activity/{uid} also keeps
// { written: { <question id>: <ms> } }, and a copy in this browser answers
// at once and covers a write that failed. Each finish also adds one to
// question_stats/{question id}, the "written N times" in Admin → Prompts.
// Both are separate writes from the streak, so a refusal here never costs
// the student their streak day.

/** Ids from WriteReady Reports ("rq_…") or a student's own question are not bank questions. */
const isBankId = (id: string) => /^[A-Za-z0-9]{10,40}$/.test(id);

const localKey = (uid: string) => `writeready.written.${uid}`;

function readLocal(uid: string): WrittenQuestions {
  try {
    const raw = JSON.parse(localStorage.getItem(localKey(uid)) ?? "{}");
    return raw && typeof raw === "object" ? (raw as WrittenQuestions) : {};
  } catch {
    return {};
  }
}

function writeLocal(uid: string, written: WrittenQuestions): void {
  try {
    localStorage.setItem(localKey(uid), JSON.stringify(written));
  } catch {
    /* storage full or blocked: the account copy still has it */
  }
}

function recordWrittenQuestions(uid: string, ids: string[]): void {
  if (ids.length === 0) return;
  const now = Date.now();
  const added = Object.fromEntries(ids.map((id) => [id, now]));
  writeLocal(uid, { ...readLocal(uid), ...added });
  setDoc(doc(db, "activity", uid), { written: added }, { merge: true }).catch((err) =>
    console.error("Could not save which question was written:", err),
  );
  for (const id of ids) {
    setDoc(doc(db, "question_stats", id), { count: increment(1), lastAt: serverTimestamp() }, { merge: true }).catch((err) =>
      console.error("Could not count the written question:", err),
    );
  }
}

/**
 * The questions this student has written, from their account and this
 * browser together. Never throws: with nothing known, every question counts
 * as unwritten.
 */
export async function loadWrittenQuestions(uid: string | undefined): Promise<WrittenQuestions> {
  if (!uid) return {};
  const local = readLocal(uid);
  try {
    const snap = await getDoc(doc(db, "activity", uid));
    const remote = snap.exists() ? snap.data().written : undefined;
    const merged: WrittenQuestions = { ...local };
    if (remote && typeof remote === "object") {
      for (const [id, at] of Object.entries(remote as Record<string, unknown>)) {
        if (typeof at === "number" && !(merged[id] >= at)) merged[id] = at;
      }
    }
    writeLocal(uid, merged);
    return merged;
  } catch {
    return local;
  }
}
