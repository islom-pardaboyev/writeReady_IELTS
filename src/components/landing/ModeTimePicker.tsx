/**
 * "How much time do you have?" above the home page's four writing modes.
 * Picking a time lifts the mode (or modes) that fit it and puts a sticker on
 * it; picking the same time again clears it, and the cards stand as before.
 * The timings are the exam's own: Task 1 20 minutes, Task 2 40, both 60.
 */

export type ModeKind = 'mock' | 'practice' | 'quick' | 'relax';

export const TIME_FITS = [
  { id: '20', label: '20 min', modes: ['quick'], sticker: 'Task 1 · 20 min', line: '20 minutes is one Task 1, timed like the exam.' },
  { id: '40', label: '40 min', modes: ['quick'], sticker: 'Task 2 · 40 min', line: '40 minutes is one Task 2, timed like the exam.' },
  { id: '60', label: '1 hour', modes: ['mock'], sticker: 'Both tasks · 60 min', line: 'An hour is a full mock: both tasks, back to back.' },
  { id: 'free', label: 'No clock', modes: ['practice', 'relax'], sticker: 'No countdown', line: 'No clock? Write at your own pace, with no countdown.' },
] as const satisfies readonly { id: string; label: string; modes: readonly ModeKind[]; sticker: string; line: string }[];

export type TimeFit = (typeof TIME_FITS)[number];

export function ModeTimePicker({ picked, onPick }: { picked: TimeFit | null; onPick: (fit: TimeFit | null) => void }) {
  return (
    <div className="mb-7 flex flex-wrap items-center gap-x-5 gap-y-3">
      <p id="time-picker-label" className="m-0 font-display text-xl font-extrabold tracking-[-0.01em]">
        How much time do you have?
      </p>
      <div role="group" aria-labelledby="time-picker-label" className="flex flex-wrap gap-1 rounded-[26px] border border-ds-border bg-ds-surface p-1.5 sm:gap-1.5">
        {TIME_FITS.map((fit) => {
          const on = picked?.id === fit.id;
          return (
            <button
              key={fit.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(on ? null : fit)}
              className={`cursor-pointer rounded-full border-0 px-3 py-2.5 text-sm font-bold sm:px-5 sm:text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2 focus-visible:ring-offset-ds-surface ${
                on ? 'bg-ds-ink text-ds-bg' : 'bg-transparent text-ds-muted hover:bg-ds-chip hover:text-ds-ink'
              }`}
            >
              {fit.label}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="m-0 text-sm text-ds-muted lg:ml-auto">
        {picked ? picked.line : 'Pick one and we’ll show the mode that fits.'}
      </p>
    </div>
  );
}
