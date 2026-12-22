import { useState, type ComponentProps, type ReactNode } from "react";
import { Loader2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { selectClass } from "@/components/staff/parts";

/**
 * The few pieces Admin -> Vocabulary repeats, sized to the design handoff
 * (cards radius 20, inputs 44px with a 1.5px border and radius 12, labels
 * 13/600). Colours come from the site's theme variables, so dark mode works
 * the way it does in the rest of the panel.
 */

/** Indigo tints of the design (#EEEDFD, #F1F0FD, #F4F3FF), mixed from the theme's ink so dark mode follows. */
export const TINT = "bg-[color-mix(in_srgb,var(--ink-blue)_9%,var(--bg-card))]";
export const TINT_SOFT = "bg-[color-mix(in_srgb,var(--ink-blue)_6%,var(--bg-card))]";
export const TINT_BORDER = "border-[color-mix(in_srgb,var(--ink-blue)_25%,var(--bg-card))]";

const FIELD =
  "rounded-xl border-[1.5px] border-[var(--border-color)] text-sm font-medium shadow-none transition-[border-color,box-shadow] focus-visible:border-[var(--ink-blue)] focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--ink-blue)_14%,transparent)] focus-visible:ring-offset-0";

export function TextInput({ className, ...props }: ComponentProps<typeof Input>) {
  return <Input autoComplete="off" className={cn(FIELD, "h-11 px-3", className)} {...props} />;
}

/**
 * A short list typed as "a, b, c". The field keeps what is typed (a trailing
 * comma must not vanish while typing) and gives the parent the clean list on
 * every key; on leaving it shows the clean list. Give it a `key` that changes
 * with the item it edits.
 */
export function ListInput({ value, onChange, max, itemMax, ...props }: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string[];
  onChange: (list: string[]) => void;
  max: number;
  itemMax: number;
}) {
  const [text, setText] = useState(value.join(", "));
  const clean = (t: string) => [...new Set(t.split(",").map((x) => x.trim().slice(0, itemMax)).filter(Boolean))].slice(0, max);
  return (
    <TextInput
      {...props}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(clean(e.target.value));
      }}
      onBlur={() => setText(clean(text).join(", "))}
    />
  );
}

export function TextArea({ className, ...props }: ComponentProps<typeof Textarea>) {
  return <Textarea className={cn(FIELD, "min-h-0 px-3 py-2.5 leading-relaxed", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(selectClass, FIELD, "h-11 px-2.5", className)} {...props} />;
}

/** A label above its field, the design's 13/600 with a 6px gap. */
export function Labeled({ label, note, hint, children, className }: {
  label: ReactNode;
  /** Quieter words after the label: "optional", "— shown after answering". */
  note?: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-[13px] font-semibold text-[var(--text-primary)]">
        {label}
        {note && <span className="font-medium text-[var(--text-secondary)]"> {note}</span>}
      </span>
      {children}
      {hint && <span className="text-xs text-[var(--text-secondary)]">{hint}</span>}
    </label>
  );
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode; "data-fold"?: string }) {
  return <section {...rest} className={cn("flex flex-col rounded-[20px] border border-[var(--border-color)] bg-[var(--bg-card)]", className)}>{children}</section>;
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">{children}</h2>
      {action}
    </div>
  );
}

/** The red "Delete" text link of the design. While `busy` it spins and cannot be pressed again. */
export function DeleteLink({ onClick, label = "Delete", busy, busyLabel = "Deleting…" }: { onClick: () => void; label?: string; busy?: boolean; busyLabel?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy || undefined}
      className="inline-flex items-center gap-1 rounded text-[13px] font-semibold text-red-600 hover:underline focus-ring disabled:cursor-wait disabled:no-underline disabled:opacity-70 dark:text-red-400"
    >
      {busy && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
      {busy ? busyLabel : label}
    </button>
  );
}

/** The dashed "+ Add …" button. */
export function AddButton({ onClick, children, className }: { onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-12 w-full items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-dashed bg-[var(--bg-card)] text-sm font-bold text-[var(--ink-blue)] transition-colors hover:bg-[color-mix(in_srgb,var(--ink-blue)_5%,var(--bg-card))] focus-ring",
        TINT_BORDER,
        className,
      )}
    >
      <Plus size={16} aria-hidden="true" />
      {children}
    </button>
  );
}

/** "LIVE PREVIEW · MINI APP" over a preview. */
export function PreviewLabel() {
  return <div className="text-xs font-bold tracking-[0.06em] text-[var(--text-secondary)]">LIVE PREVIEW · MINI APP</div>;
}

/** The small mono code chip in helper text: *asterisks*, {1}. */
export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-px font-mono text-[0.85em] text-[var(--text-primary)]">{children}</code>;
}

/** Published / Draft pill. */
export function StatusPill({ published }: { published: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-1 text-xs font-bold",
        published
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
          : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
      )}
    >
      {published ? "Published" : "Draft"}
    </span>
  );
}

/** The "!" badge of a word with a warning, and of the warning box. */
export function WarnDot({ size = 18, solid }: { size?: number; solid?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.6) }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-extrabold",
        solid ? "bg-amber-500 text-white" : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
      )}
    >
      !
    </span>
  );
}
