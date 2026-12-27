import { useEffect, type ReactNode, type RefObject } from "react";
import { ChevronLeft, ChevronRight, CircleCheck, Info, Search, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/Button";
import { PageBanner, type BannerTone } from "@/components/ui/PageBanner";
import calmArt from "@/assets/people/calm.svg";
import writeArt from "@/assets/people/write.svg";

// ── Form field: label above, hint or error below ────────────────────────────
export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-[var(--text-primary)]">
        {label}
        {optional && <span className="font-normal text-[var(--ad-faint)]"> optional</span>}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[var(--ad-faint)]">{hint}</p>
      ) : null}
    </div>
  );
}

export const selectClass =
  "h-[var(--field-h,2.5rem)] w-full rounded-[var(--field-radius,0.375rem)] border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)] focus-ring focus-visible:ring-offset-1";

// ── Inline notice ────────────────────────────────────────────────────────────
const NOTICE_TONES = {
  success: { icon: CircleCheck, cls: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200" },
  error: { icon: TriangleAlert, cls: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200" },
  warning: { icon: TriangleAlert, cls: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200" },
  info: { icon: Info, cls: "border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--text-primary)]" },
} as const;

export function Notice({
  tone,
  children,
  className,
}: {
  tone: keyof typeof NOTICE_TONES;
  children: ReactNode;
  className?: string;
}) {
  const { icon: Icon, cls } = NOTICE_TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live="polite"
      className={cn("flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm", cls, className)}
    >
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// ── Switch ───────────────────────────────────────────────────────────────────
export function Switch({
  checked,
  onChange,
  disabled,
  label,
  id,
  compact,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
  id?: string;
  /** The small 32×18 one used inside table rows. */
  compact?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
      className={cn(
        "squash inline-flex shrink-0 rounded-full transition-colors duration-150",
        compact ? "h-[18px] w-8 [--knob:14px]" : "h-[22px] w-[38px] [--knob:18px]",
        "bg-[var(--border-strong)] [--ink:var(--ink-blue-solid)]",
        "focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]",
        "disabled:cursor-not-allowed disabled:opacity-60",
      )}
    >
      <span aria-hidden="true" className="squash-knob rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]" />
    </button>
  );
}

// ── KPI strip: one card, a cell per figure ──────────────────────────────────
interface StatItem {
  label: string;
  value: ReactNode;
  /** The line under the figure. */
  hint?: ReactNode;
  /** Beside the figure: "+2", "15%". */
  delta?: string;
  deltaTone?: "up" | "neutral";
  onClick?: () => void;
}

const STAT_FIELDS = ["bg-field-lilac", "bg-field-mint", "bg-field-amber"] as const;

export function StatStrip({ items, className, minCell = 200 }: { items: StatItem[]; className?: string; minCell?: number }) {
  return (
    // min(…, 42%) keeps two tiles on a row on a phone.
    <div className={cn("grid gap-3", className)} style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(${minCell}px, 42%), 1fr))` }}>
      {items.map((s, i) => {
        const body = (
          <>
            <span className="text-sm font-medium text-field-ink/80">{s.label}</span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-mono text-[1.75rem] font-semibold leading-tight tabular-nums text-field-ink">{s.value}</span>
              {s.delta && <span className="text-xs font-semibold text-field-ink/80">{s.delta}</span>}
            </span>
            {s.hint && <span className="text-xs text-field-ink/75">{s.hint}</span>}
          </>
        );
        const cell = cn("flex min-w-0 flex-col gap-1.5 rounded-[18px] px-4 py-4 text-left sm:px-5", STAT_FIELDS[i % STAT_FIELDS.length]);
        return s.onClick ? (
          <button
            key={s.label}
            type="button"
            onClick={s.onClick}
            className={cn(cell, "transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] focus-ring motion-reduce:transform-none")}
          >
            {body}
          </button>
        ) : (
          <div key={s.label} className={cell}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

// ── Filter chips ─────────────────────────────────────────────────────────────
export function FilterChips<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[5px] text-[12.5px] transition-colors",
              "focus-ring",
              active
                ? "border-[var(--ad-soft-2)] bg-[var(--ad-soft)] text-[var(--ad-primary-text)]"
                : "border-[var(--ad-input)] bg-[var(--bg-card)] text-[var(--ad-text-2)] hover:bg-[var(--ad-row-hover)]",
            )}
          >
            {o.label}
            {typeof o.count === "number" && <span className="tabular-nums opacity-60">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ── Search field ("/" focuses it) ────────────────────────────────────────────
export function SearchField({
  value,
  onChange,
  placeholder,
  inputRef,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  label: string;
}) {
  useEffect(() => {
    if (!inputRef) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select, [contenteditable='true']"))) return;
      // Admin sections opened before stay mounted but hidden; only the one on screen answers.
      if (!inputRef.current || inputRef.current.offsetParent === null) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inputRef]);

  return (
    <div className="relative">
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
      <Input autoComplete="off"
        name="search"
        ref={inputRef}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 pl-9 pr-9"
      />
      {inputRef && !value && (
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--border-color)] px-1.5 font-mono text-[0.7rem] text-[var(--text-secondary)] lg:block">
          /
        </kbd>
      )}
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────────
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
  wellClassName = "bg-field-lilac text-field-ink",
  art = calmArt,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** The icon well's colours. A failed load passes the warning tint. */
  wellClassName?: string;
  /** The character shown with it. A failed load passes null and keeps the plain icon. */
  art?: string | null;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-14 text-center", className)}>
      {art ? (
        <span className={cn("relative mb-4 flex h-32 w-40 items-end justify-center rounded-[22px] pt-2", wellClassName)}>
          <img src={art} alt="" className="block h-28 w-auto dark:drop-shadow-[0_0_2px_rgb(255_255_255/0.85)]" />
          <span className="absolute left-2 top-2 flex size-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-primary)]">
            <Icon size={16} aria-hidden="true" />
          </span>
        </span>
      ) : (
        <span className={cn("mb-4 flex size-12 items-center justify-center rounded-xl", wellClassName)}>
          <Icon size={22} aria-hidden="true" />
        </span>
      )}
      <p className="font-display text-base font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">{title}</p>
      {children && <p className="mt-1 max-w-[42ch] text-sm text-[var(--text-secondary)] text-balance">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ── Failed load: never show a false empty state ─────────────────────────────
export function LoadError({ what, onRetry, className }: { what: string; onRetry: () => void; className?: string }) {
  return (
    <EmptyState
      icon={TriangleAlert}
      art={null}
      title={`Could not load ${what}`}
      className={className}
      wellClassName="bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
      action={<Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
    >
      The request failed. Check your connection, then try again.
    </EmptyState>
  );
}

// ── Loading placeholders shaped like list rows ──────────────────────────────
export function RowSkeletons({ rows = 6, avatar }: { rows?: number; /** The avatar's size in px, when the loaded rows have one. */ avatar?: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-1 p-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-3">
          {avatar && <div className="shrink-0 animate-pulse rounded-full bg-[var(--bg-subtle)] motion-reduce:animate-none" style={{ width: avatar, height: avatar }} />}
          <div className="min-w-0 flex-1">
            <div className="h-3.5 w-3/5 animate-pulse rounded bg-[var(--bg-subtle)] motion-reduce:animate-none" />
            <div className="mt-2 h-3 w-2/5 animate-pulse rounded bg-[var(--bg-subtle)] motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Panel (one level of elevation for home and settings pages) ──────────────
export function Panel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)]", className)}>
      <header className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{description}</p>}
        </div>
        {action}
      </header>
      <div className={cn("px-5 pb-5", bodyClassName)}>{children}</div>
    </section>
  );
}

// ── Page heading for non list-detail pages ──────────────────────────────────
export function PageHeading({
  title,
  description,
  actions,
  tone = "lilac",
  art = writeArt,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  tone?: BannerTone;
  art?: string;
}) {
  return (
    <PageBanner compact tone={tone} art={art} title={title} actions={actions} className="mb-5">
      {description}
    </PageBanner>
  );
}

// ── File picker styled as an outline button ─────────────────────────────────
export function FileButton({
  accept,
  onFile,
  disabled,
  children,
  className,
}: {
  accept: string;
  onFile: (file: File) => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[var(--bg-card)]",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
      {children}
    </label>
  );
}

// ── Avatar with initials (neutral, brand-tinted) ────────────────────────────
export function Initials({ name, size = 36, src }: { name: string; size?: number; src?: string }) {
  const letters = name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  if (src) {
    return <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-semibold text-[var(--accent-foreground)]"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {letters}
    </span>
  );
}

// ── Pager: "1–10 of 17", previous, page numbers, next ───────────────────────
/** Page numbers to show: the first, the last and the neighbours of the current one; null is a gap. */
function pageWindow(page: number, pages: number): (number | null)[] {
  const keep = new Set([1, pages, page - 1, page, page + 1]);
  const out: (number | null)[] = [];
  for (let n = 1; n <= pages; n++) {
    if (keep.has(n)) out.push(n);
    else if (out[out.length - 1] !== null) out.push(null);
  }
  return out;
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
  className,
}: {
  /** 1-based. */
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  className?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const step = "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-semibold tabular-nums transition-colors focus-ring disabled:pointer-events-none disabled:opacity-40";
  return (
    <nav aria-label="Pages" className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] px-5 py-3", className)}>
      <p className="text-xs text-[var(--text-secondary)]" aria-live="polite">
        {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page" className={cn(step, "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]")}>
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
        {pageWindow(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap-${i}`} className="px-1 text-xs text-[var(--text-secondary)]" aria-hidden="true">…</span>
          ) : (
            <button
              key={n}
              type="button"
              onClick={() => onPage(n)}
              aria-label={`Page ${n}`}
              aria-current={n === page ? "page" : undefined}
              className={cn(step, n === page ? "border-transparent bg-[var(--accent)] text-[var(--accent-foreground)]" : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]")}
            >
              {n}
            </button>
          ),
        )}
        <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page" className={cn(step, "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]")}>
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
