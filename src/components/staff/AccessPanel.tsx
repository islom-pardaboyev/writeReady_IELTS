import { Reveal } from "@/components/ui/Reveal";
import { useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { useConfirm } from "@/hooks/useConfirm";
import { makeSetupLink, type AccessState, type StaffKind } from "@/lib/staffSetup";
import { Notice } from "./parts";

/**
 * A teacher's or learning center's portal access in the admin panel: whether
 * they have set their own password, and the setup link that lets them
 * (api/_lib/routes/staffSetup.ts). The admin never sees or sets the password.
 */

function when(ms: number): string {
  return new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function stateLine(a: AccessState): string {
  switch (a.state) {
    case "none":
      return "No password yet. Make a setup link and send it to them.";
    case "sent":
      return `Setup link sent. It works until ${when(a.linkExpiresAt ?? 0)}.${a.passwordSetAt ? ` Their current password (set ${when(a.passwordSetAt)}) works until they choose a new one.` : ""}`;
    case "expired":
      return `The setup link ended on ${when(a.linkExpiresAt ?? 0)} without being used. Make a new one.`;
    case "set":
      return a.passwordSetAt ? `They set their own password on ${when(a.passwordSetAt)}.` : "They have set their own password.";
  }
}

/** A short badge for list rows; nothing once the password is set. */
export function AccessBadge({ access }: { access: AccessState | undefined }) {
  if (!access || access.state === "set") return null;
  const [variant, label] =
    access.state === "sent" ? (["info", "Link sent"] as const)
    : access.state === "expired" ? (["warning", "Link expired"] as const)
    : (["warning", "No password"] as const);
  return <Badge variant={variant} className="shrink-0 text-[0.7rem]">{label}</Badge>;
}

export function AccessPanel({
  kind,
  targetId,
  name,
  access,
  loadFailed,
  onRetry,
  onChanged,
}: {
  kind: StaffKind;
  targetId: string;
  name: string;
  /** undefined while loading. */
  access: AccessState | undefined;
  loadFailed: boolean;
  onRetry: () => void;
  /** Called after a link is made, so the states are read again. */
  onChanged: () => void;
}) {
  const { confirm, dialog } = useConfirm();
  const [link, setLink] = useState<{ url: string; expiresAt: number; for: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // The link is only kept on screen for the account it was made for.
  const shown = link && link.for === `${kind}_${targetId}` ? link : null;
  const live = access?.state === "sent";

  const make = async () => {
    if (live && !(await confirm("The link they have now stops working at once.", { title: "Make a new setup link?", confirmLabel: "Make new link" }))) return;
    setBusy(true);
    setError("");
    setCopied(false);
    const r = await makeSetupLink(kind, targetId);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setLink({ url: r.url, expiresAt: r.expiresAt, for: `${kind}_${targetId}` });
    onChanged();
  };

  const copy = async () => {
    if (!shown) return;
    try {
      await navigator.clipboard.writeText(shown.url);
      setCopied(true);
    } catch {
      setError("Could not copy. Select the link and copy it yourself.");
    }
  };

  return (
    <div className="rounded-lg border border-[var(--border-color)] px-4 py-3">
      {dialog}
      <Reveal loading={!access}>{loadFailed && !access ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--text-secondary)]">Could not load the access state.</p>
          <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button>
        </div>
      ) : !access ? (
        <div aria-hidden="true" className="h-9 animate-pulse rounded-lg bg-[var(--bg-subtle)] motion-reduce:animate-none" />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-sm text-[var(--text-primary)]">{stateLine(access)}</p>
          <Button variant={access.state === "set" ? "outline" : "default"} size="sm" onClick={make} loading={busy}>
            <Link2 aria-hidden="true" /> {access.state === "none" ? "Make setup link" : "Make a new link"}
          </Button>
        </div>
      )}</Reveal>
      {shown && (
        <div className="mt-3 border-t border-[var(--border-color)] pt-3">
          <label htmlFor={`setup-link-${targetId}`} className="text-xs font-medium text-[var(--text-secondary)]">
            Setup link for {name}
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id={`setup-link-${targetId}`}
              readOnly
              value={shown.url}
              onFocus={(e) => e.currentTarget.select()}
              className="h-9 min-w-0 flex-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 font-mono text-xs text-[var(--text-primary)]"
            />
            <Button variant="outline" size="sm" onClick={copy} aria-label="Copy setup link">
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Send it to them yourself, for example on Telegram. It works once, until {when(shown.expiresAt)}. It is not shown again after you leave this page.
          </p>
        </div>
      )}
      {error && <Notice tone="error" className="mt-3">{error}</Notice>}
    </div>
  );
}
