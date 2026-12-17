/**
 * "How much time do you have?" above the home page's four writing modes.
 * Picking a time lifts the mode (or modes) that fit it and puts a sticker on
 * it; picking the same time again clears it, and the cards stand as before.
 * The timings are the exam's own: Task 1 20 minutes, Task 2 40, both 60.
 */

import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

export type ModeKind = 'mock' | 'practice' | 'quick' | 'relax';

export const TIME_FITS = [
  { id: '20', label: '20 min', modes: ['quick'], sticker: 'Task 1 · 20 min', line: '20 minutes is one Task 1, timed like the exam.' },
  { id: '40', label: '40 min', modes: ['quick'], sticker: 'Task 2 · 40 min', line: '40 minutes is one Task 2, timed like the exam.' },
  { id: '60', label: '1 hour', modes: ['mock'], sticker: 'Both tasks · 60 min', line: 'An hour is a full mock: both tasks, back to back.' },
  { id: 'free', label: 'No clock', modes: ['practice', 'relax'], sticker: 'No countdown', line: 'No clock? Write at your own pace, with no countdown.' },
] as const satisfies readonly { id: string; label: string; modes: readonly ModeKind[]; sticker: string; line: string }[];

export type TimeFit = (typeof TIME_FITS)[number];

export function ModeTimePicker({ picked, onPick }: { picked: TimeFit | null; onPick: (fit: TimeFit | null) => void }) {
  const group = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  /** Where the pill last stood, so it knows whether it can glide from there. */
  const last = useRef<{ left: number; top: number } | null>(null);

  /** Puts the dark pill behind the pressed button. The front edge leads, the back one catches up. */
  const place = (glide: boolean) => {
    const box = group.current;
    const mark = pill.current;
    if (!box || !mark) return;
    const on = box.querySelector<HTMLElement>('button[aria-pressed="true"]');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    gsap.killTweensOf(mark);
    if (!on) {
      last.current = null;
      gsap.to(mark, { opacity: 0, duration: still ? 0 : 0.2 });
      return;
    }
    const to = { left: on.offsetLeft, right: box.clientWidth - on.offsetLeft - on.offsetWidth };
    const from = last.current;
    last.current = { left: on.offsetLeft, top: on.offsetTop };
    gsap.set(mark, { top: on.offsetTop, height: on.offsetHeight, opacity: 1 });
    // Nowhere to come from (first pick, or the buttons wrapped to another row): no glide.
    if (!glide || still || !from || from.top !== on.offsetTop) {
      gsap.set(mark, to);
      return;
    }
    const forward = on.offsetLeft > from.left;
    gsap.to(mark, { left: to.left, duration: forward ? 0.35 : 0.22, ease: 'power3.out' });
    gsap.to(mark, { right: to.right, duration: forward ? 0.22 : 0.35, ease: 'power3.out' });
  };

  useGSAP(() => place(true), { dependencies: [picked?.id] });

  useEffect(() => {
    const box = group.current;
    if (!box) return;
    // A resize moves the buttons under the pill; follow without gliding.
    let width = box.offsetWidth;
    const watch = new ResizeObserver(() => {
      if (box.offsetWidth === width) return;
      width = box.offsetWidth;
      place(false);
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  return (
    <div className="mb-7 flex flex-wrap items-center gap-x-5 gap-y-3">
      <p id="time-picker-label" className="m-0 font-display text-xl font-extrabold tracking-[-0.01em]">
        How much time do you have?
      </p>
      <div ref={group} role="group" aria-labelledby="time-picker-label" className="relative flex flex-wrap gap-1 rounded-[26px] border border-ds-border bg-ds-surface p-1.5 sm:gap-1.5">
        <span ref={pill} aria-hidden="true" className="pointer-events-none absolute rounded-full bg-ds-ink opacity-0" />
        {TIME_FITS.map((fit) => {
          const on = picked?.id === fit.id;
          return (
            <button
              key={fit.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(on ? null : fit)}
              className={`relative cursor-pointer rounded-full border-0 px-3 py-2.5 text-sm font-bold sm:px-5 sm:text-[15px] transition-colors focus-ring-ds focus-visible:ring-offset-2 focus-visible:ring-offset-ds-surface ${
                on ? 'bg-transparent text-ds-bg' : 'bg-transparent text-ds-muted hover:bg-ds-chip hover:text-ds-ink'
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
