import type { ReactNode } from 'react';

// Small pieces the redesigned app pages share (design_handoff_writeready_app).
// Colours are the --ds-* tokens in src/index.css, so dark mode follows.

/** A white card: 1px border, radius 16, flat. */
export const DS_CARD = 'rounded-[16px] border border-ds-border bg-ds-surface';

/** Section title H3: 16 / 700. */
export const DS_H3 = 'm-0 font-display text-[16px] font-bold text-ds-ink';

/**
 * The band colour rule used wherever a band shows: 7+ green, 6 to 6.5 indigo,
 * 5 to 5.5 amber, under 5 red. Each has its own background and text pair.
 */
export function bandTone(band: number): { bg: string; fg: string; stroke: string } {
  if (band >= 7) return { bg: 'bg-ds-success-bg', fg: 'text-ds-success-text', stroke: 'var(--ds-success)' };
  if (band >= 6) return { bg: 'bg-ds-primary-soft', fg: 'text-ds-primary-text', stroke: 'var(--ds-primary)' };
  if (band >= 5) return { bg: 'bg-ds-warning-bg', fg: 'text-ds-warning-text', stroke: 'var(--ds-warning-icon)' };
  return { bg: 'bg-ds-danger-bg', fg: 'text-ds-danger-text', stroke: 'var(--ds-danger)' };
}

/** A keyboard hint: mono 11, 1px border, radius 5. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="shrink-0 rounded-[5px] border border-ds-border px-[5px] py-[2px] font-mono text-[11px] font-normal text-ds-faint">
      {children}
    </kbd>
  );
}

/** Segmented control: #F2F2F7 track, 3px padding, radius 10; the chosen segment is white with a small shadow. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-[10px] bg-ds-chip p-[3px]">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`cursor-pointer rounded-[8px] border-0 font-[inherit] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary ${
              size === 'sm' ? 'h-[28px] px-[10px] text-[12px]' : 'h-[30px] px-[12px] text-[13px]'
            } ${on ? 'bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]' : 'bg-transparent text-ds-subtle hover:text-ds-ink'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A pulsing block while data loads. */
export function DsSkeleton({ className }: { className: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded bg-ds-track motion-reduce:animate-none ${className}`} />;
}

export const dayMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
export const oneDecimal = (n: number) => n.toFixed(1);
