import { useEffect, useMemo, useState } from "react";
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
  Flame,
  Sun,
  Moon,
  Send,
  Bot,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  Menu,
  Trophy,
  ALargeSmall,
  type LucideIcon,
} from "lucide-react";
import Logo from "/logo.svg";
import { useAvatarPicker } from "../../contexts/avatarPickerContext";
import { LoadingImg } from "../avatar/LoadingImg";
import WrAvatar from "../avatar/WrAvatar";
import { useAuth } from "../../hooks/useAuth";
import { isPaidPlan, PLAN_INFO } from "@/lib/plans";
import { useUsage } from "../../hooks/useUsage";
import { FREE_EVERY_DAYS, freeReportBackOn, hasFreeReport } from "@/lib/freeAllowance";
import { cn } from "@/lib/utils";
import { Sidebar } from "@/components/ui/sidebar";
import { useSidebar } from "@/components/ui/sidebar-context";
import { IS_MAC, TOGGLE_SIDEBAR_EVENT, compactShortcut, openCommandPalette, useShortcutBindings, useShortcutHints, type ShortcutId } from "@/lib/shortcuts";
import { announceOpening } from "./OpeningToast";
import { NewYearTree } from "./NewYearTree";
import { syncLatestReport, useLatestReport } from "@/lib/latestReports";
import { useTheme } from "@/hooks/useTheme";
import { centerOf } from "@/contexts/themeContextDef";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { getActivityDays } from "@/firebase/firestore";
import { readProgressCache } from "@/lib/progressCache";
import { dashboardStats } from "@/lib/dashboardStats";
import { INSTAGRAM_URL, TELEGRAM_BOT_URL, TELEGRAM_CHANNEL_URL } from "@/lib/links";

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
      { to: "/vocabulary", label: "Vocabulary", icon: ALargeSmall },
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

// One line of the sidebar's reports card.
function ReportRow({ label, value, divided }: { label: string; value: number | string; divided?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-2 text-[12px]", divided && "mt-[7px] border-t border-ds-border-soft pt-[7px]")}>
      <span className="text-ds-subtle">{label}</span>
      <span className="whitespace-nowrap font-mono font-semibold text-ds-ink tabular-nums">{value}</span>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** Days in a row with an essay, from the saved progress copy plus the activity document (one read). */
function useStreak(uid: string | undefined): { streak: number; wroteToday: boolean } {
  const [state, setState] = useState({ streak: 0, wroteToday: false });
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    const reports = readProgressCache(uid)?.reports ?? [];
    void getActivityDays(uid).catch((e): Record<string, number> => { console.error(e); return {}; }).then((finished) => {
      if (!alive) return;
      const stats = dashboardStats(reports, new Date(), finished);
      setState({ streak: stats.streak, wroteToday: stats.wroteToday });
    });
    return () => {
      alive = false;
    };
  }, [uid]);
  return state;
}

export function AppSidebar() {
  const { user, profile, avatarUrl } = useAuth();
  const openAvatarPicker = useAvatarPicker();
  const location = useLocation();
  const navigate = useNavigate();
  const { open, isMobile, mobileOpen, setMobileOpen, toggle } = useSidebar();
  const collapsed = !open && !isMobile;

  const { resolvedTheme, setTheme } = useTheme();
  const { streak, wroteToday } = useStreak(user?.uid);
  const [socialOpen, setSocialOpen] = useState(false);
  const dark = resolvedTheme === "dark";

  const plan = profile?.plan ?? "free";
  const { usage } = useUsage(user?.uid ?? null);
  const paid = isPaidPlan(plan);
  const left = Math.max(0, (usage?.limit ?? 0) - (usage?.count ?? 0));
  const leftShare = usage?.limit ? Math.min(100, (left / usage.limit) * 100) : 0;
  const freeLeft = hasFreeReport(profile?.freeUsage);
  // Full reports from a promo code, a pack or an admin's gift (api/_lib/credits.ts).
  const bonus = profile?.bonusAnalyses ?? 0;

  const freeTotal = bonus + (freeLeft ? 1 : 0);
  const freeBackOn = freeReportBackOn(profile?.freeUsage);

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

  return (
    <Sidebar variant="ds">
      {/* Logo row */}
      <div className={cn("flex items-center gap-[10px] pb-[16px] pt-[20px]", collapsed ? "flex-col px-[12px]" : "pl-[20px] pr-[12px]")}>
        <Link to="/dashboard" onClick={handleNavClick} className="flex min-w-0 flex-1 items-center gap-[10px] text-ds-ink no-underline hover:no-underline">
          <span className="relative shrink-0">
            <img src={Logo} width={32} height={32} alt="" className="block size-[32px] rounded-[9px]" />
            {/* Collapsed: there is no name to stand beside, so the tree sits on the logo's corner. */}
            {collapsed && <NewYearTree className="absolute -right-[12px] -top-[8px] h-[26px] w-[21px]" />}
          </span>
          {!collapsed && <span className="truncate font-display text-[16px] font-extrabold tracking-[-0.01em] text-ds-ink">WriteReady</span>}
          {!collapsed && <NewYearTree className="-ml-[4px]" />}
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
      <nav data-tour="sidebar" aria-label="App" className={cn("flex flex-1 flex-col gap-[2px] overflow-y-auto overflow-x-hidden py-[4px]", collapsed ? "px-[12px]" : "px-[14px]")}>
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
        {/* Quiet, last item at the end of the scrolling list: the gift page (pages/SupportProjectPage.tsx). Never a popup or a reminder. */}
        <Link
          to="/support-the-project"
          title={collapsed ? "Support the project" : undefined}
          onClick={handleNavClick}
          className={cn(
            "mt-[12px] flex shrink-0 items-center rounded-[12px] border border-ds-border-soft bg-ds-surface text-ds-ink no-underline transition-colors hover:bg-ds-nav-hover hover:no-underline focus-ring-ds",
            collapsed ? "size-[40px] self-center justify-center" : "h-[40px] gap-[10px] px-[12px] text-[14px] font-bold",
          )}
        >
          <Heart size={collapsed ? 18 : 17} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-ds-danger" fill="currentColor" />
          {collapsed ? (
            <span className="sr-only">Support the project</span>
          ) : (
            <>
              <span className="flex-1 truncate">Support the project</span>
              <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-ds-subtle" />
            </>
          )}
        </Link>
      </nav>

      <div className={cn("flex flex-col gap-[10px] border-t border-ds-border-soft", collapsed ? "items-center px-[12px] py-[12px]" : "p-[14px]")}>
        {user && (
          <>
            {/* Community */}
            {collapsed ? (
              <a
                href={TELEGRAM_CHANNEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                title="Our community: Telegram"
                className="grid size-[40px] place-items-center rounded-[12px] bg-ds-primary-soft text-ds-primary-text no-underline hover:no-underline focus-ring-ds"
              >
                <Send size={18} strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only">Our community: Telegram</span>
              </a>
            ) : (
              <div className="overflow-hidden rounded-[14px] border border-ds-border-soft bg-ds-surface">
                <button
                  type="button"
                  onClick={() => setSocialOpen((v) => !v)}
                  aria-expanded={socialOpen}
                  className="flex w-full cursor-pointer items-center gap-[10px] border-0 bg-transparent p-[10px] text-left font-[inherit] text-ds-ink focus-ring-ds"
                >
                  <span aria-hidden="true" className="grid size-[36px] shrink-0 place-items-center rounded-[10px] bg-ds-primary-soft text-ds-primary-text">
                    <Send size={18} strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold leading-[1.2]">Our community</span>
                    <span className="block truncate text-[12px] text-ds-subtle">Telegram, Instagram</span>
                  </span>
                  <ChevronDown size={16} aria-hidden="true" className={cn("shrink-0 text-ds-subtle transition-transform", socialOpen && "rotate-180")} />
                </button>
                {socialOpen && (
                  <div className="px-[10px] pb-[10px]">
                    <p className="mb-[10px] text-[12.5px] leading-[1.45] text-ds-muted">Daily IELTS writing tips, band 7+ samples and product news.</p>
                    <a
                      href={TELEGRAM_CHANNEL_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-[38px] items-center justify-center gap-[6px] rounded-[10px] bg-ds-primary text-[13px] font-bold text-white no-underline transition-opacity hover:opacity-90 hover:no-underline focus-ring-ds"
                    >
                      Join Telegram channel
                      <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
                    </a>
                    <div className="mt-[8px] grid grid-cols-2 gap-[8px]">
                      <a
                        href={TELEGRAM_BOT_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-[34px] items-center justify-center gap-[6px] rounded-[10px] bg-ds-panel text-[13px] font-semibold text-ds-ink-2 no-underline transition-colors hover:bg-ds-nav-hover hover:no-underline focus-ring-ds"
                      >
                        <Bot size={16} strokeWidth={1.75} aria-hidden="true" />
                        Bot
                      </a>
                      <a
                        href={INSTAGRAM_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-[34px] items-center justify-center gap-[6px] rounded-[10px] bg-ds-panel text-[13px] font-semibold text-ds-ink-2 no-underline transition-colors hover:bg-ds-nav-hover hover:no-underline focus-ring-ds"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="3" width="18" height="18" rx="5" />
                          <circle cx="12" cy="12" r="4" />
                          <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
                        </svg>
                        Instagram
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Analyses left */}
            {!collapsed && (
              <Link
                to="/account"
                onClick={handleNavClick}
                className="block rounded-[12px] bg-ds-panel px-[12px] py-[9px] text-ds-ink no-underline transition-colors hover:bg-ds-nav-hover hover:no-underline focus-ring-ds"
              >
                {paid ? (
                  <>
                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="whitespace-nowrap text-ds-muted"><span className="font-mono font-bold text-ds-ink">{left.toLocaleString()}</span> reports left</span>
                      {usage?.renewsAt && <span className="truncate text-[12px] text-ds-subtle">refills {renewDay.format(usage.renewsAt)}</span>}
                    </div>
                    <div aria-hidden="true" className="mt-[7px] h-[5px] overflow-hidden rounded-full bg-ds-plan-track">
                      <div className={cn("h-full rounded-full", leftShare <= 15 ? "bg-ds-danger" : "bg-ds-primary")} style={{ width: `${leftShare}%` }} />
                    </div>
                    {bonus > 0 && <ReportRow label="Extra bonus reports" value={bonus} divided />}
                  </>
                ) : (
                  // One total first, then where it comes from, in the order it is spent.
                  <>
                    <div className="text-[13px]">
                      {freeTotal > 0 ? (
                        <span className="text-ds-muted"><span className="font-mono font-bold text-ds-ink">{freeTotal}</span> {freeTotal === 1 ? "report" : "reports"} left</span>
                      ) : (
                        <span className="font-semibold text-ds-muted">No reports left</span>
                      )}
                    </div>
                    <div className="mt-[7px] flex flex-col gap-[3px] border-t border-ds-border-soft pt-[7px]">
                      {bonus > 0 && <ReportRow label="Bonus" value={bonus} />}
                      {freeLeft ? (
                        <ReportRow label={`Free, every ${FREE_EVERY_DAYS} days`} value={1} />
                      ) : (
                        <ReportRow label="Next free report" value={freeBackOn} />
                      )}
                    </div>
                  </>
                )}
              </Link>
            )}

            {/* Streak: days in a row with an essay */}
            <div
              title={collapsed ? `${streak}-day streak` : undefined}
              className={cn(
                "flex items-center rounded-[12px] border border-ds-border-soft bg-ds-surface",
                collapsed ? "size-[40px] flex-col justify-center" : "h-[40px] gap-[8px] px-[12px]",
              )}
            >
              <Flame size={collapsed ? 16 : 18} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0", streak > 0 ? "text-ds-warning-text-2" : "text-ds-warning-text-2/70")} />
              {collapsed ? (
                <span className="font-mono text-[11px] font-bold leading-none tabular-nums text-ds-warning-text-2">{streak}</span>
              ) : (
                <>
                  <span className="shrink-0 whitespace-nowrap font-mono text-[13px] font-bold text-ds-warning-text-2">{streak}-day streak</span>
                  <span className="ml-auto truncate text-[11.5px] text-ds-subtle">
                    {streak === 0 ? "Write today" : wroteToday ? "Done today" : "Keep going"}
                  </span>
                </>
              )}
            </div>

            {/* Theme and Settings */}
            <div className={cn("flex items-center", collapsed ? "flex-col gap-[4px]" : "justify-between gap-[4px]")}>
              <button
                type="button"
                onClick={(e) => setTheme(dark ? "light" : "dark", { from: centerOf(e.currentTarget) })}
                title={dark ? "Switch to light mode" : "Switch to dark mode"}
                aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
                className={cn(
                  "flex h-[34px] cursor-pointer items-center justify-center gap-[8px] rounded-[9px] border-0 bg-transparent font-[inherit] text-[13px] font-semibold text-ds-subtle transition-colors hover:bg-ds-nav-hover hover:text-ds-ink-2 focus-ring-ds",
                  collapsed ? "w-[34px]" : "flex-1",
                )}
              >
                {dark ? <Moon size={18} strokeWidth={1.75} aria-hidden="true" /> : <Sun size={18} strokeWidth={1.75} aria-hidden="true" />}
                {!collapsed && "Theme"}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleNavClick();
                  navigate("/account");
                }}
                title="Settings"
                aria-label="Settings"
                className={cn(
                  "flex h-[34px] cursor-pointer items-center justify-center gap-[8px] rounded-[9px] border-0 bg-transparent font-[inherit] text-[13px] font-semibold text-ds-subtle transition-colors hover:bg-ds-nav-hover hover:text-ds-ink-2 focus-ring-ds",
                  collapsed ? "w-[34px]" : "flex-1",
                )}
              >
                <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
                {!collapsed && "Settings"}
              </button>
            </div>

            {/* The student, and their notifications */}
            <div className={cn("flex items-center gap-[6px]", collapsed && "flex-col")}>
              <div className={cn("flex min-w-0 items-center gap-[10px]", collapsed ? "flex-col" : "flex-1")}>
              <button
                type="button"
                onClick={() => {
                  // Closes the phone drawer first, so two modals never stack.
                  handleNavClick();
                  openAvatarPicker();
                }}
                title="Change avatar"
                aria-label="Change avatar"
                className="shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0 font-[inherit] focus-ring-ds"
              >
                {avatarUrl && profile?.borderId ? (
                  <WrAvatar src={avatarUrl} size={36} border={profile.borderId} />
                ) : avatarUrl ? (
                  <LoadingImg src={avatarUrl} alt="" width={36} height={36} referrerPolicy="no-referrer" className="block size-[36px] rounded-full object-cover" />
                ) : (
                  <span aria-hidden="true" className="grid size-[36px] place-items-center rounded-full bg-ds-primary-soft text-[13px] font-bold text-ds-primary-text">
                    {initials(name)}
                  </span>
                )}
              </button>
              <Link
                to="/account"
                onClick={handleNavClick}
                title={collapsed ? name : undefined}
                className={cn("min-w-0 rounded-[10px] text-ds-ink no-underline hover:no-underline focus-ring-ds", collapsed ? "sr-only" : "flex-1")}
              >
                {!collapsed && (
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-bold text-ds-ink">{name}</div>
                    <div className="truncate text-[12px] text-ds-subtle">{PLAN_INFO[plan].label} plan</div>
                  </div>
                )}
              </Link>
              </div>
              <NotificationBell variant="sidebar" side={isMobile ? "top" : "right"} align="end" />
            </div>
          </>
        )}
      </div>
    </Sidebar>
  );
}
