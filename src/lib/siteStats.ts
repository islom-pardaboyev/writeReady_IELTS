import { useEffect, useState } from "react";
import { adminAuth } from "@/firebase/adminConfig";

// The numbers on the home page's first screen: students signed up and real exam
// questions. They come from /api/site-stats (api/_lib/routes/siteStats.ts): the
// real counts, or the numbers the admin set in Settings. A number that is not
// known is null and the page leaves it out instead of showing a made-up one.

export interface SiteStats {
  students: number | null;
  questions: number | null;
}

const KEY = "writeready.siteStats.v1";
const FRESH_MS = 10 * 60 * 1000;

/** The last real numbers this browser saw, with when it saw them. Kept across visits so the page can show them at once. */
function saved(): { at: number; stats: SiteStats } | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as { at: number; stats: SiteStats } | null;
  } catch {
    return null;
  }
}

/**
 * The home page figures. `null` for a figure that is not known yet or cannot
 * be read; `loading` is true until the first answer (or failure) arrives, so
 * the page can hold a place for the figure instead of adding it late. Numbers
 * seen on an earlier visit are shown at once and refreshed in the background.
 */
export function useSiteStats(): SiteStats & { loading: boolean } {
  const [state, setState] = useState(() => {
    const last = saved();
    return { stats: last?.stats ?? { students: null, questions: null }, loading: !last };
  });
  useEffect(() => {
    const last = saved();
    if (last && Date.now() - last.at < FRESH_MS) return;
    let cancelled = false;
    fetch("/api/site-stats")
      .then((r) => (r.ok ? (r.json() as Promise<SiteStats>) : null))
      .then((s) => {
        if (cancelled) return;
        if (!s) return setState((cur) => ({ ...cur, loading: false }));
        const clean = { students: typeof s.students === "number" ? s.students : null, questions: typeof s.questions === "number" ? s.questions : null };
        setState({ stats: clean, loading: false });
        try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), stats: clean })); } catch { /* private window */ }
      })
      .catch(() => { if (!cancelled) setState((cur) => ({ ...cur, loading: false })); });
    return () => { cancelled = true; };
  }, []);
  return { ...state.stats, loading: state.loading };
}

export interface SiteStatsAdmin {
  real: { students: number; questions: number };
  set: SiteStats;
}

async function adminCall(body: Record<string, unknown>): Promise<SiteStatsAdmin> {
  const idToken = await adminAuth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Please sign in to the admin panel again.");
  const res = await fetch("/api/site-stats", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as SiteStatsAdmin & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Something went wrong (${res.status}).`);
  return data;
}

export const loadSiteStatsAdmin = () => adminCall({ action: "get" });
export const saveSiteStats = (students: number | null, questions: number | null) => adminCall({ action: "set", students, questions });
