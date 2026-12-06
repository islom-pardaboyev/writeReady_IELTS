import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { adminDb as db } from "@/firebase/adminConfig";
import { reportBand } from "@shared/bandScore";

/** One user's AI reports, read once for the admin user card. */

export const newestFirst = (a: Date | null, b: Date | null) => (b?.getTime() ?? 0) - (a?.getTime() ?? 0);

export interface UserReport {
  id: string;
  createdAt: Date | null;
  taskType: string;
  band: number | null;
  topic: string;
  /** The question the report was written on; absent on older reports. */
  questionKey?: string;
  mode?: string;
  words?: number;
  /** 'bot' for a report written in the Telegram bot; absent for the site. */
  channel?: "bot";
}

const REPORT_MODES = ["mock", "practice", "quickwrite", "relax"];

/** One feedback_reports document as the admin panel reads it. */
export function toUserReport(id: string, data: Record<string, any>): UserReport {
  const report: UserReport = {
    id,
    createdAt: (data.createdAt?.toDate?.() as Date | undefined) ?? null,
    taskType: typeof data.taskType === "string" ? data.taskType : "task2",
    band: reportBand(data.scores),
    topic: typeof data.topic === "string" ? data.topic : "",
  };
  if (typeof data.mode === "string" && REPORT_MODES.includes(data.mode)) report.mode = data.mode;
  if (typeof data.questionKey === "string" && data.questionKey) report.questionKey = data.questionKey;
  if (typeof data.words === "number") report.words = data.words;
  if (data.channel === "bot") report.channel = "bot";
  return report;
}

export type UserReports =
  | { status: "loading"; items: [] }
  | { status: "failed"; items: [] }
  | { status: "ready"; items: UserReport[] };

/** The user's AI reports, newest first. Shared by the average band and the history. */
export function useUserReports(uid: string | null): UserReports {
  // Kept with the uid it belongs to, so switching users never shows the
  // previous person's reports for a render.
  const [state, setState] = useState<{ uid: string | null; value: UserReports }>({ uid: null, value: { status: "loading", items: [] } });
  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    getDocs(query(collection(db, "feedback_reports"), where("uid", "==", uid)))
      .then((snap) => {
        if (cancelled) return;
        const items = snap.docs.map((d) => toUserReport(d.id, d.data())).sort((a, b) => newestFirst(a.createdAt, b.createdAt));
        setState({ uid, value: { status: "ready", items } });
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setState({ uid, value: { status: "failed", items: [] } });
      });
    return () => { cancelled = true; };
  }, [uid]);
  return state.uid === uid ? state.value : { status: "loading", items: [] };
}

