import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Check } from 'lucide-react';
import Logo from '/logo.svg';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { DeskStrip } from '../components/auth/AuthAside';
import type { DeskFace } from '../lib/deskMood';
import { Label } from '../components/ui/label';
import { cn } from '../lib/utils';
import { TARGET_BANDS, saveGoal, type TargetBand } from '../lib/studyGoal';

/** Today as YYYY-MM-DD in the browser's own calendar, the earliest exam date. */
function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Two short steps after sign-up, instead of more fields on the sign-up form:
 * the band they need, then when their exam is. The dashboard measures the
 * student against them. Either step can be skipped; skipping still counts as
 * answered, so it is asked once (src/lib/studyGoal.ts). A new account is sent
 * here by GoalRedirect, then on to `next`.
 */
export function WelcomePage() {
  const { user, profile, loading, refreshProfile } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const nextParam = params.get('next') ?? '';
  const next = /^\/(?![/\\])/.test(nextParam) && !nextParam.startsWith('/welcome') ? nextParam : '/dashboard';

  const [step, setStep] = useState<1 | 2>(1);
  const [band, setBand] = useState<TargetBand | null>(null);
  const [examDate, setExamDate] = useState('');
  const [notBooked, setNotBooked] = useState(false);
  const [saving, setSaving] = useState(false);

  if (loading) return null;
  if (!user) return <Navigate to={`/auth?next=${encodeURIComponent(next)}`} replace />;
  // Answered already (another tab, or a reload after finishing): straight on.
  if (profile?.goal && !saving) return <Navigate to={next} replace />;

  const finish = async (goal: { band: TargetBand | null; examDate: string | null }) => {
    setSaving(true);
    try {
      await saveGoal(user.uid, { ...goal, at: Date.now() });
    } catch (e) {
      // Kept in this browser by saveGoal, so it is not asked again here; the
      // student is not held up over it.
      console.error('welcome: could not save the goal:', e);
    }
    // So the dashboard has the goal at once.
    await refreshProfile().catch(() => {});
    navigate(next, { replace: true });
  };

  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(examDate) && examDate >= todayIso();
  const stepTwoReady = notBooked || validDate;

  // The student from the sign-in page answers each choice.
  const daysLeft = validDate ? Math.round((Date.parse(examDate) - Date.parse(todayIso())) / 86_400_000) : null;
  const desk: { face: DeskFace; say: string } =
    step === 1
      ? band
        ? { face: 'cute', say: `Band ${band}. Let’s work for it.` }
        : { face: 'smile', say: 'You’re in! Two quick questions.' }
      : saving
      ? { face: 'cute', say: 'Saving your desk.' }
      : notBooked
      ? { face: 'calm', say: 'No rush. Practise first.' }
      : daysLeft === null
      ? { face: 'explaining', say: 'When is the big day?' }
      : { face: 'awe', say: daysLeft === 0 ? 'Today? Good luck!' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go.` };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-card)] font-sans dark:bg-[var(--bg-base)]">
      <div className="flex h-16 shrink-0 items-center px-4 sm:px-8">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-lg font-display font-extrabold text-[var(--text-primary)] no-underline focus-ring focus-visible:ring-offset-2"
        >
          <img src={Logo} width={32} height={32} className="size-8" alt="" />
          <span>
            WriteReady <span className="text-[var(--ink-blue)]">IELTS</span>
          </span>
        </Link>
      </div>

      <main id="main-content" tabIndex={-1} className="flex flex-1 justify-center px-4 pb-10 pt-[clamp(0.5rem,3dvh,2.5rem)] outline-none sm:px-8">
        <div className="w-full max-w-[440px]">
          <DeskStrip {...desk} className="mb-6 [@media(max-height:700px)]:hidden" />
          <div className="flex items-center gap-3">
            <div className="grid flex-1 grid-cols-2 gap-1.5" aria-hidden="true">
              <span className="h-1.5 rounded-full bg-[var(--ink-blue)]" />
              <span className={cn('h-1.5 rounded-full transition-colors duration-200 motion-reduce:transition-none', step === 2 ? 'bg-[var(--ink-blue)]' : 'bg-[var(--border-color)] dark:bg-[var(--border-strong)]')} />
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">Step {step} of 2</span>
          </div>

          {step === 1 ? (
            <section aria-labelledby="welcome-title" className="mt-8">
              <h1 id="welcome-title" className="font-display text-[1.75rem] font-extrabold leading-[1.15] tracking-[-0.03em] text-balance text-[var(--text-primary)]">
                What band do you need?
              </h1>
              <p className="mt-1 text-[0.9375rem] leading-relaxed text-[var(--text-secondary)]">
                Your dashboard will show how far your writing is from it.
              </p>

              <div role="radiogroup" aria-labelledby="welcome-title" className="mt-6 grid grid-cols-3 gap-2.5">
                {TARGET_BANDS.map((b) => {
                  const on = band === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`Band ${b}`}
                      onClick={() => setBand(b)}
                      className={cn(
                        'relative flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border bg-[var(--bg-card)] font-[inherit] transition-[border-color,background-color,box-shadow] duration-150 focus-ring focus-visible:ring-offset-2 motion-reduce:transition-none dark:bg-[var(--bg-base)]',
                        on
                          ? 'border-[var(--ink-blue)] bg-[color-mix(in_srgb,var(--ink-blue)_7%,var(--bg-card))] shadow-[0_0_0_1px_var(--ink-blue)] dark:bg-[color-mix(in_srgb,var(--ink-blue)_14%,var(--bg-base))]'
                          : 'border-[var(--border-color)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      {on && (
                        <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-[var(--ink-blue)] text-white dark:text-[var(--primary-foreground)]" aria-hidden="true">
                          <Check className="size-3" strokeWidth={3.5} />
                        </span>
                      )}
                      <span className="font-mono text-[1.75rem] font-semibold leading-none tabular-nums text-[var(--text-primary)]">{b}</span>
                      <span className="text-xs font-medium text-[var(--text-secondary)]">Band</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                Not sure? Pick the score your university, employer or visa asks for.
              </p>

              <Button type="button" disabled={!band} onClick={() => setStep(2)} className={`mt-6 ${BIG_BUTTON}`}>
                Continue
              </Button>
              <button type="button" onClick={() => { setBand(null); setStep(2); }} className={SKIP}>
                Skip this step
              </button>
            </section>
          ) : (
            <section aria-labelledby="welcome-title-2" className="mt-8">
              <h1 id="welcome-title-2" className="font-display text-[1.75rem] font-extrabold leading-[1.15] tracking-[-0.03em] text-balance text-[var(--text-primary)]">
                When is your exam?
              </h1>
              <p className="mt-1 text-[0.9375rem] leading-relaxed text-[var(--text-secondary)]">
                Your dashboard will count down the days to it.
              </p>

              <div className="mt-6 flex flex-col gap-1.5">
                <Label htmlFor="exam-date" className="text-sm font-semibold text-[var(--text-primary)]">Exam date</Label>
                <input
                  id="exam-date"
                  type="date"
                  min={todayIso()}
                  value={examDate}
                  disabled={notBooked}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="h-12 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-4 font-[inherit] text-base text-[var(--text-primary)] [color-scheme:light] focus-ring disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[var(--bg-base)] dark:[color-scheme:dark]"
                />
              </div>

              <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border-color)] px-4 py-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] has-[:checked]:border-[var(--ink-blue)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]">
                <input
                  type="checkbox"
                  checked={notBooked}
                  onChange={(e) => setNotBooked(e.target.checked)}
                  className="size-4 shrink-0 cursor-pointer accent-[var(--ink-blue)] focus-visible:outline-none"
                />
                I have not booked it yet
              </label>

              <Button
                type="button"
                loading={saving}
                disabled={!stepTwoReady}
                onClick={() => void finish({ band, examDate: notBooked ? null : examDate })}
                className={`mt-6 ${BIG_BUTTON}`}
              >
                {saving ? 'Saving…' : 'Finish'}
              </Button>
              <div className="mt-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={saving}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border-0 bg-transparent p-0 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-ring focus-visible:ring-offset-2"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => void finish({ band, examDate: null })}
                  disabled={saving}
                  className="cursor-pointer rounded-md border-0 bg-transparent p-0 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-ring focus-visible:ring-offset-2"
                >
                  Skip this step
                </button>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

const BIG_BUTTON = 'h-12 w-full rounded-full text-[0.9375rem] font-bold';
const SKIP =
  'mt-3 block w-full cursor-pointer rounded-md border-0 bg-transparent p-0 text-center text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-ring focus-visible:ring-offset-2';
