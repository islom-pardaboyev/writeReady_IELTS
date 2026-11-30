// Questions from WriteReady Reports (reports.writeready.uz), a separate
// Firebase project (`writeready-reports`). Its published questions and their
// Task 1 charts are public, so they are read over Firestore's REST API with no
// SDK, key or sign-in. See docs/INTEGRATION.md in the reports repo.
//
// Inside WriteReady a reports question keeps its id with the REPORTS_ID_PREFIX
// in front ("rq_<id>"), so the bank ids (task1_reports / task2_reports) and
// the reports ids can never be mixed up. loadTask1Chart (src/lib/task1Chart.ts)
// sees the prefix and fetches the chart from the reports project, which is how
// the feedback page, PDFs, Human Check and the teacher portal all find it.

const PROJECT = "writeready-reports";
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

const REPORTS_ID_PREFIX = "rq_";

/** Where students go back to: the reports site itself. */
export const REPORTS_SITE_URL = "https://reports.writeready.uz";

export function isReportsId(id: string | undefined | null): id is string {
  return typeof id === "string" && id.startsWith(REPORTS_ID_PREFIX);
}

/** "rq_abc" -> "abc". */
export function reportsDocId(id: string): string {
  return id.slice(REPORTS_ID_PREFIX.length);
}

export interface ReportsQuestion {
  /** Prefixed id, as WriteReady keeps it: "rq_<reports id>". */
  id: string;
  task: 1 | 2;
  /** bar-chart, process, opinion, ... (the reports catalog). */
  type: string;
  text: string;
  hasImage: boolean;
}

/** Why a reports question could not be opened: gone or a draft, or the request failed. */
export class ReportsLoadError extends Error {
  readonly kind: "not-found" | "network";
  constructor(kind: "not-found" | "network") {
    super(kind === "not-found" ? "This question is not available." : "Could not reach WriteReady Reports.");
    this.kind = kind;
  }
}

type RestValue = { stringValue?: string; integerValue?: string; booleanValue?: boolean; nullValue?: null };
type RestDoc = { fields?: Record<string, RestValue> };

async function getDocument(path: string, signal?: AbortSignal): Promise<RestDoc | null> {
  const res = await fetch(`${DOCS}/${path}`, { signal });
  // 403: a draft (the rules hide it); 404: deleted or never existed.
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Reports request failed: ${res.status}`);
  return (await res.json()) as RestDoc;
}

/** Report ids are Firestore auto ids: letters and digits. Anything else is refused before a request. */
const DOC_ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Loads one published question from WriteReady Reports. Throws "not-found"
 * for a draft, a deleted question or a bad id, and "network" for anything else.
 */
export async function fetchReportsQuestion(rawId: string, signal?: AbortSignal): Promise<ReportsQuestion> {
  const docId = isReportsId(rawId) ? reportsDocId(rawId) : rawId;
  if (!DOC_ID.test(docId)) throw new ReportsLoadError("not-found");
  let snap: RestDoc | null;
  try {
    snap = await getDocument(`questions/${encodeURIComponent(docId)}`, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ReportsLoadError("network");
  }
  const f = snap?.fields;
  const task = f?.task?.integerValue === "1" ? 1 : f?.task?.integerValue === "2" ? 2 : null;
  const text = f?.text?.stringValue?.trim() ?? "";
  if (!f || !task || !text || f.status?.stringValue !== "published") throw new ReportsLoadError("not-found");
  return {
    id: REPORTS_ID_PREFIX + docId,
    task,
    type: f.type?.stringValue ?? "",
    text,
    hasImage: f.has_image?.booleanValue === true,
  };
}

export interface ReportsExam {
  /** The report's id in WriteReady Reports (no prefix). */
  reportId: string;
  /** "2026-11-03". */
  appearedDate: string;
  location: string | null;
  task1: ReportsQuestion;
  task2: ReportsQuestion;
}

/**
 * Loads one report (one exam) from WriteReady Reports with both of its
 * questions, for the full mock test (/writing/report-mock?report=<id>).
 * Throws "not-found" when the report is a draft, gone, or lacks either task.
 */
export async function fetchReportsExam(rawId: string, signal?: AbortSignal): Promise<ReportsExam> {
  if (!DOC_ID.test(rawId)) throw new ReportsLoadError("not-found");
  let snap: RestDoc | null;
  try {
    snap = await getDocument(`reports/${encodeURIComponent(rawId)}`, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ReportsLoadError("network");
  }
  const f = snap?.fields;
  const task1Id = f?.task1_id?.stringValue ?? "";
  const task2Id = f?.task2_id?.stringValue ?? "";
  if (!f || f.status?.stringValue !== "published" || !task1Id || !task2Id) throw new ReportsLoadError("not-found");
  const [task1, task2] = await Promise.all([fetchReportsQuestion(task1Id, signal), fetchReportsQuestion(task2Id, signal)]);
  if (task1.task !== 1 || task2.task !== 2) throw new ReportsLoadError("not-found");
  return {
    reportId: rawId,
    appearedDate: f.appeared_date?.stringValue ?? "",
    location: f.location?.stringValue?.trim() || null,
    task1,
    task2,
  };
}

/** The question's full-size chart as a data URL, or "" when it has none. Throws on a network failure. */
export async function fetchReportsChart(id: string, signal?: AbortSignal): Promise<string> {
  const docId = isReportsId(id) ? reportsDocId(id) : id;
  if (!DOC_ID.test(docId)) return "";
  const snap = await getDocument(`question_images/${encodeURIComponent(docId)}`, signal);
  const data = snap?.fields?.data?.stringValue ?? "";
  return data.startsWith("data:image/") ? data : "";
}

/** Labels for the reports catalog's question types, shown under the task heading. */
const TYPE_LABELS: Record<string, string> = {
  map: "Map",
  process: "Process",
  "line-graph": "Line graph",
  "bar-chart": "Bar chart",
  "pie-chart": "Pie chart",
  table: "Table",
  mixed: "Mixed",
  opinion: "Opinion",
  "advantages-disadvantages": "Advantages/Disadvantages",
  discussion: "Discussion",
  "problem-solution": "Problem/Solution",
  "two-part": "Two-part question",
};

export function reportsTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? "";
}
