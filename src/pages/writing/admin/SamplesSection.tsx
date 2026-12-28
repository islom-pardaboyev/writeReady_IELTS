import writeArt from "@/assets/people/write.svg";
import { Reveal } from "@/components/ui/Reveal";
import { useCallback, useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Quote, RefreshCw, Send } from "lucide-react";
import { adminAuth, adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LoadError, Notice, PageHeading, Panel, RowSkeletons } from "@/components/staff/parts";
import { timeAgo } from "./format";

// A student's essay offered as a sample answer, waiting for the admin's Approve
// or Reject in Telegram (api/_lib/samples/review.ts). This section lists them and
// sends them to Telegram again, for when the first message never arrived.

interface PendingSample {
  id: string;
  taskType: string;
  mode: string;
  band: number | null;
  questionText: string;
  createdAt: Date | null;
  sentAt: Date | null;
}

const MODE_LABELS: Record<string, string> = {
  mock: "Mock",
  practice: "Practice",
  quickwrite: "Quick Write",
  relax: "Relax",
};

async function sendAgain(sampleId: string): Promise<string | null> {
  const idToken = await adminAuth.currentUser?.getIdToken();
  if (!idToken) return "Please sign in to the admin panel again.";
  const res = await fetch("/api/sample-review", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ sampleId }),
  });
  if (res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error ?? `Something went wrong (${res.status}).`;
}

export function SamplesSection() {
  const [samples, setSamples] = useState<PendingSample[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      // Filtering on one field only, so no composite index is needed. Sorted here.
      const snap = await getDocs(query(collection(db, "samples"), where("status", "==", "pending")));
      const rows: PendingSample[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          taskType: String(data.taskType ?? ""),
          mode: String(data.mode ?? ""),
          band: typeof data.band === "number" ? data.band : null,
          questionText: String(data.questionText ?? ""),
          createdAt: data.createdAt?.toDate?.() ?? null,
          sentAt: data.review?.sentAt?.toDate?.() ?? null,
        };
      });
      rows.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      setSamples(rows);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const send = async (id: string) => {
    setSendingId(id);
    setNotice(null);
    const error = await sendAgain(id);
    setSendingId(null);
    if (error) {
      setNotice({ tone: "error", text: error });
      return;
    }
    setNotice({ tone: "success", text: "Sent to the admin's Telegram chat." });
    load();
  };

  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
        tone="mint"
        art={writeArt}
        title="Sample answers"
        description="Essays students offered as sample answers, waiting for Approve or Reject in Telegram."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw aria-hidden="true" className={loading ? "animate-spin" : undefined} />
            Refresh
          </Button>
        }
      />

      {notice && (
        <Notice tone={notice.tone} className="mb-4">{notice.text}</Notice>
      )}
      {failed && <LoadError what="sample answers" onRetry={load} className="mb-4" />}

      <Reveal loading={loading && samples.length === 0}>{loading && samples.length === 0 ? (
        <RowSkeletons rows={3} />
      ) : samples.length === 0 ? (
        !failed && <EmptyState icon={Quote} title="Nothing waiting">Every shared essay has been approved or rejected.</EmptyState>
      ) : (
        <Panel title={`${samples.length} waiting`} bodyClassName="flex flex-col divide-y divide-[var(--border-color)]">
          {samples.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    {s.taskType === "task1" ? "Task 1" : "Task 2"}
                  </span>
                  {s.band !== null && <Badge variant="outline">Band {s.band.toFixed(1)}</Badge>}
                  <span className="text-xs text-[var(--text-secondary)]">
                    {MODE_LABELS[s.mode] ?? s.mode} · {timeAgo(s.createdAt)}
                  </span>
                </div>
                <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">{s.questionText}</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {s.sentAt ? `Sent to Telegram ${timeAgo(s.sentAt)}` : "Not sent to Telegram yet"}
                </p>
              </div>
              <Button
                variant={s.sentAt ? "outline" : "default"}
                size="sm"
                onClick={() => send(s.id)}
                disabled={sendingId !== null}
              >
                <Send aria-hidden="true" />
                {sendingId === s.id ? "Sending…" : s.sentAt ? "Send again" : "Send to Telegram"}
              </Button>
            </div>
          ))}
        </Panel>
      )}</Reveal>
    </div>
  );
}
