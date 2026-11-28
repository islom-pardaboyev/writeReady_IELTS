import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { Check, Copy, Dices, RefreshCw, TicketPercent, Trash2 } from "lucide-react";
import { useConfirm } from "@/hooks/useConfirm";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState, Field, LoadError, Notice, PageHeading, Panel, RowSkeletons, Switch, selectClass } from "@/components/staff/parts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  MAX_PROMO_PERCENT, MAX_PROMO_REPORTS, PROMO_CODES, REDEMPTIONS, normalizeCode, type PromoAudience, type PromoKind,
} from "@shared/promoRules";
import { logAdminAction } from "./adminLog";
import { formatDate } from "./format";
import { formatDateTime } from "@/lib/duration";
import type { UserRow } from "./types";

/**
 * Promo codes (api/_lib/promo.ts). Made and switched on or off here, straight
 * in Firestore under the admin rule; students use them on the Pricing page
 * through /api/promo, which is the only place a code changes an account.
 */

interface PromoRow {
  code: string;
  kind: PromoKind;
  value: number;
  maxUses: number | null;
  uses: number;
  expiresAt: number | null;
  active: boolean;
  onlyUid: string | null;
  onlyEmail: string | null;
  audience: PromoAudience;
  note: string;
  createdAt: number;
}

interface Redemption { uid: string; email: string; at: number; code: string; kind: PromoKind; value: number }

const toRow = (code: string, d: Record<string, unknown>): PromoRow => ({
  code,
  kind: d.kind === "percent" ? "percent" : "reports",
  value: typeof d.value === "number" ? d.value : 0,
  maxUses: typeof d.maxUses === "number" ? d.maxUses : null,
  uses: typeof d.uses === "number" ? d.uses : 0,
  expiresAt: typeof d.expiresAt === "number" ? d.expiresAt : null,
  active: d.active === true,
  onlyUid: typeof d.onlyUid === "string" && d.onlyUid ? d.onlyUid : null,
  onlyEmail: typeof d.onlyEmail === "string" && d.onlyEmail ? d.onlyEmail : null,
  audience: d.audience === "new" || d.audience === "paid" ? d.audience : "anyone",
  note: typeof d.note === "string" ? d.note : "",
  createdAt: typeof d.createdAt === "number" ? d.createdAt : 0,
});

const AUDIENCE_TEXT: Record<PromoAudience, string> = {
  anyone: "Anyone",
  new: "Only students who never paid",
  paid: "Only students who paid before",
};

const givesText = (kind: PromoKind, value: number) =>
  kind === "reports" ? `${value} free ${value === 1 ? "report" : "reports"}` : `${value}% off the next payment`;

function randomCode(): string {
  // No 0/O or 1/I, so a code read out over the phone is typed right.
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return "WR" + Array.from(bytes, (b) => letters[b % letters.length]).join("");
}

/** The end of the chosen day in Tashkent (UTC+5), as ms. */
function endOfDay(date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return Date.parse(`${date}T23:59:59+05:00`);
}

function statusOf(p: PromoRow, now: number): { label: string; variant: "success" | "secondary" | "warning" } {
  if (!p.active) return { label: "Off", variant: "secondary" };
  if (p.expiresAt !== null && now > p.expiresAt) return { label: "Expired", variant: "warning" };
  if (p.maxUses !== null && p.uses >= p.maxUses) return { label: "Used up", variant: "warning" };
  return { label: "Active", variant: "success" };
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-7 w-7"
      aria-label={`Copy ${text}`}
      title="Copy"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }).catch(() => {});
      }}
    >
      {done ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
      <span className="sr-only" aria-live="polite">{done ? `${text} copied` : ""}</span>
    </Button>
  );
}

function Redemptions({ list, onOpenUser }: { list: Redemption[] | undefined; onOpenUser: (uid: string) => void }) {
  if (!list) return <p className="text-sm text-[var(--text-secondary)]">Loading…</p>;
  if (!list.length) return <p className="text-sm text-[var(--text-secondary)]">Nobody has used it yet.</p>;
  return (
    <ul className="space-y-1 text-sm">
      {list.map((r) => (
        <li key={r.uid} className="flex flex-wrap gap-x-3">
          <UserLink r={r} onOpenUser={onOpenUser} />
          <span className="text-[var(--text-secondary)] tabular-nums">{r.at ? formatDateTime(r.at) : ""}</span>
        </li>
      ))}
    </ul>
  );
}

function UserLink({ r, onOpenUser }: { r: Redemption; onOpenUser: (uid: string) => void }) {
  return (
    <button
      type="button"
      className="text-left font-medium text-[var(--text-primary)] underline-offset-2 [overflow-wrap:anywhere] hover:underline focus-visible:underline focus-visible:outline-none"
      onClick={() => onOpenUser(r.uid)}
    >
      {r.email || r.uid}
    </button>
  );
}

export function PromoSection({ users, onOpenUser }: { users: UserRow[]; onOpenUser: (uid: string) => void }) {
  const { confirm, dialog } = useConfirm();
  const [codes, setCodes] = useState<PromoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // Who used each code, read for every code at once (a few small sub-collections).
  const [used, setUsed] = useState<Record<string, Redemption[]> | null>(null);
  const [usedFailed, setUsedFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [code, setCode] = useState(randomCode);
  const [kind, setKind] = useState<PromoKind>("reports");
  const [audience, setAudience] = useState<PromoAudience>("anyone");
  const [value, setValue] = useState("1");
  const [maxUses, setMaxUses] = useState("");
  const [ends, setEnds] = useState("");
  const [forEmail, setForEmail] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const snap = await getDocs(query(collection(db, PROMO_CODES), orderBy("createdAt", "desc")));
      const rows = snap.docs.map((d) => toRow(d.id, d.data()));
      setCodes(rows);
      setUsedFailed(false);
      try {
        const lists = await Promise.all(rows.map(async (p) => {
          const r = await getDocs(collection(db, PROMO_CODES, p.code, REDEMPTIONS));
          return [p.code, r.docs.map((d): Redemption => ({
            uid: d.id,
            email: typeof d.get("email") === "string" ? d.get("email") : "",
            at: typeof d.get("at") === "number" ? d.get("at") : 0,
            code: p.code,
            kind: d.get("kind") === "percent" ? "percent" : d.get("kind") === "reports" ? "reports" : p.kind,
            value: typeof d.get("value") === "number" ? d.get("value") : p.value,
          })).sort((a, b) => b.at - a.at)] as const;
        }));
        setUsed(Object.fromEntries(lists));
      } catch (e) {
        console.error(e);
        setUsedFailed(true);
        setUsed({});
      }
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const max = kind === "reports" ? MAX_PROMO_REPORTS : MAX_PROMO_PERCENT;
  const normalized = normalizeCode(code);
  const n = Number(value);
  const valueOk = Number.isInteger(n) && n >= 1 && n <= max;
  const usesOk = maxUses === "" || (Number.isInteger(Number(maxUses)) && Number(maxUses) >= 1);
  const endsAt = ends ? endOfDay(ends) : null;
  const endsOk = !ends || (endsAt !== null && endsAt > Date.now());
  const email = forEmail.trim().toLowerCase();
  const forUser = useMemo(() => (email ? users.find((u) => (u.email ?? "").toLowerCase() === email) ?? null : null), [email, users]);
  const forOk = !email || forUser !== null;
  const ready = Boolean(normalized) && valueOk && usesOk && endsOk && forOk;

  const create = async () => {
    if (!ready || !normalized) return;
    setBusy(true);
    setNotice(null);
    try {
      const ref = doc(db, PROMO_CODES, normalized);
      if ((await getDoc(ref)).exists()) {
        setNotice({ tone: "error", text: `${normalized} already exists. Choose another code.` });
        setBusy(false);
        return;
      }
      const row: PromoRow = {
        code: normalized,
        kind,
        value: n,
        maxUses: maxUses === "" ? null : Number(maxUses),
        uses: 0,
        expiresAt: endsAt,
        active: true,
        onlyUid: forUser?.id ?? null,
        onlyEmail: forUser?.email ?? null,
        audience,
        note: note.trim().slice(0, 200),
        createdAt: Date.now(),
      };
      const { code: _code, ...stored } = row;
      await setDoc(ref, stored);
      setCodes((list) => [row, ...list]);
      setUsed((u) => ({ ...(u ?? {}), [normalized]: [] }));
      const ok = await logAdminAction(db, {
        kind: "promo_create",
        summary: `${normalized}: ${givesText(kind, n)}${row.maxUses ? `, ${row.maxUses} people` : ""}${audience !== "anyone" ? `, ${AUDIENCE_TEXT[audience].toLowerCase()}` : ""}${forUser ? `, only for ${forUser.email}` : ""}`,
        uid: forUser?.id,
        email: forUser?.email,
      });
      setNotice({ tone: "success", text: `${normalized} is ready.${ok ? "" : " (It could not be written to the activity log.)"}` });
      setCode(randomCode());
      setMaxUses("");
      setEnds("");
      setForEmail("");
      setAudience("anyone");
      setNote("");
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not save the code. Try again." });
    }
    setBusy(false);
  };

  const toggle = async (p: PromoRow, active: boolean) => {
    try {
      await updateDoc(doc(db, PROMO_CODES, p.code), { active });
      setCodes((list) => list.map((c) => (c.code === p.code ? { ...c, active } : c)));
      await logAdminAction(db, { kind: "promo_change", summary: `${p.code} turned ${active ? "on" : "off"}` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: `Could not turn ${p.code} ${active ? "on" : "off"}. Try again.` });
    }
  };

  // Who used it stays in the activity log; the reports and discounts already given stay too.
  const remove = async (p: PromoRow) => {
    const ok = await confirm(
      `Delete ${p.code}? Nobody can use it after this. Reports or discounts it already gave stay with the students. This cannot be undone.`,
      { title: "Delete promo code?", confirmLabel: "Delete code" },
    );
    if (!ok) return;
    setNotice(null);
    try {
      const used = await getDocs(collection(db, PROMO_CODES, p.code, REDEMPTIONS));
      for (let i = 0; i < used.docs.length; i += 400) {
        const batch = writeBatch(db);
        used.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      await deleteDoc(doc(db, PROMO_CODES, p.code));
      setCodes((list) => list.filter((c) => c.code !== p.code));
      setUsed((u) => {
        if (!u) return u;
        const { [p.code]: _gone, ...rest } = u;
        return rest;
      });
      if (open === p.code) setOpen(null);
      await logAdminAction(db, { kind: "promo_change", summary: `${p.code} deleted (${givesText(p.kind, p.value)}, used ${p.uses} times)` });
      setNotice({ tone: "success", text: `${p.code} is deleted.` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: `Could not delete ${p.code}. Try again.` });
    }
  };

  const now = Date.now();
  const allUses = useMemo(() => Object.values(used ?? {}).flat().sort((a, b) => b.at - a.at), [used]);

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10">
      {dialog}
      <PageHeading
        title="Promo codes"
        description="Codes students enter on the Pricing page. A code gives free reports at once, or a discount on their next card payment."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw aria-hidden="true" className={loading ? "animate-spin motion-reduce:animate-none" : undefined} /> Refresh
          </Button>
        }
      />

      <Panel title="New code" className="mb-6">
        {notice && <Notice tone={notice.tone} className="mb-4">{notice.text}</Notice>}
        <form
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => { e.preventDefault(); create(); }}
        >
          <Field label="Code" htmlFor="promo-code" hint="3 to 20 letters and numbers." error={code && !normalized ? "Use only letters and numbers, 3 to 20." : undefined}>
            <div className="flex gap-2">
              <Input id="promo-code" name="promo-code" autoComplete="off" spellCheck={false} translate="no" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono uppercase" />
              <Button type="button" variant="outline" size="icon" aria-label="Make a random code" title="Random code" onClick={() => setCode(randomCode())}>
                <Dices aria-hidden="true" />
              </Button>
            </div>
          </Field>
          <Field label="Gives" htmlFor="promo-kind">
            <select id="promo-kind" className={selectClass} value={kind} onChange={(e) => { setKind(e.target.value as PromoKind); setValue(e.target.value === "percent" ? "20" : "1"); }}>
              <option value="reports">Free reports, added at once</option>
              <option value="percent">A discount on the next payment</option>
            </select>
          </Field>
          <Field label={kind === "reports" ? "How many reports" : "Discount (%)"} htmlFor="promo-value" hint={`1 to ${max}.`} error={value && !valueOk ? `Choose a whole number from 1 to ${max}.` : undefined}>
            <Input id="promo-value" name="promo-value" type="number" inputMode="numeric" min={1} max={max} value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" />
          </Field>
          <Field label="How many people can use it" htmlFor="promo-uses" optional hint="Leave empty for no limit. Each student can use a code once." error={!usesOk ? "Use a whole number, 1 or more." : undefined}>
            <Input id="promo-uses" name="promo-uses" type="number" inputMode="numeric" min={1} placeholder="No limit" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} className="font-mono" />
          </Field>
          <Field label="Works until" htmlFor="promo-ends" optional hint="The end of that day, Tashkent time." error={!endsOk ? "Choose a day from today on." : undefined}>
            <Input id="promo-ends" name="promo-ends" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
          </Field>
          <Field label="Only for this account" htmlFor="promo-for" optional hint={forUser ? `Only ${forUser.email} can use it.` : "Their email. Leave empty for anyone."} error={!forOk ? "No user has this email." : undefined}>
            <Input id="promo-for" name="promo-for" type="email" autoComplete="off" spellCheck={false} placeholder="student@email.com…" value={forEmail} onChange={(e) => setForEmail(e.target.value)} />
          </Field>
          <Field
            label="Who can use it"
            htmlFor="promo-audience"
            hint={audience === "new" ? "Not for anyone who has had a paid plan or bought a pack." : audience === "paid" ? "Only for anyone who has had a paid plan or bought a pack." : "Anyone with an account."}
          >
            <select id="promo-audience" className={selectClass} value={audience} onChange={(e) => setAudience(e.target.value as PromoAudience)}>
              <option value="anyone">{AUDIENCE_TEXT.anyone}</option>
              <option value="new">{AUDIENCE_TEXT.new}</option>
              <option value="paid">{AUDIENCE_TEXT.paid}</option>
            </select>
          </Field>
          <Field label="Note for yourself" htmlFor="promo-note" optional>
            <Input id="promo-note" name="promo-note" autoComplete="off" maxLength={200} placeholder="e.g. For students who keep opening new accounts…" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <Button type="submit" loading={busy} disabled={!ready}>Make code</Button>
          </div>
        </form>
      </Panel>

      {failed && <LoadError what="the promo codes" onRetry={load} className="mb-4" />}
      {loading && !codes.length ? (
        <RowSkeletons rows={4} />
      ) : !codes.length ? (
        !failed && <EmptyState icon={TicketPercent} title="No codes yet">Codes you make show here, with who used them.</EmptyState>
      ) : (
        <Panel title={`${codes.length} ${codes.length === 1 ? "code" : "codes"}`} bodyClassName="px-0 pb-2">
          <Table className="[&_td]:px-4 [&_td]:py-3 [&_th]:px-4">
            <TableHeader>
              <TableRow className="hover:bg-transparent [&>th]:whitespace-nowrap">
                <TableHead>Code</TableHead>
                <TableHead>Gives</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Used</TableHead>
                <TableHead>Until</TableHead>
                <TableHead>Active</TableHead>
                <TableHead><span className="sr-only">Delete</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {codes.map((p) => {
                const status = statusOf(p, now);
                return [
                  <TableRow key={p.code} className="align-top">
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <span className="font-mono font-semibold text-[var(--text-primary)]">{p.code}</span>
                        <CopyButton text={p.code} />
                      </div>
                      <Badge variant={status.variant} className="mt-1 text-[0.7rem]">{status.label}</Badge>
                      {p.onlyEmail && <p className="mt-1 text-xs text-[var(--text-secondary)] [overflow-wrap:anywhere]">Only {p.onlyEmail}</p>}
                      {p.note && <p className="mt-1 max-w-[280px] text-xs text-[var(--text-secondary)]">{p.note}</p>}
                    </TableCell>
                    <TableCell className="text-[var(--text-primary)]">{givesText(p.kind, p.value)}</TableCell>
                    <TableCell className="text-[var(--text-secondary)]">{p.onlyEmail ? "One account" : AUDIENCE_TEXT[p.audience]}</TableCell>
                    <TableCell className="tabular-nums">
                      <button
                        type="button"
                        className="text-[var(--text-primary)] underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
                        aria-expanded={open === p.code}
                        onClick={() => setOpen(open === p.code ? null : p.code)}
                      >
                        {p.uses}{p.maxUses !== null ? ` of ${p.maxUses}` : ""} {p.maxUses === 1 ? "person" : "people"}
                      </button>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[var(--text-secondary)]">{p.expiresAt ? formatDate(new Date(p.expiresAt)) : "No end"}</TableCell>
                    <TableCell>
                      <Switch checked={p.active} onChange={(v) => toggle(p, v)} label={`${p.code} is on`} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600 dark:text-red-400" aria-label={`Delete ${p.code}`} title="Delete" onClick={() => remove(p)}>
                        <Trash2 aria-hidden="true" className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>,
                  open === p.code && (
                    <TableRow key={`${p.code}-who`} className="hover:bg-transparent">
                      <TableCell colSpan={7} className="bg-[var(--bg-subtle)]">
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Who used it</p>
                        <Redemptions list={used?.[p.code]} onOpenUser={onOpenUser} />
                      </TableCell>
                    </TableRow>
                  ),
                ];
              })}
            </TableBody>
          </Table>
        </Panel>
      )}

      {codes.length > 0 && (
        <Panel
          title="Who used codes"
          description="Every student who used a code, newest first. Times are your computer's time."
          className="mt-6"
          bodyClassName="px-0 pb-2"
        >
          {usedFailed && <LoadError what="who used the codes" onRetry={load} className="mx-5 mb-3" />}
          {used === null ? (
            <div className="px-5"><RowSkeletons rows={3} /></div>
          ) : !allUses.length ? (
            !usedFailed && <p className="px-5 pb-3 text-sm text-[var(--text-secondary)]">Nobody has used a code yet.</p>
          ) : (
            <Table className="[&_td]:px-4 [&_td]:py-3 [&_th]:px-4">
              <TableHeader>
                <TableRow className="hover:bg-transparent [&>th]:whitespace-nowrap">
                  <TableHead>Student</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Got</TableHead>
                  <TableHead>When</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allUses.map((r) => (
                  <TableRow key={`${r.code}-${r.uid}`}>
                    <TableCell><UserLink r={r} onOpenUser={onOpenUser} /></TableCell>
                    <TableCell className="font-mono font-semibold text-[var(--text-primary)]">{r.code}</TableCell>
                    <TableCell className="text-[var(--text-primary)]">{givesText(r.kind, r.value)}</TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-[var(--text-secondary)]">{r.at ? formatDateTime(r.at) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      )}
    </div>
  );
}
