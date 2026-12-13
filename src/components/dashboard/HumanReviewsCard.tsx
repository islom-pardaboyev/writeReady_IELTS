import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Clock, Download } from 'lucide-react';
import { getHumanReviewsForStudent } from '@/firebase/teachers';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import type { HumanReview } from '@/types';
import { DS_CARD } from './ds';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** The student's Human Checks: who has the essay, and whether it is back. */
export function HumanReviewsCard({ uid }: { uid: string }) {
  const enabled = useFeatureFlag('humanCheck');
  const [reviews, setReviews] = useState<HumanReview[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let off = false;
    getHumanReviewsForStudent(uid)
      .then((r) => { if (!off) setReviews(r); })
      .catch((e) => {
        console.error('Failed to load human reviews:', e);
        if (!off) setFailed(true);
      });
    return () => { off = true; };
  }, [uid]);

  // A review already paid for stays listed even while new ones are turned off.
  if (!enabled && !reviews?.length) return null;

  return (
    <section aria-labelledby="hc-title" className={`flex flex-col gap-3 p-[24px] ${DS_CARD}`}>
      <h2 id="hc-title" className="m-0 font-display text-[18px] font-extrabold text-ds-ink">Human Check</h2>
      {failed ? (
        <p className="m-0 text-[14px] text-ds-muted">Your teacher reviews could not be loaded. Reload the page to try again.</p>
      ) : reviews === null ? (
        <p className="m-0 text-[14px] text-ds-muted">Loading…</p>
      ) : reviews.length === 0 ? (
        <p className="m-0 text-[14px] text-ds-muted">
          A real IELTS teacher can mark your essay. After writing, choose Human Check next to Get AI feedback.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {reviews.map((r) => (
            <li key={r.id} className="border-t border-ds-border-soft first:border-t-0">
              <Link to={`/human-review/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-ds-ink no-underline hover:no-underline">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{r.teacherName}</span>
                  <span className="block text-[12px] text-ds-muted">
                    {[r.task1 && 'Task 1', r.task2 && 'Task 2'].filter(Boolean).join(' and ')} · {day.format(r.requestedAt)}
                  </span>
                </span>
                {r.status === 'checked' ? (
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-ds-success-text">
                    <Download className="size-3.5" aria-hidden="true" /> Feedback ready
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-ds-warning-text">
                    <Clock className="size-3.5" aria-hidden="true" /> Waiting for the teacher
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
