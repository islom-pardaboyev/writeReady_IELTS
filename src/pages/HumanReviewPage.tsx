import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router";
import { AppShell } from "../components/layout/AppShell";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/Button";
import { useAuth } from "../hooks/useAuth";
import { getHumanReview } from "../firebase/teachers";
import { base64ToBlob, downloadBlob } from "../lib/reviewDocx";
import { Skeleton } from "@/components/ui/Skeleton";
import type { HumanReview } from "../types";
import { ArrowLeft, Clock, Download, GraduationCap } from "lucide-react";

export function HumanReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [review, setReview] = useState<HumanReview | null | undefined>(undefined);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (!id || !user) return;
    getHumanReview(id).then((r) => {
      if (r && r.uid === user.uid) setReview(r);
      else setReview(null);
    });
  }, [id, user]);

  const handleDownload = () => {
    if (!review?.feedbackDocBase64) return;
    const blob = base64ToBlob(
      review.feedbackDocBase64,
      /\.doc$/i.test(review.feedbackFileName ?? "")
        ? "application/msword"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    downloadBlob(blob, review.feedbackFileName || "feedback.docx");
  };

  if (review === undefined) {
    return (
      <AppShell>
        <div role="status" aria-label="Loading the review" className="mx-auto w-full max-w-[560px] px-4 py-10">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-6 h-40 w-full rounded-3xl" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-4/5" />
        </div>
      </AppShell>
    );
  }

  if (review === null) {
    return (
      <AppShell>
        <div className="mx-auto w-full max-w-[560px] px-4 py-20 text-center sm:px-6">
          <h1 className="m-0 font-display text-[22px] font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">
            This review could not be found.
          </h1>
          <Link to="/dashboard" className="mt-6 inline-block no-underline">
            <Button variant="outline" size="lg" className="rounded-full">Back to dashboard</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <HumanReviewView review={review} onDownload={handleDownload} />
    </AppShell>
  );
}

/** The review itself: who marked it, and the download (or that it is still waiting). */
function HumanReviewView({ review, onDownload }: { review: HumanReview; onDownload: () => void }) {
  // Task 1 and Task 2 are labelled the way the dashboard labels them.
  const taskBadges = [
    review.task1 && { label: "Task 1", variant: "purple" as const },
    review.task2 && { label: "Task 2", variant: "info" as const },
  ].filter((t): t is { label: string; variant: "purple" | "info" } => !!t);
  const checkedOn =
    review.checkedAt instanceof Date && !Number.isNaN(review.checkedAt.getTime())
      ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(review.checkedAt)
      : null;

  return (
    <div className="min-h-[calc(100vh-120px)] bg-[var(--bg-base)] py-10 sm:py-14">
      <div className="mx-auto w-full max-w-[560px] px-4 sm:px-6">
        <Link
          to="/dashboard"
          className="group inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden />
          Dashboard
        </Link>

        {/* A colour card: the teacher on a mint field, then what to do with it. */}
        <article className="mt-4 overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)]">
          <div className="bg-field-mint p-4 sm:p-5">
            <div className="flex items-center gap-4 rounded-[18px] bg-[var(--bg-card)] p-4 shadow-[0_8px_20px_-6px_rgba(20,19,43,0.16)] sm:p-5">
              <span className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-field-mint text-field-ink">
                <GraduationCap className="size-6" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="m-0 text-xs font-medium text-[var(--text-secondary)]">Reviewed by</p>
                <p className="m-0 font-display text-lg font-extrabold leading-snug tracking-[-0.01em] text-[var(--text-primary)] [overflow-wrap:anywhere]">
                  {review.teacherName}
                </p>
              </div>
              {taskBadges.length > 0 && (
                <div className="ml-auto flex shrink-0 flex-wrap justify-end gap-1.5">
                  {taskBadges.map((t) => (
                    <Badge key={t.label} variant={t.variant}>{t.label}</Badge>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-7">
            <h1 className="m-0 font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-[var(--text-primary)]">
              Human Check
            </h1>

            {review.status === "pending" ? (
              <p
                role="status"
                className="m-0 mt-4 flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
              >
                <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                Your teacher hasn&rsquo;t reviewed this yet.
              </p>
            ) : (
              <>
                <p className="m-0 mt-1.5 text-base leading-relaxed text-[var(--text-secondary)]">
                  Your teacher&rsquo;s written feedback is ready.
                </p>
                {checkedOn && <p className="m-0 mt-0.5 text-sm text-[var(--text-secondary)]">Marked on {checkedOn}</p>}
                <Button onClick={onDownload} size="lg" className="mt-6 h-12 w-full rounded-full text-base font-bold">
                  <Download aria-hidden />
                  Download feedback (Word)
                </Button>
              </>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}
