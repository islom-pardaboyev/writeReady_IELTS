import { Reveal } from "@/components/ui/Reveal";
import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { adminDb as db } from "@/firebase/adminConfig";
import { toHalfBand } from "@shared/bandScore";
import { isTask1 } from "@/lib/dashboardStats";
import { MODE_LABEL } from "./pilotUi";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/staff/parts";
import { DetailSection } from "@/components/staff/ListDetail";
import { TrendChart } from "@/components/staff/TrendChart";
import { ACTION_LABELS, entryFromDoc, type AdminLogEntry } from "./adminLog";
import { formatDate, uzs } from "./format";
import { newestFirst, type UserReports } from "./userReports";

/**
 * One user's history in the admin user card: their essays with the AI band
 * over time, their Human Check requests, and every change an admin made to
 * their account. Each list is one uid filter (no index needed), sorted here.
 */

interface ReviewRow {
  id: string;
  at: Date | null;
  teacherName: string;
  status: string;
  priceUZS: number;
}

type Loaded<T> = { status: "loading" } | { status: "failed" } | { status: "ready"; items: T[] };

function useUidList<T>(uid: string, collectionName: string, map: (id: string, data: Record<string, unknown>) => T, dateOf: (t: T) => Date | null): Loaded<T> {
  const [state, setState] = useState<{ uid: string; value: Loaded<T> } | null>(null);
  useEffect(() => {
    let cancelled = false;
    getDocs(query(collection(db, collectionName), where("uid", "==", uid)))
      .then((snap) => {
        if (cancelled) return;
        const items = snap.docs.map((d) => map(d.id, d.data())).sort((a, b) => newestFirst(dateOf(a), dateOf(b)));
        setState({ uid, value: { status: "ready", items } });
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setState({ uid, value: { status: "failed" } });
      });
    return () => { cancelled = true; };
    // map and dateOf are module-level functions below, so only these change.
  }, [uid, collectionName]); // eslint-disable-line react-hooks/exhaustive-deps
  return state?.uid === uid ? state.value : { status: "loading" };
}

const toReview = (id: string, data: Record<string, unknown>): ReviewRow => ({
  id,
  at: ((data.checkedAt ?? data.requestedAt) as { toDate?: () => Date } | undefined)?.toDate?.() ?? null,
  teacherName: typeof data.teacherName === "string" ? data.teacherName : "",
  status: data.status === "checked" ? "checked" : "pending",
  priceUZS: typeof data.priceUZS === "number" ? data.priceUZS : 0,
});
const reviewDate = (r: ReviewRow) => r.at;
const logDate = (e: AdminLogEntry) => e.at;

const SHOWN = 8;

function when(d: Date | null): string {
  return d ? formatDate(d) ?? "Unknown date" : "Unknown date";
}

function Rows({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y divide-[var(--border-color)] rounded-xl border border-[var(--border-color)]">{children}</ul>;
}

function Row({ left, sub, right }: { left: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-3 px-3.5 py-2.5">
      <div className="min-w-0">
        <p className="text-sm text-[var(--text-primary)]">{left}</p>
        {sub && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{sub}</p>}
      </div>
      {right && <div className="shrink-0 text-right">{right}</div>}
    </li>
  );
}

function MoreButton({ total, open, onToggle }: { total: number; open: boolean; onToggle: () => void }) {
  if (total <= SHOWN) return null;
  return (
    <Button variant="ghost" size="sm" className="mt-2" onClick={onToggle}>
      {open ? "Show fewer" : `Show all ${total}`}
    </Button>
  );
}

export function UserHistory({ uid, reports }: { uid: string; reports: UserReports }) {
  const reviews = useUidList(uid, "humanReviews", toReview, reviewDate);
  const changes = useUidList(uid, "admin_log", entryFromDoc, logDate);
  const [allEssays, setAllEssays] = useState(false);
  const [allChanges, setAllChanges] = useState(false);

  // The band line: the last 20 scored reports, oldest on the left.
  const scored = reports.status === "ready" ? reports.items.filter((r) => r.band !== null) : [];
  const trend = scored.slice(0, 20).reverse().map((r) => ({
    label: r.createdAt ? r.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "",
    value: toHalfBand(r.band!),
  }));
  const first = trend[0]?.value;
  const last = trend.at(-1)?.value;
  const trendSummary = trend.length > 1
    ? `Band over the last ${trend.length} reports: from ${first?.toFixed(1)} to ${last?.toFixed(1)}.`
    : "";

  const essays = reports.status === "ready" ? reports.items : [];

  return (
    <>
      <DetailSection title="Essays" description="Every AI report this person has asked for, newest first, with the band the AI gave.">
        <Reveal loading={reports.status === "loading"}>{reports.status === "failed" ? (
          <Notice tone="error">Could not load this person's reports. Select them again to retry.</Notice>
        ) : reports.status === "loading" ? (
          <div className="h-40 animate-pulse rounded-xl bg-[var(--bg-subtle)] motion-reduce:animate-none" aria-busy="true" />
        ) : essays.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No reports yet.</p>
        ) : (
          <>
            {trend.length > 1 && (
              <div className="mb-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-3">
                <div className="mx-auto max-w-[460px]">
                  <TrendChart points={trend} summary={trendSummary} />
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{trendSummary}</p>
              </div>
            )}
            <Rows>
              {(allEssays ? essays : essays.slice(0, SHOWN)).map((r) => (
                <Row
                  key={r.id}
                  left={[isTask1(r.taskType) ? "Task 1" : "Task 2", r.channel === "bot" ? "Telegram bot" : r.mode ? MODE_LABEL[r.mode] ?? "—" : "—", ...(typeof r.words === "number" ? [`${r.words} words`] : [])].join(" · ")}
                  sub={`${when(r.createdAt)}${r.mode === "relax" ? " · Relax, not counted" : r.channel === "bot" ? " · Telegram bot, not counted" : ""}`}
                  right={<span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">{r.band === null ? "–" : toHalfBand(r.band).toFixed(1)}</span>}
                />
              ))}
            </Rows>
            <MoreButton total={essays.length} open={allEssays} onToggle={() => setAllEssays((v) => !v)} />
          </>
        )}</Reveal>
      </DetailSection>

      <DetailSection title="Human Check" description="Essays this person sent to a teacher, paid from their balance.">
        <Reveal loading={reviews.status === "loading"}>{reviews.status === "failed" ? (
          <Notice tone="error">Could not load the Human Check requests.</Notice>
        ) : reviews.status === "loading" ? (
          <div className="h-16 animate-pulse rounded-xl bg-[var(--bg-subtle)] motion-reduce:animate-none" aria-busy="true" />
        ) : reviews.items.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">None yet.</p>
        ) : (
          <Rows>
            {reviews.items.map((r) => (
              <Row
                key={r.id}
                left={r.teacherName || "Teacher"}
                sub={when(r.at)}
                right={
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">{uzs(r.priceUZS)}</span>
                    <Badge variant={r.status === "checked" ? "success" : "warning"}>{r.status === "checked" ? "Checked" : "Waiting"}</Badge>
                  </div>
                }
              />
            ))}
          </Rows>
        )}</Reveal>
      </DetailSection>

      <DetailSection title="Changes by admins" description="Every change to this account's balance, plan or reports made in this panel. Recorded from 28 November 2026; older changes were not kept.">
        <Reveal loading={changes.status === "loading"}>{changes.status === "failed" ? (
          <Notice tone="error">Could not load the change history.</Notice>
        ) : changes.status === "loading" ? (
          <div className="h-16 animate-pulse rounded-xl bg-[var(--bg-subtle)] motion-reduce:animate-none" aria-busy="true" />
        ) : changes.items.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No changes recorded.</p>
        ) : (
          <>
            <Rows>
              {(allChanges ? changes.items : changes.items.slice(0, SHOWN)).map((e) => (
                <Row
                  key={e.id}
                  left={ACTION_LABELS[e.kind]}
                  sub={<>{e.summary}<br />{e.at ? e.at.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Just now"} · {e.actor}</>}
                  right={e.amountUZS ? <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">{uzs(e.amountUZS)}</span> : undefined}
                />
              ))}
            </Rows>
            <MoreButton total={changes.items.length} open={allChanges} onToggle={() => setAllChanges((v) => !v)} />
          </>
        )}</Reveal>
      </DetailSection>
    </>
  );
}
