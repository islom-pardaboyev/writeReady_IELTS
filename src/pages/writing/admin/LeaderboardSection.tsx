import aweArt from "@/assets/people/awe.svg";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDoc, collection, doc, documentId, getDocs, increment, query, updateDoc, where } from "firebase/firestore";
import { ChevronLeft, ChevronRight, CircleCheck, Gift, Minus, Plus, RefreshCw, Trophy, TriangleAlert } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { cn } from "@/lib/utils";
import { avatarSrc } from "@/lib/avatars";
import { reportBand, toHalfBand } from "@shared/bandScore";
import { Button } from "@/components/ui/Button";
import { EmptyState, Initials, LoadError, PageHeading, RowSkeletons } from "@/components/staff/parts";
import { monthKey } from "./revenue";

/** How many months back the arrows go (this month counts as the first). */
const MONTHS_BACK = 6;
/** Students with a band in both months, best rises first, whose profiles are read. */
const POOL = 40;
/** Students who are missing a month or essays; only a few are named. */
const WAITING_READ = 12;
const WAITING_SHOWN = 8;
const MIN_OPTIONS = [1, 2, 3] as const;

interface MonthBand { avg: number; n: number }

interface Student {
  uid: string;
  email: string;
  avatarId: string;
  bonus: number;
  prev: MonthBand;
  curr: MonthBand;
  /** The exact change, used to rank. What is shown is the same change on the IELTS scale. */
  rise: number;
}

interface Board {
  /** Have a band in both months, best rise first. */
  both: Student[];
  /** Missing a month: named, up to WAITING_SHOWN. */
  missing: Student[];
  missingTotal: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const signed = (d: number) => (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d).toFixed(1);
const essays = (n: number) => `${n} ${n === 1 ? "essay" : "essays"}`;
const people = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;
const reports = (n: number) => `${n} ${n === 1 ? "report" : "reports"}`;
/** Bonus reports that go with a place: the top three get more. */
const prize = (place: number) => [5, 3, 2][place] ?? 1;

/** What the student's change is on the IELTS scale (the bands shown), falling back to the exact one. */
function shownRise(s: Student): number {
  return round1(toHalfBand(s.curr.avg) - toHalfBand(s.prev.avg));
}

/** A big jump or a one-essay average deserves a look before a bonus. */
function looksOdd(s: Student): boolean {
  return shownRise(s) > 2 || s.prev.n < 2 || s.curr.n < 2;
}

const BAD = (name: string) => `${name} has very few essays or an unusual jump. Open the essays before you give a bonus.`;

/** The first letters of the part before the @, so "madina.karimova@x.uz" gives "MK". */
function nameOf(email: string): string {
  return email.split("@")[0].replace(/[._\-+0-9]+/g, " ").trim() || email;
}

export function StudentAvatar({ email, avatarId, size = 36 }: { email: string; avatarId: string; size?: number }) {
  // A Google photo is not kept in Firestore, so the others get their initials.
  return <Initials name={nameOf(email)} size={size} src={avatarSrc(avatarId) ?? undefined} />;
}

export function LeaderboardSection() {
  const [offset, setOffset] = useState(0);
  const [board, setBoard] = useState<Board>({ both: [], missing: [], missingTotal: 0 });
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [min, setMin] = useState<number>(2);
  const [pick, setPick] = useState<Record<string, number>>({});
  const [given, setGiven] = useState<Record<string, number>>({});
  const [granting, setGranting] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async (back: number) => {
    setLoading(true);
    try {
      const now = new Date();
      const currStart = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const prevStart = new Date(now.getFullYear(), now.getMonth() - back - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - back + 1, 1);
      const currKey = monthKey(currStart);
      const prevKey = monthKey(prevStart);

      // Only these two months count, so only their reports are read.
      const repSnap = await getDocs(query(collection(db, "feedback_reports"), where("createdAt", ">=", prevStart), where("createdAt", "<", end)));
      const sums: Record<string, { curr: { t: number; n: number }; prev: { t: number; n: number } }> = {};
      repSnap.docs.forEach((d) => {
        const data = d.data();
        const uid = data.uid as string;
        if (!uid) return;
        // The report's official overall band, not an average of every stored number.
        const avg = reportBand(data.scores);
        if (avg === null) return;
        const ts = data.createdAt?.toDate?.() as Date | undefined;
        if (!ts) return;
        const key = monthKey(ts);
        sums[uid] ??= { curr: { t: 0, n: 0 }, prev: { t: 0, n: 0 } };
        if (key === currKey) { sums[uid].curr.t += avg; sums[uid].curr.n += 1; }
        else if (key === prevKey) { sums[uid].prev.t += avg; sums[uid].prev.n += 1; }
      });

      const band = (m: { t: number; n: number }): MonthBand => ({ avg: m.n ? round1(m.t / m.n) : 0, n: m.n });
      const all = Object.entries(sums).map(([uid, { curr, prev }]): Student => {
        const c = band(curr), p = band(prev);
        return { uid, email: uid, avatarId: "", bonus: 0, prev: p, curr: c, rise: round1(c.avg - p.avg) };
      });
      // A student new this month has nothing to rise from, so they are not ranked.
      const both = all.filter((s) => s.prev.n > 0 && s.curr.n > 0).sort((a, b) => b.rise - a.rise);
      const rest = all.filter((s) => s.prev.n === 0 || s.curr.n === 0).sort((a, b) => b.prev.n + b.curr.n - (a.prev.n + a.curr.n));
      const pool = both.slice(0, POOL);
      const missing = rest.slice(0, WAITING_READ);

      // Emails, avatars and bonus counts for the ones shown, not for every user.
      const ids = [...pool, ...missing].map((s) => s.uid);
      const byId = new Map<string, Record<string, unknown>>();
      for (let i = 0; i < ids.length; i += 30) {
        const snap = await getDocs(query(collection(db, "users"), where(documentId(), "in", ids.slice(i, i + 30))));
        snap.docs.forEach((d) => byId.set(d.id, d.data()));
      }
      for (const s of [...pool, ...missing]) {
        const u = byId.get(s.uid);
        if (!u) continue;
        s.email = (u.studentLogin as string) || (u.email as string) || s.uid;
        s.avatarId = typeof u.avatarId === "string" ? u.avatarId : "";
        s.bonus = typeof u.bonusAnalyses === "number" ? u.bonusAnalyses : 0;
      }
      setBoard({ both: pool, missing: missing.slice(0, WAITING_SHOWN), missingTotal: rest.length });
      setLoadFailed(false);
    } catch (e) {
      console.error(e);
      setLoadFailed(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(offset); }, [load, offset]);

  const go = (next: number) => { setOffset(next); setPick({}); setNotice(null); };

  const view = useMemo(() => {
    const ranked = board.both.filter((s) => s.prev.n >= min && s.curr.n >= min);
    const short = board.both.filter((s) => !ranked.includes(s));
    const waiting = [...short, ...board.missing].slice(0, WAITING_SHOWN);
    return { ranked, waiting, waitingMore: Math.max(0, short.length + board.missingTotal - waiting.length) };
  }, [board, min]);

  const { ranked } = view;
  const past = offset > 0;
  const can = (s: Student) => !past && !given[s.uid] && shownRise(s) > 0;
  const top = ranked.filter((s) => shownRise(s) > 0).slice(0, 3);
  const free = top.filter(can);
  const chosen = ranked.map((s, i) => ({ s, i })).filter(({ s }) => pick[s.uid] && can(s));
  const total = chosen.reduce((n, { s }) => n + pick[s.uid], 0);
  const strange = chosen.find(({ s }) => looksOdd(s));
  const bonusable = ranked.filter(can);

  const toggle = (s: Student, place: number) =>
    setPick((p) => { const n = { ...p }; if (n[s.uid]) delete n[s.uid]; else n[s.uid] = prize(place); return n; });
  const setCount = (uid: string, n: number) => setPick((p) => ({ ...p, [uid]: Math.min(50, Math.max(1, n)) }));

  const grant = async () => {
    if (chosen.length === 0) return;
    setGranting(true);
    setNotice(null);
    try {
      await Promise.all(chosen.map(async ({ s }) => {
        const n = pick[s.uid];
        // Shown to the student twice: as the dashboard banner (users.notification)
        // and as the preview line in the notification bell.
        const msg = `🎁 Congratulations! You got ${n} full AI ${n === 1 ? "report" : "reports"}, the same as a paid plan: band scores, sentence-by-sentence corrections, vocabulary, grammar and a sample answer. Send an essay and see your result!`;
        // Added to whatever is there: the student may be spending a report right now.
        await updateDoc(doc(db, "users", s.uid), { bonusAnalyses: increment(n), notification: msg });
        await addDoc(collection(db, "notifications", s.uid, "items"), {
          type: "bonus",
          fromUserName: "WriteReady",
          preview: msg,
          read: false,
          createdAt: new Date(),
        });
      }));
      setGiven((g) => ({ ...g, ...Object.fromEntries(chosen.map(({ s }) => [s.uid, pick[s.uid]])) }));
      setNotice({ tone: "success", text: `${reports(total)} given to ${people(chosen.length)}. They were notified on the site.` });
      setPick({});
      await load(offset);
    } catch (e) {
      setNotice({ tone: "error", text: `Could not give the reports: ${(e as Error).message}` });
    }
    setGranting(false);
  };

  // The label under the arrows: the pair of months, and whether the later one is still going.
  const now = new Date();
  const currDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
  const prevDate = new Date(now.getFullYear(), now.getMonth() - offset - 1, 1);
  const monthName = (d: Date) => d.toLocaleDateString("en-GB", { month: "long" });
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  const monthNote = past ? "Finished" : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left in ${monthName(currDate)}`;

  const bands = ranked.flatMap((s) => [s.prev.avg, s.curr.avg]);
  const lo = bands.length ? Math.floor(Math.min(...bands)) : 0;
  const hi = bands.length ? Math.ceil(Math.max(...bands)) : 1;
  const at = (b: number) => ((b - lo) / (hi - lo || 1)) * 100;

  const empty = !loading && !loadFailed && board.both.length === 0 && board.missingTotal === 0;

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10">
      <PageHeading
        tone="amber"
        art={aweArt}
        title="Leaderboard"
        description="Who raised their average band the most. The biggest rises get a bonus."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-1">
              <button
                type="button"
                aria-label="Earlier months"
                disabled={offset >= MONTHS_BACK - 1 || loading}
                onClick={() => go(offset + 1)}
                className="grid size-9 place-items-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-ring disabled:opacity-30"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <span className="min-w-[150px] text-center leading-tight sm:min-w-[190px]">
                <b className="block text-sm font-bold text-[var(--text-primary)]">{monthName(prevDate)} → {monthName(currDate)}</b>
                <span className="text-xs text-[var(--text-secondary)]">{monthNote}</span>
              </span>
              <button
                type="button"
                aria-label="Later months"
                disabled={offset === 0 || loading}
                onClick={() => go(offset - 1)}
                className="grid size-9 place-items-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-ring disabled:opacity-30"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
            <Button variant="outline" size="sm" onClick={() => load(offset)} disabled={loading} aria-label="Reload leaderboard">
              <RefreshCw aria-hidden="true" className={cn(loading && "animate-spin motion-reduce:animate-none")} /> Refresh
            </Button>
          </>
        }
      />

      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "mb-5 flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold",
            notice.tone === "success" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300",
          )}
        >
          {notice.tone === "success" ? <CircleCheck size={18} aria-hidden="true" /> : <TriangleAlert size={18} aria-hidden="true" />}
          {notice.text}
        </p>
      )}

      {loading && board.both.length === 0 && board.missing.length === 0 ? (
        <RowSkeletons rows={8} />
      ) : loadFailed && board.both.length === 0 ? (
        <LoadError what="the leaderboard" onRetry={() => load(offset)} />
      ) : empty ? (
        <EmptyState icon={Trophy} title="No students to rank yet">A student shows up once they have AI reports in both months. Nobody has reports in {monthName(prevDate)} and {monthName(currDate)} yet.</EmptyState>
      ) : (
        <div className="flex flex-col gap-8">
          <Podium top={top} given={given} />

          <div className="flex items-start gap-8 max-lg:flex-col">
            <div className="flex min-w-0 flex-1 flex-col gap-4 max-lg:w-full">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">{people(ranked.length)} ranked</h2>
                <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)]">
                  <span id="lb-min">Essays needed each month</span>
                  <div role="group" aria-labelledby="lb-min" className="flex gap-0.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] p-[3px]">
                    {MIN_OPTIONS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={n === min}
                        onClick={() => setMin(n)}
                        className={cn(
                          "h-8 w-10 rounded-md font-mono text-sm font-semibold transition-colors focus-ring",
                          n === min ? "bg-[var(--accent)] text-[var(--accent-foreground)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {ranked.length > 0 ? (
                <div className="relative overflow-x-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
                  <table className="w-full min-w-[640px] table-fixed text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-color)] text-left text-xs font-semibold text-[var(--text-secondary)]">
                        <th scope="col" className="w-[7%] py-3 pl-[18px] pr-2.5">
                          <input
                            type="checkbox"
                            aria-label="Choose everyone who can get a bonus"
                            disabled={bonusable.length === 0}
                            checked={bonusable.length > 0 && bonusable.every((s) => pick[s.uid])}
                            onChange={() => {
                              const on = bonusable.every((s) => pick[s.uid]);
                              setPick(on ? {} : Object.fromEntries(bonusable.map((s) => [s.uid, pick[s.uid] ?? prize(ranked.indexOf(s))])));
                            }}
                            className="size-4 cursor-pointer accent-[var(--ink-blue)]"
                          />
                        </th>
                        <th scope="col" className="w-[6%] px-2.5 py-3">Place</th>
                        <th scope="col" className="w-[33%] px-2.5 py-3">Student</th>
                        <th scope="col" className="w-[12%] px-2.5 py-3">{monthName(prevDate)}</th>
                        <th scope="col" className="w-[15%] px-2.5 py-3"><span className="sr-only">Movement</span></th>
                        <th scope="col" className="w-[12%] px-2.5 py-3">{monthName(currDate)}</th>
                        <th scope="col" className="w-[15%] py-3 pl-2.5 pr-[18px] text-right">Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ranked.map((s, i) => {
                        const change = shownRise(s);
                        const col = change > 0 ? "text-emerald-700 dark:text-emerald-300" : change < 0 ? "text-red-700 dark:text-red-300" : "text-[var(--text-secondary)]";
                        const tone = change > 0 ? "bg-emerald-600 border-emerald-600 dark:bg-emerald-400 dark:border-emerald-400" : change < 0 ? "bg-red-600 border-red-600 dark:bg-red-400 dark:border-red-400" : "bg-[var(--text-secondary)] border-[var(--text-secondary)]";
                        const edge = change > 0 ? "border-emerald-600 dark:border-emerald-400" : change < 0 ? "border-red-600 dark:border-red-400" : "border-[var(--text-secondary)]";
                        const a = at(Math.min(s.prev.avg, s.curr.avg)), b = at(Math.max(s.prev.avg, s.curr.avg));
                        const note = given[s.uid] ? `${reports(given[s.uid])} given` : looksOdd(s) && change > 0 && !past ? "Check the essays first" : "";
                        const ok = can(s);
                        return (
                          <tr key={s.uid} className={cn("border-b border-[var(--border-color)] last:border-b-0", pick[s.uid] && ok && "bg-[var(--bg-subtle)]")}>
                            <td className="py-3 pl-[18px] pr-2.5 align-middle">
                              <input
                                type="checkbox"
                                aria-label={`Choose ${s.email}`}
                                checked={!!pick[s.uid] && ok}
                                disabled={!ok}
                                onChange={() => toggle(s, i)}
                                className="size-4 cursor-pointer accent-[var(--ink-blue)] disabled:cursor-not-allowed disabled:opacity-40"
                              />
                            </td>
                            <td className="px-2.5 py-3 align-middle font-mono font-semibold tabular-nums">{i + 1}</td>
                            <th scope="row" className="px-2.5 py-3 text-left align-middle font-normal">
                              <span className="flex items-center gap-3">
                                <StudentAvatar email={s.email} avatarId={s.avatarId} size={36} />
                                <span className="min-w-0">
                                  <span className="block truncate text-[15px] font-semibold text-[var(--text-primary)]" title={s.email}>{s.email}</span>
                                  {note && <span className={cn("block text-xs font-semibold", given[s.uid] ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300")}>{note}</span>}
                                  {!note && s.bonus > 0 && <span className="block text-xs text-[var(--text-secondary)]">{s.bonus} full {s.bonus === 1 ? "report" : "reports"} left</span>}
                                </span>
                              </span>
                            </th>
                            <td className="px-2.5 py-3 align-middle">
                              <span className="block font-mono text-base font-semibold tabular-nums">{toHalfBand(s.prev.avg).toFixed(1)}</span>
                              <span className="text-xs text-[var(--text-secondary)]">{essays(s.prev.n)}</span>
                            </td>
                            <td className="px-2.5 py-3 align-middle">
                              <span role="img" aria-label={`From ${toHalfBand(s.prev.avg).toFixed(1)} to ${toHalfBand(s.curr.avg).toFixed(1)}`} className="relative block h-5">
                                <span className="absolute inset-x-0 top-[9px] h-0.5 rounded-sm bg-[var(--border-color)]" />
                                <span className={cn("absolute top-2 h-1 rounded-sm", tone.split(" ")[0])} style={{ left: `${a}%`, width: `${b - a}%` }} />
                                <span className={cn("absolute top-1 size-3 rounded-full border-2 bg-[var(--bg-card)]", edge)} style={{ left: `calc(${at(s.prev.avg)}% - 6px)` }} />
                                <span className={cn("absolute top-1 size-3 rounded-full border-2", tone)} style={{ left: `calc(${at(s.curr.avg)}% - 6px)` }} />
                              </span>
                            </td>
                            <td className="px-2.5 py-3 align-middle">
                              <span className="block font-mono text-base font-semibold tabular-nums">{toHalfBand(s.curr.avg).toFixed(1)}</span>
                              <span className="text-xs text-[var(--text-secondary)]">{essays(s.curr.n)}</span>
                            </td>
                            <td className="py-3 pl-2.5 pr-[18px] text-right align-middle">
                              <span
                                className={cn(
                                  "inline-block rounded-lg px-2 py-1 font-mono text-[15px] font-semibold tabular-nums",
                                  col,
                                  change > 0 ? "bg-emerald-50 dark:bg-emerald-950/40" : change < 0 ? "bg-red-50 dark:bg-red-950/40" : "bg-[var(--bg-subtle)]",
                                )}
                              >
                                {signed(change)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-6 py-10 text-center">
                  <b className="text-base text-[var(--text-primary)]">Nobody can be ranked yet</b>
                  <p className="mx-auto mt-1.5 max-w-[440px] text-sm text-[var(--text-secondary)]">A student needs enough essays with AI feedback in both months. Choose a lower number above to see more students.</p>
                </div>
              )}

              {view.waiting.length > 0 && (
                <section className="mt-2 flex flex-col gap-3">
                  <div>
                    <h2 className="font-display text-xl font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">Not enough essays yet</h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">One lucky or unlucky essay can move an average a lot, so these students are not ranked.</p>
                  </div>
                  <ul className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] py-1">
                    {view.waiting.map((s) => {
                      const why = s.prev.n < min
                        ? (s.prev.n === 0 ? `No essays in ${monthName(prevDate)}` : `Only ${essays(s.prev.n)} in ${monthName(prevDate)}`)
                        : `Needs ${min - s.curr.n} more ${min - s.curr.n === 1 ? "essay" : "essays"} in ${monthName(currDate)}`;
                      return (
                        <li key={s.uid} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-[18px] py-2.5">
                          <span className="flex min-w-0 items-center gap-3">
                            <StudentAvatar email={s.email} avatarId={s.avatarId} size={32} />
                            <span className="truncate text-[15px] font-semibold text-[var(--text-primary)]" title={s.email}>{s.email}</span>
                          </span>
                          <span className="text-sm text-[var(--text-secondary)]">{why}</span>
                        </li>
                      );
                    })}
                    {view.waitingMore > 0 && <li className="px-[18px] py-2.5 text-sm text-[var(--text-secondary)]">and {view.waitingMore} more</li>}
                  </ul>
                </section>
              )}
            </div>

            <aside aria-label="Give a bonus" className="flex w-[320px] shrink-0 flex-col gap-[18px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 max-lg:w-full lg:sticky lg:top-6">
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)]"><Gift size={22} aria-hidden="true" /></span>
                <div>
                  <h2 className="font-display text-xl font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">Give a bonus</h2>
                  <span className="text-sm text-[var(--text-secondary)]">Full AI reports, free</span>
                </div>
              </div>

              {chosen.length > 0 ? (
                <>
                  <ul className="flex flex-col gap-1">
                    {chosen.map(({ s, i }) => (
                      <li key={s.uid} className="flex min-h-[52px] items-center gap-2">
                        <StudentAvatar email={s.email} avatarId={s.avatarId} size={32} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-[var(--text-primary)]" title={s.email}>{s.email}</span>
                          <span className="text-xs text-[var(--text-secondary)]">Place {i + 1}, {signed(shownRise(s))}</span>
                        </span>
                        <span className="flex items-center rounded-lg border border-[var(--border-strong)]">
                          <button type="button" aria-label={`Fewer for ${s.email}`} onClick={() => setCount(s.uid, pick[s.uid] - 1)} className="grid h-10 w-8 place-items-center text-[var(--text-primary)] focus-ring">
                            <Minus size={16} aria-hidden="true" />
                          </button>
                          <b className="w-6 text-center font-mono text-base font-semibold tabular-nums">{pick[s.uid]}</b>
                          <button type="button" aria-label={`More for ${s.email}`} onClick={() => setCount(s.uid, pick[s.uid] + 1)} className="grid h-10 w-8 place-items-center text-[var(--text-primary)] focus-ring">
                            <Plus size={16} aria-hidden="true" />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-baseline justify-between border-t border-[var(--border-color)] pt-4">
                    <span className="text-[var(--text-secondary)]">Total</span>
                    <span><b className="font-mono text-2xl font-semibold tabular-nums">{total}</b> reports</span>
                  </div>
                  <p className="flex gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    <TriangleAlert size={18} aria-hidden="true" className="shrink-0" />
                    <span>{strange ? BAD(strange.s.email) : `${monthName(currDate)} is not over. Places can still change.`}</span>
                  </p>
                  <Button onClick={grant} loading={granting} className="min-h-12">{granting ? "Giving…" : `Give to ${people(chosen.length)}`}</Button>
                  <Button variant="ghost" onClick={() => setPick({})} disabled={granting} className="-mt-2">Clear</Button>
                </>
              ) : (
                <>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {past
                      ? `${monthName(currDate)} is finished. Bonuses for finished months are not given from here.`
                      : free.length
                        ? "Choose students in the list, or start with the biggest rises."
                        : top.length
                          ? "The top places already have a bonus. You can still choose others in the list."
                          : `Nobody has a higher average yet in ${monthName(currDate)}.`}
                  </p>
                  {!past && free.length > 0 && (
                    <Button variant="outline" onClick={() => setPick(Object.fromEntries(free.map((s) => [s.uid, prize(ranked.indexOf(s))])))} className="min-h-12">
                      <Trophy aria-hidden="true" /> {free.length === 1 ? "Choose the top student" : `Choose the top ${free.length}`}
                    </Button>
                  )}
                </>
              )}
              <p className="text-xs text-[var(--text-secondary)]">Each student gets a notification on the site.</p>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}

const PLACES = [
  { label: "1st place", tone: "bg-[var(--field-lilac)]" },
  { label: "2nd place", tone: "bg-[var(--field-mint)]" },
  { label: "3rd place", tone: "bg-[var(--field-amber)]" },
];

function Podium({ top, given }: { top: Student[]; given: Record<string, number> }) {
  return (
    <ol aria-label="Top 3" className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
      {PLACES.map((p, i) => {
        const s = top[i];
        if (!s) {
          return (
            <li key={p.label} className="flex min-h-[148px] flex-col gap-4 rounded-[22px] border-[1.5px] border-dashed border-[var(--border-strong)] px-6 py-5 text-[var(--text-secondary)]">
              <span className="text-[13px] font-semibold">{p.label}</span>
              <span className="my-auto">Nobody here yet</span>
            </li>
          );
        }
        const change = shownRise(s);
        return (
          <li key={s.uid} className={cn("flex min-h-[148px] min-w-0 flex-col gap-4 rounded-[22px] px-6 py-5 text-[var(--field-ink)]", p.tone)}>
            <span className="flex items-center justify-between gap-2.5 text-[13px] font-semibold">
              {p.label}
              {given[s.uid] ? <span className="inline-flex items-center gap-1.5"><Gift size={16} aria-hidden="true" />{given[s.uid]} given</span> : null}
            </span>
            <span className="mt-auto flex items-end justify-between gap-3">
              <span className="flex min-w-0 items-center gap-3">
                <StudentAvatar email={s.email} avatarId={s.avatarId} size={44} />
                <span className="min-w-0">
                  <span className="block truncate font-display text-base font-extrabold tracking-[-0.01em]" title={s.email}>{s.email}</span>
                  <span className="font-mono text-[15px] tabular-nums">{toHalfBand(s.prev.avg).toFixed(1)} → {toHalfBand(s.curr.avg).toFixed(1)}</span>
                </span>
              </span>
              <span className="font-mono text-[42px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{signed(change)}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
