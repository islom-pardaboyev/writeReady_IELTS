import { useRevealAfterLoading } from "@/hooks/useRevealAfterLoading";
import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, CircleCheck, CircleStop, Link2, Maximize2, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QrCode } from "@/components/ui/QrCode";
import { Initials, LoadError, Notice, Panel, RowSkeletons } from "@/components/staff/parts";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/pages/writing/admin/format";
import {
  createInvite, inviteLink, inviteStatus, setJoinTier, terminateInvite, type InviteStatus,
} from "@/lib/centerInvite";
import { PLAN_INFO } from "@/lib/plans";
import { CENTER_PLAN_IDS } from "@/lib/centerPricing";

/**
 * A learning center's invite link, in the center portal and the admin panel.
 *
 * One link works for 10 minutes and for as many students as there are
 * places. They open it, sign in, and join (src/pages/JoinPage.tsx). The
 * server makes the link and counts the places (api/_lib/routes/centerInvite.ts);
 * this panel shows it, counts the minutes down against the server's clock,
 * and refreshes who joined every few seconds while it is open.
 */

const LINK_SECONDS = 10 * 60;
const WARN_SECONDS = 2 * 60;
const POLL_MS = 4000;

const pad = (n: number) => String(n).padStart(2, "0");
const mmss = (sec: number) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

interface Props {
  centerId: string;
  centerName: string;
  /** The portal's confirm dialog (useConfirm), so the two screens ask the same way. */
  confirm: (message: string, options?: { title?: string; confirmLabel?: string; destructive?: boolean }) => Promise<boolean>;
  /** Called when more students have joined, so the list beside the panel reloads. */
  onJoined: () => void;
}

export function InviteLinkPanel({ centerId, centerName, confirm, onJoined }: Props) {
  const [status, setStatus] = useState<InviteStatus | null>(null);
  // How far the server's clock is ahead of this browser's.
  const [skew, setSkew] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const sweep = useRevealAfterLoading(loading && !status);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"create" | "terminate" | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const joinedCount = useRef<number | null>(null);
  const linkField = useRef<HTMLInputElement>(null);
  // The portal passes a new function on every render; keeping it in a ref
  // stops each keystroke in its search box from refetching the link.
  const onJoinedRef = useRef(onJoined);
  onJoinedRef.current = onJoined;

  const apply = useCallback((s: InviteStatus) => {
    setStatus(s);
    setSkew(s.serverNow - Date.now());
    setFailed(false);
    const n = s.invite?.joined.length ?? 0;
    // The first read only sets the baseline; later growth reloads the list.
    if (joinedCount.current !== null && n > joinedCount.current) onJoinedRef.current();
    joinedCount.current = n;
  }, []);

  const load = useCallback(async () => {
    const r = await inviteStatus(centerId);
    if (r.ok) apply(r);
    else setFailed(true);
    setLoading(false);
  }, [centerId, apply]);

  useEffect(() => {
    joinedCount.current = null;
    setLoading(true);
    void load();
  }, [load]);

  const invite = status?.invite ?? null;
  const serverNow = now + skew;
  const remaining = invite ? Math.max(0, Math.ceil((invite.expiresAt - serverNow) / 1000)) : 0;
  const live = invite?.state === "active" && remaining > 0;
  const phase: "none" | "active" | "ended" | "terminated" = !invite ? "none" : invite.state === "terminated" ? "terminated" : live ? "active" : "ended";

  // The countdown, and the list of who joined, only run while the link does.
  useEffect(() => {
    if (!live) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(() => { if (!document.hidden) void load(); }, POLL_MS);
    return () => { window.clearInterval(tick); window.clearInterval(poll); };
  }, [live, load]);

  // The moment it runs out, ask the server what the link ended as.
  const wasLive = useRef(false);
  useEffect(() => {
    if (wasLive.current && !live) void load();
    wasLive.current = live;
  }, [live, load]);

  const placesLeft = status ? Math.max(0, status.placesLimit - status.placesUsed) : 0;
  const joined = invite?.joined ?? [];
  const link = invite ? inviteLink(invite.token) : "";
  const shown = link.replace(/^https?:\/\//, "");
  const warn = live && remaining <= WARN_SECONDS;

  const make = async () => {
    setError("");
    setBusy("create");
    const r = await createInvite(centerId);
    if (r.ok) { apply(r); setNow(Date.now()); } else setError(r.error);
    setBusy(null);
  };

  const terminate = async () => {
    if (!invite) return;
    const n = joined.length;
    const message = `Nobody else can join with it, including students who already opened it. ${
      n === 0 ? "Nobody has joined with it yet." : `The ${n} ${plural(n, "student who joined stays", "students who joined stay")} in your list.`
    } You can make a new link at any time.`;
    if (!(await confirm(message, { title: "Terminate this link?", confirmLabel: "Terminate link", destructive: true }))) return;
    setError("");
    setBusy("terminate");
    const r = await terminateInvite(centerId);
    if (r.ok) apply(r);
    else { setError(r.error); void load(); }
    setBusy(null);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: select the link so Ctrl+C or a long press finishes it.
      linkField.current?.focus();
      linkField.current?.select();
    }
  };

  if (loading && !status) return <div className="mt-6 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)]"><RowSkeletons rows={3} /></div>;
  if (failed && !status) return <LoadError what="the invite link" onRetry={() => { setLoading(true); void load(); }} className="mt-6" />;

  const blockedNotice = status?.paymentPending ? (
    <Notice tone="warning" className="mt-1">
      WriteReady has not confirmed your payment yet, so links are switched off. They start working as soon as it is confirmed.
    </Notice>
  ) : status?.contractEnded ? (
    <Notice tone="error" className="mt-1">
      Your contract has ended, so a new student would get nothing and links are switched off. Contact WriteReady to renew it.
    </Notice>
  ) : placesLeft === 0 && phase !== "active" ? (
    <Notice tone="warning" className="mt-1">
      All <span className="font-mono">{status?.placesLimit}</span> places are used. Remove a student or contact WriteReady to raise your limit.
    </Notice>
  ) : null;
  const canMake = !status?.contractEnded && !status?.paymentPending && placesLeft > 0;

  // Which plan the next students get, when the center bought more than one.
  const boughtTiers = status ? CENTER_PLAN_IDS.filter((id) => status.seatPlans[id] > 0) : [];
  const chooseTier = async (tier: string) => {
    setError("");
    const r = await setJoinTier(centerId, tier);
    if (r.ok) apply(r); else setError(r.error);
  };
  const tierPicker = status && boughtTiers.length > 1 ? (
    <Panel className="mt-6" title="Plan for new students" description="Students who join with the link are given this plan while it has free places.">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="join-tier" className="sr-only">Plan for new students</label>
        <select
          id="join-tier"
          value={status.joinTier ?? ""}
          onChange={(e) => void chooseTier(e.target.value)}
          className="h-10 rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
        >
          {boughtTiers.map((id) => {
            const free = status.seatPlans[id] - status.usedByTier[id];
            return (
              <option key={id} value={id} disabled={free <= 0}>
                {PLAN_INFO[id].label} · {free} free of {status.seatPlans[id]}
              </option>
            );
          })}
          {status.joinTier === null && <option value="">All places are used</option>}
        </select>
        <span className="text-xs text-[var(--text-secondary)]">You can move a student to another plan later, in the Students list.</span>
      </div>
    </Panel>
  ) : null;

  const makeButton = (label: string) => (
    <Button onClick={make} loading={busy === "create"} disabled={!canMake || busy !== null}>
      {busy === "create" ? "Making the link…" : <><Link2 aria-hidden="true" /> {label}</>}
    </Button>
  );
  const placesText = (
    <span className="text-sm text-[var(--text-secondary)]">
      <span className="font-mono font-semibold text-[var(--text-primary)]">{placesLeft}</span> {plural(placesLeft, "place", "places")} left of{" "}
      <span className="font-mono">{status?.placesLimit}</span>
    </span>
  );

  let panel;
  if (phase === "active" && invite) {
    const pct = Math.min(100, (remaining / LINK_SECONDS) * 100);
    panel = (
      <Panel
        className="mt-6"
        title="Class link"
        description={<>Made at <span className="font-mono">{hhmm(invite.createdAt)}</span>. It works for 10 minutes.</>}
        action={
          <div className="flex shrink-0 items-center gap-3">
            <Badge variant={warn ? "warning" : "success"}>{warn ? "Ending soon" : "Active"}</Badge>
            <div className="flex items-baseline gap-1.5">
              <span
                className={cn("font-mono text-[1.75rem] font-semibold leading-none tabular-nums text-[var(--text-primary)]", warn && "text-amber-700 dark:text-amber-300")}
                role="timer"
                aria-label={`${Math.floor(remaining / 60)} minutes ${remaining % 60} seconds left`}
              >
                {mmss(remaining)}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">left</span>
            </div>
          </div>
        }
      >
        <div
          role="progressbar"
          aria-label="Time left on the link"
          aria-valuemin={0}
          aria-valuemax={LINK_SECONDS}
          aria-valuenow={remaining}
          className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]"
        >
          <div
            className={cn("h-full rounded-full transition-[width] duration-1000 ease-linear motion-reduce:transition-none", warn ? "bg-amber-500" : "bg-[var(--ink-blue)]")}
            style={{ width: `${pct}%` }}
          />
        </div>

        {placesLeft === 0 && (
          <Notice tone="warning" className="mt-4">
            All <span className="font-mono">{status?.placesLimit}</span> places are used, so nobody can join with this link until you free one.
          </Notice>
        )}

        <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_232px]">
          <div className="min-w-0">
            <label htmlFor="invite-link" className="text-sm font-medium text-[var(--text-primary)]">Link</label>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <Input
                ref={linkField}
                id="invite-link"
                readOnly
                value={shown}
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 bg-[var(--bg-subtle)] font-mono text-sm sm:flex-1"
              />
              <Button onClick={copy} className="w-full shrink-0 sm:w-auto">
                {copied ? <CircleCheck aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </Button>
              <span role="status" className="sr-only">{copied ? "Link copied" : ""}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(`Join ${centerName} on WriteReady. The link works for 10 minutes.`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Send aria-hidden="true" /> Send on Telegram
                </a>
              </Button>
              <Button variant="outline" onClick={() => setQrOpen(true)}>
                <Maximize2 aria-hidden="true" /> Show full screen image
              </Button>
            </div>
            <p className="mt-3.5 max-w-[48ch] text-xs leading-relaxed text-[var(--text-secondary)]">
              Anyone with this link can join while places are free. Everyone who joins sees your center's plan on their dashboard.
            </p>
          </div>
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-3xl bg-field-lilac p-4">
            <div className="rounded-2xl bg-white p-3 shadow-[0_8px_24px_rgba(20,19,43,0.22)]">
              <QrCode text={link} size={156} label="QR code for the invite link" />
            </div>
            <p className="text-xs font-medium text-field-ink/85">Scan to join</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] pt-4">
          {placesText}
          <Button variant="dangerOutline" onClick={terminate} loading={busy === "terminate"} disabled={busy !== null}>
            {busy === "terminate" ? "Terminating…" : <><CircleStop aria-hidden="true" /> Terminate link</>}
          </Button>
        </div>
      </Panel>
    );
  } else if (phase === "ended" || phase === "terminated") {
    const early = phase === "terminated" && invite?.terminatedAt ? Math.max(0, Math.round((invite.expiresAt - invite.terminatedAt) / 1000)) : 0;
    panel = (
      <Panel
        className="mt-6"
        title="Class link"
        description={<>Made at <span className="font-mono">{hhmm(invite!.createdAt)}</span>.</>}
        action={<Badge variant="secondary">{phase === "terminated" ? "Terminated" : "Ended"}</Badge>}
      >
        {phase === "terminated" && invite?.terminatedAt ? (
          <Notice tone="info">
            You terminated this link at <span className="font-mono">{hhmm(invite.terminatedAt)}</span>
            {early > 0 && <>, with <span className="font-mono">{mmss(early)}</span> left</>}. Nobody can use it now.
          </Notice>
        ) : (
          <Notice tone="info">This link ended at <span className="font-mono">{hhmm(invite!.expiresAt)}</span>. Nobody can use it now.</Notice>
        )}
        {blockedNotice}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          {makeButton("Make a new link")}
          <span className="text-sm text-[var(--text-secondary)]">
            <span className="font-mono font-semibold text-[var(--text-primary)]">{joined.length}</span> {plural(joined.length, "student joined", "students joined")} with it.{" "}
            <span className="font-mono">{placesLeft}</span> {plural(placesLeft, "place", "places")} left.
          </span>
        </div>
      </Panel>
    );
  } else {
    panel = (
      <Panel className="mt-6" title="Invite your students with a link" description="Make one link, send it to your class chat, and students join in under a minute. A link works for 10 minutes.">
        <ol className="grid gap-2.5">
          {[
            ["bg-field-lilac", "Make a link and copy it, or show the QR code on the screen."],
            ["bg-field-mint", "Students open it, sign in or create an account, and confirm their name."],
            ["bg-field-amber", "They appear in your list with your plan already active."],
          ].map(([tone, text], i) => (
            <li key={text} className="flex items-center gap-3 text-sm text-[var(--text-primary)]">
              <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-[10px] font-mono text-xs font-bold text-field-ink", tone)}>{i + 1}</span>
              {text}
            </li>
          ))}
        </ol>
        {blockedNotice && <div className="mt-4">{blockedNotice}</div>}
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {makeButton("Make a 10-minute link")}
          {placesText}
        </div>
      </Panel>
    );
  }

  return (
    <div className={sweep || undefined}>
      {error && <Notice tone="error" className="mt-5">{error}</Notice>}
      {failed && status && (
        <Notice tone="warning" className="mt-5">Could not refresh the link just now. It keeps trying.</Notice>
      )}
      {tierPicker}
      {panel}

      {invite && (
        <Panel
          className="mt-6"
          title="Joined with this link"
          action={<Badge variant="secondary" className="font-mono">{joined.length}</Badge>}
          bodyClassName="px-0 pb-2"
        >
          {joined.length === 0 ? (
            <p className="px-5 pb-3 text-sm text-[var(--text-secondary)]">Nobody has joined yet. Students appear here as they join.</p>
          ) : (
            <ul>
              {joined.map((j) => (
                <li key={j.uid} className="flex items-center gap-3 border-t border-[var(--border-color)] px-5 py-2.5 first:border-t-0">
                  <Initials name={j.fullName} size={32} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-primary)]">{j.fullName}</span>
                  <span className="shrink-0 text-xs text-[var(--text-secondary)]">{j.joinedAt ? timeAgo(new Date(j.joinedAt)) : "just now"}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <Dialog open={qrOpen && !!invite} onOpenChange={setQrOpen}>
        {/* Fills the whole screen on a white ground, so a screenshot holds only the code. */}
        <DialogContent className="inset-0 left-0 top-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 gap-0 rounded-none border-0 bg-white p-0 text-neutral-900">
          <DialogHeader className="sr-only">
            <DialogTitle>Join {centerName}</DialogTitle>
            <DialogDescription>
              Point your phone's camera at the code{live ? <>. Open for <span className="font-mono">{mmss(remaining)}</span>.</> : ". This link has ended."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex h-full w-full flex-col items-center justify-center gap-5 p-4 text-center">
            <QrCode
              text={link}
              size={Math.max(200, Math.min(window.innerWidth, window.innerHeight) - 140)}
              label="QR code for the invite link"
            />
            <p className="break-all font-mono text-base text-neutral-700">{shown}</p>
            <p className="text-sm text-neutral-600">
              Join {centerName}
              {live ? <> · open for <span className="font-mono">{mmss(remaining)}</span></> : " · this link has ended"}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
