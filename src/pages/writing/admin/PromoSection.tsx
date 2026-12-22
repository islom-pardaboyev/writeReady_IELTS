import { Reveal } from "@/components/ui/Reveal";
import { foldAway } from '@/lib/foldAway';
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { Check, Copy, Ticket, Trash2 } from "lucide-react";
import { useConfirm } from "@/hooks/useConfirm";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { EmptyState, Field, LoadError, Notice, RowSkeletons, Switch, selectClass } from "@/components/staff/parts";
import { Drawer, IconButton, Tag, tableHeadClass, tableRowClass } from "@/components/staff/kit";
import {
  MAX_PROMO_PERCENT, MAX_PROMO_REPORTS, PROMO_CODES, REDEMPTIONS, normalizeCode, type PromoAudience, type PromoKind,
} from "@shared/promoRules";
import { cn } from "@/lib/utils";
import { logAdminAction } from "./adminLog";
import { formatDate } from "./format";
import { formatDateTime } from "@/lib/duration";
import type { RegisterRefresh, SectionProps, UserRow } from "./types";
import { NumberInput } from "@/components/ui/number-input";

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
    <IconButton
      label={done ? `${text} copied` : `Copy ${text}`}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }).catch(() => {});
      }}
    >
      {done ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
    </IconButton>
  );
}

const COLS = "grid-cols-[140px_minmax(0,1fr)_minmax(0,1.3fr)_140px_110px_60px_40px]";

/** One code in full, and the students who used it, newest first. */
function CodeDrawer({
  code,
  list,
  usedFailed,
  onClose,
  onOpenUser,
  onRetry,
}: {
  code: PromoRow | null;
  list: Redemption[] | undefined;
  usedFailed: boolean;
  onClose: () => void;
  onOpenUser: (uid: string) => void;
  onRetry: () => void;
}) {
  const p = code;
  const status = p ? statusOf(p, Date.now()) : null;
  const count = p ? (list?.length ?? p.uses) : 0;
  return (
    <Drawer open={!!p} onClose={onClose} title={p ? <span className="font-mono">{p.code}</span> : ""}>
      {p && status && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone={status.label === "Active" ? "success" : status.label === "Off" ? "neutral" : "warning"}>{status.label}</Tag>
            <span className="text-[13.5px]">{givesText(p.kind, p.value)}</span>
            <CopyButton text={p.code} />
          </div>
          <dl className="text-[13.5px]">
            {[
              ["Who", p.onlyEmail ? `Only ${p.onlyEmail}` : AUDIENCE_TEXT[p.audience]],
              ["Used", `${p.uses}${p.maxUses !== null ? ` of ${p.maxUses}` : ""} ${p.maxUses === 1 ? "person" : "people"}`],
              ["Works until", p.expiresAt ? formatDate(new Date(p.expiresAt)) ?? "—" : "No end"],
              ...(p.note ? [["Note", p.note]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-4 border-b border-[var(--ad-row)] py-2.5 last:border-b-0">
                <dt className="text-[var(--text-secondary)]">{k}</dt>
                <dd className="text-right [overflow-wrap:anywhere]">{v}</dd>
              </div>
            ))}
          </dl>
          <div>
            <h3 className="mb-2 flex items-baseline justify-between text-sm font-semibold">
              Who used it
              <span className="text-[12.5px] font-normal tabular-nums text-[var(--text-secondary)]">{count} {count === 1 ? "person" : "people"}</span>
            </h3>
            <Reveal loading={!list && !usedFailed}>{usedFailed ? (
              <LoadError what="who used the code" onRetry={onRetry} className="py-6" />
            ) : !list ? (
              <RowSkeletons rows={3} />
            ) : !list.length ? (
              <p className="rounded-lg border border-dashed border-[var(--border-strong)] px-4 py-6 text-center text-[13.5px] text-[var(--text-secondary)]">Nobody has used it yet.</p>
            ) : (
              <ul className="rounded-lg border border-[var(--border-color)]">
                {list.map((r) => (
                  <li key={r.uid} className="flex items-baseline justify-between gap-3 border-b border-[var(--ad-row)] px-3 py-2.5 last:border-b-0">
                    <button
                      type="button"
                      className="min-w-0 text-left text-[13.5px] font-medium [overflow-wrap:anywhere] hover:text-[var(--ink-blue)] hover:underline focus-visible:underline focus-visible:outline-none"
                      onClick={() => onOpenUser(r.uid)}
                    >
                      {r.email || r.uid}
                    </button>
                    <span className="shrink-0 text-xs tabular-nums text-[var(--ad-faint)]">{r.at ? formatDateTime(r.at) : "—"}</span>
                  </li>
                ))}
              </ul>
            )}</Reveal>
          </div>
        </>
      )}
    </Drawer>
  );
}

type Who = PromoAudience | "one";

export function PromoSection({
  users,
  onOpenUser,
  registerRefresh,
  intent,
  clearIntent,
}: { users: UserRow[]; onOpenUser: (uid: string) => void; registerRefresh: RegisterRefresh } & SectionProps) {
  const { confirm, dialog } = useConfirm();
  const [codes, setCodes] = useState<PromoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // Who used each code opened so far.
  const [used, setUsed] = useState<Record<string, Redemption[]>>({});
  const [usedFailed, setUsedFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [drawerNotice, setDrawerNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [openCode, setOpenCode] = useState<string | null>(null);

  const [code, setCode] = useState(randomCode);
  const [kind, setKind] = useState<PromoKind>("reports");
  const [who, setWho] = useState<Who>("anyone");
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
      setUsed({});
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => registerRefresh("promo", load), [registerRefresh, load]);

  // Who used a code is read when its row is opened, not for every code on every visit.
  useEffect(() => {
    const p = codes.find((c) => c.code === openCode);
    if (!p || used[p.code] || usedFailed) return;
    let gone = false;
    getDocs(collection(db, PROMO_CODES, p.code, REDEMPTIONS)).then((r) => {
      if (gone) return;
      const list = r.docs.map((d): Redemption => ({
        uid: d.id,
        email: typeof d.get("email") === "string" ? d.get("email") : "",
        at: typeof d.get("at") === "number" ? d.get("at") : 0,
        code: p.code,
        kind: d.get("kind") === "percent" ? "percent" : d.get("kind") === "reports" ? "reports" : p.kind,
        value: typeof d.get("value") === "number" ? d.get("value") : p.value,
      })).sort((a, b) => b.at - a.at);
      setUsed((u) => ({ ...u, [p.code]: list }));
    }).catch((e) => {
      console.error(e);
      if (!gone) setUsedFailed(true);
    });
    return () => { gone = true; };
  }, [openCode, codes, used, usedFailed]);

  const audience: PromoAudience = who === "one" ? "anyone" : who;
  const max = kind === "reports" ? MAX_PROMO_REPORTS : MAX_PROMO_PERCENT;
  const normalized = normalizeCode(code);
  const n = Number(value);
  const valueOk = Number.isInteger(n) && n >= 1 && n <= max;
  const usesOk = maxUses === "" || (Number.isInteger(Number(maxUses)) && Number(maxUses) >= 1);
  const endsAt = ends ? endOfDay(ends) : null;
  const endsOk = !ends || (endsAt !== null && endsAt > Date.now());
  const email = who === "one" ? forEmail.trim().toLowerCase() : "";
  const forUser = useMemo(() => (email ? users.find((u) => (u.email ?? "").toLowerCase() === email) ?? null : null), [email, users]);
  const forOk = who !== "one" || (email !== "" && forUser !== null);
  const ready = Boolean(normalized) && valueOk && usesOk && endsOk && forOk;

  const openNew = useCallback(() => {
    setDrawerNotice(null);
    setCreating(true);
  }, []);
  // "Create promo code" in the palette, or a link from another page.
  useEffect(() => {
    if (intent?.action === "new") { openNew(); clearIntent(); }
  }, [intent, clearIntent, openNew]);

  const create = async () => {
    if (!ready || !normalized) return;
    setBusy(true);
    setDrawerNotice(null);
    try {
      const ref = doc(db, PROMO_CODES, normalized);
      if ((await getDoc(ref)).exists()) {
        setDrawerNotice(`${normalized} already exists. Choose another code.`);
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
      setUsed((u) => ({ ...u, [normalized]: [] }));
      const ok = await logAdminAction(db, {
        kind: "promo_create",
        summary: `${normalized}: ${givesText(kind, n)}${row.maxUses ? `, ${row.maxUses} people` : ""}${audience !== "anyone" ? `, ${AUDIENCE_TEXT[audience].toLowerCase()}` : ""}${forUser ? `, only for ${forUser.email}` : ""}`,
        uid: forUser?.id,
        email: forUser?.email,
      });
      setNotice({ tone: "success", text: `${normalized} is ready.${ok ? "" : " (It could not be written to the activity log.)"}` });
      setCreating(false);
      setCode(randomCode());
      setMaxUses("");
      setEnds("");
      setForEmail("");
      setWho("anyone");
      setNote("");
    } catch (e) {
      console.error(e);
      setDrawerNotice("Could not save the code. Try again.");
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
      const usedDocs = await getDocs(collection(db, PROMO_CODES, p.code, REDEMPTIONS));
      for (let i = 0; i < usedDocs.docs.length; i += 400) {
        const batch = writeBatch(db);
        usedDocs.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      await deleteDoc(doc(db, PROMO_CODES, p.code));
      await foldAway(p.code);
      setCodes((list) => list.filter((c) => c.code !== p.code));
      setUsed((u) => {
        const { [p.code]: _gone, ...rest } = u;
        return rest;
      });
      if (openCode === p.code) setOpenCode(null);
      await logAdminAction(db, { kind: "promo_change", summary: `${p.code} deleted (${givesText(p.kind, p.value)}, used ${p.uses} times)` });
      setNotice({ tone: "success", text: `${p.code} is deleted.` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: `Could not delete ${p.code}. Try again.` });
    }
  };

  const now = Date.now();
  const picked = codes.find((c) => c.code === openCode) ?? null;

  const typeCard = (k: PromoKind, title: string, sub: string) => {
    const on = kind === k;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => { setKind(k); setValue(k === "percent" ? "20" : "1"); }}
        className={cn(
          "flex flex-col gap-0.5 rounded-lg px-3 py-2.5 text-left transition-colors focus-ring",
          on ? "border-[1.5px] border-[var(--ink-blue-solid)] bg-[var(--ad-tint)]" : "border border-[var(--ad-input)] hover:bg-[var(--ad-row-hover)]",
        )}
      >
        <span className="text-[13.5px] font-medium">{title}</span>
        <span className="text-xs text-[var(--text-secondary)]">{sub}</span>
      </button>
    );
  };

  return (
    <div className="admin-page">
      {dialog}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="admin-title">Promo codes</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Students enter these on the Pricing page for free reports or a discount.</p>
        </div>
        <Button onClick={openNew}>+ New code</Button>
      </div>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {failed && <LoadError what="the promo codes" onRetry={load} />}

      <Reveal loading={loading && !codes.length}>{loading && !codes.length ? (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]"><RowSkeletons rows={4} /></div>
      ) : !codes.length ? (
        !failed && (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]">
            <EmptyState icon={Ticket} title="No codes yet" action={<Button onClick={openNew}>+ New code</Button>}>
              Codes you make show here, with who used them.
            </EmptyState>
          </div>
        )
      ) : (
        <section className="overflow-x-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
          <div className="min-w-[820px]">
            <div role="row" className={cn(tableHeadClass, COLS, "border-t-0")}>
              <span>Code</span><span>Gives</span><span>Who</span><span>Used</span><span>Until</span><span>Active</span><span />
            </div>
            {codes.map((p) => {
              const status = statusOf(p, now);
              const pct = p.maxUses ? Math.min(100, (p.uses / p.maxUses) * 100) : 0;
              const expired = p.expiresAt !== null && now > p.expiresAt;
              return (
                <div
                  key={p.code}
                  data-fold={p.code}
                  role="row"
                  tabIndex={0}
                  aria-label={`${p.code}: see who used it`}
                  onClick={() => setOpenCode(p.code)}
                  onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) setOpenCode(p.code); }}
                  className={cn(tableRowClass, COLS, "cursor-pointer py-3 focus-visible:bg-[var(--ad-row-hover)] focus-visible:outline-none", !p.active && "text-[var(--text-secondary)]")}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-mono font-medium text-[var(--text-primary)]">{p.code}</span>
                    {p.note && <span className="block truncate text-xs text-[var(--ad-faint)]" title={p.note}>{p.note}</span>}
                  </span>
                  <span>{givesText(p.kind, p.value)}</span>
                  <span className="min-w-0 truncate text-[var(--ad-text-3)]" title={p.onlyEmail ?? undefined}>{p.onlyEmail ? `One account · ${p.onlyEmail}` : AUDIENCE_TEXT[p.audience]}</span>
                  <span className="flex flex-col gap-1 pr-4">
                    <span className="text-[12.5px] text-[var(--ad-text-3)]">
                      {p.uses}{p.maxUses !== null ? ` of ${p.maxUses}` : ""} {p.maxUses === 1 ? "person" : "people"}
                    </span>
                    {p.maxUses !== null && (
                      <span className="h-1 rounded-sm bg-[var(--ad-divider)]" role="presentation">
                        <span className="block h-1 rounded-sm bg-[var(--ink-blue-solid)]" style={{ width: `${pct}%` }} />
                      </span>
                    )}
                  </span>
                  <span className={cn("text-[var(--ad-text-3)]", (expired || status.label === "Used up") && "text-[var(--ad-danger-strong)]")}>
                    {expired ? "Expired" : p.expiresAt ? formatDate(new Date(p.expiresAt)) : "No end"}
                  </span>
                  <span><Switch compact checked={p.active} onChange={(v) => toggle(p, v)} label={`${p.code} is on`} /></span>
                  <IconButton label={`Delete ${p.code}`} tone="danger" onClick={() => remove(p)}>
                    <Trash2 aria-hidden="true" className="size-4" />
                  </IconButton>
                </div>
              );
            })}
          </div>
          <p className="px-4 py-2.5 text-[12.5px] text-[var(--text-secondary)]">Click a row to see who used the code.</p>
        </section>
      )}</Reveal>

      <CodeDrawer
        code={picked}
        list={picked ? used[picked.code] : undefined}
        usedFailed={usedFailed}
        onClose={() => setOpenCode(null)}
        onOpenUser={onOpenUser}
        onRetry={load}
      />

      <Drawer
        open={creating}
        onClose={() => setCreating(false)}
        title="New promo code"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreating(false)}>Cancel</Button>
            <Button onClick={create} loading={busy} disabled={!ready}>Create code</Button>
          </>
        }
      >
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          {drawerNotice && <Notice tone="error">{drawerNotice}</Notice>}
          <Field label="Code" htmlFor="promo-code" hint="3 to 20 letters and numbers" error={code && !normalized ? "Use only letters and numbers, 3 to 20." : undefined}>
            <div className="flex gap-2">
              <Input id="promo-code" name="promo-code" autoComplete="off" spellCheck={false} translate="no" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="min-w-0 flex-1 font-mono uppercase" />
              <Button type="button" variant="outline" onClick={() => setCode(randomCode())}>Generate</Button>
            </div>
          </Field>

          <div className="flex flex-col gap-1.5">
            <span id="promo-type" className="text-[13px] font-medium">Type</span>
            <div role="radiogroup" aria-labelledby="promo-type" className="grid grid-cols-2 gap-2">
              {typeCard("reports", "Free reports", "Added at once")}
              {typeCard("percent", "Discount", "On next card payment")}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={kind === "reports" ? "Reports" : "Discount (%)"} htmlFor="promo-value" hint={`1 to ${max}`} error={value && !valueOk ? `Choose a whole number from 1 to ${max}.` : undefined}>
              <NumberInput id="promo-value" name="promo-value" min={1} max={max} value={value} onValueChange={(n) => setValue(n === null ? "" : String(n))} className="min-w-0 font-mono" />
            </Field>
            <Field label="Max uses" htmlFor="promo-uses" hint="Each student can use a code once." error={!usesOk ? "Use a whole number, 1 or more." : undefined}>
              <NumberInput id="promo-uses" name="promo-uses" min={1} placeholder="No limit" value={maxUses} onValueChange={(n) => setMaxUses(n === null ? "" : String(n))} className="min-w-0 font-mono" />
            </Field>
          </div>

          <Field
            label="Who can use it"
            htmlFor="promo-audience"
            hint={who === "new" ? "Not for anyone who has had a paid plan or bought a pack." : who === "paid" ? "Only for anyone who has had a paid plan or bought a pack." : undefined}
          >
            <select id="promo-audience" className={selectClass} value={who} onChange={(e) => setWho(e.target.value as Who)}>
              <option value="anyone">Anyone with an account</option>
              <option value="new">{AUDIENCE_TEXT.new}</option>
              <option value="paid">{AUDIENCE_TEXT.paid}</option>
              <option value="one">One specific account</option>
            </select>
          </Field>
          {who === "one" && (
            <Field label="Their email" htmlFor="promo-for" hint={forUser ? `Only ${forUser.email} can use it.` : "The email of the student's account."} error={email && !forUser ? "No user has this email." : undefined}>
              <Input id="promo-for" name="promo-for" type="email" autoComplete="off" spellCheck={false} placeholder="student@email.com…" value={forEmail} onChange={(e) => setForEmail(e.target.value)} />
            </Field>
          )}

          <Field label="Works until" htmlFor="promo-ends" optional hint="End of that day, Tashkent time" error={!endsOk ? "Choose a day from today on." : undefined}>
            <Input id="promo-ends" name="promo-ends" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
          </Field>
          <Field label="Note for yourself" htmlFor="promo-note" optional>
            <Input id="promo-note" name="promo-note" autoComplete="off" maxLength={200} placeholder="e.g. For students who keep opening new accounts" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <button type="submit" className="sr-only" tabIndex={-1} disabled={!ready || busy}>Create code</button>
        </form>
      </Drawer>
    </div>
  );
}
