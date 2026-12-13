import { collection, doc, getDocs, updateDoc, writeBatch, type Firestore, type QueryDocumentSnapshot } from "firebase/firestore";
import { loadFlags, writeFlags } from "@/lib/flags";
import { bumpPromptsVersion } from "@/lib/promptCache";
import { ACTIVE_LIMIT_FLAG, overLimit, readActiveLimit } from "@shared/questionPoolRules";

/**
 * Admin → Prompts: the archive, the lock and the limit on active questions.
 * The rules themselves are in api/_lib/questionPoolRules.ts.
 */

export const PROMPT_COLLECTION = { 1: "task1_reports", 2: "task2_reports" } as const;

export interface PoolFields {
  createdAt?: number;
  activatedAt?: number;
  appearedAt?: number;
  archived?: boolean;
  locked?: boolean;
  /** How many essays students finished on it (question_stats). */
  written?: number;
}

const ms = (v: unknown): number | undefined => {
  if (v && typeof v === "object" && "toMillis" in v && typeof v.toMillis === "function") return v.toMillis();
  return v instanceof Date ? v.getTime() : undefined;
};

export function poolFieldsOf(d: QueryDocumentSnapshot): PoolFields {
  const data = d.data();
  return {
    createdAt: ms(data.createdAt),
    activatedAt: ms(data.activatedAt),
    appearedAt: ms(data.appearedAt),
    archived: data.archived === true,
    locked: data.locked === true,
  };
}

/** Newest first; a question with no date goes last. */
export const byNewest = (a: PoolFields, b: PoolFields) => (b.createdAt ?? 0) - (a.createdAt ?? 0);

/** question id → essays written on it. Empty when it cannot be read. */
export async function loadWrittenCounts(db: Firestore): Promise<Record<string, number>> {
  try {
    const snap = await getDocs(collection(db, "question_stats"));
    return Object.fromEntries(snap.docs.map((d) => [d.id, typeof d.data().count === "number" ? d.data().count : 0]));
  } catch (e) {
    console.error("Could not read how often each question was written:", e);
    return {};
  }
}

/**
 * Students' browsers download only questions with `archived: false` once
 * `promptsArchiveReady` is set (src/lib/promptCache.ts). Questions added
 * before the archive existed have no such field, so this gives them one, and
 * sets the flag once every question has it. Runs when the admin opens the
 * prompt lists; does nothing once done.
 */
export async function giveEveryPromptTheArchiveField(db: Firestore, docs: QueryDocumentSnapshot[]): Promise<void> {
  const missing = docs.filter((d) => typeof d.data().archived !== "boolean");
  for (let i = 0; i < missing.length; i += 400) {
    const batch = writeBatch(db);
    for (const d of missing.slice(i, i + 400)) batch.update(d.ref, { archived: false });
    await batch.commit();
  }
  const flags = await loadFlags(db);
  if (flags.promptsArchiveReady !== true) await writeFlags(db, { promptsArchiveReady: true });
}

export async function loadActiveLimit(db: Firestore): Promise<number> {
  return readActiveLimit(await loadFlags(db));
}

export async function saveActiveLimit(db: Firestore, limit: number): Promise<void> {
  await writeFlags(db, { [ACTIVE_LIMIT_FLAG]: limit > 0 ? Math.floor(limit) : 0 });
}

/** Archive or bring back one question. Bringing back makes it count as new. */
export async function setArchived(db: Firestore, task: 1 | 2, id: string, archived: boolean): Promise<PoolFields> {
  const patch = archived ? { archived: true, archivedAt: new Date() } : { archived: false, activatedAt: new Date() };
  await updateDoc(doc(db, PROMPT_COLLECTION[task], id), patch);
  await bumpPromptsVersion(db);
  return archived ? { archived: true } : { archived: false, activatedAt: Date.now() };
}

/**
 * The question came up in an exam again today: it counts as recent, and an
 * archived one is active again. The same as a repeat published from Telegram.
 */
export async function recordRepeat(db: Firestore, task: 1 | 2, id: string): Promise<PoolFields> {
  const seen = new Date();
  await updateDoc(doc(db, PROMPT_COLLECTION[task], id), { appearedAt: seen, archived: false });
  await bumpPromptsVersion(db);
  return { appearedAt: seen.getTime(), archived: false };
}

export async function setLocked(db: Firestore, task: 1 | 2, id: string, locked: boolean): Promise<void> {
  await updateDoc(doc(db, PROMPT_COLLECTION[task], id), { locked });
}

/**
 * With a limit set, archives the oldest unlocked active questions until the
 * pool fits it. Returns the ids it archived.
 */
export async function applyActiveLimit<T extends PoolFields & { id: string }>(db: Firestore, task: 1 | 2, list: T[], limit?: number): Promise<string[]> {
  const max = limit ?? (await loadActiveLimit(db));
  const extra = overLimit(list.filter((p) => !p.archived), max);
  if (extra.length === 0) return [];
  for (let i = 0; i < extra.length; i += 400) {
    const batch = writeBatch(db);
    for (const p of extra.slice(i, i + 400)) batch.update(doc(db, PROMPT_COLLECTION[task], p.id), { archived: true, archivedAt: new Date() });
    await batch.commit();
  }
  await bumpPromptsVersion(db);
  return extra.map((p) => p.id);
}
