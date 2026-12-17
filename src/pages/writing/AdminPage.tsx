import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { collection, getCountFromServer, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { onAuthStateChanged, signOut as fbSignOut } from "firebase/auth";
import {
  Activity,
  Award,
  BookOpen,
  Building2,
  FileText,
  GraduationCap,
  History,
  Image,
  LayoutDashboard,
  Megaphone,
  Newspaper,
  Quote,
  Send,
  Settings,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  HeartHandshake,
  TicketPercent,
} from "lucide-react";
import { adminDb as db, adminAuth, endSessionWithoutRole, staffSessionOf } from "@/firebase/adminConfig";
import { useAuth } from "@/hooks/useAuth";
import { LogoLoader } from "@/components/ui/LogoLoader";
import { StaffShell, type StaffNavGroup } from "@/components/staff/StaffShell";
import type { PaletteItem, PaletteSection } from "@/components/staff/CommandPalette";
import { AdminLogin } from "./admin/AdminLogin";
import { AdminHome } from "./admin/AdminHome";
import { PromptsSection, type Prompt } from "./admin/PromptsSection";
import { byNewest, giveEveryPromptTheArchiveField, loadWrittenCounts, poolFieldsOf } from "./admin/promptPool";
import { UsersSection } from "./admin/UsersSection";
import { LeaderboardSection } from "./admin/LeaderboardSection";
import { PromoSection } from "./admin/PromoSection";
import { readDiscount } from "@shared/promoRules";
import { readGoal } from "@shared/studyGoal";
import { AnnouncementsSection } from "./admin/AnnouncementsSection";
import { ResultsSection } from "./admin/ResultsSection";
import { TelegramBotSection } from "./admin/TelegramBotSection";
import { CentersSection } from "./admin/CentersSection";
import { TeachersSection } from "./admin/TeachersSection";
import { BlogSection } from "./admin/BlogSection";
import { SettingsSection } from "./admin/SettingsSection";
import { UsageSection } from "./admin/UsageSection";
import { SamplesSection } from "./admin/SamplesSection";
import { VocabularySection } from "./admin/vocabulary/VocabularySection";
import { RevenueSection } from "./admin/RevenueSection";
import { SupportersSection } from "./admin/SupportersSection";
import { ActivityLogSection } from "./admin/ActivityLogSection";
import { PilotSection } from "./admin/PilotSection";
import { pilotOverview } from "./admin/pilotOverview";
import { usePilotReports } from "./admin/usePilotReports";
import type { AdminSection, Intent, PendingReview, RegisterRefresh, UserRow } from "./admin/types";
import { pilotOf } from "./admin/pilot";
import { readVisits } from "@shared/visits";

/**
 * How many recent essay checks the user list looks through to guess when
 * someone was last active. Only people who have not opened the site since
 * api/_lib/routes/seen.ts started stamping `lastActiveAt` need it. Reading every report
 * instead cost one read per report each time the panel opened.
 */
const RECENT_REPORTS = 300;

/** The newer of two ISO times, or "" when there is neither. */
const latest = (...times: (string | undefined)[]) =>
  times.filter(Boolean).sort().at(-1) ?? "";

/**
 * The /admin page opens its sign-in form to anyone who reaches it — the real
 * gate is server-side: api/staff-login.ts checks the admin password and
 * requires the site owner's own signed-in session on the main site before
 * minting an admin custom token. Nothing on this page is accessible without
 * that token, so showing the form to everyone leaks nothing.
 */
export default function Admin() {
  const { loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-base)]">
        <LogoLoader />
      </div>
    );
  }
  return <AdminPanel />;
}

/** Every section's address: /admin for the overview, /admin/<id> for the rest. */
const SECTIONS: AdminSection[] = [
  "home", "task1", "task2", "blog", "announcements", "results", "telegram", "samples", "vocabulary", "users", "pilot", "promo",
  "leaderboard", "centers", "teachers", "usage", "revenue", "supporters", "log", "settings",
];
const isSection = (v: string | undefined): v is AdminSection => !!v && (SECTIONS as string[]).includes(v);
const pathOf = (s: AdminSection) => (s === "home" ? "/admin" : `/admin/${s}`);

/** Sections that show the user list; it is the biggest download, so it waits for one of them. */
const NEEDS_USERS: AdminSection[] = ["home", "users", "pilot", "promo"];

function AdminPanel() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [adminUser, setAdminUser] = useState("Admin");
  // The section lives in the address, so a reload or a shared link opens it
  // again, and Back and Forward move between sections.
  const params = useParams();
  // /admin/vocabulary/<topic> (a topic's editor) has no :section in its route.
  const param = params.topicId !== undefined ? "vocabulary" : params.section;
  const navigate = useNavigate();
  const section: AdminSection = isSection(param) ? param : "home";
  useEffect(() => {
    if (param !== undefined && (!isSection(param) || param === "home")) navigate("/admin", { replace: true });
  }, [param, navigate]);
  // Sections opened once stay mounted (hidden) while another is shown, so
  // going back to one shows what it had instead of downloading it again.
  // Each has its own Refresh for fresh data.
  const [visited, setVisited] = useState<Set<AdminSection>>(() => new Set([section]));
  useEffect(() => {
    setVisited((v) => (v.has(section) ? v : new Set(v).add(section)));
  }, [section]);
  const [intent, setIntent] = useState<Intent | null>(null);

  const [users, setUsers] = useState<UserRow[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [task1, setTask1] = useState<Prompt[]>([]);
  const [task2, setTask2] = useState<Prompt[]>([]);
  const [promptsLoading, setPromptsLoading] = useState(false);
  // The full prompt lists are only downloaded when a prompts section is
  // opened. The overview needs just the two totals, which cost a read or two.
  const [promptsLoaded, setPromptsLoaded] = useState(false);
  // Kept apart from failed.prompts, which is about the totals on the overview:
  // a list that failed to load must not hide totals that did.
  const [listFailed, setListFailed] = useState(false);
  const [promptCounts, setPromptCounts] = useState<{ task1: number; task2: number } | null>(null);
  const [pending, setPending] = useState<PendingReview[]>([]);
  const [failed, setFailed] = useState({ users: false, prompts: false, pending: false });
  const markFailed = (key: keyof typeof failed, value: boolean) => setFailed((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    const saved = localStorage.getItem("adminLoggedIn");
    const u = localStorage.getItem("adminUser");
    if (saved !== "true") return;
    // Firebase Auth persists the signed-in session across reloads on its
    // own; wait for it to report a real user before trusting the localStorage
    // flag, so Firestore queries never race ahead of the restored session.
    // The teacher and center portals share this Firebase app, so the restored
    // user may not be the admin. Trusting the flag then shows the admin screen
    // while every write is refused — send them back to sign in instead. The
    // same goes for an admin session from before sign-in carried the admin
    // role (firestore.rules and the API now go by that role): it is signed
    // out, and signing in again gives a session with the role.
    const unsub = onAuthStateChanged(adminAuth, async (fbUser) => {
      if (!fbUser) return;
      const session = await staffSessionOf(fbUser);
      // Someone signed in or out while the role was being read: that newer
      // session is handled where it was made.
      if (adminAuth.currentUser?.uid !== fbUser.uid) return;
      // Offline with an expired token the role cannot be read: do not fall
      // back to an email comparison — that address was in the client bundle
      // and can be guessed. Every request is checked server-side anyway.
      const isAdmin = session?.role === "admin";
      if (isAdmin) {
        setIsLoggedIn(true);
        if (u) setAdminUser(u);
      } else {
        localStorage.removeItem("adminLoggedIn");
        localStorage.removeItem("adminUser");
        setIsLoggedIn(false);
        await endSessionWithoutRole(fbUser, session);
      }
    });
    return unsub;
  }, []);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      // `lastActiveAt` is stamped by api/_lib/routes/seen.ts every time someone opens the
      // site, so it counts a visit even if they never check an essay. It only
      // exists for people who have been back since it was added, so their
      // newest essay check stands in for the ones who have not. Reports come
      // back newest first, so the first one for a user is their latest.
      const [snap, reportSnap] = await Promise.all([
        getDocs(collection(db, "users")),
        getDocs(query(collection(db, "feedback_reports"), orderBy("createdAt", "desc"), limit(RECENT_REPORTS))),
      ]);
      const lastReport: Record<string, string> = {};
      reportSnap.docs.forEach((d) => {
        const data = d.data();
        const uid = data.uid as string | undefined;
        if (!uid || lastReport[uid]) return;
        const ts = data.createdAt?.toDate?.() as Date | undefined;
        if (ts) lastReport[uid] = ts.toISOString();
      });
      setUsers(
        snap.docs
          .filter((d) => !d.data().email?.endsWith("@writeready.internal"))
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              email: data.studentLogin ? `${data.studentLogin} (${data.centerName ?? "student"})` : (data.email ?? ""),
              plan: data.plan ?? "free",
              subscription: data.subscription ?? "",
              expiresAt: data.expiresAt ?? "",
              createdAt: data.createdAt?.toDate?.()?.toISOString() ?? "",
              balanceUZS: typeof data.balanceUZS === "number" ? data.balanceUZS : 0,
              lastActiveAt: latest(data.lastActiveAt?.toDate?.()?.toISOString(), lastReport[d.id]),
              visits: readVisits(data.visits),
              usage: data.usage ?? undefined,
              bonusAnalyses: typeof data.bonusAnalyses === "number" ? data.bonusAnalyses : 0,
              customAnalyses: typeof data.customAnalyses === "number" ? data.customAnalyses : undefined,
              centerStudent: typeof data.centerId === "string" && data.centerId.length > 0,
              centerId: typeof data.centerId === "string" && data.centerId.length > 0 ? data.centerId : undefined,
              freeUsage: data.freeUsage ?? undefined,
              promoDiscount: readDiscount(data.promoDiscount) ?? undefined,
              pilot: pilotOf(data),
              examDate: readGoal(data.goal)?.examDate ?? undefined,
            };
          }),
      );
      markFailed("users", false);
    } catch (e) {
      console.error(e);
      markFailed("users", true);
    }
    setUsersLoading(false);
  }, []);

  const loadPrompts = useCallback(async () => {
    setPromptsLoading(true);
    try {
      // Not ordered by the database: a where/orderBy on createdAt would skip a
      // question without one, and every question must get its archive field.
      const [s1, s2, written] = await Promise.all([
        getDocs(collection(db, "task1_reports")),
        getDocs(collection(db, "task2_reports")),
        loadWrittenCounts(db),
      ]);
      // Thumbnails only — the full chart is fetched when a prompt is opened.
      setTask1(s1.docs.map((d) => ({ id: d.id, thumb: d.data().thumb ?? "", report: d.data().report ?? "", ...poolFieldsOf(d), written: written[d.id] ?? 0 })).sort(byNewest));
      setTask2(s2.docs.map((d) => ({ id: d.id, report: d.data().report ?? "", ...poolFieldsOf(d), written: written[d.id] ?? 0 })).sort(byNewest));
      giveEveryPromptTheArchiveField(db, [...s1.docs, ...s2.docs]).catch((e) => console.error("Could not mark the prompts as active:", e));
      setPromptsLoaded(true);
      setListFailed(false);
      markFailed("prompts", false);
    } catch (e) {
      console.error(e);
      setListFailed(true);
    }
    setPromptsLoading(false);
  }, []);

  const loadPromptCounts = useCallback(async () => {
    try {
      const [c1, c2] = await Promise.all([
        getCountFromServer(collection(db, "task1_reports")),
        getCountFromServer(collection(db, "task2_reports")),
      ]);
      setPromptCounts({ task1: c1.data().count, task2: c2.data().count });
      markFailed("prompts", false);
    } catch (e) {
      console.error(e);
      markFailed("prompts", true);
    }
  }, []);

  const loadPending = useCallback(async () => {
    try {
      const snap = await getDocs(query(collection(db, "humanReviews"), where("status", "==", "pending")));
      setPending(snap.docs.map((d) => ({
        id: d.id,
        requestedAt: d.data().requestedAt?.toDate?.() ?? null,
        teacherId: d.data().teacherId ?? "",
        teacherName: d.data().teacherName ?? "",
        studentName: d.data().studentName ?? "",
      })));
      markFailed("pending", false);
    } catch (e) {
      console.error(e);
      markFailed("pending", true);
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    loadPromptCounts();
    loadPending();
  }, [isLoggedIn, loadPromptCounts, loadPending]);

  // The pilot students' reports, read once here for the Overview box, the sidebar badge and the Pilot users page.
  const pilotIds = useMemo(() => users.filter((u) => u.pilot?.active === true).map((u) => u.id), [users]);
  const pilotReports = usePilotReports(pilotIds);
  const pilotView = useMemo(
    () => pilotOverview(users, pilotReports.byUid, pilotReports.status, new Date()),
    [users, pilotReports.byUid, pilotReports.status],
  );
  const reloadPilotReports = pilotReports.reload;

  const [usersRequested, setUsersRequested] = useState(false);
  const needsUsers = NEEDS_USERS.includes(section);
  useEffect(() => {
    if (!isLoggedIn || !needsUsers || usersRequested) return;
    setUsersRequested(true);
    loadUsers();
  }, [isLoggedIn, needsUsers, usersRequested, loadUsers]);
  // Until the first request goes out the list is empty: show it as loading, not as "no users".
  const usersPending = usersLoading || !usersRequested;

  const inPrompts = section === "task1" || section === "task2";
  // The list shows its skeleton from the moment the section opens, not only
  // once the request has started a render later.
  const listPending = promptsLoading || (!promptsLoaded && !listFailed);
  useEffect(() => {
    if (isLoggedIn && inPrompts && !promptsLoaded) loadPrompts();
  }, [isLoggedIn, inPrompts, promptsLoaded, loadPrompts]);

  const go = useCallback((next: AdminSection, extra?: Omit<Intent, "section">) => {
    setIntent(extra ? { section: next, ...extra } : null);
    navigate(pathOf(next));
  }, [navigate]);

  const clearIntent = useCallback(() => setIntent(null), []);

  // A section that can reload itself registers that here, and the top bar's Refresh runs it for the section on screen.
  const refreshers = useRef(new Map<AdminSection, () => void>());
  const [, bumpRefreshers] = useState(0);
  const registerRefresh = useCallback<RegisterRefresh>((id, fn) => {
    refreshers.current.set(id, fn);
    bumpRefreshers((n) => n + 1);
    return () => {
      if (refreshers.current.get(id) === fn) refreshers.current.delete(id);
    };
  }, []);

  const signOut = async () => {
    localStorage.removeItem("adminLoggedIn");
    localStorage.removeItem("adminUser");
    await fbSignOut(adminAuth).catch(() => {});
    setIsLoggedIn(false);
    setUsersRequested(false);
    setVisited(new Set(["home"]));
    navigate("/admin", { replace: true });
  };

  if (!isLoggedIn) return <AdminLogin onLogin={(u) => { setAdminUser(u); setIsLoggedIn(true); }} />;

  const task1Total = promptsLoaded ? task1.length : promptCounts?.task1 ?? null;
  const task2Total = promptsLoaded ? task2.length : promptCounts?.task2 ?? null;

  const refreshFor: Partial<Record<AdminSection, () => void>> = {
    users: loadUsers,
    pilot: () => { loadUsers(); reloadPilotReports(); },
    task1: loadPrompts,
    task2: loadPrompts,
    ...Object.fromEntries(refreshers.current),
  };

  const actions: PaletteItem[] = [
    { id: "new-task1", label: "New Task 1 prompt", hint: "Content", run: () => go("task1", { action: "new" }) },
    { id: "new-task2", label: "New Task 2 prompt", hint: "Content", run: () => go("task2", { action: "new" }) },
    { id: "bot-post", label: "Send a bot post", hint: "Telegram", keywords: "telegram broadcast announcement", run: () => go("telegram", { action: "new" }) },
    { id: "new-promo", label: "Create promo code", hint: "People", keywords: "discount coupon", run: () => go("promo", { action: "new" }) },
    { id: "find-user", label: "Find a user", hint: "People", run: () => go("users", { action: "search" }) },
    { id: "new-blog", label: "New blog post", hint: "Content", run: () => go("blog", { action: "new" }) },
    { id: "new-announcement", label: "New announcement", hint: "Content", run: () => go("announcements", { action: "new" }) },
    { id: "new-center", label: "Add learning center", hint: "Partners", run: () => go("centers", { action: "new" }) },
    { id: "settings", label: "Site settings", hint: "Site", run: () => go("settings") },
  ];

  // Users match as soon as two letters are typed; they are only there once the list has been downloaded.
  const searchRecords = (q: string): PaletteSection[] => {
    if (q.length < 2) return [];
    const found = users.filter((u) => u.email.toLowerCase().includes(q)).slice(0, 8);
    return found.length
      ? [{ label: "Users", items: found.map((u) => ({ id: `user-${u.id}`, label: u.email, hint: u.plan, run: () => go("users", { id: u.id }) })) }]
      : [];
  };

  const nav: StaffNavGroup<AdminSection>[] = [
    { items: [{ id: "home", label: "Overview", icon: LayoutDashboard }] },
    {
      label: "Content",
      items: [
        { id: "task1", label: "Task 1 prompts", icon: Image, badge: task1Total ?? undefined },
        { id: "task2", label: "Task 2 prompts", icon: FileText, badge: task2Total ?? undefined },
        { id: "blog", label: "Blog", icon: Newspaper },
        { id: "announcements", label: "Announcements", icon: Megaphone },
        { id: "results", label: "Results", icon: Award },
        { id: "telegram", label: "Telegram bot", icon: Send },
        { id: "samples", label: "Sample answers", icon: Quote },
        { id: "vocabulary", label: "Vocabulary", icon: BookOpen },
      ],
    },
    {
      label: "People",
      items: [
        {
          id: "users", label: "Users", icon: Users, badge: usersRequested && !usersPending && !failed.users ? users.length : undefined,
          children: [{
            id: "pilot", label: "Pilot users", icon: UserCheck,
            badge: pilotReports.status === "ready" && pilotView.counts.attention > 0 ? pilotView.counts.attention : undefined,
            badgeTone: "warn",
          }],
        },
        { id: "promo", label: "Promo codes", icon: TicketPercent },
        { id: "leaderboard", label: "Leaderboard", icon: Trophy },
      ],
    },
    {
      label: "Partners",
      items: [
        { id: "centers", label: "Learning centers", icon: Building2 },
        { id: "teachers", label: "Teachers", icon: GraduationCap, badge: pending.length || undefined, badgeTone: "warn" },
      ],
    },
    {
      label: "Money",
      items: [
        { id: "revenue", label: "Revenue", icon: Wallet },
        { id: "supporters", label: "Supporters", icon: HeartHandshake },
        { id: "log", label: "Activity log", icon: History },
      ],
    },
    {
      label: "Site",
      items: [
        { id: "usage", label: "AI usage", icon: Activity },
        { id: "settings", label: "Settings", icon: Settings },
      ],
    },
  ];

  // Each section gets only a request meant for it: hidden sections stay mounted too.
  const propsFor = (id: AdminSection) => ({ intent: intent?.section === id ? intent : null, clearIntent });
  /** A section once it has been opened; shown only while it is the current one. */
  const keep = (id: AdminSection, node: ReactNode) =>
    visited.has(id) || id === section ? <div key={id} hidden={id !== section}>{node}</div> : null;

  return (
    <StaffShell
      role="Admin"
      identity={{ name: adminUser, detail: "Administrator" }}
      nav={nav}
      active={section}
      onNavigate={(id) => go(id)}
      onSignOut={signOut}
      onRefresh={refreshFor[section]}
      actions={actions}
      searchRecords={searchRecords}
    >
      {keep("home", (
        <AdminHome
          users={users}
          usersLoading={usersPending}
          task1Count={task1Total}
          task2Count={task2Total}
          pending={pending}
          failed={failed}
          pilotActive={pilotView.counts.active}
          pilotAttention={pilotReports.status === "ready" ? pilotView.counts.attention : pilotReports.status}
          go={go}
          refresh={() => { loadUsers(); if (promptsLoaded) loadPrompts(); else loadPromptCounts(); loadPending(); }}
          registerRefresh={registerRefresh}
        />
      ))}
      {keep("task1", <PromptsSection key="task1" task={1} list={task1} setList={setTask1} loading={listPending} failed={listFailed} reload={loadPrompts} {...propsFor("task1")} />)}
      {keep("task2", <PromptsSection key="task2" task={2} list={task2} setList={setTask2} loading={listPending} failed={listFailed} reload={loadPrompts} {...propsFor("task2")} />)}
      {keep("users", <UsersSection users={users} setUsers={setUsers} loading={usersPending} failed={failed.users} reload={loadUsers} {...propsFor("users")} />)}
      {keep("pilot", (
        <PilotSection
          overview={pilotView}
          byUid={pilotReports.byUid}
          reportsStatus={pilotReports.status}
          usersLoading={usersPending}
          usersFailed={failed.users}
          go={go}
          refresh={() => { loadUsers(); reloadPilotReports(); }}
          registerRefresh={registerRefresh}
        />
      ))}
      {keep("promo", <PromoSection users={users} onOpenUser={(id) => go("users", { id })} registerRefresh={registerRefresh} {...propsFor("promo")} />)}
      {keep("leaderboard", <LeaderboardSection />)}
      {keep("announcements", <AnnouncementsSection {...propsFor("announcements")} />)}
      {keep("results", <ResultsSection {...propsFor("results")} />)}
      {keep("telegram", <TelegramBotSection registerRefresh={registerRefresh} {...propsFor("telegram")} />)}
      {keep("samples", <SamplesSection />)}
      {keep("vocabulary", <VocabularySection />)}
      {keep("centers", <CentersSection {...propsFor("centers")} />)}
      {keep("teachers", <TeachersSection {...propsFor("teachers")} pending={pending} onCountsChange={loadPending} />)}
      {keep("blog", <BlogSection {...propsFor("blog")} />)}
      {keep("usage", <UsageSection />)}
      {keep("revenue", <RevenueSection />)}
      {keep("supporters", <SupportersSection />)}
      {keep("log", <ActivityLogSection onOpenUser={(id) => go("users", { id })} />)}
      {keep("settings", <SettingsSection />)}
    </StaffShell>
  );
}
