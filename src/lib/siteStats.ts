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

function saved(): SiteStats | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { at: number; stats: SiteStats } | null;
    return raw && Date.now() - raw.at < FRESH_MS ? raw.stats : null;
  } catch {
    return null;
  }
}

/** The home page figures; `null` while they load and whenever they cannot be read. */
export function useSiteStats(): SiteStats {
  const [stats, setStats] = useState<SiteStats>(() => saved() ?? { students: null, questions: null });
  useEffect(() => {
    if (saved()) return;
    let cancelled = false;
    fetch("/api/site-stats")
      .then((r) => (r.ok ? (r.json() as Promise<SiteStats>) : null))
      .then((s) => {
        if (!s || cancelled) return;
        const clean = { students: typeof s.students === "number" ? s.students : null, questions: typeof s.questions === "number" ? s.questions : null };
        setStats(clean);
        try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), stats: clean })); } catch { /* private window */ }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return stats;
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
