import { useCallback, useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { adminDb as db } from "@/firebase/adminConfig";
import { newestFirst, toUserReport, type UserReport } from "./userReports";

/** The reports of the pilot users, one read per user, for the pilot contract signals. */

export type PilotReports =
  | { status: "loading"; byUid: Record<string, UserReport[]> }
  | { status: "failed"; byUid: Record<string, UserReport[]> }
  | { status: "ready"; byUid: Record<string, UserReport[]> };

const LOADING: PilotReports = { status: "loading", byUid: {} };

/**
 * Reads each user's reports once. A user whose read fails is left out of
 * byUid; status is "failed" only when every read failed.
 */
export function usePilotReports(uids: string[]): PilotReports & { reload: () => void } {
  // A stable key, so a new array with the same people never re-reads.
  const key = [...new Set(uids)].sort().join(",");
  // Bumped by reload(): reads again, keeping what is shown until the new reports arrive.
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  const [state, setState] = useState<{ key: string; value: PilotReports }>({ key: "", value: LOADING });
  useEffect(() => {
    if (!key) return;
    const ids = key.split(",");
    let cancelled = false;
    Promise.all(ids.map((uid) =>
      getDocs(query(collection(db, "feedback_reports"), where("uid", "==", uid)))
        .then((snap): [string, UserReport[] | null] => [
          uid,
          snap.docs.map((d) => toUserReport(d.id, d.data())).sort((a, b) => newestFirst(a.createdAt, b.createdAt)),
        ])
        .catch((e): [string, UserReport[] | null] => {
          console.error(e);
          return [uid, null];
        }),
    )).then((rows) => {
      if (cancelled) return;
      const byUid: Record<string, UserReport[]> = {};
      for (const [uid, items] of rows) if (items) byUid[uid] = items;
      const failed = Object.keys(byUid).length === 0;
      setState({ key, value: { status: failed ? "failed" : "ready", byUid } });
    });
    return () => { cancelled = true; };
  }, [key, round]);
  if (!key) return { status: "ready", byUid: {}, reload };
  return { ...(state.key === key ? state.value : LOADING), reload };
}
