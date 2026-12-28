import crew2Art from "@/assets/people/crew2.svg";
import crewArt from "@/assets/people/crew.svg";
import { Link } from "react-router";
import { Reveal, Figure } from "@/components/ui/Reveal";
import { foldAway } from '@/lib/foldAway';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { onAuthStateChanged, signInWithCustomToken, signOut as fbSignOut } from "firebase/auth";
import { ChartColumn, CircleCheck, LayoutDashboard, Link2, RefreshCw, Trash2, Users } from "lucide-react";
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
import { TrendChart } from "@/components/staff/TrendChart";
import {
  ATTENTION_LABEL, INACTIVE_DAYS, attentionFor, attentionList, classSummary, classTrend, contractAlert, overallOf, progressOf, seatAlert, signed,
  type AttentionKind, type StudentFacts,
} from "@/lib/centerInsights";
import { reportBand } from "@shared/bandScore";
import { isTask1 } from "@/lib/dashboardStats";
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
  /** What the attention and progress rules read (src/lib/centerInsights.ts). */
  facts: StudentFacts;
  avgBand: number | null;
  reportCount: number;
  lastActive: string | null;
  monthlyCount: number;
}

const ATTENTION_BADGE: Record<AttentionKind, "warning" | "secondary" | "danger" | "info"> = {
  inactive: "warning",
  never: "secondary",
  dropped: "danger",
  quota: "info",
};

const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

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

/** The "Is it working?" panel: the class average by month, and how many students improved. */
function ClassProgress({ summary, trend }: { summary: ReturnType<typeof classSummary>; trend: ReturnType<typeof classTrend> }) {
  const points = trend.map((m) => ({ label: m.label, value: m.average }));
  const spoken = trend.filter((m) => m.average !== null).map((m) => `${m.label} ${m.average!.toFixed(1)}`).join(", ");
  return (
    <div>
      <StatStrip
        items={[
          { label: "Average band", value: summary.averageBand !== null ? summary.averageBand.toFixed(1) : "None", hint: `${summary.withReports} ${summary.withReports === 1 ? "student has" : "students have"} reports` },
          {
            label: "Improved",
            value: summary.measurable > 0 ? `${summary.improved} of ${summary.measurable}` : "None yet",
            hint: summary.measurable > 0 ? "latest band above their first" : "needs two reports per student",
          },
          {
            label: "Average change",
            value: summary.averageChange !== null ? signed(summary.averageChange) : "None yet",
            hint: summary.averageChange !== null ? "first report to latest" : undefined,
          },
        ]}
      />
      <div className="mt-5">
        <TrendChart points={points} summary={`Average band by month: ${spoken}.`} />
      </div>
    </div>
  );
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
  // Said after a student is removed, so the owner sees the place is free and can invite someone.
  const [removedNote, setRemovedNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [bulkRemoving, setBulkRemoving] = useState(false);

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
  /** The first read has finished, whether or not it worked: before that the Overview shows placeholders. */
  const [analyticsLoaded, setAnalyticsLoaded] = useState(false);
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

  useEffect(() => {
    if (isLoggedIn && centerId) {
      loadCenterData(centerId);
      loadStudents(centerId);
    }
  }, [isLoggedIn, centerId, loadCenterData, loadStudents]);

  // One read of everything the Overview and Analytics pages show: each
  // student's reports (for bands and trends), when they were last on the site,
  // and how many reports they used this month.
  const loadAnalytics = useCallback(async () => {
    if (!centerId) return;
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

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      let today = 0;
      for (const r of reports) if (r.createdAt && r.createdAt >= todayStart) today++;

      const result: StudentAnalytics[] = studs.map((s) => {
        const mine = reports.filter((data) => data.uid === s.uid);
        let lastTs: Date | null = seenAt.get(s.uid) ?? null;
        let monthlyCount = 0;
        const since = cycleStart.get(s.uid) ?? planCycle(null).start;
        const points: StudentFacts["points"] = [];
        mine.forEach((data) => {
          // Each report's official overall band, the number the student saw.
          const band = reportBand(data.scores);
          const ts = data.createdAt;
          if (band !== null) {
            if (ts) points.push({ at: ts, band, task: isTask1(data.taskType) ? 1 : 2 });
          }
          if (ts) {
            if (!lastTs || ts > lastTs) lastTs = ts;
            if (ts >= since) monthlyCount++;
          }
        });
        points.sort((a, b) => a.at.getTime() - b.at.getTime());
        const joined = s.addedAt ? new Date(s.addedAt) : null;
        return {
          student: s,
          facts: {
            id: s.id,
            name: s.fullName,
            joinedAt: joined && !Number.isNaN(joined.getTime()) ? joined : null,
            lastActive: lastTs,
            points,
            monthlyCount,
          },
          avgBand: overallOf(points),
          reportCount: mine.length,
          lastActive: lastTs ? (lastTs as Date).toISOString() : null,
          monthlyCount,
        };
      });
      result.sort((a, b) => (b.avgBand ?? 0) - (a.avgBand ?? 0));
      setAnalytics(result);
      setReportsToday(today);
      setAnalyticsFailed(false);
    } catch (e) {
      console.error(e);
      setAnalyticsFailed(true);
    }
    setAnalyticsLoading(false);
    setAnalyticsLoaded(true);
  }, [centerId]);

  useEffect(() => {
    if (isLoggedIn && centerId) loadAnalytics();
  }, [isLoggedIn, centerId, loadAnalytics]);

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
    setRemovedNote(null);
    const s = students.find((x) => x.id === id);
    setEditName(s?.fullName ?? "");
    setEditLogin(s?.login ?? "");
    setEditPass("");
  };

  const removeStudent = async (s: Student) => {
    if (!(await confirm(`Remove ${s.fullName}? They lose the access your center gives them.`, { title: "Remove student?", destructive: true, confirmLabel: "Remove" }))) return;
    const result = await removeCenterStudent(centerId, s.id);
    if (!result.ok) { setEditNotice({ tone: "error", text: result.error }); return; }
    await foldAway(s.id);
    setStudents((prev) => prev.filter((x) => x.id !== s.id));
    setAnalyticsId((cur) => (cur === s.id ? null : cur));
    selectStudent(null);
    setRemovedNote({ tone: "success", text: `${s.fullName} was removed. One place is free again.` });
    void loadAnalytics();
  };

  // Removes several students one after another and says exactly how it went.
  const removeMany = async (list: { id: string; name: string }[]) => {
    const shown = list.slice(0, 5).map((x) => x.name).join(", ");
    const more = list.length > 5 ? ` and ${list.length - 5} more` : "";
    const message = `${shown}${more} will lose the access your center gives them, and ${list.length === 1 ? "their place becomes" : "their places become"} free. They can join again with a new invite link.`;
    if (!(await confirm(message, { title: `Remove ${list.length} ${list.length === 1 ? "student" : "students"}?`, destructive: true, confirmLabel: "Remove" }))) return;
    setBulkRemoving(true);
    const done: string[] = [];
    let failure = "";
    for (const x of list) {
      const r = await removeCenterStudent(centerId, x.id);
      if (r.ok) done.push(x.id);
      else { failure = r.error; break; }
    }
    await Promise.all(done.map(foldAway));
    setBulkRemoving(false);
    if (done.length) {
      setStudents((prev) => prev.filter((x) => !done.includes(x.id)));
      setAnalyticsId((cur) => (cur && done.includes(cur) ? null : cur));
      setSelectedId((cur) => (cur && done.includes(cur) ? null : cur));
    }
    if (failure) {
      setRemovedNote({ tone: "error", text: `${done.length} of ${list.length} removed. Stopped because: ${failure}` });
    } else {
      setRemovedNote({ tone: "success", text: `${done.length} ${done.length === 1 ? "student was" : "students were"} removed. ${done.length === 1 ? "One place is" : `${done.length} places are`} free again.` });
    }
    void loadStudents(centerId);
    void loadAnalytics();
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

  // What the Overview and Analytics pages say, worked out by the rules in
  // src/lib/centerInsights.ts.
  const facts = useMemo(() => analytics.map((a) => a.facts), [analytics]);
  // Each student is on their own plan, so each has their own monthly allowance.
  const allowanceById = useMemo(() => new Map(analytics.map((a) => [a.facts.id, allowanceOf(a.student)])), [analytics, centerData?.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const attention = useMemo(() => attentionList(facts, (f) => allowanceById.get(f.id) ?? 0, new Date()), [facts, allowanceById]);
  const summary = useMemo(() => classSummary(facts), [facts]);
  const trend = useMemo(() => classTrend(facts, new Date()), [facts]);
  // Students who have been quiet, or never started, are the first places to free.
  const idle = attention.filter((i) => i.flags.some((f) => f.kind === "inactive" || f.kind === "never"));
  const neverStarted = attention.filter((i) => i.flags[0].kind === "never");
  const alerts = !centerData ? [] : [
    contractAlert(daysUntil(centerData.expiresAt), formatDate(centerData.expiresAt) ?? ""),
    studentsLoading && students.length === 0 ? null : seatAlert(students.length, limit, idle.length),
  ].filter((a): a is NonNullable<typeof a> => a !== null);

  if (!isLoggedIn) {
    return (
      <StaffLogin
        title="Learning center sign-in"
        description="Invite your students and follow their results."
        loginLabel="Username"
        onSubmit={login}
        tone="amber"
        art={crewArt}
        points={["Invite your students", "See who needs attention", "Follow their results"]}
        footer={
          <p>
            Forgot your password? Ask WriteReady for a new setup link. Teacher?{" "}
            <Link to="/teacher-portal" className="font-medium text-[var(--ink-blue)] underline underline-offset-2">Teacher sign-in</Link>.
          </p>
        }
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
        art={crewArt}
        title={centerName || "Overview"}
        description={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={<Button onClick={() => { setSection("students"); selectStudent("invite"); }}><Link2 aria-hidden="true" /> Invite students</Button>}
      />
      {removedNote && (
        <Notice tone={removedNote.tone} className="mb-4">
          {removedNote.text}
          {removedNote.tone === "success" && !contractEnded && (
            <button type="button" onClick={() => { setSection("students"); selectStudent("invite"); }} className="ml-2 font-semibold underline underline-offset-2">Invite someone new</button>
          )}
        </Notice>
      )}
      {alerts.length > 0 && (
        <div className="mb-6 flex flex-col gap-3">
          {alerts.map((a) => (
            <Notice key={a.id} tone={a.tone}>
              <p className="font-semibold">{a.title}</p>
              <p className="mt-0.5">{a.text}</p>
              {a.id === "seats" && idle.length > 0 && (
                <Button variant="outline" size="sm" className="mt-2" onClick={() => document.getElementById("needs-attention")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                  See who to remove
                </Button>
              )}
            </Notice>
          ))}
        </div>
      )}
      <StatStrip
        items={[
          // A list that could not be read is "…", not 0.
          { label: "Students", value: studentsFailed && students.length === 0 ? "…" : <Figure loading={studentsLoading && students.length === 0}>{students.length}</Figure>, onClick: () => setSection("students") },
          { label: "Places used", value: studentsFailed && students.length === 0 ? "…" : <Figure loading={studentsLoading && students.length === 0}>{`${students.length} of ${limit}`}</Figure>, hint: studentsFailed && students.length === 0 ? "Could not load. Reload the page to retry." : studentsLoading && students.length === 0 ? undefined : full ? "All places are used" : `${limit - students.length} left` },
          {
            label: "Need attention",
            value: analyticsFailed ? "…" : <Figure loading={!analyticsLoaded}>{attention.length}</Figure>,
            hint: analyticsLoaded && !analyticsFailed ? (attention.length === 0 ? "Everyone is on track" : "See the list below") : undefined,
          },
          { label: "AI reports today", value: analyticsFailed && analytics.length === 0 ? "…" : <Figure loading={reportsToday === null}>{reportsToday}</Figure>, hint: analyticsFailed && analytics.length === 0 ? "Could not load. Reload the page to retry." : undefined, onClick: () => setSection("analytics") },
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
      <Panel
        title="Needs attention"
        description={`Students who have gone quiet, never started, dropped a band, or used all their reports.`}
        className="mt-6"
        action={neverStarted.length > 0 ? (
          <Button
            variant="dangerOutline"
            size="sm"
            loading={bulkRemoving}
            onClick={() => removeMany(neverStarted.map((i) => ({ id: i.id, name: i.name })))}
            title="Frees their places. They can join again with a new link."
          >
            <Trash2 aria-hidden="true" /> Remove {neverStarted.length} not started
          </Button>
        ) : undefined}
      >
        <div id="needs-attention" className="scroll-mt-6">
          <Reveal loading={!analyticsLoaded}>{analyticsFailed && analytics.length === 0 ? (
            <LoadError what="your students' results" onRetry={loadAnalytics} className="py-8" />
          ) : !analyticsLoaded ? (
            <RowSkeletons rows={3} avatar={36} />
          ) : students.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">Invite your students and the ones who need a nudge show up here.</p>
          ) : attention.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl bg-[var(--bg-subtle)] px-4 py-3 text-sm text-[var(--text-primary)]">
              <CircleCheck size={18} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Everyone is on track. Nobody has been inactive for {INACTIVE_DAYS} days or more.
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border-color)]">
              {attention.map((item) => {
                const [first, ...others] = item.flags;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => { setAnalyticsId(item.id); setSection("analytics"); }}
                      className="flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)] focus-ring"
                    >
                      <Initials name={item.name} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[var(--text-primary)]">{item.name}</span>
                        <span className="block truncate text-xs text-[var(--text-secondary)]">
                          {first.detail}{others.length > 0 && ` · and ${others.length} more`}
                        </span>
                      </span>
                      <Badge variant={ATTENTION_BADGE[first.kind]}>{ATTENTION_LABEL[first.kind]}</Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}</Reveal>
        </div>
      </Panel>

      <Panel
        title="Is it working?"
        description="The average band of every report your students got, month by month."
        className="mt-6"
      >
        <Reveal loading={!analyticsLoaded}>{!analyticsLoaded ? (
          <RowSkeletons rows={2} />
        ) : summary.withReports === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Progress shows here once your students get their first AI reports.</p>
        ) : (
          <ClassProgress summary={summary} trend={trend} />
        )}</Reveal>
      </Panel>

      <Panel title="Contract" className="mt-6">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={status.variant}>{status.label}</Badge>
          <p className="text-sm text-[var(--text-secondary)]">
            {status.days === null ? "WriteReady has not set an end date for your contract yet." :
              status.days < 0 ? `Your contract ended ${formatDate(centerData?.expiresAt)}. Students keep access only while it is active.` :
              `Your students have their plans until ${formatDate(centerData?.expiresAt)} (${inDays(status.days)}).`}
          </p>
        </div>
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
          {removedNote && (
            <Notice tone={removedNote.tone}>
              {removedNote.text}
              {removedNote.tone === "success" && !contractEnded && (
                <button type="button" onClick={() => selectStudent("invite")} className="ml-2 font-semibold underline underline-offset-2">Invite someone new</button>
              )}
            </Notice>
          )}
          <SearchField value={search} onChange={setSearch} placeholder="Search by name, login or email…" label="Search students" inputRef={searchRef} />
          <p className={cn("text-xs tabular-nums", full ? "text-red-600 dark:text-red-400" : "text-[var(--text-secondary)]")}>
            {students.length} of {limit} places used
          </p>
        </>
      }
    >
      <Reveal loading={studentsLoading && students.length === 0}>{studentsLoading && students.length === 0 ? (
        <RowSkeletons avatar={32} />
      ) : studentsFailed && students.length === 0 ? (
        <LoadError what="your students" onRetry={() => loadStudents(centerId)} />
      ) : filteredStudents.length === 0 ? (
        <EmptyState icon={Users} title={students.length ? "No students match" : "No students yet"}>
          {students.length ? "Try another name or login." : "Invite your students so they can use WriteReady."}
        </EmptyState>
      ) : (
        <RowList label="Students">
          {filteredStudents.map((s) => (
            <ListRow key={s.id} foldId={s.id} selected={s.id === selectedId} onSelect={() => selectStudent(s.id)}>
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
      )}</Reveal>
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
      <EmptyState art={crew2Art}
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
      <Reveal loading={analyticsLoading && analytics.length === 0}>{analyticsLoading && analytics.length === 0 ? (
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
              <span className="flex shrink-0 flex-col items-end">
                <span className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                  {a.avgBand !== null ? a.avgBand.toFixed(1) : <span className="text-sm font-normal text-[var(--text-secondary)]">None</span>}
                </span>
                {(() => {
                  const p = progressOf(a.facts.points);
                  if (!p) return null;
                  return (
                    <span
                      title="Latest band compared with the first report"
                      className={cn("font-mono text-xs tabular-nums", p.change > 0 ? "text-emerald-700 dark:text-emerald-400" : p.change < 0 ? "text-red-600 dark:text-red-400" : "text-[var(--text-secondary)]")}
                    >
                      {signed(p.change)}
                    </span>
                  );
                })()}
              </span>
            </ListRow>
          ))}
        </RowList>
      )}</Reveal>
    </ListPane>
  );

  const pickedFlags = picked ? attentionFor(picked.facts, allowanceOf(picked.student), new Date()) : [];
  const pickedProgress = picked ? progressOf(picked.facts.points) : null;
  // The chart shows the last twelve reports; older ones are still in the average.
  const pickedPoints = picked ? picked.facts.points.slice(-12) : [];

  const analyticsDetail = picked ? (
    <DetailView>
      <DetailHeader
        leading={<Initials name={picked.student.fullName} size={44} />}
        title={picked.student.fullName}
        meta={picked.student.login ? <>Login <span className="font-mono">{picked.student.login}</span></> : picked.student.email || undefined}
        actions={
          <Button variant="outline" size="sm" onClick={() => { setSection("students"); selectStudent(picked.student.id); }}>
            <Users aria-hidden="true" /> Manage student
          </Button>
        }
      />
      {pickedFlags.length > 0 && (
        <div className="mt-5 flex flex-col gap-2">
          {pickedFlags.map((f) => (
            <Notice key={f.kind} tone={f.kind === "dropped" || f.kind === "inactive" ? "warning" : "info"}>
              <span className="font-semibold">{ATTENTION_LABEL[f.kind]}.</span> {f.detail}.
            </Notice>
          ))}
        </div>
      )}
      <div className="mt-6">
        <StatStrip
          items={[
            { label: "Average band", value: picked.avgBand !== null ? picked.avgBand.toFixed(1) : "None" },
            { label: "AI reports", value: picked.reportCount },
            { label: "Last active", value: <span className="text-xl">{formatDate(picked.lastActive) ?? "Never"}</span> },
          ]}
        />
      </div>
      <DetailSection
        title="Progress"
        description={
          pickedProgress
            ? `From ${pickedProgress.first.toFixed(1)} to ${pickedProgress.latest.toFixed(1)} (${signed(pickedProgress.change)}) over ${pickedProgress.reports} reports.`
            : picked.facts.points.length === 1
              ? "One report so far. The trend shows from the second one."
              : "No band scores yet."
        }
      >
        {pickedPoints.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Bands appear here once this student gets an AI report.</p>
        ) : (
          <TrendChart
            points={pickedPoints.map((p) => ({ label: shortDate(p.at), value: p.band }))}
            summary={`${picked.student.fullName}'s bands, oldest first: ${pickedPoints.map((p) => `${p.band.toFixed(1)} on ${shortDate(p.at)}`).join(", ")}.`}
          />
        )}
      </DetailSection>
      <DetailSection title="This month" description={`${picked.student.fullName} gets ${allowanceOf(picked.student)} AI reports a month on the ${PLAN_INFO[planOf(picked.student)].label} plan.`}>
        <div className="flex items-center gap-4">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className={cn("h-full rounded-full", picked.monthlyCount >= allowanceOf(picked.student) ? "bg-red-500" : picked.monthlyCount >= allowanceOf(picked.student) * 0.8 ? "bg-amber-500" : "bg-[var(--ink-blue)]")}
              style={{ width: `${Math.min(100, allowanceOf(picked.student) > 0 ? (picked.monthlyCount / allowanceOf(picked.student)) * 100 : 0)}%` }}
            />
          </div>
          <span className="shrink-0 font-mono text-sm tabular-nums text-[var(--text-primary)]">{picked.monthlyCount} of {allowanceOf(picked.student)} used</span>
        </div>
      </DetailSection>
    </DetailView>
  ) : summary.withReports > 0 ? (
    <DetailView>
      <DetailHeader title="Your whole center" meta={`${summary.students} ${summary.students === 1 ? "student" : "students"}. Choose a student on the left for their own progress.`} />
      <div className="mt-6">
        <ClassProgress summary={summary} trend={trend} />
      </div>
    </DetailView>
  ) : (
    <EmptyState icon={ChartColumn} title="No results yet" className="py-24">
      Choose a student on the left once your students have sent essays for AI feedback.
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
