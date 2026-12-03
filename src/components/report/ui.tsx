import type { ReactNode } from 'react';

// Small pieces the feedback report shares (design_handoff_feedback_report).
// Colours are the --ds-* tokens in src/index.css, so dark mode follows.

/** White card: 1px border, radius 16. */
export const CARD = 'rounded-[16px] border border-ds-border bg-ds-surface';
/** Section title: 18 / 700, display font. */
export const H2 = 'm-0 font-display text-[18px] font-bold leading-[1.3] text-ds-ink';
/** Small uppercase label: 12 / 600, letter-spacing 0.05em. */
export const LABEL = 'text-[12px] font-semibold uppercase tracking-[0.05em]';
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-1 focus-visible:ring-offset-ds-surface';
/** 36 to 38px outline button, radius 8. */
export const OUTLINE_BTN = `inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border border-ds-input-border bg-ds-surface px-[14px] font-[inherit] text-[14px] font-medium text-ds-ink-2 transition-colors hover:bg-ds-panel disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;
/** Dark (ink) button, radius 8. */
export const INK_BTN = `inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border-0 bg-ds-inverse px-[14px] font-[inherit] text-[14px] font-semibold text-ds-inverse-text transition-colors hover:bg-ds-inverse-hover ${FOCUS}`;

/** Title and one line under it. */
export function SectionHead({ title, sub, eyebrow, eyebrowClass, id }: {
  title: ReactNode;
  sub?: ReactNode;
  eyebrow?: string;
  eyebrowClass?: string;
  id?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      {eyebrow && <div className={`${LABEL} ${eyebrowClass ?? 'text-ds-primary'}`}>{eyebrow}</div>}
      <h2 id={id} className={H2}>{title}</h2>
      {sub && <div className="text-[14px] leading-[1.5] text-ds-muted">{sub}</div>}
    </div>
  );
}

/** "Show in my essay →" and the other indigo text links. */
export function TextLink({ onClick, children = 'Show in my essay →', size = 13, className = '' }: {
  onClick: () => void;
  children?: ReactNode;
  size?: 13 | 14;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`cursor-pointer whitespace-nowrap rounded border-0 bg-transparent p-0 font-[inherit] font-semibold text-ds-primary hover:underline ${size === 13 ? 'text-[13px]' : 'text-[14px]'} ${FOCUS} ${className}`}
    >
      {children}
    </button>
  );
}

/** Segmented control: track #ededf3, radius 10, padding 4; the chosen segment is white with a small shadow. */
export function SegmentedPick<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-[10px] bg-ds-track p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`h-8 cursor-pointer whitespace-nowrap rounded-[8px] border-0 px-4 font-[inherit] text-[13px] font-semibold transition-colors ${FOCUS} ${
              on ? 'bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]' : 'bg-transparent text-ds-muted hover:text-ds-ink'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
