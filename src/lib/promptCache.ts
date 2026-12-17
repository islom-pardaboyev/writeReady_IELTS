import { collection, getDocs, query, where, type Firestore } from "firebase/firestore";
import { loadFlags, writeFlags } from "./flags";

/**
 * The writing prompts, kept in the browser between visits.
 *
 * Mock, Practice and Quick each need every Task 1 and Task 2 prompt to fill
 * their question pickers. Downloading both collections on every visit cost one
 * Firestore read per prompt per visit, which was most of the site's daily
 * reads (the Spark plan allows 50,000 a day, then stops serving). Now a visit
 * reads one small number, `promptsVersion` on config/featureFlags, and
 * downloads the prompts again only when the admin has changed them since.
 * A repeat visit is also faster: the list comes from the phone, not the network.
 *
 * Only active questions are kept: an archived one (Admin → Prompts) stays in
 * the database for sample pages and old reports, but students no longer get
 * it. Once the admin panel has given every question its `archived` field it
 * sets `promptsArchiveReady`, and from then on only active ones are
 * downloaded, so a bank that keeps growing does not make every visit heavier.
 *
 * Only the id, the question and its dates are kept, because that is all the
 * writing pages use. The thumbnail on each Task 1 prompt is for the admin list, so it
 * stays out of the browser, and out of the report links built from a prompt.
 */

interface PromptItem {
  id: string;
  report: string;
  /** When the admin added it, in ms; the question picker (src/lib/questionPool.ts) uses it to favour new prompts. Absent on a prompt that predates the date. */
  createdAt?: number;
  /** When it was last brought back from the archive, in ms. */
  activatedAt?: number;
  /** The last time it was seen in a real exam again, in ms. */
  appearedAt?: number;
}

interface PromptLists {
  task1: PromptItem[];
  task2: PromptItem[];
}

const KEY = "writeready.prompts.v3";
/** No version set yet (the admin has not changed a prompt since this shipped): trust a saved copy for a day. */
const UNVERSIONED_MAX_AGE = 24 * 60 * 60 * 1000;
/** Even with a matching version, fetch again after a week, in case a change was made some other way. */
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

interface Saved extends PromptLists {
  version: string | null;
  savedAt: number;
}

const isList = (v: unknown): v is PromptItem[] =>
  Array.isArray(v) && v.every((p) => p && typeof p.id === "string" && typeof p.report === "string");

function readSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Saved>;
    if (!isList(s.task1) || !isList(s.task2) || typeof s.savedAt !== "number") return null;
    return { task1: s.task1, task2: s.task2, savedAt: s.savedAt, version: typeof s.version === "string" ? s.version : null };
  } catch {
    // Private window, blocked storage, or a damaged entry: fetch as if new.
    return null;
  }
}

function writeSaved(saved: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* storage full or blocked: the next visit fetches again, as before */
  }
}

/** Where the prompts come from. */
interface PromptSource {
  /** The current version: a string, null when none is set, undefined when it could not be read. */
  version(): Promise<string | null | undefined>;
  fetchAll(): Promise<PromptLists>;
}

function firestoreSource(db: Firestore): PromptSource {
  return {
    async version() {
      try {
        // Shared with the page's other flag reads: one Firestore read for all.
        const v = (await loadFlags(db)).promptsVersion;
        return typeof v === "string" || typeof v === "number" ? String(v) : null;
      } catch {
        return undefined;
      }
    },
    async fetchAll() {
      // Before the admin panel has marked every question, the field may be
      // missing, and a where() would skip those: read all and filter here.
      const ready = await loadFlags(db).then((f) => f.promptsArchiveReady === true, () => false);
      const read = (name: string) =>
        getDocs(ready ? query(collection(db, name), where("archived", "==", false)) : collection(db, name));
      const [t1, t2] = await Promise.all([read("task1_reports"), read("task2_reports")]);
      const ms = (v: unknown) => {
        const t = v && typeof v === "object" && "toMillis" in v && typeof v.toMillis === "function" ? v.toMillis() : v instanceof Date ? v.getTime() : undefined;
        return typeof t === "number" ? t : undefined;
      };
      const pick = (docs: typeof t1.docs) =>
        docs.flatMap((d) => {
          const { report, createdAt, activatedAt, appearedAt, archived } = d.data();
          if (archived === true || typeof report !== "string" || !report.trim()) return [];
          const made = ms(createdAt);
          const back = ms(activatedAt);
          const seen = ms(appearedAt);
          return [{ id: d.id, report, ...(made !== undefined ? { createdAt: made } : {}), ...(back !== undefined ? { activatedAt: back } : {}), ...(seen !== undefined ? { appearedAt: seen } : {}) }];
        });
      return { task1: pick(t1.docs), task2: pick(t2.docs) };
    },
  };
}

export function loadPrompts(db: Firestore): Promise<PromptLists> {
  return loadPromptsFrom(firestoreSource(db));
}

async function loadPromptsFrom(source: PromptSource): Promise<PromptLists> {
  const saved = readSaved();
  const version = await source.version();
  if (saved) {
    const age = Date.now() - saved.savedAt;
    const current =
      version === undefined
        ? age < MAX_AGE
        : version === null
          ? saved.version === null && age < UNVERSIONED_MAX_AGE
          : saved.version === version && age < MAX_AGE;
    if (current) return { task1: saved.task1, task2: saved.task2 };
  }

  try {
    const lists = await source.fetchAll();
    writeSaved({ ...lists, version: version ?? null, savedAt: Date.now() });
    return lists;
  } catch (err) {
    // Offline, or the database refused (for example the day's read quota ran
    // out): an older copy of the prompts beats an empty page.
    if (saved) return { task1: saved.task1, task2: saved.task2 };
    throw err;
  }
}

/**
 * Marks the prompts as changed, so every student's saved copy is replaced on
 * their next visit. The admin calls it after adding, editing or deleting one.
 */
export async function bumpPromptsVersion(db: Firestore): Promise<void> {
  await writeFlags(db, { promptsVersion: String(Date.now()) });
}
