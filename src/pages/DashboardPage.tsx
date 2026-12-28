import writeArt from '@/assets/people/write.svg';
import { useMemo, useEffect, useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router';
import { Plus, Sparkles } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useUsage } from '../hooks/useUsage';
import { targetBandValue } from '../lib/studyGoal';
import { AppShell } from '../components/layout/AppShell';
import { Skeleton } from '../components/ui/Skeleton';
import { SkeletonSwap } from '../components/ui/SkeletonSwap';
import { countFeedbackReports, getActivityDays, getProgressReports, type FeedbackReport } from '../firebase/firestore';
import { readProgressCache, saveProgressCache } from '../lib/progressCache';
import { EstimatedBandCard } from '../components/dashboard/EstimatedBandCard';
import { NextStepCard } from '../components/dashboard/NextStepCard';
import { ExamCountdown } from '../components/dashboard/ExamCountdown';
import { ModeCards } from '../components/dashboard/ModeCards';
import { ReportsTable } from '../components/dashboard/ReportsTable';
import { ActivityCard, CenterCard } from '../components/dashboard/SideCards';
import { BandTrendChart } from '../components/dashboard/BandTrendChart';
import { HumanReviewsCard } from '../components/dashboard/HumanReviewsCard';
import { DS_CARD, DS_H3, oneDecimal } from '../components/dashboard/ds';
import { InlineState, STATE_ACTION } from '../components/ui/InlineState';
import { toggleAssistant } from '../lib/shortcuts';
import { dashboardStats, hasProgress, isTask1, nextHalfBand, RECENT } from '../lib/dashboardStats';
import { profileName } from '../lib/profileInfo';
import { TelegramBotCard } from '../components/ui/TelegramBotCard';
import { NotificationBell } from '../components/ui/NotificationBell';
import { freeReportBackOn, hasFreeReport } from '../lib/freeAllowance';
import { PLAN_INFO, isPaidPlan as isPaidPlanFn, pdfHistoryLimit } from '../lib/plans';
import { downloadArchivedReport, listDownloadableReports } from '../lib/reportDownload';
import { useSingleRun } from '../hooks/useSingleRun';
import { ExamTour } from '../components/writing/exam/ExamTour';
import { shouldShowTour } from '../lib/examTour';
import { UnfinishedWorkModal } from '../components/dashboard/UnfinishedWorkModal';

const todayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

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
  // First visit: a short guide over the dashboard (src/components/writing/exam/ExamTour.tsx).
  const [tourOpen, setTourOpen] = useState(() => shouldShowTour('dashboard'));
  // The newest 30 reports, oldest first. One download feeds the figures at the
  // top, the progress charts and the recent analyses.
  const [progress, setProgress] = useState<FeedbackReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportCount, setReportCount] = useState<number | null>(null);
  // Set when the reports could not be read and there is no saved copy to show; `attempt` reads them again.
  const [reportsFailed, setReportsFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Essays finished per day (saved PDFs), for the streak; null until loaded.
  const [activity, setActivity] = useState<Record<string, number> | null>(null);
  const [activityFailed, setActivityFailed] = useState(false);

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
    refreshProfile().catch((e) => console.error('Could not refresh the profile:', e));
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
      .then(() => setReportsFailed(false))
      .catch((e) => {
        console.error('Failed to load feedback reports:', e);
        if (!saved) setReportsFailed(true);
      })
      .finally(() => setReportsLoading(false));
    getActivityDays(user.uid)
      .then((days) => { setActivity(days); setActivityFailed(false); })
      .catch((e) => {
        console.error('Failed to load activity:', e);
        setActivityFailed(true);
      });
  // refreshProfile isn't memoized in AuthContext; including it would re-run
  // this effect (and re-fetch reports) on every auth re-render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.email, navigate, attempt]);

  const isPaidPlan = isPaidPlanFn(profile?.plan);
  const isPro = isPaidPlan;
  const profileAny = profile as unknown as Record<string, unknown> | null;
  const centerName = profileAny?.centerName as string | undefined;
  const centerId = profileAny?.centerId as string | undefined;
  const subscriptionExpiresAt = profileAny?.subscriptionExpiresAt as string | null | undefined;
  const isStudent = !!(centerId && centerName);
  // `profile.plan` is already the plan after expiry, so a learning-center
  // student whose center's contract has ended reads as free here — they get
  // the same free report as anyone else until the center renews.
  const centerPlanEnded = isStudent && !isPaidPlan;
  const freeReportAvailable = hasFreeReport(profile?.freeUsage);
  const usedCount = usage?.count ?? 0;
  const usageLimit = usage?.limit ?? 0;

  const planName = PLAN_INFO[profile?.plan ?? 'free'].label;
  const onFreePlan = !isPaidPlan && (!isStudent || centerPlanEnded);

  // The account is still being read: the plan, the name and the allowance are not known yet, so those parts
  // show placeholders instead of the free-plan version that would flash and then change.
  const pending = loading || (!!user && !profile);
  const statsLoading = reportsLoading || (activity === null && !activityFailed);
  const stats = useMemo(
    () => (statsLoading ? null : dashboardStats(progress, new Date(), activity ?? {})),
    [progress, activity, statsLoading],
  );
  // Newest first, as the Recent Analyses cards list them. One row shows
  // until the student asks for the rest.
  const reports = useMemo(() => [...progress].reverse(), [progress]);
  // A recent report is Task 1, so the first criterion reads Task Achievement, not Task Response.
  const anyTask1 = progress.slice(-RECENT).some((r) => isTask1(r.taskType));

  // Which recent reports can still be downloaded as a PDF: the newest 10 on
  // Premium, 3 on the other paid plans, 1 on Free (api/_lib/reportArchive.ts).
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
  const next = band === null ? null : nextHalfBand(band);
  // The band the student said they need (/welcome); without one, the next half band.
  const goalBand = profile?.goal?.band ?? null;
  const target = goalBand
    ? { band: targetBandValue(goalBand), label: 'Your target' }
    : next ? { band: next.next, label: 'Next band' } : null;
  const toTarget = goalBand && band !== null ? targetBandValue(goalBand) - band : null;

  return (
    <AppShell>
      <div className="min-h-screen bg-ds-bg px-4 leading-[normal] pb-[48px] pt-[24px] sm:px-[32px] sm:pt-[28px]">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-[20px]">

          <header className="gs-db-welcome flex flex-wrap items-center justify-between gap-[20px] rounded-[28px] bg-field-lilac p-[20px] text-field-ink sm:rounded-[32px] sm:p-[28px]">
            <div className="min-w-0 flex-[1_1_360px]">
              <div className="text-[13px] font-medium text-field-ink/75">{todayLabel.format(new Date())}</div>
              <h1 id="dashboard-title" className="m-0 mt-[4px] break-words font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em] text-field-ink sm:text-[40px]">
                <SkeletonSwap
                  as="span"
                  loading={pending}
                  skeleton={<><span className="sr-only">Dashboard</span><Skeleton className="h-9 w-64 max-w-full" /></>}
                >
                  {user && profile ? (
                    <>{greeting()}, <span className="font-accent text-[1.1em] tracking-normal text-ds-primary-text">{firstName}</span></>
                  ) : 'Dashboard'}
                </SkeletonSwap>
              </h1>
              {!reportsFailed && <SkeletonSwap loading={pending || statsLoading} skeleton={<Skeleton className="mt-3 h-4 w-80 max-w-full" />}>
                <p className="m-0 mt-[8px] text-[15px] text-field-ink/80">
                  {band === null ? (
                    goalBand ? `Write your first essay to see how far you are from band ${goalBand}. ` : 'Write your first essay to get a band estimate. '
                  ) : goalBand && toTarget !== null ? (
                    toTarget > 0
                      ? <>You're <b className="font-bold text-field-ink">{oneDecimal(toTarget)}</b> away from your target, band {goalBand}. </>
                      : <>You're at your target, band {goalBand}. </>
                  ) : next ? (
                    <>You're <b className="font-bold text-field-ink">{oneDecimal(next.toGo)}</b> away from band {oneDecimal(next.next)}. </>
                  ) : 'You are at band 9, the top of the scale. '}
                  {band !== null && (stats?.wroteToday ? 'You have written today.' : 'One essay today keeps your week on track.')}
                </p>
              </SkeletonSwap>}
              <div className="mt-[14px] flex items-center gap-[8px]">
                {/* On a phone the sidebar is closed, so the bell is here too. */}
                <div className="md:hidden"><NotificationBell side="bottom" align="end" /></div>
                <button
                  type="button"
                  data-tour="ask-ai"
                  onClick={() => toggleAssistant()}
                  className="flex h-[40px] cursor-pointer items-center gap-[6px] rounded-[10px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[14px] font-semibold text-ds-ink-2 transition-colors hover:border-ds-border-hover focus-ring-ds"
                >
                  <Sparkles className="size-[18px] text-ds-relax" aria-hidden="true" />Ask AI
                </button>
                <Link
                  to="/writing/practice"
                  data-tour="new-essay"
                  className="flex h-[40px] items-center gap-[6px] rounded-[10px] bg-ds-primary px-[16px] text-[14px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover hover:text-white hover:no-underline focus-ring-ds focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg"
                >
                  <Plus className="size-[18px]" aria-hidden="true" />New essay
                </Link>
              </div>
            </div>
            <img
              src={writeArt}
              alt=""
              aria-hidden="true"
              className="-mb-[28px] hidden h-[156px] w-auto self-end xl:block dark:drop-shadow-[0_0_2px_rgb(255_255_255/0.85)]"
            />
            {user && !pending && profile && (
              <div className="w-full rounded-[22px] bg-ds-surface p-[18px] text-ds-ink sm:w-auto">
                <ExamCountdown uid={user.uid} goal={profile.goal} onSaved={refreshProfile} />
              </div>
            )}
          </header>

          {reportsFailed && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-[14px] rounded-[22px] bg-field-amber p-[20px] text-field-ink">
              <div className="min-w-0 flex-[1_1_280px]">
                <h2 className="m-0 font-display text-[20px] font-extrabold tracking-[-0.02em]">Your reports did not load</h2>
                <p className="m-0 mt-[4px] text-[14px] text-field-ink/80">Your essays are safe. Check your internet and try again.</p>
              </div>
              <button
                type="button"
                onClick={() => { setReportsFailed(false); setReportsLoading(true); setAttempt((n) => n + 1); }}
                className="h-[42px] cursor-pointer rounded-[10px] border-0 bg-[#14132b] px-[18px] font-[inherit] text-[14px] font-bold text-white focus-ring-ds focus-visible:ring-offset-2"
              >
                Try again
              </button>
            </div>
          )}

          {/* Row A: the band and the next step */}
          {!reportsFailed && <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] gap-[20px]">
            <EstimatedBandCard stats={stats} loading={statsLoading} target={target} anyTask1={anyTask1} />
            <SkeletonSwap
              stretch
              loading={statsLoading}
              skeleton={<section aria-hidden="true" className="min-h-[320px] animate-pulse rounded-[22px] bg-ds-hero/80 motion-reduce:animate-none" />}
            >
              <NextStepCard stats={stats} anyTask1={anyTask1} />
            </SkeletonSwap>
          </div>}

          {/* Row B: the four modes */}
          <ModeCards />

          {/* Row C: the reports, and the side column */}
          <div className="flex flex-wrap items-start gap-[20px]">
            {!reportsFailed && <SkeletonSwap
              className="min-w-0 flex-[2_1_560px]"
              loading={pending}
              skeleton={<div aria-hidden="true" className={`h-[420px] animate-pulse motion-reduce:animate-none ${DS_CARD}`} />}
            >
            {isPro || downloadable.size > 0 ? (
              <ReportsTable
                reports={reports}
                total={reportCount ?? progress.length}
                loading={reportsLoading}
                pdfLimit={pdfLimit}
                downloadable={downloadable}
                downloadingId={downloadingId}
                downloadError={downloadError}
                onDownload={downloadReport}
              />
            ) : (
              <section data-tour="reports" aria-labelledby="upsell-title" className={`gs-db-stat flex min-w-0 flex-[2_1_560px] flex-col gap-[14px] p-[24px] ${DS_CARD}`}>
                {onFreePlan && (
                  <span className={`self-start rounded-full px-[9px] py-[4px] text-[12px] font-bold ${freeReportAvailable ? 'bg-ds-success-bg text-ds-success-text' : 'bg-ds-chip text-ds-muted'}`}>
                    {freeReportAvailable ? 'Your free full report is ready' : `Free report used · next on ${freeReportBackOn(profile?.freeUsage)}`}
                  </span>
                )}
                <h2 id="upsell-title" className="m-0 font-display text-[22px] font-extrabold tracking-[-0.02em] text-ds-ink">Keep every report in one place</h2>
                <p className="m-0 max-w-[56ch] text-[15px] leading-[1.55] text-ds-muted">
                  A plan gives you more full reports every month and AI checks on your practice sentences, with your recent reports listed here.
                </p>
                <Link
                  to="/pricing"
                  className="inline-flex h-[42px] items-center self-start rounded-[10px] bg-ds-primary px-[16px] text-[14px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover hover:text-white hover:no-underline focus-ring-ds focus-visible:ring-offset-2"
                >
                  See plans
                </Link>
              </section>
            )}
            </SkeletonSwap>}

            <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-[20px]">
              {isStudent && (
                <CenterCard
                  centerName={centerName!}
                  planName={planName}
                  used={usedCount}
                  limit={usageLimit}
                  ended={centerPlanEnded}
                  expiresAt={subscriptionExpiresAt}
                />
              )}
              <ActivityCard
                stats={stats}
                loading={statsLoading}
                failed={activityFailed && activity === null}
                onRetry={() => { setActivityFailed(false); setAttempt((n) => n + 1); }}
              />
              <TelegramBotCard paidPlan={isPaidPlan} variant="dashboard" />
            </div>
          </div>

          {user && <HumanReviewsCard uid={user.uid} />}

          {/* Row D: the band trend */}
          {reportsLoading ? (
            <div aria-hidden="true" className={`h-[290px] animate-pulse motion-reduce:animate-none ${DS_CARD}`} />
          ) : hasProgress(progress) ? (
            <BandTrendChart reports={progress} target={target} />
          ) : !reportsFailed && (
            <section aria-labelledby="trend-empty-title" className={`flex flex-col gap-[14px] p-[20px] ${DS_CARD}`}>
              <h2 id="trend-empty-title" className={DS_H3}>Band trend</h2>
              <InlineState tone="empty" title="No trend yet" action={<Link to="/writing/quick" className={STATE_ACTION}>Write an essay</Link>}>
                Your band trend shows here after two checked essays.
              </InlineState>
            </section>
          )}
        </div>
      </div>
      {user && <UnfinishedWorkModal uid={user.uid} blocked={tourOpen} />}
      {tourOpen && !pending && !statsLoading && <ExamTour mode="dashboard" onDone={() => setTourOpen(false)} />}
    </AppShell>
  );
}
