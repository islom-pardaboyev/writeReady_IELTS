import { useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { sizedImage } from '@/lib/sizedImage';
import { sanitizeHtml } from '@/lib/sanitizeHtml';

/**
 * The building blocks of the Telegram Mini App design (handoff "Vocabulary
 * Mini App"). Colours are the --mx-* variables in src/index.css, which only
 * exist inside an element with data-miniapp.
 */

/** "TODAY · FIND THE MISTAKE": 11px/700 uppercase pill. */
export function Chip({ children, tone = 'primary', className }: { children: ReactNode; tone?: 'primary' | 'ok'; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex self-start rounded-full px-2.5 py-[5px] text-[11px] font-bold uppercase leading-[1.3] tracking-[.06em]',
        tone === 'ok' ? 'bg-[var(--ma-ok-bg)] text-[var(--ma-ok-text)]' : 'bg-[var(--ma-soft)] text-[var(--ma-lilac)]',
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Small grey label above a block: "MEANING", "STORY". */
export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('text-[11px] font-bold tracking-[.06em] text-[var(--ma-faint)]', className)}>{children}</div>;
}

export type OptionState = 'idle' | 'pick' | 'right' | 'wrong' | 'dim';

const OPTION: Record<OptionState, { row: string; badge: string }> = {
  idle: { row: 'border-[var(--ma-line)] bg-[var(--ma-surface)]', badge: 'bg-[var(--ma-raised)] text-[var(--ma-text-2)]' },
  pick: { row: 'border-[var(--ma-btn)] bg-[var(--ma-soft)]', badge: 'bg-[var(--ma-btn)] text-white' },
  right: { row: 'border-[var(--ma-ok)] bg-[var(--ma-ok-bg)]', badge: 'bg-[var(--ma-ok)] text-white' },
  wrong: { row: 'border-[var(--ma-err)] bg-[var(--ma-err-bg)]', badge: 'bg-[var(--ma-err)] text-white' },
  dim: { row: 'border-[var(--ma-line)] bg-[var(--ma-surface)]', badge: 'bg-[var(--ma-raised)] text-[var(--ma-faint)]' },
};

/**
 * One A / B / C answer. `size` "sm" is the home card (12px padding, 28px
 * badge, 14px text), "lg" the exercise screen (14px, 30px, 16px/600).
 */
export function OptionRow({
  letter,
  state,
  size = 'sm',
  loading,
  disabled,
  onClick,
  children,
}: {
  letter: string;
  state: OptionState;
  size?: 'sm' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const s = OPTION[state];
  const lg = size === 'lg';
  return (
    <button
      type="button"
      disabled={disabled}
      aria-busy={loading || undefined}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 border-[1.5px] text-left transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-btn)] focus-visible:ring-offset-1',
        lg ? 'rounded-2xl p-3.5' : 'rounded-[14px] p-3',
        s.row,
        state === 'dim' && 'text-[var(--ma-faint)]',
        !disabled && state === 'idle' && 'cursor-pointer active:bg-[var(--ma-soft)]',
      )}
    >
      <span
        aria-hidden
        className={cn('flex shrink-0 items-center justify-center rounded-full text-[13px] font-bold', lg ? 'size-[30px]' : 'size-7', s.badge)}
      >
        {loading ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : letter}
      </span>
      <span className={cn(lg ? 'text-[16px] font-semibold' : 'text-[14px] leading-[1.4]')}>{children}</span>
    </button>
  );
}

/** Green or red box after an answer, with a bold first line. */
export function Feedback({ ok, title, children }: { ok: boolean; title: ReactNode; children?: ReactNode }) {
  return (
    <div role="status" className={cn('mx-rise flex flex-col gap-1 rounded-2xl p-3.5', ok ? 'bg-[var(--ma-ok-bg)]' : 'bg-[var(--ma-err-bg)]')}>
      <div className={cn('text-[15px] font-extrabold', ok ? 'text-[var(--ma-ok-text)]' : 'text-[var(--ma-err-text)]')}>{title}</div>
      {children && <div className="text-[13px] leading-normal text-[var(--ma-text-2)]">{children}</div>}
    </div>
  );
}

/** The 52px main button; grey and inert while `disabled`. */
export function PrimaryButton({
  children,
  disabled,
  loading,
  onClick,
  shadow,
  className,
}: {
  children: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
  shadow?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      onClick={onClick}
      className={cn(
        'flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold text-white transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-btn)] focus-visible:ring-offset-2',
        disabled ? 'bg-[var(--ma-faint)]' : 'bg-[var(--ma-btn)] active:bg-[var(--ma-btn)]',
        shadow && !disabled && 'shadow-[var(--ma-cta-shadow)]',
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
      {children}
    </button>
  );
}

/** The outlined button (48px inside its 1.5px border, as in the design): "Show 4 more topics", "One more question". */
export function OutlineButton({ children, onClick, disabled, loading, className }: { children: ReactNode; onClick: () => void; disabled?: boolean; loading?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        'flex h-[51px] w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[var(--ma-lilac-2)] bg-[var(--ma-surface)] text-[15px] font-bold text-[var(--ma-lilac)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-btn)] active:bg-[var(--ma-soft)] disabled:opacity-60',
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
      {children}
    </button>
  );
}

/** Segmented tabs: grey track, the active one white. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid gap-1 rounded-xl bg-[var(--ma-line)] p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'rounded-[9px] py-2 text-center text-[13px] transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-btn)]',
              on ? 'bg-[var(--ma-surface)] font-bold text-[var(--ma-text)] shadow-[0_1px_2px_rgba(0,0,0,.06)]' : 'font-semibold text-[var(--ma-muted)]',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A thin progress bar; `value` from 0 to 1. */
export function Bar({ value, height, track = 'var(--ma-line)', fill = 'var(--ma-btn)', className = 'w-full' }: { value: number; height: number; track?: string; fill?: string; className?: string }) {
  return (
    <div className={cn('shrink-0 rounded-[9px]', className)} style={{ height, background: track }}>
      <div className="h-full rounded-[9px] transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, background: fill }} />
    </div>
  );
}

/** A topic's picture, or its tint with the first letter while it has none. */
export function TopicPicture({
  name, tint, image, className, letterClass, width, eager,
}: {
  name: string; tint: string; image?: string; className?: string; letterClass?: string;
  /** About how wide the box is on screen, in CSS px: the server sends a WebP that size, not the full upload. */
  width: number;
  /** At the top of the screen: load it first instead of when it scrolls near. */
  eager?: boolean;
}) {
  // The tint shows while the picture loads; the picture fades in over it.
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={cn('overflow-hidden dark:brightness-[.82]', className)} style={{ background: tint }}>
      {image ? (
        <img
          src={sizedImage(image, width)}
          alt=""
          ref={(el) => { if (!loaded && el?.complete && el.naturalWidth) setLoaded(true); }}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          data-loaded={loaded || undefined}
          className="mx-img size-full object-cover"
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={eager ? 'high' : 'auto'}
        />
      ) : (
        <div
          aria-hidden
          className={cn('flex size-full items-center justify-center font-extrabold text-[#111827]/25', letterClass)}
        >
          {name.slice(0, 1)}
        </div>
      )}
    </div>
  );
}

/** Marks the word in brackets in an example sentence: "Overfishing has [depleted] stocks." */
export function Example({ text }: { text: string }) {
  const m = /^(.*?)\[(.+?)\](.*)$/s.exec(text);
  if (!m) return <>“{text}”</>;
  return (
    <>
      “{m[1]}
      <strong className="not-italic text-[var(--ma-lilac)]">{m[2]}</strong>
      {m[3]}”
    </>
  );
}

/**
 * A panel that opens and closes smoothly: its height grows or folds while the
 * contents fade and slide a little (the .mx-collapse styles in src/index.css;
 * instant with reduced motion). Closed, the contents stay in the page but
 * can't be reached by tapping, Tab or a screen reader.
 */
export function Collapse({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  return (
    <div id={id} className="mx-collapse" data-open={open || undefined} inert={!open} aria-hidden={!open || undefined}>
      <div>
        <div className="mx-collapse-inner">{children}</div>
      </div>
    </div>
  );
}

/** A grey placeholder bar or box while something loads. Put it inside <Skeletons>. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('rounded bg-[var(--ma-line)]', className)} />;
}

/** A pulsing group of <Skeleton> blocks, announced to screen readers as loading. */
export function Skeletons({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy aria-label={label} className={cn('mx-screen animate-pulse motion-reduce:animate-none', className)}>
      {children}
    </div>
  );
}

/** Text from the server that carries <b> and <i> (practice questions), cleaned before it is drawn. */
export function Html({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}
