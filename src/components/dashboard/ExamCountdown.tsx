import { useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, Pencil } from 'lucide-react';
import { daysToExam, saveGoal, timeToExam, type StudyGoal } from '../../lib/studyGoal';
import { Button } from '../ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const longDateWithYear = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function dateLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return (d.getFullYear() === new Date().getFullYear() ? longDate : longDateWithYear).format(d);
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The current time, refreshed often enough for a minute counter (and when the tab comes back). */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 5_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

/**
 * The exam countdown at the top of the dashboard: days, hours and minutes left,
 * with the date set or changed right here. It is the same `goal` the welcome
 * steps, the Mini App and the bot's daily message use.
 */
export function ExamCountdown({ uid, goal, onSaved }: { uid: string; goal: StudyGoal | undefined; onSaved: () => Promise<unknown> }) {
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const examDate = goal?.examDate ?? null;
  // Null when there is no date or its day is over.
  const daysLeft = daysToExam(examDate, new Date(now));
  const upcoming = daysLeft !== null ? examDate : null;
  const left = upcoming ? timeToExam(upcoming, now) : null;
  // How much of the wait is behind, counted from the day the date was set.
  const start = goal?.at ?? 0;
  const end = upcoming ? Date.parse(`${upcoming}T00:00:00`) : 0;
  const elapsed = start > 0 && end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : null;

  const edit = () => {
    setDraft(upcoming ?? '');
    setError(null);
    setOpen(true);
  };

  const save = async (next: string | null) => {
    setSaving(true);
    setError(null);
    try {
      // Moving an upcoming date keeps the start of the bar; a new date starts it again.
      const at = upcoming && next && goal?.at ? goal.at : Date.now();
      await saveGoal(uid, { band: goal?.band ?? null, examDate: next, at });
      await onSaved().catch((e) => console.error('Could not refresh the profile:', e));
      setOpen(false);
    } catch (e) {
      console.error('Could not save the exam date:', e);
      setError('Could not save the date. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const validDraft = /^\d{4}-\d{2}-\d{2}$/.test(draft) && draft >= todayIso();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (validDraft && !saving) void save(draft);
  };

  const editButton = (
    <button
      type="button"
      onClick={edit}
      aria-label="Change exam date"
      className="flex size-[26px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-ds-subtle transition-colors hover:bg-ds-chip hover:text-ds-ink focus-ring-ds"
    >
      <Pencil className="size-[14px]" aria-hidden="true" />
    </button>
  );

  const unit = (value: number, label: string) => (
    <span className="flex items-baseline gap-[5px]">
      <span className="font-mono text-[38px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-ds-ink">{value}</span>
      <span className="text-[13px] font-medium text-ds-subtle">{label}</span>
    </span>
  );

  return (
    <>
      {upcoming ? (
        <section aria-label="Time until your exam" className="flex w-full flex-col gap-[8px] sm:w-auto sm:min-w-[300px] sm:items-end">
          <div className="flex items-center gap-[4px] text-[13px] font-medium text-ds-subtle">
            Until your IELTS {editButton}
          </div>
          {left ? (
            <div className="flex items-baseline gap-[16px]">
              {unit(left.days, left.days === 1 ? 'day' : 'days')}
              {unit(left.hours, left.hours === 1 ? 'hr' : 'hrs')}
              {unit(left.minutes, 'min')}
            </div>
          ) : (
            <div className="font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ds-ink">Exam day. Good luck!</div>
          )}
          {elapsed !== null && (
            <div aria-hidden="true" className="h-[4px] w-full overflow-hidden rounded-full bg-ds-track">
              <div className="h-full rounded-full bg-ds-primary" style={{ width: `${(left ? elapsed : 1) * 100}%` }} />
            </div>
          )}
          <div className="text-[13px] text-ds-subtle">{dateLabel(upcoming)}</div>
        </section>
      ) : (
        <button
          type="button"
          onClick={edit}
          className="flex w-full cursor-pointer items-center gap-[12px] rounded-[14px] border border-dashed border-ds-border-hover bg-transparent px-[16px] py-[12px] text-left font-[inherit] transition-colors hover:border-ds-primary focus-ring-ds sm:w-auto"
        >
          <CalendarPlus className="size-[22px] shrink-0 text-ds-primary-text" aria-hidden="true" />
          <span className="flex flex-col gap-[2px]">
            <span className="text-[14px] font-bold text-ds-ink">{examDate ? 'Add your next exam date' : 'Add your exam date'}</span>
            <span className="text-[13px] text-ds-subtle">{examDate ? 'Your last date has passed.' : 'See how much time you have left.'}</span>
          </span>
        </button>
      )}

      <Dialog open={open} onOpenChange={(v) => { if (!saving) setOpen(v); }}>
        <DialogContent className="max-w-[min(360px,calc(100vw-32px))]">
          <DialogTitle>Your exam date</DialogTitle>
          <DialogDescription>The countdown here and in the Telegram bot follows this date.</DialogDescription>
          <form onSubmit={submit} className="flex flex-col gap-3">
            <input
              type="date"
              aria-label="Exam date"
              min={todayIso()}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="h-12 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-4 font-[inherit] text-base text-[var(--text-primary)] [color-scheme:light] focus-ring dark:[color-scheme:dark]"
            />
            {error && <p role="alert" className="m-0 text-sm text-ds-danger-text">{error}</p>}
            <Button type="submit" loading={saving} disabled={!validDraft}>Save</Button>
            {upcoming && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void save(null)}
                className="cursor-pointer self-center rounded-md border-0 bg-transparent p-0 text-sm font-medium text-ds-subtle hover:text-ds-ink focus-ring"
              >
                Remove date
              </button>
            )}
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
