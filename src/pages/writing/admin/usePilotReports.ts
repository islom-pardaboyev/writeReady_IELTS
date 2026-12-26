import { useCallback, useEffect, useState } from "react";
import { collection, getDocs, query, where, type Firestore } from "firebase/firestore";
import { adminDb as db } from "@/firebase/adminConfig";
import { slices } from "@/lib/chunks";
import { newestFirst, toUserReport, type UserReport } from "./userReports";

/** The reports of the pilot users, one query for every 30 of them, for the pilot contract signals. */

export type PilotReports =
  | { status: "loading"; byUid: Record<string, UserReport[]> }
  | { status: "failed"; byUid: Record<string, UserReport[]> }
  | { status: "ready"; byUid: Record<string, UserReport[]> };

const LOADING: PilotReports = { status: "loading", byUid: {} };

/**
 * Each user's reports, newest first. The users are asked 30 at a time (`in`),
 * so a user whose slice fails is left out of the answer (never shown as having
 * no reports); a user with no reports is in it with an empty list.
 */
export async function readPilotReports(ids: string[], dbInstance: Firestore = db): Promise<Record<string, UserReport[]>> {
  const rows = await Promise.all(slices(ids).map((slice) =>
    getDocs(query(collection(dbInstance, "feedback_reports"), where("uid", "in", slice)))
      .then((snap): [string[], [string, UserReport][] | null] => [
        slice,
        snap.docs.map((d): [string, UserReport] => [String(d.get("uid")), toUserReport(d.id, d.data())]),
      ])
      .catch((e): [string[], [string, UserReport][] | null] => {
        console.error(e);
        return [slice, null];
      }),
  ));
  const byUid: Record<string, UserReport[]> = {};
  for (const [slice, items] of rows) {
    if (!items) continue;
    // Everyone in a slice that was read is answered, with [] when they have no reports.
    for (const uid of slice) byUid[uid] = [];
    for (const [uid, report] of items) byUid[uid]?.push(report);
  }
  for (const list of Object.values(byUid)) list.sort((a, b) => newestFirst(a.createdAt, b.createdAt));
  return byUid;
}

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
    let cancelled = false;
    readPilotReports(key.split(",")).then((byUid) => {
      if (cancelled) return;
      const failed = Object.keys(byUid).length === 0;
      setState({ key, value: { status: failed ? "failed" : "ready", byUid } });
    });
    return () => { cancelled = true; };
  }, [key, round]);
  if (!key) return { status: "ready", byUid: {}, reload };
  return { ...(state.key === key ? state.value : LOADING), reload };
}
