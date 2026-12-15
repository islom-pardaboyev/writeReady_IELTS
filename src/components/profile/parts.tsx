import { useEffect, useState } from 'react';
import { LoadingImg } from '../avatar/LoadingImg';

// Pieces of My Account: the student's picture (or
// initials) and the thin progress meter.


const AVATAR_SIZE = {
  lg: 'size-24 sm:size-28 text-3xl',
  md: 'size-[4.5rem] text-2xl',
  sm: 'size-16 text-xl',
} as const;

/** The student's photo, or their initials when there is none (or it fails to load). */
export function ProfileAvatar({ src, name, size = 'lg' }: { src: string | null; name: string; size?: keyof typeof AVATAR_SIZE }) {
  const [broken, setBroken] = useState<string | null>(null);
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const frame = `relative shrink-0 overflow-hidden rounded-full ring-4 ring-[var(--bg-card)] shadow-[var(--shadow-md)] ${AVATAR_SIZE[size]}`;

  if (src && broken !== src) {
    return (
      <LoadingImg
        src={src}
        alt=""
        width={112}
        height={112}
        referrerPolicy="no-referrer"
        onError={() => setBroken(src)}
        className={`${frame} bg-[var(--bg-subtle)] object-cover`}
      />
    );
  }
  return (
    <div aria-hidden="true" className={`${frame} grid place-items-center bg-brand-100 font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-200`}>
      {initials || 'W'}
    </div>
  );
}

/** A thin progress bar that grows from empty once, so it reads as progress being made. */
export function Meter({ value, label, className, trackClassName = 'bg-[var(--border-color)] dark:bg-[var(--border-strong)]' }: { value: number; label: string; className: string; trackClassName?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    // A timer rather than an animation frame: frames never fire in a
    // background tab, and the bar must not stay empty there.
    const id = window.setTimeout(() => setShown(value), 30);
    return () => window.clearTimeout(id);
  }, [value]);
  const clamped = (n: number) => Math.max(0, Math.min(1, n));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped(value) * 100)}
      className={`h-2 overflow-hidden rounded-full ${trackClassName}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${className}`}
        style={{ width: `${clamped(shown) * 100}%` }}
      />
    </div>
  );
}
