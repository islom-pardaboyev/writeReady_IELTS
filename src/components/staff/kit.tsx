import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGlide } from "@/hooks/useMotion";

/**
 * The admin redesign's small pieces (handoff "WriteReady Admin Panel Redesign"):
 * tags, the segmented control, underline tabs, setting rows and the side drawer.
 * Colours come from the --ad-* tokens that `.staff-shell` sets in index.css.
 */

// ── Tag (the design's "badge") ───────────────────────────────────────────────
const TAG_TONES = {
  neutral: "bg-[var(--ad-row)] text-[var(--ad-text-3)]",
  plan: "bg-[var(--ad-soft)] text-[var(--ad-primary-text)]",
  success: "bg-[var(--ad-ok-bg)] text-[var(--ad-ok)]",
  danger: "bg-[var(--ad-danger-bg)] text-[var(--ad-danger-strong)]",
  warning: "bg-[var(--ad-warn-bg)] text-[var(--ad-warn-text)]",
} as const;
export type TagTone = keyof typeof TAG_TONES;

export function Tag({ tone = "neutral", children, className }: { tone?: TagTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-block whitespace-nowrap rounded-[5px] px-[7px] py-0.5 text-[11.5px] leading-[1.35]", TAG_TONES[tone], className)}>
      {children}
    </span>
  );
}

// ── Segmented control ────────────────────────────────────────────────────────
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
  disabled,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
}) {
  const glide = useGlide<HTMLDivElement>();
  return (
    <div
      ref={glide}
      role="radiogroup"
      aria-label={label}
      className={cn("glide inline-flex shrink-0 gap-0.5 bg-[var(--ad-row)] [--gl-bg:var(--bg-card)] [--gl-shadow:0_1px_2px_rgba(0,0,0,0.08)]", size === "sm" ? "rounded-[7px] p-0.5 [--gl-radius:5px]" : "rounded-lg p-[3px] [--gl-radius:6px]", disabled && "opacity-60", className)}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "whitespace-nowrap transition-colors focus-ring disabled:cursor-not-allowed",
              size === "sm" ? "rounded-[5px] px-2 py-1 text-xs" : "rounded-md px-3 py-[5px] text-[13px]",
              on
                ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ── Underline tabs ───────────────────────────────────────────────────────────
export function UnderlineTabs<T extends string>({
  value,
  onChange,
  tabs,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { id: T; label: string; count?: number | string }[];
  label: string;
}) {
  const glide = useGlide<HTMLDivElement>();
  return (
    <div ref={glide} role="tablist" aria-label={label} className="sweep-tabs flex gap-1 overflow-x-auto border-b border-[var(--border-color)] [--sw-bottom:0px] [--sw-color:var(--ink-blue-solid)] [--sw-height:2px]">
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={cn(
              "-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-[9px] text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]",
              on ? "border-[var(--ink-blue-solid)] font-medium text-[var(--text-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            {t.label}
            {t.count !== undefined && t.count !== "" && <span className="font-mono text-[11.5px] font-normal text-[var(--ad-faint)]">{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ── Setting rows ─────────────────────────────────────────────────────────────
/** A card whose children are SettingRows, separated by dividers. */
export function SettingCard({ children, className, danger }: { children: ReactNode; className?: string; danger?: boolean }) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border bg-[var(--bg-card)] [&>*+*]:border-t [&>*+*]:border-[var(--ad-divider)]",
        danger ? "border-[var(--ad-danger-border)]" : "border-[var(--border-color)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** Title and description on the left, the control on the right. */
export function SettingRow({
  title,
  badge,
  description,
  meta,
  control,
  id,
  className,
}: {
  title: ReactNode;
  badge?: ReactNode;
  description?: ReactNode;
  /** A smaller line under the description. */
  meta?: ReactNode;
  control?: ReactNode;
  /** Gives the title an id, for aria-labelledby on the control. */
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4", className)}>
      <div className="flex min-w-[240px] flex-1 flex-col gap-[3px]">
        <div className="flex items-center gap-2">
          <span id={id} className="text-sm font-medium text-[var(--text-primary)]">{title}</span>
          {badge}
        </div>
        {description && <p className="max-w-[620px] text-pretty text-[13px] text-[var(--text-secondary)]">{description}</p>}
        {meta && <div className="text-[12.5px] text-[var(--ad-text-3)]">{meta}</div>}
      </div>
      {control && <div className="shrink-0">{control}</div>}
    </div>
  );
}

/** A section heading above a card: 14px, semibold. */
export function SectionHeading({ children, danger }: { children: ReactNode; danger?: boolean }) {
  return <h2 className={cn("mb-2.5 font-display text-base font-extrabold tracking-[-0.01em]", danger ? "text-[var(--ad-danger-strong)]" : "text-[var(--text-primary)]")}>{children}</h2>;
}

/** A text-style button that looks like the design's links. */
export function LinkButton({ children, onClick, className }: { children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("text-[var(--ink-blue)] underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none", className)}
    >
      {children}
    </button>
  );
}

// ── Table pieces ─────────────────────────────────────────────────────────────
/** The grey header row of a grid table. */
export const tableHeadClass =
  "grid items-center border-y border-[var(--ad-divider)] bg-[var(--ad-surface)] px-4 py-2 text-xs text-[var(--ad-faint)]";
/** A body row of a grid table. */
export const tableRowClass =
  "grid items-center border-b border-[var(--ad-row)] px-4 py-[11px] text-[13.5px] transition-colors hover:bg-[var(--ad-row-hover)]";

/** The icon-only button of a table row. */
export function IconButton({
  label,
  onClick,
  children,
  tone,
  className,
}: {
  label: string;
  onClick?: () => void;
  children: ReactNode;
  tone?: "danger";
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => { e.stopPropagation(); onClick?.(); }}
      className={cn(
        "flex size-7 items-center justify-center rounded-md text-[var(--ad-faint)] transition-colors focus-ring",
        tone === "danger" ? "hover:bg-[var(--ad-danger-bg)] hover:text-[var(--ad-danger)]" : "hover:bg-[var(--ad-hover)] hover:text-[var(--ink-blue)]",
        className,
      )}
    >
      {children}
    </button>
  );
}

// ── Drawer ───────────────────────────────────────────────────────────────────
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A panel that slides in from the right over a dimmed page. Esc or a click on
 * the dimmed part closes it, Tab stays inside it, and focus goes back to what
 * opened it. Rendered in place (not in a portal) so it keeps the panel's tokens.
 */
export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  width = 440,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const first = panel.current?.querySelector<HTMLElement>("input, select, textarea") ?? panel.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <>
      <div onClick={onClose} aria-hidden="true" className="ad-fade-in fixed inset-0 z-20 bg-[rgba(20,20,30,0.25)]" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        style={{ width }}
        className="ad-drawer-in fixed inset-y-0 right-0 z-[21] flex max-w-full flex-col bg-[var(--bg-card)] shadow-[-8px_0_30px_rgba(0,0,0,0.08)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--ad-divider)] px-[22px] py-[18px]">
          <h2 className="min-w-0 truncate font-display text-base font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--ad-hover)] focus-ring"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-[22px] py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-[var(--ad-divider)] px-[22px] py-3.5">{footer}</div>}
      </div>
    </>
  );
}
