import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { LogOut, Menu, RefreshCw, Search, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import Logo from "/logo.svg";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { CommandPalette, type PaletteItem, type PaletteSection } from "./CommandPalette";

export interface StaffNavItem<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
  /** A count shown at the right, in mono. */
  badge?: number;
  /** "warn" for a count that is work waiting for someone. */
  badgeTone?: "warn";
  /** Pages under this one; listed, indented, only while this page or one of them is open. */
  children?: StaffNavItem<T>[];
}

export interface StaffNavGroup<T extends string> {
  label?: string;
  items: StaffNavItem<T>[];
}

interface StaffShellProps<T extends string> {
  role: string;
  identity: { name: string; detail: string; photo?: string };
  nav: StaffNavGroup<T>[];
  active: T;
  onNavigate: (id: T) => void;
  onSignOut: () => void;
  /** Shown as the top bar's Refresh button for the page on screen; none, no button. */
  onRefresh?: () => void;
  /** Quick actions for the palette, listed above the pages. */
  actions?: PaletteItem[];
  /** Records that match what was typed in the palette (users, prompts). */
  searchRecords?: (query: string) => PaletteSection[];
  children: ReactNode;
}

/* The sidebar turns into a drawer below 900px. Tailwind only sees whole class names, so they are written out below. */

function timeSince(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return `${h} h ago`;
}

function Avatar({ name, photo, size }: { name: string; photo?: string; size: number }) {
  return photo ? (
    <img src={photo} alt="" width={size} height={size} decoding="async" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full bg-[var(--ad-soft)] text-xs font-semibold text-[var(--ink-blue)]"
      style={{ width: size, height: size }}
    >
      {(name.trim()[0] ?? "A").toUpperCase()}
    </span>
  );
}

function NavButton<T extends string>({ item, on, onGo, child }: { item: StaffNavItem<T>; on: boolean; onGo: (id: T) => void; child?: boolean }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      aria-current={on ? "page" : undefined}
      onClick={() => onGo(item.id)}
      className={cn(
        "flex items-center gap-2.5 rounded-[7px] py-1.5 text-left transition-colors focus-ring",
        child ? "ml-4 px-2.5 text-[13px]" : "px-2.5 text-sm",
        on ? "bg-[var(--ad-soft)] font-medium text-[var(--ad-primary-text)]" : "text-[var(--ad-text-2)] hover:bg-[var(--ad-hover)]",
      )}
    >
      <Icon size={child ? 14 : 16} strokeWidth={1.8} className="shrink-0 opacity-85" aria-hidden="true" />
      <span className="flex-1 truncate">{item.label}</span>
      {!!item.badge && (
        <span className={cn("font-mono text-[11px] font-normal tabular-nums", item.badgeTone === "warn" ? "text-[var(--ad-warn-text)]" : "text-[var(--ad-faint)]")}>
          {item.badge}
        </span>
      )}
    </button>
  );
}

export function StaffShell<T extends string>({
  role,
  identity,
  nav,
  active,
  onNavigate,
  onSignOut,
  onRefresh,
  actions = [],
  searchRecords,
  children,
}: StaffShellProps<T>) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  // ⌘K / Ctrl+K opens the palette from anywhere. It listens in the capture phase and stops
  // the event, so the student app's own palette (mounted for every route) stays shut here.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Esc closes the mobile menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const refresh = useCallback(() => {
    if (!onRefresh) return;
    onRefresh();
    setRefreshing(true);
    setUpdatedAt(Date.now());
    setNow(Date.now());
    setTimeout(() => setRefreshing(false), 700);
  }, [onRefresh]);

  const current = useMemo(() => {
    for (const g of nav) {
      const item = g.items.flatMap((i) => [i, ...(i.children ?? [])]).find((i) => i.id === active);
      if (item) return { group: g.label ?? role, label: item.label };
    }
    return { group: role, label: "" };
  }, [nav, active, role]);

  const sections = useMemo<PaletteSection[]>(() => {
    const pages: PaletteItem[] = nav.flatMap((g) => g.items.flatMap((i) => [i, ...(i.children ?? [])]).map((i) => ({
      id: `page-${i.id}`,
      label: i.label,
      hint: g.label ?? role,
      run: () => onNavigate(i.id),
    })));
    return [
      ...(actions.length ? [{ label: "Actions", items: actions }] : []),
      { label: "Pages", items: pages },
    ];
  }, [nav, actions, role, onNavigate]);

  const go = (id: T) => {
    onNavigate(id);
    setMenuOpen(false);
  };

  return (
    <>
      <a
        href="#staff-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-[var(--bg-card)] focus:px-4 focus:py-2 focus:text-[var(--text-primary)] focus:shadow-lg"
      >
        Skip to content
      </a>
      <div className="staff-shell flex min-h-dvh bg-[var(--bg-base)] text-[var(--text-primary)]">
        {menuOpen && <div onClick={() => setMenuOpen(false)} aria-hidden="true" className={"ad-fade-in fixed inset-0 z-30 bg-[rgba(20,20,30,0.3)] min-[900px]:hidden"} />}

        <aside
          aria-label={`${role} navigation`}
          className={cn(
            "fixed inset-y-0 left-0 z-40 flex h-dvh w-[232px] shrink-0 -translate-x-full flex-col border-r border-[var(--border-color)] bg-[var(--ad-surface)] transition-transform duration-200 motion-reduce:transition-none",
            "min-[900px]:sticky min-[900px]:top-0 min-[900px]:z-auto min-[900px]:translate-x-0",
            menuOpen && "translate-x-0",
          )}
        >
          <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
            <img src={Logo} width={32} height={32} alt="" className="shrink-0" />
            <div className="flex flex-col leading-[1.15]">
              <span className="font-display text-[0.9375rem] font-extrabold">WriteReady</span>
              <span className="text-xs text-[var(--text-secondary)]">{role}</span>
            </div>
          </div>

          <div className="px-3 pb-3 pt-1">
            <button
              type="button"
              onClick={() => { setPaletteOpen(true); setMenuOpen(false); }}
              className="flex w-full items-center gap-2 rounded-lg border border-[var(--ad-input)] bg-[var(--bg-card)] px-2.5 py-[7px] text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--ad-row-hover)] focus-ring"
            >
              <Search size={16} strokeWidth={1.8} aria-hidden="true" />
              <span className="flex-1">Search…</span>
              <kbd className="rounded border border-[var(--ad-input)] px-[5px] py-px font-mono text-[11px]">⌘K</kbd>
            </button>
          </div>

          <nav aria-label={`${role} sections`} className="staff-scroll flex flex-1 flex-col gap-3.5 overflow-y-auto px-2 pb-3">
            {nav.map((group, gi) => (
              <div key={group.label ?? gi} className="flex flex-col gap-px">
                {group.label && (
                  <p className="px-2.5 pb-1.5 pt-1 text-xs font-medium text-[var(--text-secondary)]">{group.label}</p>
                )}
                {group.items.map((item) => {
                  const open = item.id === active || !!item.children?.some((c) => c.id === active);
                  return (
                    <div key={item.id} className="flex flex-col gap-px">
                      <NavButton item={item} on={item.id === active} onGo={go} />
                      {open && item.children?.map((child) => (
                        <NavButton key={child.id} item={child} on={child.id === active} onGo={go} child />
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 border-t border-[var(--border-color)] px-3.5 py-3">
            <Avatar name={identity.name} photo={identity.photo} size={30} />
            <div className="flex min-w-0 flex-1 flex-col leading-[1.2]">
              <span className="truncate text-sm font-semibold">{identity.name}</span>
              <span className="truncate text-xs text-[var(--text-secondary)]">{identity.detail}</span>
            </div>
            <ThemeToggle />
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="flex rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--ad-danger-bg)] hover:text-[var(--ad-danger)] focus-ring"
            >
              <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-[5] flex h-[52px] shrink-0 items-center gap-2 border-b border-[var(--border-color)] bg-[var(--ad-surface)] px-4 min-[900px]:px-7">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open the menu"
              className={"-ml-1 mr-1 flex rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--ad-hover)] focus-ring min-[900px]:hidden"}
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate text-[var(--text-secondary)]">{current.group}</span>
              {current.label && (
                <>
                  <span aria-hidden="true" className="text-[#c4c4cc] dark:text-[var(--border-strong)]">/</span>
                  <span aria-current="page" className="truncate font-medium">{current.label}</span>
                </>
              )}
            </nav>
            <div className="flex-1" />
            {onRefresh && (
              <>
                <span className="hidden text-[12.5px] text-[var(--text-secondary)] sm:inline" aria-live="polite">Updated {timeSince(updatedAt, now)}</span>
                <button
                  type="button"
                  onClick={refresh}
                  className="flex items-center gap-1.5 rounded-[7px] border border-[var(--ad-input)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[13px] transition-colors hover:bg-[var(--ad-row-hover)] focus-ring"
                >
                  <RefreshCw size={14} strokeWidth={1.8} className={cn(refreshing && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
                  Refresh
                </button>
              </>
            )}
          </header>
          <main id="staff-main" className="staff-scroll min-w-0 flex-1">
            {children}
          </main>
        </div>
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} sections={sections} search={searchRecords} />
      </div>
    </>
  );
}
