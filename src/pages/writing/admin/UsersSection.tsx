import crew2Art from "@/assets/people/crew2.svg";
import { Reveal } from "@/components/ui/Reveal";
import { useEffect, useMemo, useRef, useState } from "react";
import { addDoc, collection, deleteField, doc, increment, serverTimestamp, updateDoc } from "firebase/firestore";
import { Download, RefreshCw, Trash2, Users } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { deleteUserAccount } from "@/firebase/firestore";
import { useConfirm } from "@/hooks/useConfirm";
import { formatDateTime } from "@/lib/duration";
import { CUSTOM_PLAN_PRICES, PLAN_INFO, REPORT_PACKS, customAnalysesOf, customPriceFor, effectivePlan, monthlyLimitOf, type ReportPack } from "@/lib/plans";
import { freeReportBackOn, hasFreeReport } from "@/lib/freeAllowance";
import { monthAfter, nextRenewal, planCycle, usedThisCycle } from "@shared/planCycle";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/input";
import { ListDetail, ListPane, RowList, ListRow, DetailView, DetailHeader, DetailSection, KeyValues } from "@/components/staff/ListDetail";
import { EmptyState, Field, FilterChips, Initials, LoadError, Notice, RowSkeletons, SearchField, selectClass } from "@/components/staff/parts";
import { CenterStudentPlan } from "./CenterStudentPlan";
import { StudentBands } from "./StudentBands";
import { UserHistory } from "./UserHistory";
import { DirectMessageForm } from "./DirectMessage";
import { useUserReports } from "./userReports";
import { PilotBlock } from "./PilotBlock";
import { PilotRowSignals, PilotRowSkeleton } from "./PilotRowSignals";
import { DayPicker, VisitList, visitTimes } from "./visits";
import { visitDay } from "@shared/visits";
import { usePilotReports } from "./usePilotReports";
import { pilotSummary, type Pilot } from "./pilot";
import { logAdminAction, type AdminLogInput } from "./adminLog";
import { csvName, downloadCsv, toCsv } from "./csv";
import { PLANS, formatDate, isExpiredPaid, isPaying, joinedToday, lastActiveLabel, localDayKey, planBadge, planLabel, planOf, planStatus, uzs, type PlanId } from "./format";
import type { SectionProps, SetState, UserRow } from "./types";
import { NumberInput } from "@/components/ui/number-input";

type Filter = "all" | "visited" | "today" | "paying" | "custom" | "expired" | "pilot" | "exam";

const DEFAULT_CUSTOM_ANALYSES = 10;

/** What one month of a plan costs, for the revenue page. Free and lifetime have no monthly price. */
function monthlyPrice(type: PlanId, analyses: number | null): number {
  if (type === "custom") return analyses ? customPriceFor(analyses) : 0;
  if (type === "basic" || type === "standard" || type === "premium") return PLAN_INFO[type].monthlyPriceUZS;
  return 0;
}

/** A checkbox for money that was not paid, so the revenue page leaves it out. */
function GiftToggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex w-full cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--ink-blue)]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      Free gift: they did not pay, so it is not counted as income
    </label>
  );
}

function CustomCountSelect({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <select
      id="custom-analyses"
      name="custom-analyses"
      autoComplete="off"
      className={cn(selectClass, "font-mono tabular-nums")}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {CUSTOM_PLAN_PRICES.map(({ analyses, price }) => (
        <option key={analyses} value={analyses}>
          {analyses} reports · {uzs(price)}
        </option>
      ))}
    </select>
  );
}

/** An account made with "Continue with Telegram" has no email; its uid is tg_<Telegram id> (api/_lib/studentBot.ts). */
const isTelegramUser = (u: { id: string; email: string }) => !u.email && u.id.startsWith("tg_");
const userLabel = (u: { id: string; email: string }) => u.email || (isTelegramUser(u) ? `Telegram ${u.id.slice(3)}` : "No email");

export function UsersSection({
  users,
  setUsers,
  loading,
  failed,
  reload,
  intent,
  clearIntent,
}: SectionProps & {
  users: UserRow[];
  setUsers: SetState<UserRow[]>;
  loading: boolean;
  failed: boolean;
  reload: () => void;
}) {
  const { confirm, dialog } = useConfirm();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // The day the "Visited" filter shows, in Tashkent.
  const [day, setDay] = useState(() => visitDay(Date.now()));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [bonusInput, setBonusInput] = useState("");
  const [usageAdjust, setUsageAdjust] = useState("");
  const [planChoice, setPlanChoice] = useState<PlanId | null>(null);
  const [countChoice, setCountChoice] = useState(DEFAULT_CUSTOM_ANALYSES);
  const [deleting, setDeleting] = useState(false);
  // Two boxes, so ticking one never silently ticks the other section's.
  const [giftBalance, setGiftBalance] = useState(false);
  const [gift, setGift] = useState(false);

  const select = (id: string | null) => {
    setSelectedId(id);
    setNotice(null);
    setAmount("");
    setBonusInput("");
    setUsageAdjust("");
    setPlanChoice(null);
    setGift(false);
    setGiftBalance(false);
    const u = id ? users.find((x) => x.id === id) : null;
    setCountChoice((u && customAnalysesOf(u)) ?? DEFAULT_CUSTOM_ANALYSES);
  };

  useEffect(() => {
    if (!intent) return;
    if (intent.filter) setFilter(intent.filter as Filter);
    if (intent.id) select(intent.id);
    if (intent.action === "search") {
      setFilter("all");
      requestAnimationFrame(() => searchRef.current?.focus());
    }
    clearIntent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  const counts = useMemo(() => ({
    all: users.length,
    visited: users.filter((u) => u.visits?.[day]).length,
    today: users.filter(joinedToday).length,
    paying: users.filter(isPaying).length,
    custom: users.filter((u) => planOf(u) === "custom").length,
    expired: users.filter(isExpiredPaid).length,
    pilot: users.filter((u) => u.pilot?.active === true).length,
    exam: users.filter((u) => !!u.examDate).length,
  }), [users, day]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) =>
        filter === "visited" ? !!u.visits?.[day]
        : filter === "today" ? joinedToday(u)
        : filter === "paying" ? isPaying(u)
        : filter === "custom" ? planOf(u) === "custom"
        : filter === "expired" ? isExpiredPaid(u)
        : filter === "pilot" ? u.pilot?.active === true
        : filter === "exam" ? !!u.examDate
        : true)
      .filter((u) => !q || userLabel(u).toLowerCase().includes(q) || (isTelegramUser(u) && "telegram".includes(q)))
      // Most recently active first, so the people using the site right now
      // are at the top; join date breaks ties and orders those never seen.
      // A picked day is ordered by that day's last visit.
      .sort((a, b) => (filter === "visited" ? b.visits![day][1] - a.visits![day][1] : 0) || (b.lastActiveAt ?? "").localeCompare(a.lastActiveAt ?? "") || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  }, [users, filter, search, day]);

  // Row signals read each pilot user's reports, only while the Pilot filter is on.
  const pilotReports = usePilotReports(filter === "pilot" ? filtered.map((u) => u.id) : []);
  const pilotNow = new Date();

  const selected = users.find((u) => u.id === selectedId) ?? null;
  // Read once and shared by the average band and the history below it.
  const reports = useUserReports(selected?.id ?? null);

  const patchUser = (id: string, updates: Partial<UserRow>) =>
    setUsers((p) => p.map((u) => (u.id === id ? { ...u, ...updates } : u)));

  /** Writes the log line; the text to add to the notice when that failed. */
  const log = async (user: UserRow, input: Omit<AdminLogInput, "uid" | "email">) =>
    (await logAdminAction(db, { ...input, uid: user.id, email: user.email || undefined }))
      ? ""
      : " (It could not be written to the activity log.)";

  // The discount was taken off a payment the admin has just recorded.
  const clearDiscount = async (user: UserRow) => {
    const d = user.promoDiscount;
    if (!d) return;
    setBusy(true);
    setNotice(null);
    try {
      await updateDoc(doc(db, "users", user.id), { promoDiscount: deleteField() });
      patchUser(user.id, { promoDiscount: undefined });
      const warn = await log(user, { kind: "discount_used", summary: `${d.percent}% off from ${d.code} used` });
      setNotice({ tone: "success", text: `The ${d.percent}% discount is marked as used.${warn}` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not clear the discount. Try again." });
    }
    setBusy(false);
  };

  const save = async (work: () => Promise<string>, failText: string) => {
    setBusy(true);
    setNotice(null);
    try {
      setNotice({ tone: "success", text: await work() });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: failText });
    }
    setBusy(false);
  };

  const savePilot = (user: UserRow, pilot: Pilot) =>
    save(async () => {
      await updateDoc(doc(db, "users", user.id), { pilot });
      const summary = pilotSummary(user.pilot, pilot);
      patchUser(user.id, { pilot });
      const warn = await log(user, { kind: "pilot_change", summary });
      return `Pilot saved. ${summary}.${warn}`;
    }, "Could not save the pilot. Try again.");

  // `analyses` is the Customizable plan's number; other plans ignore it.
  const changePlan = (user: UserRow, type: PlanId, analyses: number) =>
    save(async () => {
      const expiresAt = monthAfter();
      const updates =
        type === "forever" ? { plan: "forever", subscription: "forever", expiresAt: "" }
        : type === "free" ? { plan: "free", subscription: "", expiresAt: "" }
        : { plan: type, subscription: "", expiresAt };
      // The Customizable number goes with that plan. It is only read while
      // plan is "custom", but one left behind would come back to life if the
      // plan were ever set to "custom" again without a new number.
      const custom = type === "custom" ? analyses : undefined;
      // everPaid keeps a paid plan on record after it ends, for promo codes
      // meant only for new or past buyers (api/_lib/promoRules.ts).
      const paidNow = monthlyPrice(type, analyses) > 0 && !gift;
      await updateDoc(doc(db, "users", user.id), { ...updates, customAnalyses: custom ?? deleteField(), ...(paidNow ? { everPaid: true } : {}) });
      patchUser(user.id, { ...updates, customAnalyses: custom });
      setPlanChoice(null);
      const label = PLANS.find((p) => p.id === type)!.label;
      const price = monthlyPrice(type, analyses);
      const warn = await log(user, {
        kind: "plan_change",
        summary: `${planLabel(user)} → ${type === "custom" ? `Customizable (${analyses} a month)` : label}${updates.expiresAt ? `, until ${formatDate(updates.expiresAt)}` : ""}${price && gift ? ", free gift" : ""}`,
        amountUZS: price || undefined,
        income: price > 0 && !gift,
      });
      setGift(false);
      return (type === "free" ? "Plan removed. This user is on Free now."
        : type === "forever" ? "Lifetime access granted."
        : type === "custom" ? `Customizable plan (${analyses} reports a month) active until ${formatDate(expiresAt)}.`
        : `${label} plan active until ${formatDate(expiresAt)}.`) + warn;
    }, "Could not change the plan. Try again.");

  const renewPlan = (user: UserRow) =>
    save(async () => {
      const expiresAt = monthAfter(user.expiresAt);
      const price = monthlyPrice(planOf(user), customAnalysesOf(user));
      await updateDoc(doc(db, "users", user.id), { expiresAt, ...(price > 0 && !gift ? { everPaid: true } : {}) });
      patchUser(user.id, { expiresAt });
      const warn = await log(user, {
        kind: "plan_renew",
        summary: `${planLabel(user)} renewed: ${formatDate(user.expiresAt) ?? "no end date"} → ${formatDate(expiresAt)}${price && gift ? ", free gift" : ""}`,
        amountUZS: price || undefined,
        income: price > 0 && !gift,
      });
      setGift(false);
      return `Renewed until ${formatDate(expiresAt)}.${warn}`;
    }, "Could not renew the plan. Try again.");

  const changeCustomCount = (user: UserRow, analyses: number) =>
    save(async () => {
      await updateDoc(doc(db, "users", user.id), { customAnalyses: analyses });
      patchUser(user.id, { customAnalyses: analyses });
      const warn = await log(user, { kind: "custom_count", summary: `Reports a month: ${customAnalysesOf(user) ?? "none"} → ${analyses}` });
      return `Now ${analyses} reports a month. The end date stays ${formatDate(user.expiresAt) ?? "the same"}.${warn}`;
    }, "Could not change the number of reports. Try again.");

  const addBalance = async (user: UserRow) => {
    const n = Number(amount);
    if (!n || n <= 0) return;
    setBusy(true);
    setNotice(null);
    try {
      await updateDoc(doc(db, "users", user.id), { balanceUZS: increment(n) });
      const next = (user.balanceUZS ?? 0) + n;
      patchUser(user.id, { balanceUZS: next });
      setAmount("");
      const warn = await log(user, {
        kind: "balance_add",
        summary: `+${uzs(n)}, balance ${uzs(user.balanceUZS ?? 0)} → ${uzs(next)}${giftBalance ? ", free gift" : ""}`,
        amountUZS: n,
        income: !giftBalance,
      });
      setGiftBalance(false);
      setNotice({ tone: "success", text: `Added ${uzs(n)}. New balance: ${uzs(next)}.${warn}` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not add to the balance. Try again." });
    }
    setBusy(false);
  };

  // A bought pack: the reports go to the student's bonus count, and the sale is
  // written to pack_orders so income can be told apart from gifted bonuses.
  const addPack = async (user: UserRow, pack: ReportPack) => {
    if (!(await confirm(`Add ${pack.analyses} reports to ${userLabel(user)}? They paid ${uzs(pack.priceUZS)}.`, { title: "Add report pack?", confirmLabel: `Add ${pack.analyses} reports` }))) return;
    setBusy(true);
    setNotice(null);
    try {
      await updateDoc(doc(db, "users", user.id), { bonusAnalyses: increment(pack.analyses), everPaid: true });
      const next = (user.bonusAnalyses ?? 0) + pack.analyses;
      patchUser(user.id, { bonusAnalyses: next });
      try {
        await addDoc(collection(db, "pack_orders"), {
          uid: user.id,
          email: user.email ?? "",
          analyses: pack.analyses,
          priceUZS: pack.priceUZS,
          createdAt: serverTimestamp(),
        });
        // The sale itself is counted from pack_orders, so the log line is not income.
        const warn = await log(user, { kind: "pack_add", summary: `${pack.analyses}-report pack, bonus reports ${user.bonusAnalyses ?? 0} → ${next}`, amountUZS: pack.priceUZS });
        setNotice({ tone: "success", text: `Added ${pack.analyses} reports. They now have ${next} bonus reports.${warn}` });
      } catch (e) {
        console.error(e);
        setNotice({ tone: "error", text: `The ${pack.analyses} reports were added (${next} bonus reports now), but the sale could not be recorded. Note it down by hand.` });
      }
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not add the reports. Try again." });
    }
    setBusy(false);
  };

  const setBonus = async (user: UserRow) => {
    const n = Number(bonusInput);
    if (bonusInput === "" || !Number.isInteger(n) || n < 0) return;
    setBusy(true);
    setNotice(null);
    try {
      await updateDoc(doc(db, "users", user.id), { bonusAnalyses: n });
      patchUser(user.id, { bonusAnalyses: n });
      setBonusInput("");
      const warn = await log(user, { kind: "bonus_set", summary: `Bonus reports ${user.bonusAnalyses ?? 0} → ${n}` });
      setNotice({ tone: "success", text: `Bonus reports set to ${n}.${warn}` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not change the bonus reports. Try again." });
    }
    setBusy(false);
  };

  const resetBalance = async (user: UserRow) => {
    if (!(await confirm(`Set ${user.email}'s balance to 0 UZS?`, { title: "Reset balance?", confirmLabel: "Reset to 0" }))) return;
    setBusy(true);
    setNotice(null);
    try {
      await updateDoc(doc(db, "users", user.id), { balanceUZS: 0 });
      patchUser(user.id, { balanceUZS: 0 });
      const warn = await log(user, { kind: "balance_reset", summary: `Balance ${uzs(user.balanceUZS ?? 0)} → 0`, amountUZS: user.balanceUZS ?? 0 });
      setNotice({ tone: "success", text: `Balance reset to 0 UZS.${warn}` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not reset the balance. Try again." });
    }
    setBusy(false);
  };

  // Paid plans only: this month's usage is counted in the plan's own month
  // (api/_lib/planCycle.ts), not by which plan was active when it was spent,
  // so a count can outlive a plan change that keeps the same day of the month.
  // This is the fix for that — kept out of free/bonus reports, which already
  // have their own admin lever (the leaderboard's bonus grant).
  const adjustUsage = async (user: UserRow, direction: "give" | "take") => {
    const n = Number(usageAdjust);
    if (!n || n <= 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const limit = monthlyLimitOf(user);
      const used = usedThisCycle(user.usage, user.expiresAt);
      const nextUsed = Math.max(0, Math.min(limit, used + (direction === "take" ? n : -n)));
      const usage = { monthKey: planCycle(user.expiresAt).key, count: nextUsed };
      await updateDoc(doc(db, "users", user.id), { usage });
      patchUser(user.id, { usage });
      setUsageAdjust("");
      const warn = await log(user, { kind: "usage_adjust", summary: `Used this month ${used} → ${nextUsed} of ${limit}` });
      setNotice({ tone: "success", text: `Now ${limit - nextUsed} of ${limit} reports left this month.${warn}` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not update this month's usage. Try again." });
    }
    setBusy(false);
  };

  const deleteUser = async (user: UserRow) => {
    const ok = await confirm(
      `Delete ${userLabel(user)} permanently?\n\nTheir profile, AI feedback reports, Human Check requests and notifications are removed from the database. This cannot be undone.\n\nThis deletes their data only: they can still sign in with their old login, but they will have no data and no paid plan.`,
      { title: "Delete user?", destructive: true, confirmLabel: "Delete user" },
    );
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteUserAccount(user.id, db);
      await log(user, { kind: "user_delete", summary: `Deleted ${userLabel(user)} (${planLabel(user)}, balance ${uzs(user.balanceUZS ?? 0)})` });
      setUsers((p) => p.filter((u) => u.id !== user.id));
      select(null);
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not delete this user. Try again." });
    }
    setDeleting(false);
  };

  // The list as it is shown: the current search and filter.
  const exportUsers = () => {
    downloadCsv(csvName(filter === "all" ? "users" : `users-${filter}`), toCsv(
      ["Email or login", "Plan", "Plan status", "Plan ends", "Balance (UZS)", "Bonus reports", "Joined", "Last active", "Center student", "User ID"],
      filtered.map((u) => [
        u.email, planLabel(u), planStatus(u), u.expiresAt || "", u.balanceUZS ?? 0, u.bonusAnalyses ?? 0,
        localDayKey(u.createdAt), localDayKey(u.lastActiveAt), !!u.centerStudent, u.id,
      ]),
    ));
  };

  const listPane = (
    <ListPane
      title="Users"
      count={users.length}
      action={
        <>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={exportUsers} disabled={filtered.length === 0} aria-label="Download this list as CSV" title="Download this list as CSV">
            <Download aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={reload} disabled={loading} aria-label="Reload users" title="Reload users">
            <RefreshCw className={cn(loading && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
          </Button>
        </>
      }
      toolbar={
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Search by email, login or Telegram…" label="Search users" inputRef={searchRef} />
          <FilterChips
            label="Filter users"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "all", label: "All", count: counts.all },
              { id: "visited", label: "Visited", count: counts.visited },
              { id: "today", label: "Joined today", count: counts.today },
              { id: "paying", label: "Paying", count: counts.paying },
              { id: "custom", label: "Customizable", count: counts.custom },
              { id: "expired", label: "Expired", count: counts.expired },
              { id: "pilot", label: "Pilot", count: counts.pilot },
              { id: "exam", label: "Exam date", count: counts.exam },
            ]}
          />
          {filter === "visited" && <DayPicker day={day} onChange={setDay} />}
        </>
      }
    >
      <Reveal loading={loading && users.length === 0}>{loading && users.length === 0 ? (
        <RowSkeletons />
      ) : failed && users.length === 0 ? (
        <LoadError what="users" onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={search || filter !== "all" ? "No users match" : "No users yet"}
          action={(search || filter !== "all") && <Button variant="outline" size="sm" onClick={() => { setSearch(""); setFilter("all"); }}>Show all users</Button>}
        >
          {filter === "visited" && !search ? "Nobody was recorded on this day. Visits are kept for 90 days, starting from when this was added."
            : search || filter !== "all" ? "Try another search or filter." : "People appear here after they sign up."}
        </EmptyState>
      ) : (
        <RowList label="Users">
          {filtered.map((u) => (
            <ListRow key={u.id} selected={u.id === selectedId} onSelect={() => select(u.id)}>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-primary)]">{userLabel(u)}</span>
                  {isTelegramUser(u) && <Badge variant="outline" className="shrink-0 text-[0.7rem]">Telegram</Badge>}
                  <Badge variant={planBadge(u)} className="shrink-0 text-[0.7rem]">{planLabel(u)}</Badge>
                </div>
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                  {joinedToday(u) ? "Joined today" : u.createdAt ? `Joined ${formatDate(u.createdAt)}` : "Join date unknown"}
                  {(u.balanceUZS ?? 0) > 0 && <> · <span className="tabular-nums">{uzs(u.balanceUZS ?? 0)}</span></>}
                  {(u.bonusAnalyses ?? 0) > 0 && <> · <span className="tabular-nums">{u.bonusAnalyses} bonus</span></>}
                </p>
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{filter === "visited" ? visitTimes(u.visits![day]) : lastActiveLabel(u)}</p>
                {u.examDate && (
                  <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                    Exam {formatDate(`${u.examDate}T12:00:00`)}{u.examDate < localDayKey(new Date().toISOString()) ? " · passed" : ""}
                  </p>
                )}
                {filter === "pilot" && u.pilot && (
                  pilotReports.status === "loading" ? <PilotRowSkeleton />
                  : <PilotRowSignals pilot={u.pilot} reports={pilotReports.byUid[u.id] ?? null} now={pilotNow} />
                )}
              </div>
            </ListRow>
          ))}
        </RowList>
      )}</Reveal>
    </ListPane>
  );

  let detail;
  if (selected) {
    const current = planOf(selected);
    const expired = isExpiredPaid(selected);
    const currentCustom = current === "custom" ? customAnalysesOf(selected) : null;
    // Plans that run month to month. A center student's end date is their
    // center's, so it is renewed by renewing the center.
    const renewable = !selected.centerStudent && selected.plan !== "pro"
      && (current === "basic" || current === "standard" || current === "premium" || current === "custom");

    // What this person's plan actually grants right now — the same rule
    // api/pre-check.ts applies, so this matches what happens when they ask
    // for a report, not just the plan label above (which can be an expired one).
    const grantedPlan = effectivePlan(selected);
    const monthlyLimit = monthlyLimitOf(selected);
    const usedThisMonth = usedThisCycle(selected.usage, selected.expiresAt);
    const renewsAt = nextRenewal(selected.expiresAt);
    const remainingThisMonth = Math.max(0, monthlyLimit - usedThisMonth);
    const usagePct = monthlyLimit > 0 ? Math.min(100, (usedThisMonth / monthlyLimit) * 100) : 0;
    const bonus = selected.bonusAnalyses ?? 0;
    const freeAvailable = hasFreeReport(selected.freeUsage);
    const grantedPlanLabel = PLANS.find((p) => p.id === grantedPlan)?.label ?? "Free";
    detail = (
      <DetailView>
        <DetailHeader
          leading={<Initials name={userLabel(selected)} size={44} />}
          title={userLabel(selected)}
          badges={
            <>
              <Badge variant={planBadge(selected)}>{planLabel(selected)}</Badge>
            </>
          }
          meta={<span className={cn(expired && "text-red-600 dark:text-red-400")}>{planStatus(selected)}</span>}
        />
        {notice && <Notice tone={notice.tone} className="mt-5">{notice.text}</Notice>}
        {selected.promoDiscount && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
            <p className="m-0">
              <span className="font-semibold">{selected.promoDiscount.percent}% off</span> their next payment, from code{" "}
              <span className="font-mono font-semibold">{selected.promoDiscount.code}</span>. Take it off the price, then mark it used.
            </p>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => clearDiscount(selected)}>Mark discount used</Button>
          </div>
        )}

        <StudentBands reports={reports} />

        <DetailSection title="Balance" description="Used to pay for Human Check reviews.">
          <p className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">{uzs(selected.balanceUZS ?? 0)}</p>
          <form
            className="mt-4 flex flex-wrap items-end gap-2"
            onSubmit={(e) => { e.preventDefault(); addBalance(selected); }}
          >
            <Field label="Add to balance" htmlFor="balance-amount" className="w-full max-w-[220px]">
              <Input name="balance-amount" autoComplete="off" id="balance-amount" type="number" inputMode="numeric" min={1} placeholder="Amount in UZS…" value={amount} onChange={(e) => setAmount(e.target.value)} className="font-mono" />
            </Field>
            <Button type="submit" disabled={busy || !amount || Number(amount) <= 0}>Add</Button>
            <Button type="button" variant="outline" disabled={busy || (selected.balanceUZS ?? 0) === 0} onClick={() => resetBalance(selected)}>
              Reset to 0
            </Button>
            <GiftToggle checked={giftBalance} onChange={setGiftBalance} disabled={busy} />
          </form>
        </DetailSection>

        <DetailSection title="Report packs" description="After a pack's card transfer arrives, add it here. The reports never expire and are spent as bonus reports.">
          <div className="flex flex-wrap items-center gap-2">
            {REPORT_PACKS.map((pack) => (
              <Button key={pack.analyses} type="button" variant="outline" disabled={busy} onClick={() => addPack(selected, pack)}>
                Add {pack.analyses} reports · {uzs(pack.priceUZS)}
              </Button>
            ))}
          </div>
          <p className="mt-4 font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
            {selected.bonusAnalyses ?? 0}
            <span className="ml-1.5 font-sans text-sm font-medium text-[var(--text-secondary)]">bonus reports</span>
          </p>
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => { e.preventDefault(); setBonus(selected); }}
          >
            <Field label="Set bonus reports to" htmlFor="bonus-count" className="w-full max-w-[220px]">
              <NumberInput name="bonus-count" autoComplete="off" id="bonus-count" min={0} placeholder="e.g. 3…" value={bonusInput} onValueChange={(n) => setBonusInput(n === null ? "" : String(n))} className="font-mono" />
            </Field>
            <Button type="submit" variant="outline" disabled={busy || bonusInput === "" || !Number.isInteger(Number(bonusInput)) || Number(bonusInput) < 0}>Set</Button>
          </form>
        </DetailSection>

        <DetailSection title="Plan" description={selected.centerStudent ? "A learning-center student: the plan is one of the places their center bought." : "Paid plans run for one month from today."}>
          {selected.centerStudent ? (
            <CenterStudentPlan
              user={selected}
              busy={busy}
              onChanged={(tier) => patchUser(selected.id, { plan: tier })}
              onLifetime={async () => {
                if (await confirm(`Give ${userLabel(selected)} lifetime access? They stay in their center and keep their place, but the center's plan no longer limits them.`, { title: "Grant lifetime access?", confirmLabel: "Grant lifetime" })) {
                  void changePlan(selected, "forever", countChoice);
                }
              }}
            />
          ) : (<>
          <div role="radiogroup" aria-label="Plan" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PLANS.map((p) => {
              const isCurrent = p.id === current && selected.plan !== "pro";
              const isChosen = planChoice === p.id;
              const id = p.id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={isChosen || (!planChoice && isCurrent)}
                  disabled={busy}
                  onClick={() => setPlanChoice(isCurrent ? null : id)}
                  className={cn(
                    "rounded-lg border px-3.5 py-3 text-left transition-colors focus-ring",
                    isChosen
                      ? "border-[var(--ink-blue)] bg-[var(--accent)]"
                      : isCurrent && !planChoice
                        ? "border-[var(--border-strong)] bg-[var(--bg-subtle)]"
                        : "border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]",
                  )}
                >
                  <span className="block text-sm font-semibold text-[var(--text-primary)]">{p.label}</span>
                  <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">
                    {id === "custom"
                      ? isCurrent && currentCustom ? `Current · ${currentCustom} a month` : "5 to 25 a month"
                      : isCurrent ? "Current plan" : p.price ? `${p.price} a month` : id === "forever" ? "Never expires" : "No paid features"}
                  </span>
                </button>
              );
            })}
          </div>

          {planChoice === "custom" && (selected.centerStudent ? (
            <Notice tone="warning" className="mt-4">
              This is a learning-center student. Their plan comes from their center and is written over whenever the center is saved, so give extra reports through the center instead.
            </Notice>
          ) : (
            <form
              className="mt-4 flex flex-wrap items-end gap-2"
              onSubmit={(e) => { e.preventDefault(); changePlan(selected, "custom", countChoice); }}
            >
              <Field label="Reports a month" htmlFor="custom-analyses" className="w-full max-w-[280px]">
                <CustomCountSelect value={countChoice} onChange={setCountChoice} disabled={busy} />
              </Field>
              <Button type="submit" loading={busy}>Switch to Customizable</Button>
              <Button type="button" variant="ghost" onClick={() => setPlanChoice(null)}>Cancel</Button>
              <p className="w-full text-xs text-[var(--text-secondary)]">
                Check the transfer was {uzs(customPriceFor(countChoice))}.
                {usedThisMonth > 0 && ` The ${usedThisMonth} already used this month still count.`}
              </p>
              <GiftToggle checked={gift} onChange={setGift} disabled={busy} />
            </form>
          ))}

          {planChoice && planChoice !== "custom" && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button onClick={() => changePlan(selected, planChoice, countChoice)} loading={busy} variant={planChoice === "free" ? "dangerOutline" : "default"}>
                {planChoice === "free" ? "Remove paid plan" : `Switch to ${PLANS.find((p) => p.id === planChoice)!.label}`}
              </Button>
              <Button variant="ghost" onClick={() => setPlanChoice(null)}>Cancel</Button>
              {monthlyPrice(planChoice, null) > 0 && <GiftToggle checked={gift} onChange={setGift} disabled={busy} />}
            </div>
          )}

          {!planChoice && current === "custom" && (
            <form
              className="mt-4 flex flex-wrap items-end gap-2"
              onSubmit={(e) => { e.preventDefault(); changeCustomCount(selected, countChoice); }}
            >
              {currentCustom === null && (
                <Notice tone="warning" className="w-full">
                  This plan has no valid number of reports, so the site treats them as free. Pick a number and save it.
                </Notice>
              )}
              <Field label="Reports a month" htmlFor="custom-analyses" className="w-full max-w-[280px]">
                <CustomCountSelect value={countChoice} onChange={setCountChoice} disabled={busy} />
              </Field>
              <Button type="submit" variant="outline" disabled={busy || countChoice === currentCustom}>Save</Button>
              <p className="w-full text-xs text-[var(--text-secondary)]">Takes effect now. The end date stays the same.</p>
            </form>
          )}

          {!planChoice && renewable && (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--border-color)] pt-4">
              <Button variant="outline" onClick={() => renewPlan(selected)} disabled={busy || (current === "custom" && currentCustom === null)}>
                Renew until {formatDate(monthAfter(selected.expiresAt))}
              </Button>
              <p className="text-xs text-[var(--text-secondary)]">
                {expired || !selected.expiresAt ? "The new month starts today." : "Adds one month to the current end date."}
              </p>
              <GiftToggle checked={gift} onChange={setGift} disabled={busy} />
            </div>
          )}
          </>)}
        </DetailSection>

        <DetailSection
          title="AI feedback"
          description={
            monthlyLimit > 0
              ? "Bonus reports are spent only after the plan's monthly quota runs out, so a bonus never eats into it."
              : "Free plan: one full AI report every 30 days. A bonus report is spent before the free one."
          }
        >
          <Card className="px-5 py-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[0.9375rem] font-semibold text-[var(--text-primary)]">
                {monthlyLimit > 0 ? `${grantedPlanLabel} · Monthly reports` : "Free plan · AI report every 30 days"}
              </span>
              <div className="flex items-center gap-2">
                {bonus > 0 && <Badge variant="warning">🎁 +{bonus} bonus</Badge>}
                {monthlyLimit > 0 ? (
                  <span className={cn("font-mono text-[0.9375rem] font-medium", usagePct >= 85 ? "text-red-500" : "text-brand-blue-600 dark:text-brand-blue-400")}>
                    {usedThisMonth}/{monthlyLimit}
                  </span>
                ) : (
                  <Badge variant={freeAvailable ? "success" : "secondary"}>
                    {freeAvailable ? "Available" : `Used · next on ${freeReportBackOn(selected.freeUsage)}`}
                  </Badge>
                )}
              </div>
            </div>
            {monthlyLimit > 0 && (
              <>
                <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className={cn("h-full rounded-full transition-[width] duration-300", usagePct >= 85 ? "bg-red-500" : "bg-brand-blue-600")}
                    style={{ width: `${usagePct}%` }}
                  />
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {usedThisMonth} of {monthlyLimit} analyses used · {remainingThisMonth} remaining
                  {renewsAt && ` · renews ${formatDate(renewsAt)}`}
                </p>
                <form
                  className="mt-4 flex flex-wrap items-end gap-2 border-t border-[var(--border-color)] pt-4"
                  onSubmit={(e) => e.preventDefault()}
                >
                  <Field label="Adjust this month's usage" htmlFor="usage-adjust-amount" className="w-full max-w-[200px]">
                    <NumberInput
                      name="usage-adjust-amount"
                      autoComplete="off"
                      id="usage-adjust-amount"
                      min={1}
                      placeholder="Number of reports"
                      value={usageAdjust}
                      onValueChange={(n) => setUsageAdjust(n === null ? "" : String(n))}
                      className="font-mono"
                    />
                  </Field>
                  <Button type="button" variant="outline" disabled={busy || !usageAdjust || Number(usageAdjust) <= 0} onClick={() => adjustUsage(selected, "give")}>
                    Take away {usageAdjust || "…"}
                  </Button>
                  <Button type="button" variant="outline" disabled={busy || !usageAdjust || Number(usageAdjust) <= 0} onClick={() => adjustUsage(selected, "take")}>
                    Give {usageAdjust || "…"} more
                  </Button>
                </form>
              </>
            )}
          </Card>
        </DetailSection>

        <DetailSection title="Account" description="Last active is the last time this person opened the site. For anyone who has not been back since we started recording it, it shows their last essay check instead.">
          <KeyValues
            items={[
              { label: "Joined", value: formatDate(selected.createdAt) ?? "Unknown" },
              { label: "Plan ends", value: current === "forever" ? "Never" : formatDate(selected.expiresAt) ?? "No end date" },
              {
                label: "Last active",
                value: selected.lastActiveAt
                  ? <span title={formatDateTime(new Date(selected.lastActiveAt).getTime())}>{lastActiveLabel(selected)}</span>
                  : "Never",
              },
              { label: "User ID", value: <span className="font-mono text-xs">{selected.id}</span> },
            ]}
          />
        </DetailSection>

        <DetailSection title="Visits" description="The days they opened the site in the last 90, with the first and last time seen (Tashkent time).">
          <VisitList visits={selected.visits} />
        </DetailSection>

        <PilotBlock key={selected.id} user={selected} busy={busy} onSave={(p) => savePilot(selected, p)} />

        <DetailSection title="Telegram message" description="Write to them from the WriteReady bot. It reaches them only if they connected Telegram to this account.">
          <DirectMessageForm key={selected.id} to={{ uid: selected.id }} who={userLabel(selected)} />
        </DetailSection>

        <UserHistory uid={selected.id} reports={reports} />

        <DetailSection title="Delete user" description="Removes this person's profile, reports, Human Check requests and notifications. This cannot be undone.">
          <Button variant="dangerOutline" onClick={() => deleteUser(selected)} loading={deleting}>
            <Trash2 aria-hidden="true" /> {deleting ? "Deleting…" : "Delete user"}
          </Button>
        </DetailSection>
      </DetailView>
    );
  } else {
    detail = (
      <EmptyState art={crew2Art} icon={Users} title="Select a user" className="py-24">
        Pick someone on the left to see their plan and balance, change their plan or top up their balance.
      </EmptyState>
    );
  }

  return (
    <>
      <ListDetail
        label="Users"
        list={listPane}
        detail={detail}
        detailOpen={!!selected}
        onBack={() => select(null)}
        backLabel="All users"
        detailKey={selectedId ?? "none"}
      />
      {dialog}
    </>
  );
}
