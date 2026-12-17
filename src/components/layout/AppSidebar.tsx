import { useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  LayoutDashboard,
  PenLine,
  BookOpen,
  Newspaper,
  CreditCard,
  User as UserIcon,
  Search,
  FileText,
  Coffee,
  Timer,
  Zap,
  Gauge,
  Calculator,
  Heart,
  LifeBuoy,
  Settings,
  ChevronLeft,
  Menu,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import Logo from "/logo.svg";
import { useAuth } from "../../hooks/useAuth";
import { useUsage } from "../../hooks/useUsage";
import { isPaidPlan, PLAN_INFO } from "@/lib/plans";
import { FREE_EVERY_DAYS, hasFreeReport } from "@/lib/freeAllowance";
import { cn } from "@/lib/utils";
import { Sidebar } from "@/components/ui/sidebar";
import { useSidebar } from "@/components/ui/sidebar-context";
import { IS_MAC, TOGGLE_SIDEBAR_EVENT, compactShortcut, openCommandPalette, useShortcutBindings, useShortcutHints, type ShortcutId } from "@/lib/shortcuts";
import { announceOpening } from "./OpeningToast";
import { syncLatestReport, useLatestReport } from "@/lib/latestReports";

// The app sidebar from the redesign (design_handoff_writeready_app,
// Sidebar.dc.html): logo, search, four nav groups, then the plan card and the
// student. 248px, sticky, z-index 40 so the Ask AI panel sits above the page.

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** The mode colour of the icon; plain items use the muted grey. */
  iconColor?: string;
  shortcut?: ShortcutId;
  /** A small line of extra detail at the right, such as a band. */
  meta?: string;
  hint?: string;
  /** Shown but not clickable yet, with this small tag (e.g. "Beta"). */
  comingSoon?: string;
}

const NAV_GROUPS: { label: string | null; items: NavItem[] }[] = [
  {
    label: null,
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, shortcut: "goDashboard" },
      // Not built yet: on show so students know it is coming.
      { to: "/league", label: "Writing League", icon: Trophy, comingSoon: "Beta", hint: "Coming soon" },
    ],
  },
  {
    label: "Write",
    items: [
      { to: "/writing/mock", label: "Mock exam", shortcut: "openMock", icon: Timer, iconColor: "text-ds-icon-mock" },
      { to: "/writing/practice", label: "Practice", shortcut: "openPractice", icon: PenLine, iconColor: "text-ds-icon-practice" },
      { to: "/writing/quick", label: "Quick write", shortcut: "openQuick", icon: Zap, iconColor: "text-ds-icon-quick" },
      { to: "/writing/relax", label: "Relax", shortcut: "openRelax", icon: Coffee, iconColor: "text-ds-icon-relax" },
    ],
  },
  {
    label: "Learn",
    items: [
      { to: "/level-test", label: "Level test", icon: Gauge },
      { to: "/band-calculator", label: "Calculator", icon: Calculator },
      { to: "/questions", label: "Sample answers", icon: BookOpen },
      { to: "/blog", label: "Blog", icon: Newspaper },
    ],
  },
  {
    label: "Account",
    items: [
      { to: "/pricing", label: "Plans & pricing", icon: CreditCard },
      { to: "/account", label: "My account", icon: UserIcon },
      { to: "/support", label: "Help & support", icon: LifeBuoy },
    ],
  },
];

const renewDay = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function AppSidebar() {
  const { user, profile, avatarUrl } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { open, isMobile, mobileOpen, setMobileOpen, toggle } = useSidebar();
  const collapsed = !open && !isMobile;

  const { usage } = useUsage(user?.uid ?? null);
  const plan = profile?.plan ?? "free";
  const paid = isPaidPlan(plan);
  const used = usage?.count ?? 0;
  const limit = usage?.limit ?? 0;
  const left = Math.max(0, limit - used);
  const leftShare = limit > 0 ? Math.min(100, (left / limit) * 100) : 0;
  const freeLeft = hasFreeReport(profile?.freeUsage);
  // Full reports from a promo code, a pack or an admin's gift (api/_lib/credits.ts).
  const bonus = profile?.bonusAnalyses ?? 0;

  const name = profile?.studentLogin ?? user?.displayName ?? user?.email?.split("@")[0] ?? "";

  const handleNavClick = () => {
    if (isMobile) setMobileOpen(false);
  };

  const bindings = useShortcutBindings();
  const showHints = useShortcutHints();
  const latest = useLatestReport(user?.uid);

  // A report made on another device, fetched once per browser session.
  useEffect(() => {
    if (user?.uid) void syncLatestReport(user.uid);
  }, [user?.uid]);

  // The shortcut for collapsing the sidebar (GlobalShortcuts sends the event).
  useEffect(() => {
    const onToggle = () => (isMobile ? setMobileOpen(!mobileOpen) : toggle());
    window.addEventListener(TOGGLE_SIDEBAR_EVENT, onToggle);
    return () => window.removeEventListener(TOGGLE_SIDEBAR_EVENT, onToggle);
  }, [isMobile, mobileOpen, setMobileOpen, toggle]);

  // The newest report, one click away, right under the Dashboard.
  const groups = useMemo(() => {
    if (!latest) return NAV_GROUPS;
    const item: NavItem = {
      to: `/feedback/${latest.id}?latest=1`,
      label: "Latest report",
      icon: FileText,
      meta: latest.band === null ? undefined : latest.band.toFixed(1),
      hint: latest.topic,
    };
    const [first, ...rest] = NAV_GROUPS;
    const [dashboard, ...others] = first.items;
    return [{ ...first, items: [dashboard, item, ...others] }, ...rest];
  }, [latest]);

  const planChip =
    plan === "forever"
      ? "bg-ds-warning-bg text-ds-warning-text-2"
      : paid
        ? "bg-ds-primary-soft text-ds-primary-text"
        : "bg-ds-chip text-ds-muted";

  return (
    <Sidebar variant="ds">
      {/* Logo row */}
      <div className={cn("flex items-center gap-[10px] pb-[16px] pt-[20px]", collapsed ? "flex-col px-[12px]" : "pl-[20px] pr-[12px]")}>
        <Link to="/dashboard" onClick={handleNavClick} className="flex min-w-0 flex-1 items-center gap-[10px] text-ds-ink no-underline hover:no-underline">
          <img src={Logo} width={32} height={32} alt="" className="size-[32px] shrink-0 rounded-[9px]" />
          {!collapsed && <span className="truncate font-display text-[16px] font-extrabold tracking-[-0.01em] text-ds-ink">WriteReady</span>}
          {collapsed && <span className="sr-only">WriteReady</span>}
        </Link>
        {!isMobile && (
          <button
            type="button"
            onClick={toggle}
            aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
            className="grid size-[28px] shrink-0 cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-ds-faint transition-colors hover:bg-ds-nav-hover hover:text-ds-ink focus-ring-ds"
          >
            {open ? <ChevronLeft size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        )}
      </div>

      {/* Search (the Ctrl+K palette) */}
      <div className={cn("pb-[12px]", collapsed ? "px-[12px]" : "px-[14px]")}>
        <button
          type="button"
          onClick={() => {
            handleNavClick();
            openCommandPalette();
          }}
          title={collapsed ? "Search or jump to…" : undefined}
          className={cn(
            "flex h-[36px] w-full cursor-pointer items-center gap-[8px] rounded-[10px] border border-ds-border bg-ds-panel px-[10px] font-[inherit] text-[13px] text-ds-subtle transition-colors hover:border-ds-border-hover focus-ring-ds",
            collapsed && "justify-center px-0",
          )}
        >
          <Search size={18} className="shrink-0" aria-hidden="true" />
          {collapsed ? (
            <span className="sr-only">Search or jump to a page</span>
          ) : (
            <>
              <span className="flex-1 truncate text-left">Search or jump to…</span>
              {showHints && (
                <kbd className="rounded-[5px] border border-ds-input-border bg-ds-surface px-[5px] py-[1px] font-mono text-[11px] font-normal text-ds-subtle">
                  {IS_MAC ? "⌘K" : "Ctrl K"}
                </kbd>
              )}
            </>
          )}
        </button>
      </div>

      {/* Nav groups */}
      <nav aria-label="App" className={cn("flex flex-1 flex-col gap-[2px] overflow-y-auto overflow-x-hidden py-[4px]", collapsed ? "px-[12px]" : "px-[14px]")}>
        {groups.map((group) => (
          <div key={group.label ?? "main"} role="group" aria-label={group.label ?? undefined} className="flex flex-col gap-[2px]">
            {group.label &&
              (collapsed ? (
                <div aria-hidden="true" className="mx-[6px] my-[10px] border-t border-ds-border-soft" />
              ) : (
                <div className="px-[10px] pb-[6px] pt-[16px] text-[11px] font-bold uppercase tracking-[0.06em] text-ds-faint">{group.label}</div>
              ))}
            {group.items.map((item) => {
              const isActive = location.pathname === item.to.split("?")[0] || location.pathname.startsWith(item.to + "/");
              const Icon = item.icon;
              const code = item.shortcut && showHints ? bindings[item.shortcut] : null;
              if (item.comingSoon) {
                return (
                  <div
                    key={item.to}
                    aria-disabled="true"
                    title={collapsed ? `${item.label} (coming soon)` : item.hint}
                    className={cn(
                      "flex h-[36px] shrink-0 cursor-not-allowed select-none items-center gap-[10px] rounded-[9px] px-[10px] text-[14px] font-medium text-ds-faint",
                      collapsed && "justify-center px-0",
                    )}
                  >
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-ds-faint" />
                    {collapsed ? (
                      <span className="sr-only">{item.label}, coming soon</span>
                    ) : (
                      <>
                        <span className="flex-1 truncate">{item.label}</span>
                        <span className="rounded-full bg-ds-primary-soft px-[7px] py-[1px] text-[10px] font-bold uppercase tracking-[0.06em] text-ds-primary-text">
                          {item.comingSoon}
                        </span>
                      </>
                    )}
                  </div>
                );
              }
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  title={collapsed ? (code ? `${item.label} (${compactShortcut(code)})` : item.label) : item.hint}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => {
                    handleNavClick();
                    if (!isActive) announceOpening(item.to);
                  }}
                  className={cn(
                    "flex h-[36px] shrink-0 items-center gap-[10px] rounded-[9px] px-[10px] text-[14px] no-underline transition-colors hover:no-underline focus-ring-ds",
                    collapsed && "justify-center px-0",
                    isActive ? "bg-ds-primary-soft font-bold text-ds-primary-text" : "font-medium text-ds-ink-2 hover:bg-ds-nav-hover hover:text-ds-ink-2",
                  )}
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0", isActive ? "text-ds-primary-text" : item.iconColor ?? "text-ds-subtle")} />
                  {collapsed ? (
                    <span className="sr-only">{item.label}</span>
                  ) : (
                    <>
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.meta && <span className="font-mono text-[12px] font-semibold tabular-nums text-ds-ink">{item.meta}</span>}
                      {code && !isMobile && (
                        <kbd aria-hidden="true" className="font-mono text-[11px] font-normal text-ds-kbd">{compactShortcut(code)}</kbd>
                      )}
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className={cn("pb-[8px] pt-[4px]", collapsed ? "px-[12px]" : "px-[14px]")}>
        {/* Quiet, under the list and outside its scroll, so it shows on a short screen too: the gift page (pages/SupportProjectPage.tsx). Never a popup or a reminder. */}
        <Link
          to="/support-the-project"
          title={collapsed ? "Support the project" : undefined}
          onClick={handleNavClick}
          className={cn(
            "flex h-[36px] shrink-0 items-center gap-[10px] rounded-[9px] px-[10px] text-[13px] font-medium text-ds-muted no-underline transition-colors hover:bg-ds-nav-hover hover:text-ds-ink-2 hover:no-underline focus-ring-ds",
            collapsed && "justify-center px-0",
          )}
        >
          <Heart size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-ds-danger" fill="currentColor" />
          {collapsed ? <span className="sr-only">Support the project</span> : <span className="flex-1 truncate">Support the project</span>}
        </Link>
      </div>

      {/* Footer: plan card and the student */}
      {user && (
        <div className={cn("flex flex-col gap-[12px] border-t border-ds-border-soft", collapsed ? "items-center px-[12px] py-[14px]" : "p-[14px]")}>
          {!collapsed && (
            <Link
              to="/account"
              onClick={handleNavClick}
              className="block rounded-[12px] border border-ds-border-soft bg-ds-panel p-[12px] text-ds-ink no-underline transition-colors hover:border-[#D9D6FB] hover:no-underline dark:hover:border-ds-border-hover"
            >
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className={cn("rounded-full px-[8px] py-[2px] font-bold uppercase tracking-[0.04em]", planChip)}>
                  {PLAN_INFO[plan].label}
                </span>
                <span className="truncate text-ds-subtle">
                  {paid ? (usage?.renewsAt ? `refills ${renewDay.format(usage.renewsAt)}` : "") : `1 free every ${FREE_EVERY_DAYS} days`}
                </span>
              </div>
              {paid ? (
                <>
                  <div aria-hidden="true" className="my-[10px] mb-[8px] h-[6px] overflow-hidden rounded-full bg-ds-plan-track">
                    <div className={cn("h-full rounded-full", leftShare <= 15 ? "bg-ds-danger" : "bg-ds-primary")} style={{ width: `${leftShare}%` }} />
                  </div>
                  <div className="flex justify-between gap-2 text-[12px] text-ds-muted">
                    <span><span className="font-mono font-semibold text-ds-ink">{left.toLocaleString()}</span> analyses left</span>
                    {bonus > 0 && <span className="font-semibold text-ds-warning-text-2">+{bonus} bonus</span>}
                  </div>
                </>
              ) : (
                <div className="mt-[10px] flex justify-between gap-2 text-[12px] text-ds-muted">
                  <span className={freeLeft ? "font-semibold text-ds-success-text" : ""}>{freeLeft ? "Free analysis available" : "Free analysis used"}</span>
                  {bonus > 0 && <span className="font-semibold text-ds-warning-text-2">+{bonus} bonus</span>}
                </div>
              )}
            </Link>
          )}
          <div className={cn("flex items-center gap-[10px]", collapsed && "flex-col")}>
            {avatarUrl ? (
              <img src={avatarUrl} alt="" width={34} height={34} className="size-[34px] shrink-0 rounded-full object-cover" />
            ) : (
              <span aria-hidden="true" className="grid size-[34px] shrink-0 place-items-center rounded-full bg-ds-primary-soft text-[13px] font-bold text-ds-primary-text">
                {initials(name)}
              </span>
            )}
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-bold text-ds-ink">{name}</div>
                <div className="truncate text-[12px] text-ds-subtle">
                  {latest?.band != null ? `Latest band ${latest.band.toFixed(1)}` : `${PLAN_INFO[plan].label} plan`}
                </div>
              </div>
            )}
            <button
              type="button"
              title="Settings"
              aria-label="Settings"
              onClick={() => {
                handleNavClick();
                navigate("/account");
              }}
              className="grid size-[32px] shrink-0 cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-ds-subtle transition-colors hover:bg-ds-nav-hover focus-ring-ds"
            >
              <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </Sidebar>
  );
}
