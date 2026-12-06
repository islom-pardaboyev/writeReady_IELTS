import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Notice, Switch } from "@/components/staff/parts";
import { DetailSection } from "@/components/staff/ListDetail";
import { pilotContractText } from "./pilotContract";
import type { Pilot } from "./pilot";
import type { UserRow } from "./types";

const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** True for a real calendar day written as yyyy-mm-dd. */
function validKey(s: string): boolean {
  const m = KEY.exec(s);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return key(d) === s;
}

/** Today and two months later (clamped to the month's last day), as local yyyy-mm-dd. */
function defaultDates(): { startedAt: string; endsAt: string } {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + 2, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const end = new Date(first.getFullYear(), first.getMonth(), Math.min(now.getDate(), last));
  return { startedAt: key(now), endsAt: key(end) };
}

/** Why this pilot cannot be saved, or "" when it can. */
function problemOf(p: Pilot): string {
  if (p.active) {
    if (!validKey(p.startedAt)) return "Started needs a date.";
    if (!validKey(p.endsAt)) return "Ends needs a date.";
    if (p.endsAt < p.startedAt) return "Ends cannot be before Started.";
  } else {
    if (p.startedAt && !validKey(p.startedAt)) return "Started is not a valid date.";
    if (p.endsAt && !validKey(p.endsAt)) return "Ends is not a valid date.";
  }
  if (p.examDate && !validKey(p.examDate)) return "Exam date is not a valid date.";
  if (p.pausedUntil && !validKey(p.pausedUntil)) return "Paused until is not a valid date.";
  return "";
}

const EMPTY: Pilot = { active: false, startedAt: "", endsAt: "", examDate: "", pausedUntil: "", note: "", questionsSent: false, bandSent: false };

/** The pilot contract of one student: every field at once, saved together. Mount with key={user.id}. */
export function PilotBlock({ user, busy, onSave }: { user: UserRow; busy: boolean; onSave: (next: Pilot) => Promise<void> }) {
  const [draft, setDraft] = useState<Pilot>(user.pilot ?? EMPTY);
  const [problem, setProblem] = useState("");
  const [contract, setContract] = useState("");
  const [copied, setCopied] = useState(false);
  const set = (patch: Partial<Pilot>) => { setDraft((d) => ({ ...d, ...patch })); setProblem(""); setContract(""); };

  const toggle = (on: boolean) => {
    // First time on: the standard two months from today.
    if (on && !draft.startedAt && !draft.endsAt) set({ active: true, ...defaultDates() });
    else set({ active: on });
  };

  const submit = () => {
    const p = problemOf(draft);
    setProblem(p);
    if (!p) void onSave(draft);
  };

  // The message for this student, from what is on screen (saved or not).
  // It needs both dates, whatever the Pilot switch says.
  const makeContract = () => {
    if (!validKey(draft.startedAt) || !validKey(draft.endsAt) || draft.endsAt < draft.startedAt) {
      setProblem("Fill Started and Ends with real dates first.");
      return;
    }
    const p = problemOf(draft);
    setProblem(p);
    if (!p) { setContract(pilotContractText(draft)); setCopied(false); }
  };

  const copyContract = async () => {
    try {
      await navigator.clipboard.writeText(contract);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the text is on screen to copy by hand.
    }
  };

  const dateField = (id: string, label: string, value: string, onChange: (v: string) => void, required: boolean) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-[var(--text-primary)]">
        {label}
        {!required && <span className="font-normal text-[var(--ad-faint)]"> optional</span>}
      </label>
      <Input id={id} name={id} type="date" value={value} disabled={busy} onChange={(e) => onChange(e.target.value)} />
    </div>
  );

  const check = (id: string, label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm text-[var(--text-primary)]">
      <input
        id={id}
        type="checkbox"
        className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--ink-blue)]"
        checked={checked}
        disabled={busy}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );

  return (
    <DetailSection title="Pilot" description="A student who agreed to use WriteReady for a set period. Row signals show when the Pilot filter is on.">
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="flex items-center gap-3">
          <Switch id="pilot-active" checked={draft.active} onChange={toggle} disabled={busy} label="Pilot" />
          <span className="text-sm font-medium text-[var(--text-primary)]">{draft.active ? "Pilot is on" : "Pilot is off"}</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {dateField("pilot-started", "Started", draft.startedAt, (v) => set({ startedAt: v }), draft.active)}
          {dateField("pilot-ends", "Ends", draft.endsAt, (v) => set({ endsAt: v }), draft.active)}
          {dateField("pilot-exam", "Exam date", draft.examDate, (v) => set({ examDate: v }), false)}
          {dateField("pilot-paused", "Paused until", draft.pausedUntil, (v) => set({ pausedUntil: v }), false)}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pilot-note" className="text-sm font-medium text-[var(--text-primary)]">Note</label>
          <Input id="pilot-note" name="pilot-note" autoComplete="off" value={draft.note} disabled={busy} onChange={(e) => set({ note: e.target.value })} />
          <p className="text-xs text-[var(--ad-faint)]">The student can see this note on their own account data.</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {check("pilot-questions", "Questions received", draft.questionsSent, (v) => set({ questionsSent: v }))}
          {check("pilot-band", "Band received", draft.bandSent, (v) => set({ bandSent: v }))}
        </div>
        {problem && <Notice tone="error">{problem}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline" loading={busy}>Save pilot</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={makeContract}>Generate contract</Button>
        </div>
        {contract && (
          <div className="flex flex-col gap-2">
            <label htmlFor="pilot-contract" className="text-sm font-medium text-[var(--text-primary)]">Contract message</label>
            <textarea
              id="pilot-contract"
              readOnly
              value={contract}
              rows={14}
              className="w-full resize-y rounded-lg border border-[var(--border-strong)] bg-transparent p-3 text-[13.5px] leading-relaxed text-[var(--text-primary)]"
            />
            <div>
              <Button type="button" variant="outline" onClick={copyContract}>{copied ? "Copied" : "Copy message"}</Button>
            </div>
          </div>
        )}
      </form>
    </DetailSection>
  );
}
