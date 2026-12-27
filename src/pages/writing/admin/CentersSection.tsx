import crewArt from "@/assets/people/crew.svg";
import { Reveal } from "@/components/ui/Reveal";
import { foldAway } from '@/lib/foldAway';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getCountFromServer, getDocs, query, serverTimestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { Building2, Loader2, Pencil, Plus, RefreshCw, Trash2, UserPlus } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { logAdminAction } from "./adminLog";
import { useConfirm } from "@/hooks/useConfirm";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { ListDetail, ListPane, RowList, ListRow, DetailView, DetailHeader, DetailSection, KeyValues } from "@/components/staff/ListDetail";
import { EmptyState, Field, FilterChips, Initials, LoadError, Notice, RowSkeletons, SearchField } from "@/components/staff/parts";
import { daysUntil, formatDate, inDays, uzs } from "./format";
import { PLAN_INFO } from "@/lib/plans";
import { addCenterStudent, removeCenterStudent, setCenterStudentTier, updateCenterStudent } from "@/lib/centerStudent";
import { planCycle } from "@shared/planCycle";
import {
  CENTER_PLAN_IDS,
  DEFAULT_CENTER_PLAN,
  MAX_EXTRA_DISCOUNT,
  SEAT_TIERS,
  centerPlanOf,
  monthsUntil,
  poolCapOf,
  quoteCenterMix,
  seatPlansOf,
  seatTotal,
  tierFor,
  type CenterPlanId,
  type SeatPlans,
} from "@/lib/centerPricing";
import type { SectionProps } from "./types";
import { NumberInput } from "@/components/ui/number-input";
import { AccessBadge, AccessPanel } from "@/components/staff/AccessPanel";
import { getAccessStates, type AccessState } from "@/lib/staffSetup";

interface Center {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  contractNumber: string;
  paymentAmount: number;
  studentLimit: number;
  login: string;
  expiresAt: string;
  studentCount: number;
  /** The plan most of this center's places are on (the one older records and the join page fall back to). */
  plan: CenterPlanId;
  /** Places bought on each tier. A student is given one of them. */
  seatPlans: SeatPlans;
  /** 'pending' until the admin has seen the transfer; centers from before this field count as paid. */
  paymentStatus: "paid" | "pending";
  /** Reports the center's students wrote in the current plan month, from api/pre-check.ts. */
  poolUsed: number;
  /** Months the center was billed for, kept as a record of the deal. */
  contractMonths: number;
  /** Discount agreed by hand, on top of the seat ladder. */
  extraDiscountPercent: number;
}

/**
 * The plan fields a student's own profile must carry. A student is not a
 * special case any more: they hold their center's plan and its end date, and
 * api/pre-check.ts reads those the same way it reads a paying customer's.
 */
function studentPlanFields(c: Pick<Center, "expiresAt">, tier: CenterPlanId) {
  return {
    plan: tier,
    // Access runs to the end of the contract's last day, not its first minute.
    expiresAt: c.expiresAt ? `${c.expiresAt}T23:59:59` : "",
    // Kept equal to the center's own date: firestore.rules compares them.
    subscriptionExpiresAt: c.expiresAt || null,
  };
}

interface CenterStudent { id: string; fullName: string; login: string; addedAt?: string; tier: CenterPlanId }

/** The tier most places are on; a tie goes to the cheaper one. */
function dominantTier(s: SeatPlans): CenterPlanId {
  let best: CenterPlanId = DEFAULT_CENTER_PLAN;
  let most = -1;
  for (const id of CENTER_PLAN_IDS) if (s[id] > most) { most = s[id]; best = id; }
  return best;
}

/** How many of the given students sit on each tier. */
function tierCounts(list: { tier: CenterPlanId }[]): SeatPlans {
  const out = { basic: 0, standard: 0, premium: 0 };
  for (const s of list) out[s.tier]++;
  return out;
}

const SEAT_ORDER_LABEL = "Places on each plan";

type Status = "active" | "ending" | "expired" | "pending";
type Filter = "all" | Status;

const ENDING_SOON_DAYS = 14;

function statusOf(c: Pick<Center, "expiresAt">): Status {
  const d = daysUntil(c.expiresAt);
  if (d === null) return "pending";
  if (d < 0) return "expired";
  if (d <= ENDING_SOON_DAYS) return "ending";
  return "active";
}

const STATUS_BADGE: Record<Status, { label: string; variant: "success" | "warning" | "danger" | "secondary" }> = {
  active: { label: "Active", variant: "success" },
  ending: { label: "Ending soon", variant: "warning" },
  expired: { label: "Expired", variant: "danger" },
  pending: { label: "No end date", variant: "secondary" },
};

const EMPTY_CENTER: Partial<Center> = {
  name: "", contactPerson: "", phone: "", contractNumber: "", paymentAmount: 0, studentLimit: 30, login: "", expiresAt: "",
  plan: DEFAULT_CENTER_PLAN, contractMonths: 0, extraDiscountPercent: 0,
  seatPlans: { basic: 0, standard: 0, premium: 30 }, paymentStatus: "pending", poolUsed: 0,
};

export function CentersSection({ intent, clearIntent }: SectionProps) {
  const { confirm, dialog } = useConfirm();
  const searchRef = useRef<HTMLInputElement>(null);
  const [centers, setCenters] = useState<Center[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<Center> | null>(null);
  const [formError, setFormError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [paymentTouched, setPaymentTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const [students, setStudents] = useState<CenterStudent[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsFailed, setStudentsFailed] = useState(false);
  const [newName, setNewName] = useState("");
  const [newLogin, setNewLogin] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newTier, setNewTier] = useState<CenterPlanId | "">("");
  const [adding, setAdding] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [payments, setPayments] = useState<{ id: string; amount: number; months: number; at: string }[]>([]);
  const [recording, setRecording] = useState(false);
  const [studentError, setStudentError] = useState("");
  const [editStudentId, setEditStudentId] = useState<string | null>(null);
  const [esName, setEsName] = useState("");
  const [esLogin, setEsLogin] = useState("");
  const [esPass, setEsPass] = useState("");
  const [esError, setEsError] = useState("");
  const [esSaving, setEsSaving] = useState(false);

  // Whether each center has set its own password (api/_lib/routes/staffSetup.ts).
  const [access, setAccess] = useState<Record<string, AccessState>>({});
  const [accessFailed, setAccessFailed] = useState(false);
  const loadAccess = useCallback(async () => {
    const r = await getAccessStates();
    if (r.ok) {
      setAccess(r.centers);
      setAccessFailed(false);
    } else {
      setAccessFailed(true);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, "learningCenters"));
      const rows = await Promise.all(snap.docs.map(async (d) => {
        const data = d.data();
        // Counted by the database: the students themselves are read only when a center is opened.
        const students = await getCountFromServer(collection(db, "learningCenters", d.id, "students"));
        const seatPlans = seatPlansOf({ seatPlans: data.seatPlans, plan: data.plan, studentLimit: data.studentLimit });
        const pool = data.pool as { cycleKey?: string; used?: number } | undefined;
        return {
          id: d.id,
          name: data.name ?? "",
          contactPerson: data.contactPerson ?? "",
          phone: data.phone ?? "",
          contractNumber: data.contractNumber ?? "",
          paymentAmount: data.paymentAmount ?? 0,
          studentLimit: seatTotal(seatPlans),
          login: data.login ?? "",
          expiresAt: data.expiresAt ?? "",
          studentCount: students.data().count,
          // Centers added before plans existed keep the premium allowance
          // their students already have.
          plan: centerPlanOf(data.plan),
          seatPlans,
          paymentStatus: data.paymentStatus === "pending" ? "pending" : "paid",
          // Only this plan month's count means anything; an older one is zero.
          poolUsed: pool && pool.cycleKey === planCycle(data.expiresAt).key && typeof pool.used === "number" ? pool.used : 0,
          contractMonths: data.contractMonths ?? 0,
          extraDiscountPercent: data.extraDiscountPercent ?? 0,
        } satisfies Center;
      }));
      rows.sort((a, b) => a.name.localeCompare(b.name));
      setCenters(rows);
      setLoadFailed(false);
      void loadAccess();
    } catch (e) {
      console.error(e);
      setLoadFailed(true);
    }
    setLoading(false);
  }, [loadAccess]);

  useEffect(() => { load(); }, [load]);

  const loadStudents = useCallback(async (centerId: string, fallbackPlan?: string) => {
    setStudentsLoading(true);
    try {
      const snap = await getDocs(collection(db, "learningCenters", centerId, "students"));
      setStudents(snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          fullName: data.fullName ?? "",
          login: data.login ?? "",
          addedAt: data.addedAt?.toDate?.()?.toISOString?.() ?? "",
          // Records from before tiers have no plan: they sit on the center's plan.
          tier: centerPlanOf(data.plan ?? fallbackPlan),
        };
      }).sort((a, b) => a.fullName.localeCompare(b.fullName)));
      setStudentsFailed(false);
    } catch (e) {
      console.error(e);
      setStudentsFailed(true);
    }
    setStudentsLoading(false);
  }, []);

  const loadPayments = useCallback(async (centerId: string) => {
    try {
      const snap = await getDocs(collection(db, "learningCenters", centerId, "payments"));
      setPayments(snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          amount: Number(data.amount) || 0,
          months: Number(data.months) || 0,
          at: data.at?.toDate?.()?.toISOString?.() ?? "",
        };
      }).sort((a, b) => b.at.localeCompare(a.at)));
    } catch (e) {
      // History is only a record; the center works without it.
      console.error(e);
      setPayments([]);
    }
  }, []);

  /** Writes the transfer down as a payment and marks the center paid. */
  const recordPayment = async (c: Center) => {
    setRecording(true);
    try {
      await addDoc(collection(db, "learningCenters", c.id, "payments"), {
        amount: c.paymentAmount,
        months: c.contractMonths,
        seatPlans: c.seatPlans,
        expiresAt: c.expiresAt,
        at: serverTimestamp(),
      });
      await updateDoc(doc(db, "learningCenters", c.id), { paymentStatus: "paid" });
      // The revenue page counts this payment from the payments record, not from the log.
      await logAdminAction(db, {
        kind: "center_payment",
        centerId: c.id,
        centerName: c.name,
        summary: `${c.name}: payment recorded${c.contractMonths ? ` for ${c.contractMonths} ${c.contractMonths === 1 ? "month" : "months"}` : ""}${c.expiresAt ? `, contract to ${c.expiresAt}` : ""}`,
        amountUZS: c.paymentAmount,
      });
      setCenters((prev) => prev.map((x) => (x.id === c.id ? { ...x, paymentStatus: "paid" } : x)));
      await loadPayments(c.id);
    } catch (e) {
      console.error(e);
      setStudentError("Could not record the payment. Try again.");
    }
    setRecording(false);
  };

  const select = (id: string | null) => {
    setSelectedId(id);
    setEditing(id === "new" ? { ...EMPTY_CENTER } : null);
    setFormError("");
    setSaveNotice("");
    setPaymentTouched(false);
    setStudentError("");
    setEditStudentId(null);
    setNewName(""); setNewLogin(""); setNewPassword("");
    setStudents([]);
    setPayments([]);
    if (id && id !== "new") {
      loadStudents(id, centers.find((c) => c.id === id)?.plan);
      loadPayments(id);
    }
  };

  useEffect(() => {
    if (!intent) return;
    if (intent.action === "new") select("new");
    if (intent.id) select(intent.id);
    if (intent.filter) setFilter(intent.filter as Filter);
    clearIntent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  // The price always covers today → the contract end date, so a renewal is
  // quoted from where it really starts.
  const quoteMonths = monthsUntil(editing?.expiresAt) ?? 0;
  const quoteExtra = Number(editing?.extraDiscountPercent) || 0;
  const editSeats = editing?.seatPlans ?? seatPlansOf({});
  const editSeatTotal = seatTotal(editSeats);
  const quote = useMemo(
    () => quoteCenterMix({ seatPlans: { basic: editSeats.basic, standard: editSeats.standard, premium: editSeats.premium }, months: quoteMonths || 1, extraPercent: quoteExtra }),
    [editSeats.basic, editSeats.standard, editSeats.premium, quoteMonths, quoteExtra],
  );

  // On a new center the payment follows the calculator until the admin types
  // their own figure. An existing center's recorded payment is never
  // overwritten on its own — that needs the "Use this price" button.
  const quoteIsNewCenter = Boolean(editing) && !editing?.id;
  useEffect(() => {
    if (paymentTouched || !quoteMonths || !quoteIsNewCenter) return;
    setEditing((prev) => (prev && prev.paymentAmount !== quote.totalUZS ? { ...prev, paymentAmount: quote.totalUZS } : prev));
  }, [quote.totalUZS, quoteMonths, paymentTouched, quoteIsNewCenter]);

  const counts = useMemo(() => {
    const c = { all: centers.length, active: 0, ending: 0, expired: 0, pending: 0 };
    centers.forEach((x) => { c[statusOf(x)] += 1; });
    return c;
  }, [centers]);

  const filtered = centers
    .filter((c) => filter === "all" || statusOf(c) === filter)
    .filter((c) => !search.trim() || c.name.toLowerCase().includes(search.trim().toLowerCase()));

  const selected = centers.find((c) => c.id === selectedId) ?? null;

  const patchCount = (id: string, delta: number) =>
    setCenters((prev) => prev.map((c) => (c.id === id ? { ...c, studentCount: Math.max(0, c.studentCount + delta) } : c)));

  /**
   * Copies the center's plan and contract end date onto every one of its
   * students. Their own profile is what the quota and the API read, so a plan
   * change only reaches them through this.
   */
  const applyPlanToStudents = async (
    centerId: string,
    c: Pick<Center, "expiresAt">,
    /** The tier of a student whose record has none: the plan the center had before. */
    legacyTier: CenterPlanId,
  ): Promise<number> => {
    const [users, records] = await Promise.all([
      getDocs(query(collection(db, "users"), where("centerId", "==", centerId))),
      getDocs(collection(db, "learningCenters", centerId, "students")),
    ]);
    // The tier is the student's record's, so a Premium student stays Premium
    // when the center's own plan changes. A record with none is given one now.
    const tierOf = new Map<string, CenterPlanId>();
    const unset: string[] = [];
    records.docs.forEach((r) => {
      const uid = typeof r.data().uid === "string" && r.data().uid ? (r.data().uid as string) : r.id;
      const own = r.data().plan;
      tierOf.set(uid, centerPlanOf(own ?? legacyTier));
      if (!own) unset.push(r.id);
    });
    // A student who also holds a lifetime plan keeps it — the center's plan
    // would be a downgrade for them.
    const targets = users.docs.filter((d) => d.data().plan !== "forever" && d.data().subscription !== "forever");
    // Firestore takes at most 500 writes per batch.
    for (let i = 0; i < targets.length; i += 400) {
      const batch = writeBatch(db);
      // merge, not update: a profile that has since been deleted would fail
      // the whole batch and block the save.
      targets.slice(i, i + 400).forEach((d) =>
        batch.set(doc(db, "users", d.id), studentPlanFields(c, tierOf.get(d.id) ?? legacyTier), { merge: true }));
      await batch.commit();
    }
    for (let i = 0; i < unset.length; i += 400) {
      const batch = writeBatch(db);
      unset.slice(i, i + 400).forEach((id) =>
        batch.set(doc(db, "learningCenters", centerId, "students", id), { plan: legacyTier }, { merge: true }));
      await batch.commit();
    }
    return targets.length;
  };

  const saveCenter = async () => {
    if (!editing) return;
    if (!editing.name?.trim() || !editing.login?.trim() || !editing.expiresAt) {
      setFormError("Fill in the name, login and contract end date.");
      return;
    }
    setFormError("");
    setSaving(true);
    try {
      const seatPlans = editing.seatPlans ?? seatPlansOf({});
      const places = seatTotal(seatPlans);
      if (places < 1) { setFormError("Give the center at least one place."); setSaving(false); return; }
      const before = centers.find((c) => c.id === editing.id);
      // A tier cannot hold fewer places than it has students on it.
      if (before && editing.id) {
        const recs = await getDocs(collection(db, "learningCenters", editing.id, "students"));
        const used = tierCounts(recs.docs.map((r) => ({ tier: centerPlanOf(r.data().plan ?? before.plan) })));
        const over = CENTER_PLAN_IDS.find((id) => used[id] > seatPlans[id]);
        if (over) {
          setFormError(`${PLAN_INFO[over].label} has ${used[over]} students but only ${seatPlans[over]} places. Move students to another plan first, or keep at least ${used[over]} places.`);
          setSaving(false);
          return;
        }
      }
      const plan = dominantTier(seatPlans);
      const expiresAt = editing.expiresAt;
      const payload = {
        name: editing.name.trim(),
        contactPerson: editing.contactPerson ?? "",
        phone: editing.phone ?? "",
        contractNumber: editing.contractNumber ?? "",
        paymentAmount: Number(editing.paymentAmount) || 0,
        studentLimit: places,
        seatPlans,
        paymentStatus: editing.paymentStatus === "pending" ? "pending" : "paid",
        login: editing.login.trim(),
        expiresAt,
        plan,
        contractMonths: monthsUntil(expiresAt) ?? (Number(editing.contractMonths) || 0),
        extraDiscountPercent: Number(editing.extraDiscountPercent) || 0,
        // Status is derived from expiresAt, never stored.
      };
      let id = editing.id;
      if (id) {
        await updateDoc(doc(db, "learningCenters", id), payload);
      } else {
        id = (await addDoc(collection(db, "learningCenters"), { ...payload, createdAt: new Date() })).id;
      }

      // Existing students keep whatever their profile says until it is
      // rewritten, so push the change to them whenever it affects what they
      // get. A center saved for the first time this way also lifts its
      // students off the old "pro" plan.
      let moved = 0;
      if (before && (before.plan !== plan || before.expiresAt !== expiresAt || before.studentCount > 0)) {
        moved = await applyPlanToStudents(id, { expiresAt }, before.plan);
      }

      await load();
      select(id);
      if (moved > 0) {
        setStudentError("");
        setSaveNotice(`Saved. ${moved} student${moved === 1 ? "" : "s"} now on their plan until ${formatDate(expiresAt)}.`);
      } else if (!editing.id) {
        setSaveNotice("Center added. Make a setup link under Portal access so they can choose their password.");
      }
    } catch (e) {
      console.error(e);
      setFormError("Could not save the learning center. Try again.");
    }
    setSaving(false);
  };

  const deleteCenter = async (c: Center) => {
    if (!(await confirm(`Delete ${c.name}? The center loses access to its portal. Student accounts are not deleted.`, { title: "Delete learning center?", destructive: true, confirmLabel: "Delete center" }))) return;
    await deleteDoc(doc(db, "learningCenters", c.id));
    await logAdminAction(db, { kind: "center_delete", centerId: c.id, centerName: c.name, summary: `Deleted ${c.name}` });
    await foldAway(c.id);
    setCenters((prev) => prev.filter((x) => x.id !== c.id));
    select(null);
  };

  const addStudent = async (c: Center) => {
    if (!newName.trim() || !newLogin.trim() || !newPassword.trim()) {
      setStudentError("Fill in the name, login and password.");
      return;
    }
    setStudentError("");
    if (newPassword.trim().length < 6) { setStudentError("The password needs at least 6 characters."); return; }
    if (c.studentCount >= c.studentLimit) { setStudentError(`${c.name} has used all ${c.studentLimit} student places.`); return; }
    setAdding(true);
    try {
      const loginKey = newLogin.trim().toLowerCase();
      // The server makes the whole student (api/center-student.ts): the
      // sign-in account, with its email already confirmed, the profile with
      // the center's plan and contract end date (the same fields as
      // studentPlanFields), and the center's record of them.
      const made = await addCenterStudent(c.id, { fullName: newName.trim(), login: loginKey, password: newPassword.trim(), tier: newTier || undefined });
      if (!made.ok) { setStudentError(made.error); setAdding(false); return; }

      setNewName(""); setNewLogin(""); setNewPassword("");
      await loadStudents(c.id);
      patchCount(c.id, 1);
    } catch (e) {
      console.error(e);
      setStudentError("Could not add the student. Try again.");
    }
    setAdding(false);
  };

  const removeStudent = async (c: Center, s: CenterStudent) => {
    if (!(await confirm(`Remove ${s.fullName} from ${c.name}? They lose the access the center gives them and move to the free plan.`, { title: "Remove student?", destructive: true, confirmLabel: "Remove" }))) return;
    // The server also takes the center's plan off their account
    // (api/center-student.ts); deleting this record alone left it in place.
    setRemovingId(s.id);
    setStudentError("");
    try {
      const result = await removeCenterStudent(c.id, s.id);
      if (!result.ok) { setStudentError(result.error); return; }
      await foldAway(s.id);
      setStudents((prev) => prev.filter((x) => x.id !== s.id));
      patchCount(c.id, -1);
    } finally {
      setRemovingId(null);
    }
  };

  const moveStudent = async (c: Center, s: CenterStudent, tier: CenterPlanId) => {
    if (tier === s.tier) return;
    setMovingId(s.id);
    setStudentError("");
    const result = await setCenterStudentTier(c.id, s.id, tier);
    if (result.ok) setStudents((prev) => prev.map((x) => (x.id === s.id ? { ...x, tier } : x)));
    else setStudentError(result.error);
    setMovingId(null);
  };

  const startEditStudent = (s: CenterStudent) => {
    setEditStudentId(s.id);
    setEsName(s.fullName);
    setEsLogin(s.login);
    setEsPass("");
    setEsError("");
  };

  const saveStudent = async (c: Center, s: CenterStudent) => {
    if (!esName.trim() || !esLogin.trim()) { setEsError("Name and login are required."); return; }
    setEsSaving(true);
    setEsError("");
    // The server changes the login and password the student really signs in
    // with (api/center-student.ts), not just the copy shown here.
    const result = await updateCenterStudent(c.id, s.id, {
      fullName: esName.trim(),
      login: esLogin.trim(),
      ...(esPass.trim() ? { password: esPass.trim() } : {}),
    });
    if (result.ok) {
      const login = result.login ?? esLogin.trim().toLowerCase();
      setStudents((prev) => prev.map((x) => (x.id === s.id ? { ...x, fullName: esName.trim(), login } : x)));
      setEditStudentId(null);
    } else {
      setEsError(result.error);
    }
    setEsSaving(false);
  };

  const set = (patch: Partial<Center>) => setEditing((p) => ({ ...p, ...patch }));

  const listPane = (
    <ListPane
      title="Learning centers"
      count={centers.length}
      action={
        <>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={load} disabled={loading} aria-label="Reload centers" title="Reload centers">
            <RefreshCw className={cn(loading && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
          </Button>
          <Button size="sm" onClick={() => select("new")}><Plus aria-hidden="true" /> New</Button>
        </>
      }
      toolbar={
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Search centers…" label="Search learning centers" inputRef={searchRef} />
          <FilterChips
            label="Filter centers"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "all", label: "All", count: counts.all },
              { id: "active", label: "Active", count: counts.active },
              { id: "ending", label: "Ending soon", count: counts.ending },
              { id: "expired", label: "Expired", count: counts.expired },
            ]}
          />
        </>
      }
    >
      <Reveal loading={loading && centers.length === 0}>{loading && centers.length === 0 ? (
        <RowSkeletons />
      ) : loadFailed && centers.length === 0 ? (
        <LoadError what="learning centers" onRetry={load} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={centers.length ? "No centers match" : "No learning centers yet"}
          action={centers.length ? <Button variant="outline" size="sm" onClick={() => { setSearch(""); setFilter("all"); }}>Show all centers</Button> : undefined}
        >
          {centers.length ? "Try another search or filter." : "Add a partner center so it can enrol its own students."}
        </EmptyState>
      ) : (
        <RowList label="Learning centers">
          {filtered.map((c) => {
            const st = STATUS_BADGE[statusOf(c)];
            const full = c.studentCount >= c.studentLimit;
            return (
              <ListRow key={c.id} foldId={c.id} selected={c.id === selectedId} onSelect={() => select(c.id)}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-primary)]">{c.name}</span>
                    <AccessBadge access={access[c.id]} />
                    <Badge variant={st.variant} className="shrink-0 text-[0.7rem]">{st.label}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                    <span className={cn("tabular-nums", full && "font-medium text-red-600 dark:text-red-400")}>{c.studentCount} of {c.studentLimit} students</span>
                    {c.expiresAt && ` · ends ${formatDate(c.expiresAt)}`}
                  </p>
                </div>
              </ListRow>
            );
          })}
        </RowList>
      )}</Reveal>
    </ListPane>
  );

  let detail;
  if (editing) {
    const isNew = !editing.id;
    detail = (
      <DetailView
        footer={
          <>
            <Button variant="ghost" onClick={() => (isNew ? select(null) : setEditing(null))}>Cancel</Button>
            <Button onClick={saveCenter} loading={saving}>{saving ? "Saving…" : isNew ? "Add center" : "Save changes"}</Button>
          </>
        }
      >
        <DetailHeader title={isNew ? "New learning center" : `Edit ${editing.name || "center"}`} meta="The center signs in to its portal with this login and a password it chooses itself." />

        <div className="mt-6">
          <p id="c-plan-label" className="text-sm font-medium text-[var(--text-primary)]">{SEAT_ORDER_LABEL}</p>
          <div role="group" aria-labelledby="c-plan-label" className="mt-2 grid gap-2 sm:grid-cols-3">
            {CENTER_PLAN_IDS.map((id) => {
              const info = PLAN_INFO[id];
              const places = editSeats[id];
              return (
                <div
                  key={id}
                  className={cn(
                    "rounded-lg border px-3.5 py-3 transition-colors",
                    places > 0 ? "border-[var(--ink-blue)] bg-[var(--accent)]" : "border-[var(--border-color)] bg-[var(--bg-card)]",
                  )}
                >
                  <label htmlFor={`c-seats-${id}`} className="block text-sm font-semibold text-[var(--text-primary)]">{info.label}</label>
                  <span className="mt-0.5 block font-mono text-xs tabular-nums text-[var(--text-secondary)]">{uzs(info.monthlyPriceUZS)} a place a month</span>
                  <span className="block text-xs text-[var(--text-secondary)]">{info.monthlyAnalyses} AI checks a month each</span>
                  <NumberInput
                    id={`c-seats-${id}`}
                    name={`c-seats-${id}`}
                    autoComplete="off"
                    min={0}
                    value={places}
                    onValueChange={(n) => set({ seatPlans: { ...editSeats, [id]: n ?? 0 } })}
                    className="mt-2 font-mono"
                  />
                </div>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            {editSeatTotal} {editSeatTotal === 1 ? "place" : "places"} in all. The center gives each student one of these
            plans while the contract runs, and they drop to the free plan when it ends.
          </p>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field label="Center name" htmlFor="c-name" className="sm:col-span-2">
            <Input name="c-name" autoComplete="off" id="c-name" value={editing.name ?? ""} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Contact person" htmlFor="c-contact" optional>
            <Input name="c-contact" autoComplete="off" id="c-contact" value={editing.contactPerson ?? ""} onChange={(e) => set({ contactPerson: e.target.value })} />
          </Field>
          <Field label="Phone" htmlFor="c-phone" optional>
            <Input name="c-phone" autoComplete="off" id="c-phone" type="tel" value={editing.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <Field label="Portal login" htmlFor="c-login">
            <Input name="c-login" id="c-login" autoComplete="off" value={editing.login ?? ""} onChange={(e) => set({ login: e.target.value })} />
          </Field>
          <Field label="Contract ends" htmlFor="c-expires" hint="Status is set from this date: ending soon within 14 days, expired after it passes.">
            <Input name="c-expires" autoComplete="off" id="c-expires" type="date" value={editing.expiresAt ?? ""} onChange={(e) => set({ expiresAt: e.target.value })} />
          </Field>
          <Field label="Payment status" htmlFor="c-paystatus" hint="A center waiting for payment cannot make invite links yet.">
            <select
              id="c-paystatus"
              name="c-paystatus"
              value={editing.paymentStatus === "pending" ? "pending" : "paid"}
              onChange={(e) => set({ paymentStatus: e.target.value === "pending" ? "pending" : "paid" })}
              className="h-10 w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="paid">Paid</option>
              <option value="pending">Waiting for payment</option>
            </select>
          </Field>
          <Field label="Contract number" htmlFor="c-contract" optional>
            <Input name="c-contract" autoComplete="off" id="c-contract" value={editing.contractNumber ?? ""} onChange={(e) => set({ contractNumber: e.target.value })} />
          </Field>
          <Field
            label="Payment (UZS)"
            htmlFor="c-payment"
            hint={paymentTouched || !isNew ? "What the center actually pays. The calculator below suggests a price." : "Filled in by the calculator below until you type your own figure."}
          >
            <NumberInput
              name="c-payment"
              autoComplete="off"
              id="c-payment"
              min={0}
              value={editing.paymentAmount ?? 0}
              onValueChange={(n) => { setPaymentTouched(true); set({ paymentAmount: n ?? 0 }); }}
              className="font-mono"
            />
          </Field>
        </div>
        <div className="mt-6 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">What this contract costs</h3>
            <p className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              {SEAT_TIERS.filter((t) => t.percent > 0).map((t) => `${t.minSeats}+ −${t.percent}%`).join(" · ")}
              {` · no place under its AI cost`}
            </p>
          </div>

          {quoteMonths === 0 ? (
            <p className="mt-3 text-sm text-[var(--text-secondary)]">
              Set a contract end date in the future to see the price. Places cost from{" "}
              <span className="font-mono tabular-nums">{uzs(PLAN_INFO.basic.monthlyPriceUZS)}</span> (Basic) to{" "}
              <span className="font-mono tabular-nums">{uzs(PLAN_INFO.premium.monthlyPriceUZS)}</span> (Premium) a month before any discount.
            </p>
          ) : (
            <>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[var(--text-secondary)]">
                    {quote.seats} {quote.seats === 1 ? "place" : "places"} × {quote.months} {quote.months === 1 ? "month" : "months"}, at full price
                  </dt>
                  <dd className="font-mono tabular-nums text-[var(--text-secondary)]">{uzs(quote.listTotalUZS)}</dd>
                </div>
                {quote.tierPercent > 0 && (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-[var(--text-secondary)]">
                      Bulk discount {quote.pricedAsSeats > quote.seats ? `(priced as ${quote.pricedAsSeats} places)` : `(${tierFor(quote.seats).minSeats}+ places)`}
                    </dt>
                    <dd className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">−{quote.tierPercent}%</dd>
                  </div>
                )}
                {quote.extraPercent > 0 && (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-[var(--text-secondary)]">Agreed extra discount</dt>
                    <dd className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">−{quote.extraPercent}%</dd>
                  </div>
                )}
                {quote.raisedToFloorUZS > 0 && (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-[var(--text-secondary)]">Raised so no place is under its AI cost</dt>
                    <dd className="font-mono tabular-nums text-[var(--text-primary)]">+{uzs(quote.raisedToFloorUZS)}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-4 border-t border-[var(--border-color)] pt-2">
                  <dt className="font-semibold text-[var(--text-primary)]">Total for the contract</dt>
                  <dd className="font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">{uzs(quote.totalUZS)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[var(--text-secondary)]">One place a month</dt>
                  <dd className="font-mono tabular-nums text-[var(--text-primary)]">{uzs(quote.perSeatMonthUZS)}</dd>
                </div>
                {quote.lines.length > 1 && quote.lines.map((l) => (
                  <div key={l.planId} className="flex items-baseline justify-between gap-4 pl-3 text-xs">
                    <dt className="text-[var(--text-secondary)]">{l.seats} × {PLAN_INFO[l.planId].label}</dt>
                    <dd className="font-mono tabular-nums text-[var(--text-secondary)]">{uzs(l.totalUZS)}</dd>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[var(--text-secondary)]">Reports the places include a month</dt>
                  <dd className="font-mono tabular-nums text-[var(--text-primary)]">{quote.monthlyReports}</dd>
                </div>
                {quote.savingUZS > 0 && (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-[var(--text-secondary)]">Saved against the full price</dt>
                    <dd className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{uzs(quote.savingUZS)}</dd>
                  </div>
                )}
              </dl>

              {quote.raisedToFloorUZS > 0 && (
                <Notice tone="info" className="mt-3">
                  Discounts stop where a place would cost less than its AI reports: a student who uses all of a plan's reports
                  would then cost more than the place brings in.
                </Notice>
              )}

              {quote.freeSeats && (
                <Notice tone="info" className="mt-3">
                  {quote.freeSeats.seats} places cost the same as {quote.seats}.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      // The extra places go on the cheapest plan the center already has.
                      const cheapest = CENTER_PLAN_IDS.find((id) => editSeats[id] > 0) ?? "basic";
                      set({ seatPlans: { ...editSeats, [cheapest]: editSeats[cheapest] + quote.freeSeats!.extra } });
                    }}
                    className="font-semibold underline underline-offset-2 hover:no-underline"
                  >
                    Give them {quote.freeSeats.extra} more {quote.freeSeats.extra === 1 ? "place" : "places"} free
                  </button>
                </Notice>
              )}

              <div className="mt-3 flex flex-wrap items-end gap-3">
                <Field label="Extra discount (%)" htmlFor="c-extra" className="w-32" hint={`Up to ${MAX_EXTRA_DISCOUNT}%`}>
                  <NumberInput
                    name="c-extra"
                    id="c-extra"
                    autoComplete="off"
                    decimal
                    min={0}
                    max={MAX_EXTRA_DISCOUNT}
                    value={editing.extraDiscountPercent ?? 0}
                    onValueChange={(n) => set({ extraDiscountPercent: n ?? 0 })}
                    className="font-mono"
                  />
                </Field>
                {(paymentTouched || !isNew) && (editing.paymentAmount ?? 0) !== quote.totalUZS && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => { setPaymentTouched(true); set({ paymentAmount: quote.totalUZS }); }}
                  >
                    Use this price
                  </Button>
                )}
              </div>
            </>
          )}
        </div>

        {formError && <Notice tone="error" className="mt-5">{formError}</Notice>}
      </DetailView>
    );
  } else if (selected) {
    const status = statusOf(selected);
    const st = STATUS_BADGE[status];
    const days = daysUntil(selected.expiresAt);
    const full = selected.studentCount >= selected.studentLimit;
    detail = (
      <DetailView>
        <DetailHeader
          leading={<Initials name={selected.name} size={44} />}
          title={selected.name}
          badges={<Badge variant={st.variant}>{st.label}</Badge>}
          meta={
            days === null ? "No contract end date set" :
            days < 0 ? `Contract ended ${formatDate(selected.expiresAt)} (${inDays(days)})` :
            `Contract ends ${formatDate(selected.expiresAt)} (${inDays(days)})`
          }
          actions={<Button variant="outline" size="sm" onClick={() => { setEditing({ ...selected }); setFormError(""); }}><Pencil aria-hidden="true" /> Edit</Button>}
        />
        {saveNotice && <Notice tone="success" className="mt-5">{saveNotice}</Notice>}
        {status === "expired" && <Notice tone="error" className="mt-5">The contract has ended, so its students are on the free plan. Extend the end date and save to give them their plan back.</Notice>}
        {status === "ending" && <Notice tone="warning" className="mt-5">The contract ends {inDays(days ?? 0)}. Renew it before then to avoid interruptions.</Notice>}

        <DetailSection title="Plan" description="Each student gets the AI checks of the plan they are on, while the contract runs.">
          <KeyValues
            items={[
              {
                label: "Places by plan",
                value: (
                  <span className="inline-flex flex-wrap gap-1.5">
                    {CENTER_PLAN_IDS.filter((id) => selected.seatPlans[id] > 0).map((id) => (
                      <Badge key={id} variant="purple">{PLAN_INFO[id].label} × {selected.seatPlans[id]}</Badge>
                    ))}
                  </span>
                ),
              },
              { label: "Places", value: <span className="font-mono tabular-nums">{selected.studentLimit}</span> },
              {
                label: "Payment",
                value: selected.paymentStatus === "paid"
                  ? <Badge variant="success">Paid</Badge>
                  : <Badge variant="warning">Waiting for payment</Badge>,
              },
              {
                label: "Reports this month",
                value: (
                  <span className="font-mono tabular-nums">
                    {selected.poolUsed} of {poolCapOf(selected.seatPlans)}
                    <span className="ml-1.5 font-sans text-xs text-[var(--text-secondary)]">the center's students write between them</span>
                  </span>
                ),
              },
              {
                label: "Paid",
                value: <span className="font-mono tabular-nums">{uzs(selected.paymentAmount)}</span>,
              },
              {
                label: "One place a month",
                value:
                  selected.contractMonths > 0 && selected.studentLimit > 0 && selected.paymentAmount > 0 ? (
                    <span className="font-mono tabular-nums">
                      {uzs(Math.round(selected.paymentAmount / selected.studentLimit / selected.contractMonths))}
                      <span className="ml-1.5 font-sans text-xs text-[var(--text-secondary)]">
                        over {selected.contractMonths} {selected.contractMonths === 1 ? "month" : "months"}
                      </span>
                    </span>
                  ) : (
                    "Not priced"
                  ),
              },
              {
                label: "Full price would be",
                value:
                  selected.contractMonths > 0 ? (
                    <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                      {uzs(CENTER_PLAN_IDS.reduce((n, id) => n + PLAN_INFO[id].monthlyPriceUZS * selected.seatPlans[id], 0) * selected.contractMonths)}
                    </span>
                  ) : (
                    "Not priced"
                  ),
              },
            ]}
          />
        </DetailSection>

        <DetailSection title="Contract and sign-in">
          <KeyValues
            items={[
              { label: "Contact person", value: selected.contactPerson || "Not set" },
              { label: "Phone", value: selected.phone ? <a href={`tel:${selected.phone}`} className="underline underline-offset-2">{selected.phone}</a> : "Not set" },
              { label: "Contract number", value: selected.contractNumber || "Not set" },
              { label: "Portal login", value: <span className="font-mono">{selected.login}</span> },
            ]}
          />
        </DetailSection>

        <DetailSection title="Portal access" description="The center chooses its own password with a one-time setup link. Nobody else can see it.">
          <AccessPanel
            kind="center"
            targetId={selected.id}
            name={selected.name}
            access={access[selected.id]}
            loadFailed={accessFailed}
            onRetry={loadAccess}
            onChanged={loadAccess}
          />
        </DetailSection>

        <DetailSection
          title="Students"
          description={<span className={cn("tabular-nums", full && "text-red-600 dark:text-red-400")}>{selected.studentCount} of {selected.studentLimit} places used</span>}
        >
          <form
            className="grid gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-3"
            aria-busy={adding}
            onSubmit={(e) => { e.preventDefault(); addStudent(selected); }}
          >
            {adding && (
              <div role="status" className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)] sm:col-span-3">
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Adding the student. This can take a few seconds.
              </div>
            )}
            <fieldset disabled={adding} className="contents">
            <Field label="Full name" htmlFor="ns-name">
              <Input name="ns-name" id="ns-name" autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </Field>
            <Field label="Login" htmlFor="ns-login">
              <Input name="ns-login" id="ns-login" autoComplete="off" value={newLogin} onChange={(e) => setNewLogin(e.target.value)} />
            </Field>
            <Field label="Password" htmlFor="ns-pass" hint="At least 6 characters.">
              <PasswordInput name="ns-pass" id="ns-pass" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </Field>
            <Field label="Plan" htmlFor="ns-tier" hint="Left on automatic, the block with most free places.">
              <select
                id="ns-tier"
                name="ns-tier"
                value={newTier}
                onChange={(e) => setNewTier(e.target.value as CenterPlanId | "")}
                className="h-10 w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="">Automatic</option>
                {CENTER_PLAN_IDS.filter((id) => selected.seatPlans[id] > 0).map((id) => (
                  <option key={id} value={id}>{PLAN_INFO[id].label}</option>
                ))}
              </select>
            </Field>
            <div className="flex items-center gap-3 sm:col-span-3">
              <Button type="submit" loading={adding} disabled={full}>
                <UserPlus aria-hidden="true" /> {adding ? "Adding…" : "Add student"}
              </Button>
              {full && <span className="text-sm text-[var(--text-secondary)]">All places are used. Raise the limit in Edit to add more.</span>}
            {status === "expired" && !full && (
              <span className="text-sm text-[var(--text-secondary)]">The contract has ended, so a student added now starts on the free plan.</span>
            )}
            </div>
            </fieldset>
            {studentError && <Notice tone="error" className="sm:col-span-3">{studentError}</Notice>}
          </form>

          <Reveal loading={studentsLoading}>{studentsLoading ? (
            <RowSkeletons rows={3} avatar={32} />
          ) : studentsFailed ? (
            <LoadError what="this center's students" onRetry={() => loadStudents(selected.id)} className="py-8" />
          ) : students.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--text-secondary)]">No students yet. Students added here sign in on the main site with their login.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border-color)] rounded-xl border border-[var(--border-color)]">
              {students.map((s) => (
                <li key={s.id} data-fold={s.id} className="px-4 py-3">
                  {editStudentId === s.id ? (
                    <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); saveStudent(selected, s); }}>
                      <Field label="Full name" htmlFor={`es-name-${s.id}`}>
                        <Input autoComplete="off" name={`es-name-${s.id}`} id={`es-name-${s.id}`} value={esName} onChange={(e) => setEsName(e.target.value)} />
                      </Field>
                      <Field label="Login" htmlFor={`es-login-${s.id}`}>
                        <Input autoComplete="off" name={`es-login-${s.id}`} id={`es-login-${s.id}`} value={esLogin} onChange={(e) => setEsLogin(e.target.value)} />
                      </Field>
                      <Field label="New password" htmlFor={`es-pass-${s.id}`} optional hint="Leave empty to keep it.">
                        <PasswordInput name={`es-pass-${s.id}`} id={`es-pass-${s.id}`} autoComplete="new-password" value={esPass} onChange={(e) => setEsPass(e.target.value)} />
                      </Field>
                      {esError && <Notice tone="error" className="sm:col-span-3">{esError}</Notice>}
                      <div className="flex gap-2 sm:col-span-3">
                        <Button type="submit" size="sm" loading={esSaving}>Save</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setEditStudentId(null)}>Cancel</Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center gap-3">
                      <Initials name={s.fullName} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{s.fullName}</p>
                        <p className="truncate text-xs text-[var(--text-secondary)]">
                          <span className="font-mono">{s.login || "No login"}</span>
                          {s.addedAt && ` · added ${formatDate(s.addedAt)}`}
                        </p>
                      </div>
                      {movingId === s.id && (
                        <span role="status" className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                          Changing plan…
                        </span>
                      )}
                      <select
                        aria-label={`Plan of ${s.fullName}`}
                        value={s.tier}
                        disabled={movingId === s.id}
                        onChange={(e) => moveStudent(selected, s, e.target.value as CenterPlanId)}
                        className="h-8 rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-2 text-xs text-[var(--text-primary)]"
                      >
                        {CENTER_PLAN_IDS.map((id) => (
                          <option key={id} value={id}>{PLAN_INFO[id].label}</option>
                        ))}
                      </select>
                      <Button size="sm" variant="ghost" onClick={() => startEditStudent(s)} aria-label={`Edit ${s.fullName}`}>
                        <Pencil aria-hidden="true" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => removeStudent(selected, s)} disabled={removingId === s.id} aria-label={`Remove ${s.fullName}`} className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40">
                        {removingId === s.id ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}</Reveal>
        </DetailSection>

        <DetailSection
          title="Payments"
          description="One line each time a transfer was confirmed. The center cannot make invite links while it waits for payment."
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="outline" onClick={() => recordPayment(selected)} loading={recording} disabled={selected.paymentAmount <= 0}>
              Record payment of {uzs(selected.paymentAmount)}
            </Button>
            {selected.paymentAmount <= 0 && <span className="text-sm text-[var(--text-secondary)]">Set the payment amount in Edit first.</span>}
          </div>
          {payments.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--text-secondary)]">No payments recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border-color)] rounded-xl border border-[var(--border-color)]">
              {payments.map((pay) => (
                <li key={pay.id} className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
                  <span className="text-[var(--text-secondary)]">{pay.at ? formatDate(pay.at) : "Date unknown"}{pay.months > 0 && ` · ${pay.months} ${pay.months === 1 ? "month" : "months"}`}</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">{uzs(pay.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </DetailSection>

        <DetailSection title="Delete center" description="Removes the center and its portal access. Student accounts stay.">
          <Button variant="dangerOutline" onClick={() => deleteCenter(selected)}><Trash2 aria-hidden="true" /> Delete center</Button>
        </DetailSection>
      </DetailView>
    );
  } else {
    detail = (
      <EmptyState art={crewArt}
        icon={Building2}
        title="Select a learning center"
        className="py-24"
        action={<Button variant="outline" onClick={() => select("new")}><Plus aria-hidden="true" /> New learning center</Button>}
      >
        Choose a center on the left to see its contract and manage its students.
      </EmptyState>
    );
  }

  return (
    <>
      <ListDetail
        label="Learning centers"
        list={listPane}
        detail={detail}
        detailOpen={selectedId !== null}
        onBack={() => select(null)}
        backLabel="All centers"
        detailKey={`${selectedId ?? "none"}-${editing ? "edit" : "view"}`}
      />
      {dialog}
    </>
  );
}
