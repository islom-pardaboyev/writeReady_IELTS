import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { onAuthStateChanged, signInWithCustomToken, signOut as fbSignOut } from "firebase/auth";
import { ChartColumn, LayoutDashboard, Link2, RefreshCw, Trash2, Users } from "lucide-react";
import { adminDb as db, adminAuth, endSessionWithoutRole, staffSessionOf } from "@/firebase/adminConfig";
import { useConfirm } from "@/hooks/useConfirm";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { StaffShell, type StaffNavGroup } from "@/components/staff/StaffShell";
import { StaffLogin } from "@/components/staff/StaffLogin";
import { ListDetail, ListPane, RowList, ListRow, DetailView, DetailHeader, DetailSection } from "@/components/staff/ListDetail";
import { EmptyState, Field, Initials, LoadError, Notice, PageHeading, Panel, RowSkeletons, SearchField, StatStrip } from "@/components/staff/parts";
import { daysUntil, formatDate, inDays, timeAgo } from "@/pages/writing/admin/format";
import { PLAN_INFO } from "@/lib/plans";
import { CENTER_PLAN_IDS, centerPlanOf, poolCapOf, seatPlansOf, seatTotal, type CenterPlanId, type SeatPlans } from "@/lib/centerPricing";
import { centerReports, removeCenterStudent, setCenterStudentTier, updateCenterStudent } from "@/lib/centerStudent";
import { InviteLinkPanel } from "@/components/staff/InviteLinkPanel";
import { reportBand } from "@shared/bandScore";
import { planCycle } from "@shared/planCycle";

interface CenterData {
  id: string;
  name: string;
  studentLimit: number;
  expiresAt: string;
  /** The plan most of the center's places are on; students whose record has none sit on it. */
  plan: CenterPlanId;
  /** Places WriteReady sold this center on each plan. */
  seatPlans: SeatPlans;
  /** Reports the center's students wrote this plan month, between them. */
  poolUsed: number;
}

interface Student {
  id: string;
  /** The student's account. New students use it as their document id too. */
  uid: string;
  fullName: string;
  /** What a student made by hand signs in with. Students who joined through a link have none. */
  login: string;
  /** Students who joined through a link: the email they signed up with. */
  email: string;
  addedAt?: string;
  /** The plan this student is on, or '' for a record from before plans per student. */
  plan: string;
}

interface StudentAnalytics {
  student: Student;
  avgBand: number | null;
  reportCount: number;
  lastActive: string | null;
  monthlyCount: number;
}

type Section = "overview" | "students" | "analytics";

function mapStudentSnap(docs: { id: string; data: () => Record<string, unknown> }[]): Student[] {
  return docs
    .map((d) => {
      const data = d.data();
      const addedAt = data.addedAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        uid: typeof data.uid === "string" && data.uid ? data.uid : d.id,
        fullName: (data.fullName as string) ?? "",
        login: (data.login as string) ?? "",
        email: typeof data.email === "string" ? data.email : "",
        addedAt: addedAt?.toDate?.()?.toISOString?.() ?? "",
        plan: typeof data.plan === "string" ? data.plan : "",
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}


function contractStatus(expiresAt?: string) {
  const d = daysUntil(expiresAt);
  if (d === null) return { label: "No end date", variant: "secondary" as const, days: null };
  if (d < 0) return { label: "Expired", variant: "danger" as const, days: d };
  if (d <= 14) return { label: "Ending soon", variant: "warning" as const, days: d };
  return { label: "Active", variant: "success" as const, days: d };
}

export default function CenterAdminPage() {
  const { confirm, dialog } = useConfirm();
  const searchRef = useRef<HTMLInputElement>(null);
  // Set once someone signs in on this page (see the session check below).
  const signedInHere = useRef(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [centerId, setCenterId] = useState("");
  const [centerName, setCenterName] = useState("");
  const [section, setSection] = useState<Section>("overview");

  const [centerData, setCenterData] = useState<CenterData | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsFailed, setStudentsFailed] = useState(false);
  const [reportsToday, setReportsToday] = useState<number | null>(null);
  const [reportsFailed, setReportsFailed] = useState(false);

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editLogin, setEditLogin] = useState("");
  const [editPass, setEditPass] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [moving, setMoving] = useState(false);
  const [editNotice, setEditNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [analytics, setAnalytics] = useState<StudentAnalytics[]>([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsFailed, setAnalyticsFailed] = useState(false);
  const [analyticsId, setAnalyticsId] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("centerAdminLoggedIn");
    const id = localStorage.getItem("centerAdminId");
    const name = localStorage.getItem("centerAdminName");
    if (saved !== "true" || !id) return;
    // Firebase Auth persists the signed-in session across reloads on its
    // own; wait for it to report a real user before trusting the localStorage
    // flag, so Firestore queries never race ahead of the restored session.
    // The session must be this centre's: the admin and teacher portals share
    // this Firebase app, and a session from before sign-in carried the
    // centre's role is accepted nowhere now, so it is signed out and the
    // centre signs in again.
    const unsub = onAuthStateChanged(adminAuth, async (fbUser) => {
      // Only the session restored when the page opened is checked here. A
      // sign-in made on this page sets everything up itself, and must not be
      // undone by flags left over from someone signed in before.
      if (!fbUser || signedInHere.current) return;
      const session = await staffSessionOf(fbUser);
      if (signedInHere.current || adminAuth.currentUser?.uid !== fbUser.uid) return;
      if (session === undefined || (session?.role === "center" && session.centerId === id)) {
        setIsLoggedIn(true);
        setCenterId(id);
        setCenterName(name ?? "Center");
        return;
      }
      localStorage.removeItem("centerAdminLoggedIn");
      localStorage.removeItem("centerAdminId");
      localStorage.removeItem("centerAdminName");
      setIsLoggedIn(false);
      await endSessionWithoutRole(fbUser, session);
    });
    return unsub;
  }, []);

  const loadCenterData = useCallback(async (id: string) => {
    try {
      // A direct read of its own record, so the security rules can limit
      // each center to exactly that document.
      const snap = await getDoc(doc(db, "learningCenters", id));
      if (snap.exists()) {
        const d = snap.data();
        const seatPlans = seatPlansOf({ seatPlans: d.seatPlans, plan: d.plan, studentLimit: d.studentLimit });
        const pool = d.pool as { cycleKey?: string; used?: number } | undefined;
        setCenterData({
          id: snap.id,
          name: d.name ?? "",
          studentLimit: seatTotal(seatPlans),
          expiresAt: d.expiresAt ?? "",
          plan: centerPlanOf(d.plan),
          seatPlans,
          poolUsed: pool && pool.cycleKey === planCycle(d.expiresAt).key && typeof pool.used === "number" ? pool.used : 0,
        });
      }
    } catch (e) { console.error(e); }
  }, []);

  const loadStudents = useCallback(async (id: string) => {
    setStudentsLoading(true);
    try {
      const snap = await getDocs(collection(db, "learningCenters", id, "students"));
      setStudents(mapStudentSnap(snap.docs));
      setStudentsFailed(false);
    } catch (e) {
      console.error(e);
      setStudentsFailed(true);
    }
    setStudentsLoading(false);
  }, []);

  const loadReportsToday = useCallback(async (id: string) => {
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const reports = await centerReports(id);
      let count = 0;
      reports.forEach((data) => {
        if (data.createdAt && data.createdAt >= todayStart) count++;
      });
      setReportsToday(count);
      setReportsFailed(false);
    } catch (e) {
      console.error(e);
      setReportsFailed(true);
    }
  }, []);

  useEffect(() => {
    if (isLoggedIn && centerId) {
      loadCenterData(centerId);
      loadStudents(centerId);
    }
  }, [isLoggedIn, centerId, loadCenterData, loadStudents]);

  useEffect(() => {
    if (students.length > 0 && centerId) loadReportsToday(centerId);
    else setReportsToday(0);
  }, [students, centerId, loadReportsToday]);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const studSnap = await getDocs(collection(db, "learningCenters", centerId, "students"));
      const studs = mapStudentSnap(studSnap.docs);
      // "Last active" is when the student last used the site (stamped by
      // api/_lib/routes/seen.ts on their profile), not only when they last got a report:
      // a student who logs in and writes without asking for feedback used to
      // show as "not active yet". A center may read its own students' profiles.
      const [reports, profiles] = await Promise.all([
        centerReports(centerId),
        getDocs(query(collection(db, "users"), where("centerId", "==", centerId))),
      ]);
      const seenAt = new Map(profiles.docs.map((d) => [d.id, d.data().lastActiveAt?.toDate?.() as Date | undefined]));
      // "This month" is the plan's own month, which runs from the day of the
      // month the contract ends on, as the student's allowance does
      // (api/_lib/planCycle.ts). Each profile carries the contract's end date.
      const cycleStart = new Map(profiles.docs.map((d) => [d.id, planCycle(d.data().expiresAt).start]));

      const result: StudentAnalytics[] = studs.map((s) => {
        const mine = reports.filter((data) => data.uid === s.uid);
        let totalBand = 0; let bandCount = 0; let lastTs: Date | null = seenAt.get(s.uid) ?? null; let monthlyCount = 0;
        const since = cycleStart.get(s.uid) ?? planCycle(null).start;
        mine.forEach((data) => {
          // Each report's official overall band, the number the student saw.
          const band = reportBand(data.scores);
          if (band !== null) { totalBand += band; bandCount++; }
          const ts = data.createdAt;
          if (ts) {
            if (!lastTs || ts > lastTs) lastTs = ts;
            if (ts >= since) monthlyCount++;
          }
        });
        return {
          student: s,
          avgBand: bandCount > 0 ? Math.round((totalBand / bandCount) * 10) / 10 : null,
          reportCount: mine.length,
          lastActive: lastTs ? (lastTs as Date).toISOString() : null,
          monthlyCount,
        };
      });
      result.sort((a, b) => (b.avgBand ?? 0) - (a.avgBand ?? 0));
      setAnalytics(result);
      setAnalyticsFailed(false);
    } catch (e) {
      console.error(e);
      setAnalyticsFailed(true);
    }
    setAnalyticsLoading(false);
  }, [centerId]);

  useEffect(() => {
    if (isLoggedIn && section === "analytics" && centerId) loadAnalytics();
  }, [isLoggedIn, section, centerId, loadAnalytics]);

  const limit = centerData?.studentLimit ?? 30;
  const full = students.length >= limit;
  // A student who joins after the contract ended would land on the free plan,
  // so no link is made then: the server refuses it too, and the panel says why.
  const contractEnded = (daysUntil(centerData?.expiresAt) ?? 0) < 0;
  // Each student is on one of the plans the center bought.
  const planOf = (s: Pick<Student, "plan">): CenterPlanId => centerPlanOf(s.plan || centerData?.plan);
  const allowanceOf = (s: Pick<Student, "plan">) => PLAN_INFO[planOf(s)].monthlyAnalyses;
  const usedByPlan: SeatPlans = { basic: 0, standard: 0, premium: 0 };
  students.forEach((s) => { usedByPlan[planOf(s)]++; });
  const boughtPlans = CENTER_PLAN_IDS.filter((id) => (centerData?.seatPlans[id] ?? 0) > 0);

  const moveStudent = async (s: Student, tier: CenterPlanId) => {
    if (tier === planOf(s)) return;
    setMoving(true);
    setEditNotice(null);
    const result = await setCenterStudentTier(centerId, s.id, tier);
    if (result.ok) {
      setStudents((prev) => prev.map((x) => (x.id === s.id ? { ...x, plan: tier } : x)));
      setEditNotice({ tone: "success", text: `${s.fullName} is on the ${PLAN_INFO[tier].label} plan now.` });
    } else {
      setEditNotice({ tone: "error", text: result.error });
    }
    setMoving(false);
  };

  const selectStudent = (id: string | null) => {
    setSelectedId(id);
    setEditNotice(null);
    const s = students.find((x) => x.id === id);
    setEditName(s?.fullName ?? "");
    setEditLogin(s?.login ?? "");
    setEditPass("");
  };

  const removeStudent = async (s: Student) => {
    if (!(await confirm(`Remove ${s.fullName}? They lose the access your center gives them.`, { title: "Remove student?", destructive: true, confirmLabel: "Remove" }))) return;
    const result = await removeCenterStudent(centerId, s.id);
    if (!result.ok) { setEditNotice({ tone: "error", text: result.error }); return; }
    setStudents((prev) => prev.filter((x) => x.id !== s.id));
    selectStudent(null);
  };

  const saveStudent = async (s: Student) => {
    const hasLogin = !!s.login;
    if (!editName.trim() || (hasLogin && !editLogin.trim())) { setEditNotice({ tone: "error", text: hasLogin ? "Name and login are required." : "Enter a name." }); return; }
    setEditNotice(null);
    setSavingEdit(true);
    // The server changes the login and password the student really signs in
    // with (api/center-student.ts), not just the copy shown here.
    const result = await updateCenterStudent(centerId, s.id, {
      fullName: editName.trim(),
      // A student who joined through a link has no login or password to change.
      login: hasLogin ? editLogin.trim() : "",
      ...(editPass.trim() ? { password: editPass.trim() } : {}),
    });
    if (result.ok) {
      const login = hasLogin ? result.login ?? editLogin.trim().toLowerCase() : "";
      setStudents((prev) => prev.map((x) => (x.id === s.id ? { ...x, fullName: editName.trim(), login } : x)));
      setEditLogin(login);
      setEditPass("");
      setEditNotice({ tone: "success", text: editPass.trim() || login !== s.login ? "Saved. The student signs in with the new details from now on." : "Changes saved." });
    } else {
      setEditNotice({ tone: "error", text: result.error });
    }
    setSavingEdit(false);
  };

  const signOut = async () => {
    localStorage.removeItem("centerAdminLoggedIn");
    localStorage.removeItem("centerAdminId");
    localStorage.removeItem("centerAdminName");
    await fbSignOut(adminAuth).catch(() => {});
    setIsLoggedIn(false);
  };

  const login = async (username: string, password: string): Promise<string | null> => {
    signedInHere.current = true;
    try {
      const res = await fetch("/api/staff-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "center", login: username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) return data.error ?? "Too many wrong passwords. Wait 15 minutes and try again.";
        return res.status >= 500 ? "The sign-in service had a problem. Try again in a minute." : "That username or password is not right.";
      }
      await signInWithCustomToken(adminAuth, data.customToken);
      localStorage.setItem("centerAdminLoggedIn", "true");
      localStorage.setItem("centerAdminId", data.centerId);
      localStorage.setItem("centerAdminName", data.centerName ?? "Center");
      setCenterId(data.centerId);
      setCenterName(data.centerName ?? "Center");
      setIsLoggedIn(true);
      return null;
    } catch (e) {
      console.error(e);
      return "Could not reach the server. Check your connection and try again.";
    }
  };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => !q || s.fullName.toLowerCase().includes(q) || s.login.toLowerCase().includes(q) || s.email.toLowerCase().includes(q));
  }, [students, search]);

  if (!isLoggedIn) {
    return (
      <StaffLogin
        title="Learning center sign-in"
        description="Invite your students and follow their results."
        loginLabel="Username"
        onSubmit={login}
      />
    );
  }

  const status = contractStatus(centerData?.expiresAt);
  const nav: StaffNavGroup<Section>[] = [
    {
      items: [
        { id: "overview", label: "Overview", icon: LayoutDashboard },
        { id: "students", label: "Students", icon: Users },
        { id: "analytics", label: "Analytics", icon: ChartColumn },
      ],
    },
  ];

  const selected = students.find((s) => s.id === selectedId) ?? null;
  const dirty = !!selected && (editName !== selected.fullName || editLogin !== selected.login || !!editPass);

  // ── Overview ─────────────────────────────────────────────────────────────
  const overview = (
    <div className="mx-auto w-full max-w-[1040px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
        title={centerName || "Overview"}
        description={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={<Button onClick={() => { setSection("students"); selectStudent("invite"); }}><Link2 aria-hidden="true" /> Invite students</Button>}
      />
      <StatStrip
        items={[
          { label: "Students", value: students.length, onClick: () => setSection("students") },
          { label: "Places used", value: `${students.length} of ${limit}`, hint: full ? "All places are used" : `${limit - students.length} left` },
          { label: "AI reports today", value: reportsFailed ? "…" : reportsToday ?? "…", hint: reportsFailed ? "Could not load. Reload the page to retry." : undefined, onClick: () => setSection("analytics") },
          { label: "Contract ends", value: <span className="text-xl">{formatDate(centerData?.expiresAt) ?? "Not set"}</span> },
          {
            label: boughtPlans.length > 1 ? "Plans" : "Student plan",
            value: (
              <span className="text-xl">
                {boughtPlans.length > 1 ? boughtPlans.map((id) => PLAN_INFO[id].label).join(" · ") : PLAN_INFO[centerPlanOf(centerData?.plan)].label}
              </span>
            ),
            hint: boughtPlans.length > 1
              ? boughtPlans.map((id) => `${usedByPlan[id]} of ${centerData?.seatPlans[id]} ${PLAN_INFO[id].label}`).join(" · ")
              : `${PLAN_INFO[centerPlanOf(centerData?.plan)].monthlyAnalyses} AI checks a month each`,
          },
          {
            label: "Reports this month",
            value: `${centerData?.poolUsed ?? 0} of ${centerData ? poolCapOf(centerData.seatPlans) : 0}`,
            hint: "Your students write them between them",
          },
        ]}
      />
      <Panel title="Contract" className="mt-6">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={status.variant}>{status.label}</Badge>
          <p className="text-sm text-[var(--text-secondary)]">
            {status.days === null ? "WriteReady has not set an end date for your contract yet." :
              status.days < 0 ? `Your contract ended ${formatDate(centerData?.expiresAt)}. Students keep access only while it is active.` :
              `Your students have their plans until ${formatDate(centerData?.expiresAt)} (${inDays(status.days)}).`}
          </p>
        </div>
        {status.variant !== "success" && status.days !== null && (
          <Notice tone={status.variant === "danger" ? "error" : "warning"} className="mt-4">
            Contact WriteReady to renew your contract so your students keep their access.
          </Notice>
        )}
      </Panel>
    </div>
  );

  // ── Students ─────────────────────────────────────────────────────────────
  const studentsList = (
    <ListPane
      title="Students"
      count={students.length}
      action={<Button size="sm" variant={selectedId === "invite" ? "outline" : "default"} onClick={() => selectStudent("invite")} title={full ? "All places are used" : contractEnded ? "Your contract has ended" : undefined}><Link2 aria-hidden="true" /> Invite</Button>}
      toolbar={
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Search by name, login or email…" label="Search students" inputRef={searchRef} />
          <p className={cn("text-xs tabular-nums", full ? "text-red-600 dark:text-red-400" : "text-[var(--text-secondary)]")}>
            {students.length} of {limit} places used
          </p>
        </>
      }
    >
      {studentsLoading && students.length === 0 ? (
        <RowSkeletons />
      ) : studentsFailed && students.length === 0 ? (
        <LoadError what="your students" onRetry={() => loadStudents(centerId)} />
      ) : filteredStudents.length === 0 ? (
        <EmptyState icon={Users} title={students.length ? "No students match" : "No students yet"}>
          {students.length ? "Try another name or login." : "Invite your students so they can use WriteReady."}
        </EmptyState>
      ) : (
        <RowList label="Students">
          {filteredStudents.map((s) => (
            <ListRow key={s.id} selected={s.id === selectedId} onSelect={() => selectStudent(s.id)}>
              <Initials name={s.fullName} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--text-primary)]">{s.fullName}</p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {boughtPlans.length > 1 && <span className="mr-1.5 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-medium text-[var(--text-primary)]">{PLAN_INFO[planOf(s)].label}</span>}
                  {s.login ? <><span className="font-mono">{s.login}</span>{s.addedAt && ` · added ${formatDate(s.addedAt)}`}</> : s.addedAt ? `joined ${timeAgo(s.addedAt)}` : "joined"}
                </p>
              </div>
            </ListRow>
          ))}
        </RowList>
      )}
    </ListPane>
  );

  let studentDetail;
  if (selectedId === "invite") {
    studentDetail = (
      <DetailView>
        <DetailHeader
          title="Invite students"
          meta={<>Share one link with your class. Everyone who opens it and signs in joins {centerName || "your center"} and takes one place.</>}
        />
        <InviteLinkPanel
          centerId={centerId}
          centerName={centerName || "your center"}
          confirm={confirm}
          onJoined={() => loadStudents(centerId)}
        />
      </DetailView>
    );
  } else if (selected) {
    studentDetail = (
      <DetailView
        footer={
          dirty ? (
            <>
              <Button variant="ghost" onClick={() => selectStudent(selected.id)}>Discard changes</Button>
              <Button onClick={() => saveStudent(selected)} loading={savingEdit}>{savingEdit ? "Saving…" : "Save changes"}</Button>
            </>
          ) : undefined
        }
      >
        <DetailHeader
          leading={<Initials name={selected.fullName} size={44} />}
          title={selected.fullName}
          meta={
            selected.login ? (
              <>Login <span className="font-mono">{selected.login}</span>{selected.addedAt && `, added ${formatDate(selected.addedAt)}`}</>
            ) : (
              <>{selected.email || "Joined with a link"}{selected.addedAt && `, joined ${formatDate(selected.addedAt)}`}</>
            )
          }
        />
        {editNotice && <Notice tone={editNotice.tone} className="mt-5">{editNotice.text}</Notice>}
        <DetailSection title="Details">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" htmlFor="es-name" className="sm:col-span-2">
              <Input name="es-name" autoComplete="off" id="es-name" value={editName} onChange={(e) => setEditName(e.target.value)} />
            </Field>
            {selected.login ? (
              <>
                <Field label="Login" htmlFor="es-login">
                  <Input name="es-login" id="es-login" autoComplete="off" value={editLogin} onChange={(e) => setEditLogin(e.target.value)} />
                </Field>
                <Field label="New password" htmlFor="es-pass" optional hint="Leave empty to keep the current one.">
                  <PasswordInput name="es-pass" id="es-pass" autoComplete="new-password" value={editPass} onChange={(e) => setEditPass(e.target.value)} />
                </Field>
              </>
            ) : (
              <p className="text-sm text-[var(--text-secondary)] sm:col-span-2">
                This student signs in with their own email{selected.email && <> (<span className="font-mono">{selected.email}</span>)</>}, so there is no login or password for you to manage.
              </p>
            )}
          </div>
        </DetailSection>
        {boughtPlans.length > 1 && (
          <DetailSection title="Plan" description="Which of your plans this student is on. A move needs a free place on that plan.">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="es-plan" className="sr-only">Plan of {selected.fullName}</label>
              <select
                id="es-plan"
                value={planOf(selected)}
                disabled={moving}
                onChange={(e) => void moveStudent(selected, e.target.value as CenterPlanId)}
                className="h-10 rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
              >
                {boughtPlans.map((id) => {
                  const free = (centerData?.seatPlans[id] ?? 0) - usedByPlan[id];
                  return (
                    <option key={id} value={id} disabled={id !== planOf(selected) && free <= 0}>
                      {PLAN_INFO[id].label} · {PLAN_INFO[id].monthlyAnalyses} reports a month · {id === planOf(selected) ? "current" : `${free} free`}
                    </option>
                  );
                })}
              </select>
            </div>
          </DetailSection>
        )}
        <DetailSection title="Remove student" description="Frees up a place. The student loses the access your center gives them.">
          <Button variant="dangerOutline" onClick={() => removeStudent(selected)}><Trash2 aria-hidden="true" /> Remove student</Button>
        </DetailSection>
      </DetailView>
    );
  } else {
    studentDetail = (
      <EmptyState
        icon={Users}
        title="Select a student"
        className="py-24"
        action={<Button variant="outline" onClick={() => selectStudent("invite")}><Link2 aria-hidden="true" /> Invite students</Button>}
      >
        Choose a student on the left to change their name, or invite more students with a link.
      </EmptyState>
    );
  }

  // ── Analytics ────────────────────────────────────────────────────────────
  const picked = analytics.find((a) => a.student.id === analyticsId) ?? null;
  const analyticsList = (
    <ListPane
      title="Analytics"
      action={
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={loadAnalytics} disabled={analyticsLoading} aria-label="Reload analytics" title="Reload analytics">
          <RefreshCw className={cn(analyticsLoading && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
        </Button>
      }
      toolbar={<p className="text-sm text-[var(--text-secondary)]">Students ranked by average band score, with this month's usage.</p>}
    >
      {analyticsLoading && analytics.length === 0 ? (
        <RowSkeletons />
      ) : analyticsFailed && analytics.length === 0 ? (
        <LoadError what="results" onRetry={loadAnalytics} />
      ) : analytics.length === 0 ? (
        <EmptyState icon={ChartColumn} title="No results yet">Results appear once your students send essays for AI feedback.</EmptyState>
      ) : (
        <RowList label="Students by band score">
          {analytics.map((a, i) => (
            <ListRow key={a.student.id} selected={a.student.id === analyticsId} onSelect={() => setAnalyticsId(a.student.id)}>
              <span className="w-6 shrink-0 pt-0.5 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--text-primary)]">{a.student.fullName}</p>
                <p className="truncate text-xs tabular-nums text-[var(--text-secondary)]">
                  <span className={cn(a.monthlyCount >= allowanceOf(a.student) && "font-medium text-red-600 dark:text-red-400")}>{a.monthlyCount} of {allowanceOf(a.student)} this month</span>
                  {" · "}{a.lastActive ? `active ${timeAgo(a.lastActive)}` : "not active yet"}
                </p>
              </div>
              <span className="shrink-0 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                {a.avgBand !== null ? a.avgBand.toFixed(1) : <span className="text-sm font-normal text-[var(--text-secondary)]">None</span>}
              </span>
            </ListRow>
          ))}
        </RowList>
      )}
    </ListPane>
  );

  const analyticsDetail = picked ? (
    <DetailView>
      <DetailHeader
        leading={<Initials name={picked.student.fullName} size={44} />}
        title={picked.student.fullName}
        meta={picked.student.login ? <>Login <span className="font-mono">{picked.student.login}</span></> : picked.student.email || undefined}
      />
      <div className="mt-6">
        <StatStrip
          items={[
            { label: "Average band", value: picked.avgBand !== null ? picked.avgBand.toFixed(1) : "None" },
            { label: "AI reports", value: picked.reportCount },
            { label: "Last active", value: <span className="text-xl">{formatDate(picked.lastActive) ?? "Never"}</span> },
          ]}
        />
      </div>
      <DetailSection title="This month" description={picked ? `${picked.student.fullName} gets ${allowanceOf(picked.student)} AI reports a month on the ${PLAN_INFO[planOf(picked.student)].label} plan.` : undefined}>
        <div className="flex items-center gap-4">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className={cn("h-full rounded-full", picked.monthlyCount >= allowanceOf(picked.student) ? "bg-red-500" : picked.monthlyCount >= 8 ? "bg-amber-500" : "bg-[var(--ink-blue)]")}
              style={{ width: `${Math.min(100, (picked.monthlyCount / allowanceOf(picked.student)) * 100)}%` }}
            />
          </div>
          <span className="shrink-0 font-mono text-sm tabular-nums text-[var(--text-primary)]">{picked.monthlyCount} of {allowanceOf(picked.student)} used</span>
        </div>
      </DetailSection>
    </DetailView>
  ) : (
    <EmptyState icon={ChartColumn} title="Select a student" className="py-24">
      Choose a student on the left to see their average band, reports and this month's usage.
    </EmptyState>
  );

  return (
    <>
      <StaffShell
        role="Learning center"
        identity={{ name: centerName, detail: "Learning center" }}
        nav={nav}
        active={section}
        onNavigate={setSection}
        onSignOut={signOut}
      >
        {section === "overview" && overview}
        {section === "students" && (
          <ListDetail
            label="Students"
            list={studentsList}
            detail={studentDetail}
            detailOpen={selectedId !== null}
            onBack={() => selectStudent(null)}
            backLabel="All students"
            detailKey={selectedId ?? "none"}
          />
        )}
        {section === "analytics" && (
          <ListDetail
            label="Analytics"
            list={analyticsList}
            detail={analyticsDetail}
            detailOpen={analyticsId !== null}
            onBack={() => setAnalyticsId(null)}
            backLabel="All students"
            detailKey={analyticsId ?? "none"}
          />
        )}
      </StaffShell>
      {dialog}
    </>
  );
}
