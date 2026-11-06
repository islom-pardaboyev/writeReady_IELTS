import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { ShortcutKeys } from '../shortcuts/ShortcutKeys';
import { useShortcutBindings } from '@/lib/shortcuts';
import { useLatestReport } from '@/lib/latestReports';
import { useAuth } from '@/hooks/useAuth';
import type { Criterion } from '@shared/bandScore';
import type { DashboardStats } from '../../lib/dashboardStats';

// "Your next best step": the one thing to do next, found from the student's
// own reports. It names the lowest criterion and sends them to Practice, where
// they plan first with no clock. It never picks a question for them, because
// the site cannot know a good one: Practice does that.

const TIPS: Record<Criterion, string> = {
  taskAchievement: 'Give every idea a specific example and say what happened because of it. In Practice you plan first, with no clock.',
  coherenceCohesion: 'Give each paragraph one clear main idea, and vary your linking words instead of repeating the same few.',
  lexicalResource: 'Swap general words (good, big, thing) for precise ones. Practice mode gives you time to look for them.',
  grammaticalRangeAccuracy: 'Check every verb against its subject before you submit, then add a few complex sentences you can write correctly.',
};

function criterionName(c: Criterion, anyTask1: boolean): string {
  // Task Response is Task 2's name for it; once a Task 1 is in the mix it is Task Achievement.
  if (c === 'taskAchievement') return anyTask1 ? 'Task Achievement' : 'Task Response';
  if (c === 'coherenceCohesion') return 'Coherence and Cohesion';
  if (c === 'lexicalResource') return 'Lexical Resource';
  return 'Grammatical Range and Accuracy';
}

export function NextStepCard({
  stats,
  loading,
  anyTask1,
  className = '',
}: {
  stats: DashboardStats | null;
  loading: boolean;
  /** A recent report is Task 1, so the first criterion reads Task Achievement. */
  anyTask1: boolean;
  className?: string;
}) {
  const bindings = useShortcutBindings();
  const { user } = useAuth();
  const newest = useLatestReport(user?.uid);
  const practiceKey = bindings.openPractice;

  if (loading) {
    return (
      <section aria-hidden="true" className={`h-[168px] animate-pulse rounded-3xl bg-brand-600/80 motion-reduce:animate-none ${className}`} />
    );
  }

  const weakest = stats?.weakest ?? null;
  const band = stats?.currentBand ?? null;

  let title: string;
  let body: string;
  if (band === null) {
    title = 'Write your first essay';
    body = 'You get a band estimate and the criterion to work on first. Practice mode lets you plan before you write, with no clock.';
  } else if (weakest) {
    title = `${criterionName(weakest.criterion, anyTask1)} is your lowest score at ${weakest.average.toFixed(1)}`;
    body = TIPS[weakest.criterion];
  } else {
    title = `Your four criteria are level at ${band.toFixed(1)}`;
    body = 'Nothing holds you back more than the rest. Write a new essay and check where it moves.';
  }

  return (
    <section
      aria-labelledby="next-step-title"
      className={`flex flex-wrap items-center justify-between gap-x-8 gap-y-5 rounded-3xl bg-brand-600 p-6 text-white sm:p-7 ${className}`}
    >
      <div className="min-w-0 flex-1 basis-72">
        <p className="text-sm font-semibold text-white/85">Your next best step</p>
        <h2 id="next-step-title" className="mt-1.5 font-display text-[1.375rem] font-extrabold leading-tight tracking-[-0.02em] sm:text-[1.75rem]">
          {title}
        </h2>
        <p className="mt-2 max-w-[60ch] text-[0.9375rem] leading-relaxed text-white/90">{body}</p>
      </div>
      <div className="flex shrink-0 flex-col items-stretch gap-2">
        <Link
          to="/writing/practice"
          className="inline-flex h-12 shrink-0 items-center gap-3 rounded-full bg-[var(--lime)] px-6 text-[0.9375rem] font-bold text-[#0f172a] no-underline transition-[transform,background-color] duration-150 hover:-translate-y-0.5 hover:bg-[var(--lime-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600 motion-reduce:hover:translate-y-0"
        >
          Start practice
          {practiceKey ? (
            <span className="hidden opacity-70 md:inline-flex" aria-hidden="true">
              <ShortcutKeys code={practiceKey} compact />
            </span>
          ) : (
            <ArrowRight className="size-4" aria-hidden="true" />
          )}
        </Link>
        {newest && (
          <Link
            to={`/feedback/${newest.id}`}
            className="inline-flex h-9 items-center justify-center rounded-full border border-white/40 px-4 text-[0.8125rem] font-semibold text-white no-underline transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            See why
          </Link>
        )}
      </div>
    </section>
  );
}
