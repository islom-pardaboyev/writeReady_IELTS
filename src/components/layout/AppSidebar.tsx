import { useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  LayoutDashboard,
  PenLine,
  BookOpenCheck,
  Newspaper,
  Wallet,
  User as UserIcon,
  LogOut,
  Send,
  Bot,
  ArrowUpRight,
  Search,
  FileText,
  Coffee,
  Timer,
  Zap,
  type LucideIcon,
  Gauge,
  ChevronUp,
  LifeBuoy,
} from "lucide-react";
import { Popover } from "radix-ui";
import Logo from "/logo.svg";
import { useAuth } from "../../hooks/useAuth";
import { useUsage } from "../../hooks/useUsage";
import { isPaidPlan } from "@/lib/plans";
import { hasFreeReportThisWeek } from "@/lib/weeklyFree";
import { TELEGRAM_BOT_URL, TELEGRAM_CHANNEL_URL } from "@/lib/links";
import { useShowTelegramBot } from "@/hooks/useFeatureFlag";
import { cn } from "@/lib/utils";
import { SubscriptionBadge } from "./Header";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { ShortcutsButton } from "@/components/shortcuts/ShortcutsButton";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { useSidebar } from "@/components/ui/sidebar-context";
import { IS_MAC, TOGGLE_SIDEBAR_EVENT, compactShortcut, openCommandPalette, useShortcutBindings, useShortcutHints, type ShortcutId } from "@/lib/shortcuts";
import { announceOpening } from "./OpeningToast";
import { forgetLatestReports, syncLatestReport, useLatestReport } from "@/lib/latestReports";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Mode items wear the same coloured square as the dashboard's mode cards. */
  well?: string;
  /** The shortcut that opens this page; its key is drawn at the right. */
  shortcut?: ShortcutId;
  /** A small line of extra detail at the right, such as a band. */
  meta?: string;
  /** Shown on hover and in the collapsed tooltip. */
  hint?: string;
}

// The four writing modes are one click away from anywhere, with the colours
// they have on the dashboard.
const NAV_GROUPS: { label: string | null; items: NavItem[] }[] = [
  { label: null, items: [{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, shortcut: "goDashboard" }] },
  {
    label: "Write",
    items: [
      { to: "/writing/mock", label: "Mock Exam", shortcut: "openMock", icon: Timer, well: "bg-brand-600 text-white" },
      { to: "/writing/practice", label: "Practice", shortcut: "openPractice", icon: PenLine, well: "bg-field-mint text-field-ink" },
      { to: "/writing/quick", label: "Quick Write", shortcut: "openQuick", icon: Zap, well: "bg-field-amber text-field-ink" },
      { to: "/writing/relax", label: "Relax", shortcut: "openRelax", icon: Coffee, well: "bg-field-lilac text-field-ink" },
    ],
  },
  {
    label: "Learn",
    items: [
      { to: "/level-test", label: "Level test", icon: Gauge },
      { to: "/questions", label: "Sample answers", icon: BookOpenCheck },
      { to: "/blog", label: "Blog", icon: Newspaper },
    ],
  },
  {
    label: "Account",
    items: [
      { to: "/pricing", label: "Pricing", icon: Wallet },
      { to: "/account", label: "My Account", icon: UserIcon },
      { to: "/support", label: "Help & support", icon: LifeBuoy },
    ],
  },
];

export function AppSidebar() {
  const { user, profile, logOut, avatarUrl } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { open, isMobile, mobileOpen, setMobileOpen, toggle } = useSidebar();
  const collapsed = !open && !isMobile;
  // Admin -> Telegram bot: hidden from the site until the admin announces it.
  const botShown = useShowTelegramBot();

  const { usage } = useUsage(user?.uid ?? null);
  const paid = isPaidPlan(profile?.plan);
  const used = usage?.count ?? 0;
  const limit = usage?.limit ?? 0;
  const usedShare = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const freeLeft = hasFreeReportThisWeek(profile?.freeUsage);
  // Full reports from a promo code, a pack or an admin's gift. They never
  // expire and are spent before the weekly free one (api/pre-check.ts).
  const bonus = profile?.bonusAnalyses ?? 0;
  const bonusText = `${bonus} full ${bonus === 1 ? "report" : "reports"}`;

  const firstName = user?.displayName
    ? user.displayName.split(" ")[0]
    : (user?.email?.split("@")[0] ?? "");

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

  // The newest report, one click away; it appears once there is one to open.
  const groups = useMemo(() => {
    if (!latest) return NAV_GROUPS;
    const items: NavItem[] = [{
      to: `/feedback/${latest.id}?latest=1`,
      label: "Latest report",
      icon: FileText,
      meta: latest.band === null ? undefined : latest.band.toFixed(1),
      hint: latest.topic,
    }];
    // Right under the Dashboard, in the same unlabelled group.
    const [first, ...rest] = NAV_GROUPS;
    return [{ ...first, items: [...first.items, ...items] }, ...rest];
  }, [latest]);

  const handleLogout = async () => {
    forgetLatestReports();
    await logOut();
    navigate("/");
  };

  return (
    <Sidebar variant="light">
      <SidebarHeader className="flex items-center justify-between">
        <Link to="/dashboard" className="flex items-center gap-2 no-underline min-w-0" onClick={handleNavClick}>
          <img src={Logo} width={32} height={32} alt="" className="shrink-0" />
          {(open || isMobile) && (
            <span className="font-display font-extrabold text-[0.9375rem] text-[var(--sidebar-foreground)] truncate">
              WriteReady
            </span>
          )}
        </Link>
        {!isMobile && <SidebarTrigger />}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          {/* The same palette Ctrl+K opens: a way to a page without hunting the menu. */}
          <button
            type="button"
            onClick={() => {
              handleNavClick();
              openCommandPalette();
            }}
            title={collapsed ? "Search or jump to…" : undefined}
            className={cn(
              "mb-2 flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--sidebar-accent)]/40 px-3 text-sm text-[var(--sidebar-foreground)]/70 transition-colors hover:bg-[var(--sidebar-accent)]/70 hover:text-[var(--sidebar-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)]",
              collapsed && "justify-center px-0",
            )}
          >
            <Search size={16} className="shrink-0" aria-hidden="true" />
            {collapsed ? (
              <span className="sr-only">Search or jump to a page</span>
            ) : (
              <>
                <span className="flex-1 truncate text-left">Search or jump to…</span>
                {showHints && (
                <kbd className="rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[0.6875rem] font-semibold">
                  {IS_MAC ? "⌘K" : "Ctrl K"}
                </kbd>
                )}
              </>
            )}
          </button>
          {groups.map((group) => (
            <div key={group.label ?? "main"} role="group" aria-label={group.label ?? undefined}>
              {group.label &&
                (collapsed ? (
                  <div aria-hidden="true" className="mx-3 my-2 border-t border-[var(--border-color)]" />
                ) : (
                  <p className="px-3.5 pb-1 pt-4 text-xs font-semibold text-[var(--sidebar-foreground)]/55">
                    {group.label}
                  </p>
                ))}
              <SidebarMenu>
                {group.items.map((item) => {
                  const isActive = location.pathname === item.to || location.pathname.startsWith(item.to + "/");
                  const Icon = item.icon;
                  const code = item.shortcut && showHints ? bindings[item.shortcut] : null;
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        className="relative gap-2.5 px-3"
                        variant="light"
                        isActive={isActive}
                        title={item.hint}
                        tooltip={code ? `${item.label} (${compactShortcut(code)})` : item.hint ? `${item.label}: ${item.hint}` : item.label}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          handleNavClick();
                          if (!isActive) announceOpening(item.to);
                          navigate(item.to);
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className={cn("grid size-7 shrink-0 place-items-center rounded-lg", item.well)}
                        >
                          <Icon size={item.well ? 15 : 18} />
                        </span>
                        {(open || isMobile) && <span className="truncate">{item.label}</span>}
                        {(open || isMobile) && item.meta && (
                          <span className="ml-auto font-mono text-sm font-semibold tabular-nums text-[var(--sidebar-foreground)]">{item.meta}</span>
                        )}
                        {(open || isMobile) && code && !isMobile && (
                          <kbd aria-hidden="true" className="ml-auto font-mono text-[0.6875rem] font-medium text-[var(--sidebar-foreground)]/55">
                            {compactShortcut(code)}
                          </kbd>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </div>
          ))}

          <SidebarMenu>
            {/* These leave the site, so they sit apart from the pages above. */}
            {[
              { href: TELEGRAM_CHANNEL_URL, label: "Telegram channel", Icon: Send },
              ...(botShown ? [{ href: TELEGRAM_BOT_URL, label: "Telegram bot", Icon: Bot }] : []),
            ].map(({ href, label, Icon }, i) => (
              <SidebarMenuItem key={href} className={i === 0 ? "mt-2 border-t border-[var(--border-color)] pt-2" : undefined}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={collapsed ? label : undefined}
                  onClick={handleNavClick}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium no-underline transition-colors",
                    "text-[var(--sidebar-foreground)]/70 hover:bg-[var(--sidebar-accent)]/60 hover:text-[var(--sidebar-foreground)]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)]",
                    collapsed ? "justify-center px-2" : "pr-2.5",
                  )}
                >
                  <Icon size={18} className="shrink-0" aria-hidden="true" />
                  {collapsed ? (
                    <span className="sr-only">{label} (opens in a new tab)</span>
                  ) : (
                    <>
                      <span className="flex-1 truncate">{label}</span>
                      <ArrowUpRight size={14} className="-ml-1.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </>
                  )}
                </a>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>

          {/* Reachable from inside the app too, not only from the public pages. */}
          {!collapsed && (
            <nav aria-label="Legal" className="mt-3 flex flex-wrap gap-x-3 gap-y-1 px-3.5 text-xs">
              <Link
                to="/privacy"
                onClick={handleNavClick}
                className="rounded text-[var(--sidebar-foreground)]/60 no-underline hover:text-[var(--sidebar-foreground)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)]"
              >
                Privacy
              </Link>
              <Link
                to="/terms"
                onClick={handleNavClick}
                className="rounded text-[var(--sidebar-foreground)]/60 no-underline hover:text-[var(--sidebar-foreground)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)]"
              >
                Terms
              </Link>
            </nav>
          )}
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        {user && (open || isMobile) && (
          <Popover.Root>
            <Popover.Trigger asChild>
              <button
                type="button"
                title="Plan and AI analyses"
                className="mb-2 flex w-full cursor-pointer items-center gap-2.5 rounded-lg border-none bg-transparent px-0.5 py-1 text-left transition-colors hover:bg-[var(--sidebar-accent)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)] data-[state=open]:bg-[var(--sidebar-accent)]/60"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" width={32} height={32} className="size-8 rounded-full object-cover shrink-0" />
                ) : (
                  <span aria-hidden="true" className="size-8 rounded-full bg-[var(--sidebar-accent)] text-[var(--sidebar-primary)] flex items-center justify-center text-xs font-bold shrink-0">
                    {firstName.charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold leading-tight text-[var(--sidebar-foreground)]">
                    {profile?.studentLogin ?? user.displayName ?? firstName}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[var(--sidebar-foreground)]/65">
                    {profile
                      ? paid
                        ? `${Math.max(0, limit - used).toLocaleString()} analyses left${bonus > 0 ? ` · +${bonus} bonus` : ""}`
                        : bonus > 0 ? `${bonusText} ready`
                        : freeLeft ? "Free analysis available" : "Free analysis used"
                      : "\u00a0"}
                  </p>
                </div>
                <ChevronUp size={16} className="shrink-0 text-[var(--sidebar-foreground)]/55" aria-hidden="true" />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                side="top"
                align="start"
                sideOffset={8}
                collisionPadding={12}
                className="z-50 w-[15.5rem] rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3.5 text-[var(--text-primary)] shadow-lg"
              >
                <div className="mb-3">
                  <SubscriptionBadge plan={profile?.plan ?? "free"} subscription={profile?.subscription} />
                </div>
                {profile && paid ? (
                  <>
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">AI analyses</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums">
                      {Math.max(0, limit - used).toLocaleString()}
                      <span className="ml-1 text-sm font-medium text-[var(--text-secondary)]">left</span>
                    </p>
                    <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--border-color)]">
                      <div
                        className={cn("h-full rounded-full", usedShare >= 85 ? "bg-red-500" : "bg-[var(--sidebar-primary)]")}
                        style={{ width: `${usedShare}%` }}
                      />
                    </div>
                    <dl className="mt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--text-secondary)]">Used this month</dt>
                        <dd className="font-mono font-semibold tabular-nums">{used.toLocaleString()}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--text-secondary)]">Monthly total</dt>
                        <dd className="font-mono font-semibold tabular-nums">{limit.toLocaleString()}</dd>
                      </div>
                      {bonus > 0 && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-[var(--text-secondary)]">Bonus reports</dt>
                          <dd className="font-mono font-semibold tabular-nums">{bonus.toLocaleString()}</dd>
                        </div>
                      )}
                      {usage?.renewsAt && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-[var(--text-secondary)]">Refills</dt>
                          <dd className="font-semibold">
                            {usage.renewsAt.toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </>
                ) : (
                  <>
                    {bonus > 0 && (
                      <div className="mb-3 border-b border-[var(--border-color)] pb-3">
                        <p className="text-xs font-semibold text-[var(--text-secondary)]">Full reports</p>
                        <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums">
                          {bonus.toLocaleString()}
                          <span className="ml-1 font-sans text-sm font-medium text-[var(--text-secondary)]">ready</span>
                        </p>
                        <p className="mt-1 text-xs leading-snug text-[var(--text-secondary)]">
                          Every sentence corrected. They never expire and are used before the free one.
                        </p>
                      </div>
                    )}
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">Free weekly analysis</p>
                    <p className={cn("mt-0.5 text-sm font-semibold", freeLeft ? "text-emerald-600 dark:text-emerald-400" : "")}>
                      {freeLeft ? "Available this week" : "Used, comes back next week"}
                    </p>
                  </>
                )}
                <Link
                  to="/account"
                  onClick={handleNavClick}
                  className="mt-3 block rounded-lg bg-[var(--sidebar-accent)] px-3 py-2 text-center text-xs font-semibold text-[var(--sidebar-primary)] no-underline hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)]"
                >
                  {paid ? "My Account" : "My Account and plans"}
                </Link>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}

        <div className={collapsed ? "flex flex-col items-center gap-2" : "flex items-center gap-2"}>
          <ThemeToggle />
          {/* Beside the sidebar on desktop; above the bell in the phone drawer. */}
          <NotificationBell side={isMobile ? "top" : "right"} />
          <ShortcutsButton />
          <button
            onClick={handleLogout}
            aria-label="Log out"
            title="Log out"
            className="ml-auto inline-flex items-center justify-center w-9 h-9 rounded-lg border-none cursor-pointer bg-transparent text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
          >
            <LogOut size={16} />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
