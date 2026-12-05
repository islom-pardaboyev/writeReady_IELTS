import { useState } from 'react';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TARGET_BANDS, type TargetBand } from '@shared/studyGoal';
import { OutlineButton, PrimaryButton } from './ui';
import type { GoalView } from './practice';

/**
 * The exam countdown on the Mini App's home: the days left to the student's
 * exam and their target band, or an invitation to set them. Set or changed
 * right here, and saved where the website reads it too (users/{uid}.goal when
 * the account is connected), so the dashboard and the bot's daily message
 * count down to the same day.
 */

const card = 'rounded-[20px] border border-[var(--ma-line)] bg-[var(--ma-surface)]';

/** Today in the phone's calendar, the earliest exam date the picker offers. */
function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "12 Jan 2027": the year only when it is not this year. */
function dateLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function ExamCard({
  goal,
  onSave,
}: {
  goal: GoalView | null;
  /** Resolves with an error message to show, or null once saved. */
  onSave: (goal: { band: TargetBand | null; examDate: string | null }) => Promise<string | null>;
}) {
  const [editing, setEditing] = useState(false);
  const [band, setBand] = useState<TargetBand | null>(goal?.band ?? null);
  const [examDate, setExamDate] = useState(goal?.examDate ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startEdit = () => {
    setBand(goal?.band ?? null);
    setExamDate(goal?.daysLeft !== null && goal?.examDate ? goal.examDate : '');
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const problem = await onSave({ band, examDate: examDate || null });
    setSaving(false);
    if (problem) setError(problem);
    else setEditing(false);
  };

  if (editing) {
    const validDate = !examDate || (/^\d{4}-\d{2}-\d{2}$/.test(examDate) && examDate >= todayIso());
    return (
      <section aria-labelledby="exam-edit-title" className={cn(card, 'flex flex-col gap-4 p-4')}>
        <h2 id="exam-edit-title" className="text-[15px] font-bold text-[var(--ma-text)]">Your exam</h2>
        <div className="flex flex-col gap-2">
          <span id="exam-band-label" className="text-[13px] font-semibold text-[var(--ma-text-2)]">Band you need</span>
          <div role="radiogroup" aria-labelledby="exam-band-label" className="grid grid-cols-3 gap-2">
            {TARGET_BANDS.map((b) => {
              const on = band === b;
              return (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`Band ${b}`}
                  onClick={() => setBand(on ? null : b)}
                  className={cn(
                    'mx-mono h-12 rounded-[14px] border text-[18px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]',
                    on
                      ? 'border-[var(--ma-btn)] bg-[var(--ma-soft)] text-[var(--ma-lilac)] shadow-[0_0_0_1px_var(--ma-btn)]'
                      : 'border-[var(--ma-line)] bg-[var(--ma-raised)] text-[var(--ma-text)]',
                  )}
                >
                  {b}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="exam-date" className="text-[13px] font-semibold text-[var(--ma-text-2)]">Exam date</label>
          <input
            id="exam-date"
            type="date"
            aria-describedby="exam-date-hint"
            min={todayIso()}
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            aria-invalid={!validDate}
            className="h-12 w-full rounded-[14px] border border-[var(--ma-line)] bg-[var(--ma-raised)] px-3.5 text-[16px] text-[var(--ma-text)] [color-scheme:light] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)] dark:[color-scheme:dark]"
          />
          <span id="exam-date-hint" className="text-[12px] text-[var(--ma-muted)]">Not booked yet? Leave it empty and add it later.</span>
        </div>
        {error && (
          <p role="alert" className="rounded-[12px] bg-[var(--ma-err-bg)] px-3 py-2.5 text-[13px] text-[var(--ma-err-text-2)]">{error}</p>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <OutlineButton onClick={() => setEditing(false)} disabled={saving}>Cancel</OutlineButton>
          <PrimaryButton onClick={() => void save()} loading={saving} disabled={!validDate || (!band && !examDate)}>Save</PrimaryButton>
        </div>
      </section>
    );
  }

  const days = goal?.daysLeft ?? null;
  if (days === null) {
    // No date (or it has passed): ask for one, keeping the band if there is one.
    return (
      <button
        type="button"
        onClick={startEdit}
        className={cn(card, 'flex items-center gap-3 p-3.5 text-left text-[var(--ma-text)] transition-colors active:bg-[var(--ma-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]')}
      >
        <span className="flex size-[44px] shrink-0 items-center justify-center rounded-[14px] bg-[var(--ma-soft)] text-[var(--ma-lilac)]">
          <CalendarDays className="size-5" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-bold">{goal?.band ? `Target band ${goal.band}` : 'When is your exam?'}</span>
          <span className="text-[12px] leading-snug text-[var(--ma-muted)]">
            {goal?.examDate ? 'Your exam date has passed. Add your next one.' : 'Add the date to count down the days, here and in the daily message.'}
          </span>
        </span>
        <ChevronRight className="size-[18px] shrink-0 text-[var(--ma-faint)]" aria-hidden />
      </button>
    );
  }

  return (
    <section aria-label="Your exam" className={cn(card, 'flex items-center gap-3.5 p-3.5')}>
      <span className="flex h-[56px] min-w-[56px] shrink-0 flex-col items-center justify-center rounded-[16px] bg-[var(--ma-lime)] px-2 text-[#14142b]">
        <strong className="mx-mono text-[22px] font-semibold leading-none">{days}</strong>
        <span className="mt-0.5 text-[10px] font-bold uppercase tracking-[.06em]">{days === 1 ? 'day' : 'days'}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold text-[var(--ma-text)]">
          {days === 0 ? 'Exam today. Good luck!' : days === 1 ? 'Exam tomorrow' : `Exam in ${days} days`}
        </span>
        <span className="truncate text-[12px] text-[var(--ma-muted)]">
          {goal?.examDate && dateLabel(goal.examDate)}
          {goal?.band && <> · target <strong className="mx-mono font-semibold text-[var(--ma-text-2)]">{goal.band}</strong></>}
        </span>
      </span>
      <button
        type="button"
        onClick={startEdit}
        className="shrink-0 rounded-full border border-[var(--ma-line)] bg-[var(--ma-raised)] px-3 py-1.5 text-[13px] font-semibold text-[var(--ma-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
      >
        Change
      </button>
    </section>
  );
}
