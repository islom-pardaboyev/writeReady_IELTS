import smileArt from "@/assets/people/smile.svg";
import { Reveal } from "@/components/ui/Reveal";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { Heart, RefreshCw } from "lucide-react";
import { adminAuth, adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { EmptyState, FilterChips, LoadError, PageHeading, RowSkeletons } from "@/components/staff/parts";

/*
 * Admin -> Supporters: gifts from /support-the-project (api/_lib/support.ts).
 * A new gift also reaches the admins in Telegram with the same buttons; a
 * gift decided there shows here as decided, and the other way round.
 *
 * The list is read straight from Firestore (the admins' catch-all rule). Every
 * decision goes through POST /api/support, because confirming also writes the
 * Revenue entry and sends the thank-you email, which only the server can do.
 */

type Status = "pending" | "confirmed" | "rejected";
type Decision = "confirm" | "quiet" | "reject" | "unlist" | "delete";

export interface Gift {
  id: string;
  name: string;
  email: string;
  message: string;
  amount: number;
  currency: "UZS" | "USD";
  status: Status;
  hideMessage: boolean;
  offWall: boolean;
  createdAt: Date | null;
  confirmedAt: Date | null;
  decidedBy: string;
  emailed: boolean;
  emailError: string;
}

/** Where the list comes from and where decisions go: live by default, fake in a preview. */
export interface SupportersSource {
  load(): Promise<Gift[]>;
  decide(id: string, decision: Decision): Promise<{ outcome: string; status: string; emailed: boolean }>;
}

const toDate = (v: unknown): Date | null => (v as { toDate?: () => Date } | undefined)?.toDate?.() ?? null;
const str = (v: unknown) => (typeof v === "string" ? v : "");

export const liveSupporters: SupportersSource = {
  async load() {
    const snap = await getDocs(collection(db, "supporters"));
    return snap.docs.map((d) => {
      const x = d.data();
      const status = (["pending", "confirmed", "rejected"] as const).includes(x.status) ? (x.status as Status) : "pending";
      return {
        id: d.id,
        name: str(x.name),
        email: str(x.email),
        message: str(x.message),
        amount: Number(x.amount) || 0,
        currency: x.currency === "USD" ? "USD" : "UZS",
        status,
        hideMessage: x.hideMessage === true,
        offWall: x.offWall === true,
        createdAt: toDate(x.createdAt),
        confirmedAt: toDate(x.confirmedAt),
        decidedBy: str(x.decidedBy),
        emailed: !!x.emailedAt,
        emailError: str(x.emailError),
      };
    });
  },
  async decide(id, decision) {
    const idToken = await adminAuth.currentUser?.getIdToken();
    if (!idToken) throw new Error("Please sign in to the admin panel again.");
    const res = await fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ action: "decide", id, decision }),
    });
    const data = (await res.json().catch(() => ({}))) as { outcome?: string; status?: string; emailed?: boolean; error?: string };
    if (!res.ok) throw new Error(data.error ?? `The server answered ${res.status}. Please try again.`);
    return { outcome: data.outcome ?? "done", status: data.status ?? "", emailed: data.emailed === true };
  },
};

const money = (g: Pick<Gift, "amount" | "currency">) =>
  g.currency === "USD" ? `$${g.amount.toLocaleString("en-US")}` : `${g.amount.toLocaleString("en-US")} UZS`;
const when = (d: Date | null) =>
  d ? d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

const TABS: { id: Status; label: string }[] = [
  { id: "pending", label: "Waiting" },
  { id: "confirmed", label: "Confirmed" },
  { id: "rejected", label: "Rejected" },
];

const DONE_TEXT: Record<Decision, string> = {
  confirm: "Confirmed. They are on the wall.",
  quiet: "Confirmed. They are on the wall without the message.",
  reject: "Rejected.",
  unlist: "Taken off the wall. Revenue still counts the gift.",
  delete: "Deleted.",
};

export function SupportersSection({ source = liveSupporters }: { source?: SupportersSource }) {
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Status>("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const list = await source.load();
      setGifts(list.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)));
    } catch (e) {
      console.error("supporters: load failed", e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [source]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<Status, number> = { pending: 0, confirmed: 0, rejected: 0 };
    gifts.forEach((g) => { c[g.status]++; });
    return c;
  }, [gifts]);
  const confirmedUzs = useMemo(
    () => gifts.filter((g) => g.status === "confirmed" && g.currency === "UZS").reduce((sum, g) => sum + g.amount, 0),
    [gifts],
  );
  const shown = gifts.filter((g) => g.status === tab);

  const act = async (g: Gift, decision: Decision) => {
    const counted = g.status === "confirmed" ? " It comes off the wall and out of Revenue." : "";
    if (decision === "delete" && !window.confirm(`Delete the gift from ${g.name}?${counted} This cannot be undone.`)) return;
    setBusy(g.id);
    setNote(null);
    try {
      const r = await source.decide(g.id, decision);
      if (r.outcome === "already") setNote({ tone: "error", text: `This gift was already ${r.status} (perhaps in Telegram).` });
      else if (r.outcome === "missing") setNote({ tone: "error", text: "This gift no longer exists." });
      else {
        const mail = r.status === "confirmed" && decision !== "unlist" ? (r.emailed ? " A thank-you email went to them." : " No email was sent (email is not set up here).") : "";
        setNote({ tone: "ok", text: `${g.name}: ${DONE_TEXT[decision]}${mail}` });
      }
      await load();
    } catch (e) {
      setNote({ tone: "error", text: e instanceof Error ? e.message : "That did not work. Please try again." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
        tone="amber"
        art={smileArt}
        title="Supporters"
        description={
          <>
            Gifts from the Support the project page. Check the card first, then confirm: the name goes on the wall, a thank-you
            email goes out, and Revenue counts it under Donations. Delete a test or a mistake; if a giver only wants their
            name gone, remove it from the wall.
            {confirmedUzs > 0 && <> Confirmed so far: <b className="font-mono">{confirmedUzs.toLocaleString("en-US")} UZS</b>.</>}
          </>
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw aria-hidden="true" /> Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterChips label="Status" value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t, count: counts[t.id] }))} />
      </div>

      {note && (
        <p
          role={note.tone === "error" ? "alert" : "status"}
          className={`mb-4 rounded-lg px-3.5 py-2.5 text-sm ${
            note.tone === "ok" ? "bg-ds-success-bg text-ds-success-text" : "bg-ds-warning-bg text-ds-warning-text"
          }`}
        >
          {note.text}
        </p>
      )}

      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
        <Reveal loading={loading && gifts.length === 0}>{loading && gifts.length === 0 ? (
          <RowSkeletons rows={4} />
        ) : failed ? (
          <LoadError what="supporters" onRetry={() => void load()} />
        ) : shown.length === 0 ? (
          <EmptyState icon={Heart} title={tab === "pending" ? "Nothing waiting" : `No ${tab} gifts`}>
            {tab === "pending" ? "New gifts show here and in Telegram as soon as someone presses “I’ve sent”." : null}
          </EmptyState>
        ) : (
          <ul className="m-0 list-none divide-y divide-[var(--border-color)] p-0">
            {shown.map((g) => (
              <li key={g.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 py-4">
                <div className="min-w-0 flex-[1_1_320px]">
                  <p className="m-0 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">{money(g)}</span>
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{g.name}</span>
                    <span className="text-sm text-[var(--text-secondary)]">{g.email}</span>
                  </p>
                  <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">
                    {g.message ? (
                      <span className={g.hideMessage ? "line-through opacity-70" : ""} title={g.hideMessage ? "Hidden from the wall" : undefined}>
                        “{g.message}”
                      </span>
                    ) : (
                      <i>No message</i>
                    )}
                  </p>
                  <p className="m-0 mt-1.5 text-xs text-[var(--text-secondary)]">
                    Sent {when(g.createdAt)}
                    {g.status === "confirmed" && (
                      <>
                        {" "}· confirmed {when(g.confirmedAt)}
                        {g.decidedBy && ` by ${g.decidedBy}`} ·{" "}
                        {g.emailed ? "thank-you email sent" : g.emailError ? <span className="text-ds-warning-text">email failed: {g.emailError}</span> : "no email sent"}
                        {g.offWall && " · off the wall"}
                      </>
                    )}
                    {g.status === "rejected" && g.decidedBy && <> · rejected by {g.decidedBy}</>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {g.status === "pending" && (
                    <>
                      <Button size="sm" disabled={busy !== null} onClick={() => void act(g, "confirm")}>
                        Confirm
                      </Button>
                      {g.message && (
                        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void act(g, "quiet")}>
                          Confirm, hide message
                        </Button>
                      )}
                      <Button size="sm" variant="dangerOutline" disabled={busy !== null} onClick={() => void act(g, "reject")}>
                        Reject
                      </Button>
                    </>
                  )}
                  {g.status === "confirmed" && !g.offWall && (
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void act(g, "unlist")}>
                      Remove from wall
                    </Button>
                  )}
                  {g.status !== "pending" && (
                    <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void act(g, "delete")}>
                      Delete
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}</Reveal>
      </section>
    </div>
  );
}
