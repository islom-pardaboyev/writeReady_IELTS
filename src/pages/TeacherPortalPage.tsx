import teacherArt from "@/assets/people/teacher.svg";
import { Link } from "react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signInWithCustomToken, signOut } from "firebase/auth";
import { CircleCheck, Download, FileText, Inbox, RefreshCw, Wallet } from "lucide-react";
import { adminAuth, adminDb, endSessionWithoutRole, staffSessionOf } from "@/firebase/adminConfig";
import { getHumanReviewsForTeacher, teacherEarningUZS, uploadTeacherFeedback } from "@/firebase/teachers";
import { loadTask1Chart } from "@/lib/task1Chart";
import { buildReviewDocx, downloadBlob, fileToBase64 } from "@/lib/reviewDocx";
import type { HumanReview, HumanReviewTaskPart } from "@/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { StaffShell, type StaffNavGroup } from "@/components/staff/StaffShell";
import { StaffLogin } from "@/components/staff/StaffLogin";
import { WordDropZone, wordFileProblem } from "@/components/staff/WordDropZone";
import { ListDetail, ListPane, RowList, ListRow, DetailView, DetailHeader, DetailSection, KeyValues } from "@/components/staff/ListDetail";
import { EmptyState, FilterChips, LoadError, Notice, PageHeading, Panel, RowSkeletons, SearchField, StatStrip } from "@/components/staff/parts";
import { formatDate, timeAgo, uzs } from "@/pages/writing/admin/format";

type Section = "reviews" | "earnings";
type Filter = "pending" | "checked" | "all";

const MODE_LABEL: Record<HumanReview["mode"], string> = { mock: "Mock exam", practice: "Practice", quick: "Quick write", relax: "Relax" };

const tasksOf = (r: HumanReview) => [r.task1 && "Task 1", r.task2 && "Task 2"].filter(Boolean).join(" and ");

const PASTED_SHARE = 0.5;
/** About 40 words a minute: a fast typist, sustained. */
const FASTEST_CHARS_PER_SECOND = 4;

/**
 * What the student's browser counted while they wrote this essay, in plain
 * words and never as a verdict: it is a hint, and a browser can be wrong.
 */
const writingNote = (w: HumanReviewTaskPart["writing"]) => {
  if (!w || !w.chars) return null;
  const pct = Math.round((w.pastedChars / w.chars) * 100);
  const time = w.activeSeconds < 60 ? "under 1 minute" : `${Math.round(w.activeSeconds / 60)} min`;
  const typed = w.chars - w.pastedChars;
  const odd = w.pastedChars / w.chars >= PASTED_SHARE || typed > Math.max(w.activeSeconds, 1) * FASTEST_CHARS_PER_SECOND;
  return { text: `${time} of writing, ${pct}% pasted in`, odd };
};

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
};

export default function TeacherPortalPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [teacherId, setTeacherId] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [section, setSection] = useState<Section>("reviews");

  const [reviews, setReviews] = useState<HumanReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsFailed, setReviewsFailed] = useState(false);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  // Set once someone signs in on this page (see the session check below).
  const signedInHere = useRef(false);
  const [filter, setFilter] = useState<Filter>("pending");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"download" | "upload" | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("teacherLoggedIn");
    const id = localStorage.getItem("teacherId");
    const name = localStorage.getItem("teacherName");
    if (saved !== "true" || !id) return;
    // Firebase Auth persists the signed-in session across reloads on its
    // own; wait for it to report a real user before trusting the localStorage
    // flag, so Firestore queries never race ahead of the restored session.
    // The session must be this teacher's: the admin and centre portals share
    // this Firebase app, and a session from before sign-in carried the
    // teacher's role is accepted nowhere now, so it is signed out and the
    // teacher signs in again.
    const unsub = onAuthStateChanged(adminAuth, async (fbUser) => {
      // Only the session restored when the page opened is checked here. A
      // sign-in made on this page sets everything up itself, and must not be
      // undone by flags left over from someone signed in before.
      if (!fbUser || signedInHere.current) return;
      const session = await staffSessionOf(fbUser);
      if (signedInHere.current || adminAuth.currentUser?.uid !== fbUser.uid) return;
      if (session === undefined || (session?.role === "teacher" && session.teacherId === id)) {
        setIsLoggedIn(true);
        setTeacherId(id);
        setTeacherName(name ?? "Teacher");
        return;
      }
      localStorage.removeItem("teacherLoggedIn");
      localStorage.removeItem("teacherId");
      localStorage.removeItem("teacherName");
      setIsLoggedIn(false);
      await endSessionWithoutRole(fbUser, session);
    });
    return unsub;
  }, []);

  const loadReviews = useCallback(async (id: string) => {
    setReviewsLoading(true);
    try {
      const data = await getHumanReviewsForTeacher(id, adminDb);
      setReviews(data.sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime()));
      setReviewsFailed(false);
    } catch (e) {
      console.error(e);
      setReviewsFailed(true);
    } finally {
      setReviewsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn || !teacherId) return;
    loadReviews(teacherId);
  }, [isLoggedIn, teacherId, loadReviews]);

  const login = async (loginValue: string, password: string): Promise<string | null> => {
    signedInHere.current = true;
    try {
      // Credential check happens server-side (api/staff-login.ts) via the
      // Firebase Admin SDK, so the teacher's password never reaches the
      // browser. It mints a custom token for this teacher's own Firebase
      // account, giving a real authenticated session for their reviews.
      const res = await fetch("/api/staff-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "teacher", login: loginValue, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403) return "This account is turned off. Ask the WriteReady admin to turn it back on.";
        if (res.status === 429) return data.error ?? "Too many wrong passwords. Wait 15 minutes and try again.";
        return res.status >= 500 ? "The sign-in service had a problem. Try again in a minute." : "That login or password is not right.";
      }
      await signInWithCustomToken(adminAuth, data.customToken);
      localStorage.setItem("teacherLoggedIn", "true");
      localStorage.setItem("teacherId", data.teacherId);
      localStorage.setItem("teacherName", data.teacherName);
      setTeacherId(data.teacherId);
      setTeacherName(data.teacherName);
      setIsLoggedIn(true);
      return null;
    } catch (err) {
      console.error(err);
      return "Could not reach the server. Check your connection and try again.";
    }
  };

  const handleLogout = async () => {
    localStorage.removeItem("teacherLoggedIn");
    localStorage.removeItem("teacherId");
    localStorage.removeItem("teacherName");
    await signOut(adminAuth).catch(() => {});
    setIsLoggedIn(false);
    setReviews([]);
    setSelectedId(null);
  };

  // The review stores the prompt id rather than the chart itself, so the
  // chart is fetched here, at the one moment it is actually needed.
  const withChart = async (part?: HumanReviewTaskPart): Promise<HumanReviewTaskPart | undefined> => {
    if (!part?.imagePromptId) return part;
    const chart = await loadTask1Chart(adminDb, { id: part.imagePromptId });
    return chart ? { ...part, imageBase64: chart } : part;
  };

  const handleDownload = async (review: HumanReview) => {
    setNotice(null);
    setBusy("download");
    try {
      const blob = await buildReviewDocx({ ...review, task1: await withChart(review.task1) });
      downloadBlob(blob, `${review.studentName.replace(/\s+/g, "_")}_essay.docx`);
    } catch (err) {
      console.error(err);
      setNotice({ tone: "error", text: "Could not create the Word file. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const handleUpload = async (review: HumanReview, file: File) => {
    setNotice(null);
    setBusy("upload");
    try {
      const problem = await wordFileProblem(file);
      if (problem) {
        setNotice({ tone: "error", text: problem });
        return;
      }
      const base64 = await fileToBase64(file);
      await uploadTeacherFeedback(review.id, base64, file.name, adminDb);
      await loadReviews(teacherId);
      setNotice({ tone: "success", text: `Feedback sent to ${review.studentName} (${file.name}). They were notified.` });
    } catch (err) {
      console.error(err);
      setNotice({ tone: "error", text: "Could not upload your feedback. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const counts = useMemo(() => ({
    pending: reviews.filter((r) => r.status === "pending").length,
    checked: reviews.filter((r) => r.status === "checked").length,
    all: reviews.length,
  }), [reviews]);

  const earnings = useMemo(() => {
    const byMonth = new Map<string, { count: number; total: number }>();
    reviews
      .filter((r) => r.status === "checked" && r.checkedAt)
      .forEach((r) => {
        const key = monthKey(r.checkedAt!);
        const entry = byMonth.get(key) ?? { count: 0, total: 0 };
        entry.count += 1;
        entry.total += teacherEarningUZS(r);
        byMonth.set(key, entry);
      });
    const rows = Array.from(byMonth.entries()).map(([month, v]) => ({ month, ...v })).sort((a, b) => b.month.localeCompare(a.month));
    const now = new Date();
    return {
      rows,
      thisMonth: byMonth.get(monthKey(now)) ?? { count: 0, total: 0 },
      lastMonth: byMonth.get(monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1))) ?? { count: 0, total: 0 },
      total: rows.reduce((s, r) => s + r.total, 0),
    };
  }, [reviews]);

  if (!isLoggedIn) {
    return (
      <StaffLogin
        title="Teacher sign-in"
        description="Review the essays students send you for Human Check."
        onSubmit={login}
        tone="mint"
        art={teacherArt}
        points={["Essays students send you", "Return your feedback file", "See what you have earned"]}
        footer={
          <p>
            Signing in for a learning center? Use the{" "}
            <Link to="/center-admin" className="font-medium text-[var(--ink-blue)] underline underline-offset-2">learning center portal</Link>.
          </p>
        }
      />
    );
  }

  const nav: StaffNavGroup<Section>[] = [
    {
      items: [
        { id: "reviews", label: "Reviews", icon: Inbox, badge: counts.pending || undefined },
        { id: "earnings", label: "Earnings", icon: Wallet },
      ],
    },
  ];

  const q = search.trim().toLowerCase();
  const filtered = reviews
    .filter((r) => filter === "all" || r.status === filter)
    .filter((r) => !q || r.studentName.toLowerCase().includes(q) || (r.studentEmail ?? "").toLowerCase().includes(q));
  const selected = reviews.find((r) => r.id === selectedId) ?? null;

  const list = (
    <ListPane
      title="Reviews"
      action={
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => loadReviews(teacherId)} disabled={reviewsLoading} aria-label="Reload reviews" title="Reload reviews">
          <RefreshCw className={cn(reviewsLoading && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
        </Button>
      }
      toolbar={
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Search by student…" label="Search reviews" inputRef={searchRef} />
          <FilterChips
            label="Filter reviews"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "pending", label: "Waiting", count: counts.pending },
              { id: "checked", label: "Checked", count: counts.checked },
              { id: "all", label: "All", count: counts.all },
            ]}
          />
        </>
      }
    >
      {reviewsLoading && reviews.length === 0 ? (
        <RowSkeletons />
      ) : reviewsFailed && reviews.length === 0 ? (
        <LoadError what="your reviews" onRetry={() => loadReviews(teacherId)} />
      ) : filtered.length === 0 && q ? (
        <EmptyState icon={Inbox} title="No reviews match" action={<Button variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button>}>
          No student matches “{search}”.
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState icon={filter === "pending" ? CircleCheck : Inbox} title={filter === "pending" ? "Nothing waiting" : "No reviews here"}>
          {filter === "pending" ? "You have checked every essay sent to you. New requests appear here." : "Essays students send you for Human Check appear here."}
        </EmptyState>
      ) : (
        <RowList label="Reviews">
          {filtered.map((r) => (
            <ListRow key={r.id} selected={r.id === selectedId} onSelect={() => { setSelectedId(r.id); setNotice(null); }}>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-primary)]">{r.studentName}</span>
                  <Badge variant={r.status === "checked" ? "success" : "warning"} className="shrink-0 text-[0.7rem]">
                    {r.status === "checked" ? "Checked" : "Waiting"}
                  </Badge>
                </div>
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{tasksOf(r)} · {timeAgo(r.requestedAt)}</p>
              </div>
            </ListRow>
          ))}
        </RowList>
      )}
    </ListPane>
  );

  const detail = selected ? (
    <DetailView>
      <DetailHeader
        title={selected.studentName}
        badges={<Badge variant={selected.status === "checked" ? "success" : "warning"}>{selected.status === "checked" ? "Checked" : "Waiting for you"}</Badge>}
        meta={`${MODE_LABEL[selected.mode] ?? selected.mode}, ${tasksOf(selected)}`}
      />

      {([["Task 1", selected.task1], ["Task 2", selected.task2]] as const).map(([label, part]) => {
        const note = writingNote(part?.writing);
        return note ? (
          <p key={label} className={`mt-3 mb-0 text-xs ${note.odd ? "text-amber-700 dark:text-amber-400" : "text-[var(--text-secondary)]"}`}>
            {label}: {note.text}.{note.odd ? " Much of this essay may have been pasted in; the student's browser counted this, so treat it as a hint." : ""}
          </p>
        ) : null;
      })}

      <DetailSection title="1. Download the essay" description="A Word file with the question and the student's essay, ready for your comments.">
        <Button onClick={() => handleDownload(selected)} loading={busy === "download"} disabled={busy !== null}>
          {busy !== "download" && <Download aria-hidden="true" />}
          {busy === "download" ? "Preparing…" : "Download essay (.docx)"}
        </Button>
      </DetailSection>

      <DetailSection
        title="2. Upload your feedback"
        description={selected.status === "checked" ? "Uploading again replaces the file the student has now." : "Send back the marked-up Word file. The student is notified right away."}
      >
        <WordDropZone
          onFile={(f) => handleUpload(selected, f)}
          onError={(text) => setNotice({ tone: "error", text })}
          busy={busy === "upload"}
          disabled={busy !== null}
          label={selected.status === "checked" ? "Drop a new file here to replace it" : "Drop your feedback file here"}
        />
        {notice && <Notice tone={notice.tone} className="mt-3">{notice.text}</Notice>}
        {selected.feedbackFileName && (
          <p className="mt-3 mb-0 flex items-center gap-1.5 text-sm text-[var(--text-secondary)]">
            <FileText size={14} aria-hidden="true" /> {selected.feedbackFileName}
          </p>
        )}
      </DetailSection>

      <DetailSection title="Request">
        <KeyValues
          items={[
            { label: "Student email", value: selected.studentEmail || "Not given" },
            { label: "Requested", value: `${formatDate(selected.requestedAt)} (${timeAgo(selected.requestedAt)})` },
            { label: "Checked", value: selected.checkedAt ? formatDate(selected.checkedAt) : "Not yet" },
            { label: "You earn", value: <span className="font-mono tabular-nums">{uzs(teacherEarningUZS(selected))}</span> },
          ]}
        />
      </DetailSection>
    </DetailView>
  ) : (
    <EmptyState art={teacherArt} icon={Inbox} title="Select an essay" className="py-24">
      {counts.pending ? `You have ${counts.pending} ${counts.pending === 1 ? "essay" : "essays"} waiting. Pick one on the left to download it and send your feedback.` : "Pick a review on the left to see it."}
    </EmptyState>
  );

  const earningsPage = (
    <div className="mx-auto w-full max-w-[860px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading tone="mint" art={teacherArt} title="Earnings" description="What you earned for checked reviews, after the WriteReady fee." />
      <StatStrip
        items={[
          { label: "This month", value: earnings.thisMonth.total.toLocaleString("en-US"), hint: `UZS, ${earnings.thisMonth.count} ${earnings.thisMonth.count === 1 ? "review" : "reviews"}` },
          { label: "Last month", value: earnings.lastMonth.total.toLocaleString("en-US"), hint: `UZS, ${earnings.lastMonth.count} ${earnings.lastMonth.count === 1 ? "review" : "reviews"}` },
          { label: "All time", value: earnings.total.toLocaleString("en-US"), hint: `UZS, ${counts.checked} ${counts.checked === 1 ? "review" : "reviews"}` },
        ]}
      />
      <Panel title="By month" className="mt-6" bodyClassName="px-0 pb-0">
        {earnings.rows.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-[var(--text-secondary)]">No checked reviews yet. Your earnings appear here once you send feedback.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-y border-[var(--border-color)] bg-[var(--bg-subtle)] text-left text-[var(--text-secondary)]">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-medium">Month</th>
                <th scope="col" className="px-5 py-2.5 text-right font-medium">Reviews</th>
                <th scope="col" className="px-5 py-2.5 text-right font-medium">Earned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {earnings.rows.map((r) => (
                <tr key={r.month}>
                  <td className="px-5 py-3 text-[var(--text-primary)]">{monthLabel(r.month)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{r.count}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{uzs(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );

  return (
    <StaffShell
      role="Teacher"
      identity={{ name: teacherName, detail: "Teacher" }}
      nav={nav}
      active={section}
      onNavigate={setSection}
      onSignOut={handleLogout}
    >
      {section === "reviews" && (
        <ListDetail
          label="Reviews"
          list={list}
          detail={detail}
          detailOpen={selectedId !== null}
          onBack={() => setSelectedId(null)}
          backLabel="All reviews"
          detailKey={selectedId ?? "none"}
        />
      )}
      {section === "earnings" && earningsPage}
    </StaffShell>
  );
}
