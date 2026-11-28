import { announceOpening } from '../components/layout/OpeningToast';
import { useMemo, useEffect, useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { useUsage } from '../hooks/useUsage';
import { AppShell } from '../components/layout/AppShell';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/Skeleton';
import { countFeedbackReports, getActivityDays, getProgressReports, type FeedbackReport } from '../firebase/firestore';
import { readProgressCache, saveProgressCache } from '../lib/progressCache';
import { getHumanReviewsForStudent } from '../firebase/teachers';
import type { HumanReview } from '../types';
import { ProgressSection } from '../components/ui/ProgressSection';
import { StatusRail } from '../components/dashboard/StatusRail';
import { NextStepCard } from '../components/dashboard/NextStepCard';
import { ShortcutKeys } from '../components/shortcuts/ShortcutKeys';
import { useShortcutBindings, useShortcutHints, type ShortcutId } from '../lib/shortcuts';
import { HumanReviewRow, ReportRow } from '../components/dashboard/HistoryRows';
import { dashboardStats, hasProgress, isTask1, nextHalfBand, RECENT } from '../lib/dashboardStats';
import { profileName } from '../lib/profileInfo';
import { TelegramBotCard } from '../components/ui/TelegramBotCard';
import { doc, updateDoc } from 'firebase/firestore';
import { hasFreeReportThisWeek } from '../lib/weeklyFree';
import { PLAN_INFO, isPaidPlan as isPaidPlanFn, pdfHistoryLimit } from '../lib/plans';
import { downloadArchivedReport, listDownloadableReports } from '../lib/reportDownload';
import { useSingleRun } from '../hooks/useSingleRun';
import { db } from '../firebase/config';
import { ChevronDown, Coffee, FileText, Gift, GraduationCap, PenLine, School, Timer, X, Zap } from 'lucide-react';

// A plan's allowance renews at 00:00 UTC on its day (api/_lib/planCycle.ts).
const renewDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

// The same icon and colour each mode wears in the sidebar and on the home page.
const modes: { id: string; shortcut: ShortcutId; Icon: typeof Timer; well: string; title: string; desc: string }[] = [
  { id: 'mock', shortcut: 'openMock', Icon: Timer, well: 'bg-brand-600 text-white', title: 'Mock Exam', desc: '60 minutes · test-day conditions' },
  { id: 'practice', shortcut: 'openPractice', Icon: PenLine, well: 'bg-field-mint text-field-ink', title: 'Practice', desc: 'Plan first · no clock pressure' },
  { id: 'quick', shortcut: 'openQuick', Icon: Zap, well: 'bg-field-amber text-field-ink', title: 'Quick Write', desc: 'One task · optional timer' },
  { id: 'relax', shortcut: 'openRelax', Icon: Coffee, well: 'bg-field-lilac text-field-ink', title: 'Relax', desc: 'Your own question · no limit' },
];

const SECTION_TITLE = 'font-display text-[1.375rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)]';

// Recent analyses shown before "See more".
const RECENT_PREVIEW_COUNT = 4;

const count = new Intl.NumberFormat();

function greeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { user, profile, loading, refreshProfile } = useAuth();
  const { usage } = useUsage(user?.uid ?? null);
  const navigate = useNavigate();
  const bindings = useShortcutBindings();
  const showHints = useShortcutHints();
  // The newest 30 reports, oldest first. One download feeds the figures at the
  // top, the progress charts and the recent analyses.
  const [progress, setProgress] = useState<FeedbackReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportCount, setReportCount] = useState<number | null>(null);
  // Essays finished per day (saved PDFs), for the streak; null until loaded.
  const [activity, setActivity] = useState<Record<string, number> | null>(null);
  const [notification, setNotification] = useState<string | null>(null);
  const [humanReviews, setHumanReviews] = useState<HumanReview[]>([]);
  const [humanReviewsLoading, setHumanReviewsLoading] = useState(true);

  useEffect(() => {
    // Redirect admin/center-admin accounts away from user dashboard
    if (user?.email?.endsWith('@writeready.internal')) {
      if (localStorage.getItem('centerAdminLoggedIn') === 'true') {
        navigate('/center-admin');
      } else if (localStorage.getItem('adminLoggedIn') === 'true') {
        navigate('/admin');
      } else {
        navigate('/');
      }
      return;
    }
    if (!user?.uid) return;
    refreshProfile();
    // The chart shows the saved copy at once; the count (one read) says
    // whether it is still current (src/lib/progressCache.ts).
    const uid = user.uid;
    const saved = readProgressCache(uid);
    if (saved) {
      setProgress(saved.reports);
      setReportCount(saved.count);
      setReportsLoading(false);
    }
    countFeedbackReports(uid)
      .catch((e) => {
        console.error('Could not count feedback reports:', e);
        return null;
      })
      .then(async (count) => {
        if (count !== null) setReportCount(count);
        if (saved && count === saved.count) return;
        const reports = await getProgressReports(uid);
        setProgress(reports);
        if (count !== null) saveProgressCache(uid, count, reports);
      })
      .catch((e) => console.error('Failed to load feedback reports:', e))
      .finally(() => setReportsLoading(false));
    getActivityDays(user.uid).then(setActivity);
    getHumanReviewsForStudent(user.uid)
      .then(setHumanReviews)
      .catch((e) => console.error('Failed to load human reviews:', e))
      .finally(() => setHumanReviewsLoading(false));
  // refreshProfile isn't memoized in AuthContext; including it would re-run
  // this effect (and re-fetch reports) on every auth re-render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.email, navigate]);

  useEffect(() => {
    if (profile?.notification) setNotification(profile.notification as string);
  }, [profile?.notification]);

  const dismissNotification = async () => {
    setNotification(null);
    if (user?.uid) {
      await updateDoc(doc(db, 'users', user.uid), { notification: '' }).catch(() => {});
    }
  };

  const isPaidPlan = isPaidPlanFn(profile?.plan);
  const isPro = isPaidPlan;
  const profileAny = profile as unknown as Record<string, unknown> | null;
  const centerName = profileAny?.centerName as string | undefined;
  const centerId = profileAny?.centerId as string | undefined;
  const subscriptionExpiresAt = profileAny?.subscriptionExpiresAt as string | null | undefined;
  const isStudent = !!(centerId && centerName);
  // `profile.plan` is already the plan after expiry, so a learning-center
  // student whose center's contract has ended reads as free here — they get
  // the same weekly free report as anyone else until the center renews.
  const centerPlanEnded = isStudent && !isPaidPlan;
  const bonusAnalyses = profile?.bonusAnalyses ?? 0;
  const freeReportAvailable = hasFreeReportThisWeek(profile?.freeUsage);
  const usedCount = usage?.count ?? 0;
  const usageLimit = usage?.limit ?? 0;
  const usagePct = usageLimit > 0 ? Math.min(100, (usedCount / usageLimit) * 100) : 0;
  const remaining = usageLimit - usedCount;

  const planName = PLAN_INFO[profile?.plan ?? 'free'].label;
  const onFreePlan = !isPaidPlan && (!isStudent || centerPlanEnded);

  // The account is still being read: the plan, the name and the allowance are not known yet, so those parts
  // show placeholders instead of the free-plan version that would flash and then change.
  const pending = loading || (!!user && !profile);
  const statsLoading = reportsLoading || activity === null;
  const stats = useMemo(
    () => (statsLoading ? null : dashboardStats(progress, new Date(), activity ?? {})),
    [progress, activity, statsLoading],
  );
  // Newest first, as the Recent Analyses cards list them. One row shows
  // until the student asks for the rest.
  const reports = useMemo(() => [...progress].reverse(), [progress]);
  const [showAllReports, setShowAllReports] = useState(false);
  // The student can fold the history away once they know it.
  const [recentOpen, setRecentOpen] = useState(true);
  const [humanOpen, setHumanOpen] = useState(true);
  // A recent report is Task 1, so the first criterion reads Task Achievement, not Task Response.
  const anyTask1 = progress.slice(-RECENT).some((r) => isTask1(r.taskType));
  const visibleReports = showAllReports ? reports : reports.slice(0, RECENT_PREVIEW_COUNT);

  // Which recent reports can still be downloaded as a PDF: the newest 10 on
  // Premium, 3 on the other paid plans (api/_lib/reportArchive.ts).
  const pdfLimit = pdfHistoryLimit(profile?.plan ?? 'free');
  const [downloadable, setDownloadable] = useState<Set<string>>(new Set());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const { run: runDownload } = useSingleRun();
  useEffect(() => {
    if (!user || pdfLimit === 0) return;
    listDownloadableReports(user)
      .then((ids) => setDownloadable(new Set(ids)))
      .catch((e) => console.error('Could not list downloadable reports:', e));
  }, [user, pdfLimit, progress]);
  const downloadReport = (reportId: string) => user && runDownload(async () => {
    setDownloadingId(reportId);
    setDownloadError(null);
    try {
      await downloadArchivedReport(user, reportId);
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : 'Could not download the report.');
    } finally {
      setDownloadingId(null);
    }
  });

  // Signed-out visitors belong on the landing page, not an empty dashboard.
  // After every hook above, so the hook count never changes between renders.
  if (!loading && !user) return <Navigate to="/" replace />;

  const firstName = user ? profileName(user, profile).split(' ')[0] : '';
  const band = stats?.currentBand ?? null;
  const toNext = band === null ? null : nextHalfBand(band);
  const summary = statsLoading
    ? 'Pick a mode and start writing.'
    : band === null
      ? 'Write your first essay to get a band estimate.'
      : `${toNext ? `You are ${toNext.toGo.toFixed(1)} from band ${toNext.next.toFixed(1)}. ` : 'You are at band 9, the top of the scale. '}${
          stats?.wroteToday ? 'You have written today.' : 'You have not written today yet.'
        }`;

  const showQuota = isPro || bonusAnalyses > 0 || onFreePlan;

  return (
    <AppShell>
      <div className="py-8 sm:py-10">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="grid gap-x-8 gap-y-10 xl:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-rows-[auto_1fr]">

            {/* What to do: the greeting and the four writing modes */}
            <section aria-labelledby="dashboard-title" className="min-w-0 xl:col-start-1">
              {/* Bonus notification banner — hide for paid users */}
              {notification && !isPaidPlan && (
                <div role="status" aria-live="polite" className="mb-6 flex items-center gap-3 rounded-3xl bg-field-amber px-5 py-4 text-field-ink">
                  <Gift className="size-5 shrink-0" aria-hidden="true" />
                  <p className="flex-1 text-sm font-medium leading-relaxed">{notification}</p>
                  <button
                    onClick={dismissNotification}
                    className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border-none bg-transparent text-field-ink transition-colors hover:bg-field-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-field-ink"
                    aria-label="Dismiss"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className="gs-db-welcome">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h1 id="dashboard-title" className="break-words font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.125rem]">
                    {pending ? <><span className="sr-only">Dashboard</span><Skeleton className="h-9 w-64 max-w-full" /></> : user && profile ? <>{greeting()}, <span className="font-accent text-brand-600 dark:text-brand-400">{firstName}</span></> : 'Dashboard'}
                  </h1>
                </div>
                {pending || statsLoading ? <Skeleton className="mt-3 h-4 w-80 max-w-full" /> : <p className="mt-1.5 text-[0.9375rem] text-[var(--text-secondary)]">{summary}</p>}
              </div>

              {!pending && <NextStepCard stats={stats} loading={statsLoading} anyTask1={anyTask1} className="mt-6" />}

              <h2 className="sr-only">Choose a practice mode</h2>
              <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {modes.map((m) => {
                  const key = bindings[m.shortcut];
                  return (
                    <Link
                      key={m.id}
                      to={`/writing/${m.id}`}
                      onClick={() => announceOpening(`/writing/${m.id}`)}
                      className="gs-db-mode-card group flex cursor-pointer flex-col gap-4 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 no-underline transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-[var(--ink-blue)] hover:shadow-[var(--shadow-md)] focus-visible:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)] motion-reduce:hover:translate-y-0 motion-reduce:focus-visible:translate-y-0"
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${m.well}`}>
                          <m.Icon className="size-5" aria-hidden="true" />
                        </span>
                        {key && showHints && (
                          <span className="hidden sm:inline-flex" aria-hidden="true">
                            <ShortcutKeys code={key} compact />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-display text-base font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">{m.title}</span>
                        <span className="mt-0.5 block text-[0.8125rem] leading-snug text-[var(--text-secondary)]">{m.desc}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* Where you stand: below 1280px this flows between the modes and the history */}
            <StatusRail
              stats={stats}
              loading={statsLoading}
              totalReports={reportCount ?? progress.length}
              showAnalytics={hasProgress(progress)}
              className="db-rail xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:self-start xl:[@media(min-height:820px)]:sticky xl:[@media(min-height:820px)]:top-8"
            >
              {/* Learning Center student info card */}
              {isStudent && (
                <Card className="gs-db-quota rounded-3xl border-transparent bg-field-mint p-5 text-field-ink shadow-none">
                  <div className="flex items-center gap-3">
                    <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--bg-card)] text-[var(--text-primary)]">
                      <School className="size-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-field-ink/80">Learning center student</p>
                      <p className="truncate font-display text-base font-extrabold leading-tight text-field-ink">{centerName}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-mono text-xl font-semibold tabular-nums text-field-ink">{usedCount}/{usageLimit}</div>
                      <div className="text-[0.6875rem] text-field-ink/75">used</div>
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-field-ink/80">
                    {centerPlanEnded ? (
                      "Your center's plan has ended. You're on the free plan until it renews."
                    ) : (
                      <>
                        <span className="font-semibold text-field-ink">{planName}</span> plan ·{' '}
                        <span className="font-semibold text-field-ink">{remaining}</span> analyses remaining this month
                      </>
                    )}
                    {subscriptionExpiresAt && (
                      <>
                        {' '}· {centerPlanEnded ? 'ended' : 'access until'}{' '}
                        {new Date(subscriptionExpiresAt).toLocaleDateString(navigator.language, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </>
                    )}
                  </p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-field-ink/15">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${usagePct >= 85 ? 'bg-red-500' : 'bg-field-ink'}`}
                      style={{ width: `${usagePct}%` }}
                    />
                  </div>
                </Card>
              )}

              {/* Allowance */}
              {pending && (
                <Card aria-hidden="true" className="rounded-3xl p-5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="mt-4 h-2 w-full" />
                  <Skeleton className="mt-3 h-3 w-48" />
                </Card>
              )}
              {!pending && showQuota && (
                <Card className="gs-db-quota rounded-3xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {isPro ? `${planName} · AI analyses` : 'Free weekly analysis'}
                    </h2>
                    {isPro && (
                      <span className={`font-mono text-sm font-medium tabular-nums ${usagePct >= 85 ? 'text-red-500' : 'text-brand-600 dark:text-brand-400'}`}>
                        {count.format(usedCount)} / {count.format(usageLimit)}
                      </span>
                    )}
                    {onFreePlan && (
                      <Badge variant={freeReportAvailable ? 'success' : 'secondary'}>
                        {freeReportAvailable ? 'Available' : 'Used · resets Monday'}
                      </Badge>
                    )}
                  </div>
                  {isPro && (
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--border-color)] dark:bg-[var(--border-strong)]">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${usagePct >= 85 ? 'bg-red-500' : 'bg-brand-600 dark:bg-brand-400'}`}
                        style={{ width: `${usagePct}%` }}
                      />
                    </div>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {isPro ? (
                        <>
                          {count.format(Math.max(0, remaining))} remaining
                          {usage?.renewsAt && <> · renews {renewDay.format(usage.renewsAt)}</>}
                        </>
                      ) : (
                        <>
                          One report a week, one essay each.{' '}
                          <Link to="/pricing" className="font-semibold text-brand-600 no-underline hover:underline dark:text-brand-400">See plans</Link>
                        </>
                      )}
                    </p>
                    {bonusAnalyses > 0 && (
                      <Badge variant="warning" className="gap-1"><Gift className="size-3.5" aria-hidden="true" />+{bonusAnalyses} bonus</Badge>
                    )}
                  </div>
                </Card>
              )}

              <TelegramBotCard paidPlan={isPaidPlan} compact />
            </StatusRail>

            {/* What you have done: history, teacher reviews, progress */}
            <div className="min-w-0 xl:col-start-1">

              {/* Until the plan is known: the shape of the history, not the free-plan page */}
              {pending && (
                <section aria-hidden="true" className="mb-10">
                  <Skeleton className="mb-4 h-6 w-44" />
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-[88px] animate-pulse rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] motion-reduce:animate-none" />
                    ))}
                  </div>
                </section>
              )}

              {/* Recent Analyses */}
              {!pending && isPro && (
                <section aria-labelledby="recent-title" className="gs-db-history mb-10">
                  <div className="mb-4 flex items-baseline justify-between gap-3">
                    <h2 id="recent-title" className={SECTION_TITLE}>
                      <button
                        type="button"
                        onClick={() => setRecentOpen((v) => !v)}
                        aria-expanded={recentOpen}
                        aria-controls="recent-body"
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent p-0 font-[inherit] text-[inherit] tracking-[inherit] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      >
                        Recent analyses
                        <ChevronDown className={`size-5 text-[var(--text-secondary)] transition-transform ${recentOpen ? '' : '-rotate-90'} motion-reduce:transition-none`} aria-hidden="true" />
                      </button>
                    </h2>
                    {reports.length > 0 && (
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        {showAllReports ? `Last ${reports.length} sessions` : `${visibleReports.length} of ${reports.length}`}
                      </span>
                    )}
                  </div>
                  <div id="recent-body" hidden={!recentOpen}>
                  {pdfLimit > 0 && (
                    <p className="-mt-2 mb-4 text-xs text-[var(--text-secondary)]">
                      You can download your last {pdfLimit} reports as PDFs. Each new report replaces the oldest one.
                    </p>
                  )}
                  {downloadError && (
                    <p role="alert" className="-mt-2 mb-4 text-xs text-red-600 dark:text-red-400">{downloadError}</p>
                  )}

                  {reportsLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-[88px] animate-pulse rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] motion-reduce:animate-none" />
                      ))}
                    </div>
                  ) : reports.length === 0 ? (
                    <Card className="rounded-3xl px-8 py-10 text-center">
                      <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-field-lilac text-field-ink">
                        <FileText className="size-6" aria-hidden="true" />
                      </span>
                      <p className="mb-1 font-semibold text-[var(--text-primary)]">No analyses yet</p>
                      <p className="text-sm text-[var(--text-secondary)]">Submit an essay and get AI feedback to see your progress here.</p>
                    </Card>
                  ) : (
                    <Card className="overflow-hidden rounded-3xl">
                      <ul className="divide-y divide-[var(--border-color)]">
                        {visibleReports.map((r) => (
                          <ReportRow
                            key={r.id}
                            report={r}
                            canDownload={downloadable.has(r.id)}
                            downloading={downloadingId === r.id}
                            downloadsBusy={downloadingId !== null}
                            onDownload={downloadReport}
                          />
                        ))}
                      </ul>
                    </Card>
                  )}

                  {!reportsLoading && reports.length > RECENT_PREVIEW_COUNT && (
                    <div className="mt-4 flex justify-center">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowAllReports((v) => !v)}
                        aria-expanded={showAllReports}
                      >
                        {showAllReports ? 'Show less' : `See more (${reports.length - RECENT_PREVIEW_COUNT})`}
                      </Button>
                    </div>
                  )}
                  </div>
                </section>
              )}

              {/* Human Check */}
              {!pending && isPro && (
                <section id="gs-db-history" aria-labelledby="human-title" className="mb-10">
                  <div className="mb-4 flex items-baseline justify-between gap-3">
                    <h2 id="human-title" className={SECTION_TITLE}>
                      <button
                        type="button"
                        onClick={() => setHumanOpen((v) => !v)}
                        aria-expanded={humanOpen}
                        aria-controls="human-body"
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent p-0 font-[inherit] text-[inherit] tracking-[inherit] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      >
                        Human Check
                        <ChevronDown className={`size-5 text-[var(--text-secondary)] transition-transform ${humanOpen ? '' : '-rotate-90'} motion-reduce:transition-none`} aria-hidden="true" />
                      </button>
                    </h2>
                    <span className="text-xs font-medium text-[var(--text-secondary)]">Teacher reviews</span>
                  </div>

                  <div id="human-body" hidden={!humanOpen}>
                  {humanReviewsLoading ? (
                    <div className="h-[72px] animate-pulse rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] motion-reduce:animate-none" />
                  ) : humanReviews.length === 0 ? (
                    <Card className="rounded-3xl px-8 py-10 text-center">
                      <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-field-mint text-field-ink">
                        <GraduationCap className="size-6" aria-hidden="true" />
                      </span>
                      <p className="mb-1 font-semibold text-[var(--text-primary)]">No teacher reviews yet</p>
                      <p className="text-sm text-[var(--text-secondary)]">Tap "Human Check" after submitting an essay to get real feedback from a teacher.</p>
                    </Card>
                  ) : (
                    <Card className="overflow-hidden rounded-3xl">
                      <ul className="divide-y divide-[var(--border-color)]">
                        {humanReviews.map((r) => (
                          <HumanReviewRow key={r.id} review={r} />
                        ))}
                      </ul>
                    </Card>
                  )}
                  </div>
                </section>
              )}

              {/* Progress Section */}
              {user?.uid && <ProgressSection reports={progress} loading={reportsLoading} />}

              {!pending && !isPro && (
                <div className="gs-db-upsell flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-brand-600 p-7 sm:p-9">
                  <div>
                    <h3 className="mb-1.5 font-display text-2xl font-extrabold tracking-[-0.02em] text-white">
                      Unlock AI Feedback
                    </h3>
                    <p className="m-0 max-w-[52ch] text-[0.9375rem] leading-relaxed text-white/85">
                      Get sentence-level corrections, vocabulary upgrades, and a band score estimate.
                    </p>
                  </div>
                  <Link
                    to="/pricing"
                    className="inline-flex h-12 shrink-0 items-center rounded-full bg-white px-6 text-[0.9375rem] font-bold text-brand-700 no-underline transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600 motion-reduce:hover:translate-y-0"
                  >
                    Upgrade Plan
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
