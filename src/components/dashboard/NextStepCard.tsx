import { Link } from 'react-router';
import { Play, Target } from 'lucide-react';
import { useLatestReport } from '@/lib/latestReports';
import { useAuth } from '@/hooks/useAuth';
import { isPaidPlan } from '@/lib/plans';
import type { Criterion } from '@shared/bandScore';
import { nextHalfBand, type DashboardStats } from '../../lib/dashboardStats';
import { criterionLabel } from './EstimatedBandCard';
import { oneDecimal } from './ds';

// "Your next best step": the one thing to do next, found from the student's
// own reports. It names the lowest criterion and sends them to write: a first
// essay, and any essay on the free plan, goes to Quick write (one task, which
// the free report covers); a paid plan goes on to Practice, where they plan
// first with no clock (Practice is for paid plans).

const TIPS: Record<Criterion, string> = {
  taskAchievement: 'Give every idea a specific example and say what happened because of it.',
  coherenceCohesion: 'Give each paragraph one clear main idea, and vary your linking words instead of repeating the same few.',
  lexicalResource: 'Swap general words (good, big, thing) for precise ones, and check each new word in a sentence before you submit.',
  grammaticalRangeAccuracy: 'Check every verb against its subject before you submit, then add a few complex sentences you can write correctly.',
};

/** Essays a week the site suggests: enough to see a trend without rushing. */
export const WEEKLY_GOAL = 3;

/** Essays since Monday, from the last-14-days activity. */
function essaysThisWeek(stats: DashboardStats | null): number {
  if (!stats) return 0;
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  return stats.days.filter((d) => d.date >= monday).reduce((n, d) => n + d.count, 0);
}

export function NextStepCard({ stats, anyTask1 }: { stats: DashboardStats | null; anyTask1: boolean }) {
  const { user, profile } = useAuth();
  const paid = isPaidPlan(profile?.plan);
  const newest = useLatestReport(user?.uid);

  const weakest = stats?.weakest ?? null;
  const band = stats?.currentBand ?? null;

  let title: string;
  let body: string;
  if (band === null) {
    title = 'Write your first essay';
    body = 'Quick write gives you one IELTS task. Send it and you get your band and the criterion to work on first.';
  } else if (weakest) {
    // Up to the next overall band, or half a band if it is already there.
    const next = nextHalfBand(band)?.next ?? 9;
    const to = Math.min(9, next > weakest.average ? next : weakest.average + 0.5);
    title = `Lift ${criterionLabel(weakest.criterion, anyTask1).name} from ${oneDecimal(weakest.average)} to ${oneDecimal(to)}`;
    body = TIPS[weakest.criterion];
  } else {
    title = `Your four criteria are level at ${oneDecimal(band)}`;
    body = 'Nothing holds you back more than the rest. Write a new essay and check where it moves.';
  }

  const done = essaysThisWeek(stats);

  return (
    <section data-tour="next" aria-labelledby="next-step-title" className="gs-db-stat flex flex-col gap-[16px] rounded-[16px] bg-ds-hero p-[24px] text-white">
      <p className="m-0 flex items-center gap-[8px] text-[13px] font-semibold text-[#D9D5FF]">
        <Target className="size-[18px] text-ds-lime" strokeWidth={2.5} aria-hidden="true" />
        Your next best step
      </p>
      <h2 id="next-step-title" className="m-0 text-pretty font-display text-[24px] font-extrabold leading-[1.2] tracking-[-0.02em]">
        {title}
      </h2>
      <p className="m-0 text-pretty text-[15px] leading-[1.55] text-[#E6E3FF]">{body}</p>
      <div className="mt-[4px] flex flex-wrap gap-[8px]">
        <Link
          to={band !== null && paid ? '/writing/practice' : '/writing/quick'}
          className="inline-flex h-[42px] items-center gap-[6px] rounded-[10px] bg-ds-lime px-[16px] text-[14px] font-bold text-[#14142B] no-underline transition-colors hover:bg-ds-lime-hover hover:text-[#14142B] hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Play className="size-[18px] fill-current" aria-hidden="true" />
          {band === null ? 'Start your first essay' : paid ? 'Start a Practice essay' : 'Start a Quick write'}
        </Link>
        {newest && (
          <Link
            to={`/feedback/${newest.id}`}
            className="inline-flex h-[42px] items-center rounded-[10px] border border-white/35 px-[16px] text-[14px] font-semibold text-white no-underline transition-colors hover:bg-white/10 hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            See my mistakes
          </Link>
        )}
      </div>
      <div className="mt-auto flex flex-col gap-[10px] rounded-[12px] bg-white/10 px-[16px] py-[14px]">
        <div className="flex justify-between text-[13px]">
          <span className="font-semibold">This week's goal</span>
          <span><b className="font-bold">{done}</b> of {WEEKLY_GOAL} essays</span>
        </div>
        <div
          role="meter"
          aria-label={`${done} of ${WEEKLY_GOAL} essays this week`}
          aria-valuemin={0}
          aria-valuemax={WEEKLY_GOAL}
          aria-valuenow={Math.min(done, WEEKLY_GOAL)}
          className="grid grid-cols-3 gap-[6px]"
        >
          {Array.from({ length: WEEKLY_GOAL }, (_, i) => (
            <div key={i} className={`h-[6px] rounded-full ${i < done ? 'bg-ds-lime' : 'bg-white/25'}`} />
          ))}
        </div>
      </div>
    </section>
  );
}
