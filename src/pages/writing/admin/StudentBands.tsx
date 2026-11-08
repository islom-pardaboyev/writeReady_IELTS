import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { adminDb as db } from "@/firebase/adminConfig";
import { overallFromTaskAverages, reportBand, toHalfBand, writingBand } from "@shared/bandScore";
import { isTask1 } from "@/lib/dashboardStats";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/staff/parts";
import { DetailSection } from "@/components/staff/ListDetail";

/**
 * A student's average AI band, for comparing with the band they report from a
 * real exam. Every report they have is read (one uid filter, so no index) and
 * averaged here: Task 1, Task 2 and all of them together.
 */

interface Bands {
  task1: number[];
  task2: number[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
// IELTS has only half bands, so an average is shown as the nearest one.
const fmt = (n: number) => toHalfBand(n).toFixed(1);

function Tile({ label, values, tone, avgOverride }: { label: string; values: number[]; tone: "task" | "overall"; avgOverride?: number | null }) {
  const avg = avgOverride !== undefined ? avgOverride : mean(values);
  return (
    <div
      className={cn(
        "rounded-xl border px-4 py-4",
        tone === "overall" ? "border-[var(--ink-blue)] bg-[var(--accent)]" : "border-[var(--border-color)] bg-[var(--bg-card)]",
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{label}</p>
      {avg === null ? (
        <p className="mt-2 font-mono text-3xl font-semibold text-[var(--text-secondary)]">–</p>
      ) : (
        <p className="mt-2 font-mono text-4xl font-semibold tabular-nums text-[var(--text-primary)]">{fmt(avg)}</p>
      )}
      <p className="mt-1 text-xs text-[var(--text-secondary)]">
        {avg === null ? "No reports yet" : `${values.length} ${values.length === 1 ? "report" : "reports"}`}
      </p>
      {avg !== null && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]" aria-hidden="true">
          <div className="h-full rounded-full bg-brand-blue-600" style={{ width: `${(toHalfBand(avg) / 9) * 100}%` }} />
        </div>
      )}
    </div>
  );
}

export function StudentBands({ uid }: { uid: string }) {
  const [bands, setBands] = useState<Bands | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setBands(null);
    setFailed(false);
    getDocs(query(collection(db, "feedback_reports"), where("uid", "==", uid)))
      .then((snap) => {
        if (cancelled) return;
        const next: Bands = { task1: [], task2: [] };
        snap.docs.forEach((d) => {
          const data = d.data();
          const band = reportBand(data.scores);
          if (band === null) return;
          (isTask1(data.taskType) ? next.task1 : next.task2).push(band);
        });
        setBands(next);
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setFailed(true);
      });
    return () => { cancelled = true; };
  }, [uid]);

  const t1 = mean(bands?.task1 ?? []);
  const t2 = mean(bands?.task2 ?? []);
  const writing = t1 !== null && t2 !== null ? writingBand(t1, t2) : null;

  return (
    <DetailSection
      title="Average band"
      description="Average of the AI-scored reports this student has written. Compare it with the band they report from a real exam."
    >
      {failed ? (
        <Notice tone="error">Could not load this student's reports. Select them again to retry.</Notice>
      ) : !bands ? (
        <div className="grid gap-3 sm:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => <div key={i} className="h-[130px] animate-pulse rounded-xl bg-[var(--bg-subtle)] motion-reduce:animate-none" />)}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Tile label="Task 1" values={bands.task1} tone="task" />
            <Tile label="Task 2" values={bands.task2} tone="task" />
            <Tile label="Overall" values={[...bands.task1, ...bands.task2]} tone="overall" avgOverride={overallFromTaskAverages(t1, t2)} />
          </div>
          {writing && (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">
              Overall counts Task 2 twice as much as Task 1, as IELTS does: (Task 1 + 2 × Task 2) ÷ 3 = {writing.weighted.toFixed(2)}, rounded to the nearest half band.
            </p>
          )}
        </>
      )}
    </DetailSection>
  );
}
