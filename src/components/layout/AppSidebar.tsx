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
  Coffee,
  Timer,
  Zap,
  type LucideIcon,
  Gauge,
} from "lucide-react";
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

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  beta?: boolean;
  /** Mode items wear the same coloured square as the dashboard's mode cards. */
  well?: string;
}

// The four writing modes are one click away from anywhere, with the colours
// they have on the dashboard.
const NAV_GROUPS: { label: string | null; items: NavItem[] }[] = [
  { label: null, items: [{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  {
    label: "Write",
    items: [
      { to: "/writing/mock", label: "Mock Exam", icon: Timer, well: "bg-brand-600 text-white" },
      { to: "/writing/practice", label: "Practice", icon: PenLine, well: "bg-field-mint text-field-ink" },
      { to: "/writing/quick", label: "Quick Write", icon: Zap, well: "bg-field-amber text-field-ink" },
      { to: "/writing/relax", label: "Relax", icon: Coffee, well: "bg-field-lilac text-field-ink" },
    ],
  },
  {
    label: "Learn",
    items: [
      { to: "/level-test", label: "Level test", icon: Gauge },
      { to: "/questions", label: "Sample answers", icon: BookOpenCheck, beta: true },
      { to: "/blog", label: "Blog", icon: Newspaper },
    ],
  },
  {
    label: "Account",
    items: [
      { to: "/pricing", label: "Pricing", icon: Wallet },
      { to: "/account", label: "My Account", icon: UserIcon },
    ],
  },
];

export function AppSidebar() {
  const { user, profile, logOut, avatarUrl } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { open, isMobile, setMobileOpen } = useSidebar();
  const collapsed = !open && !isMobile;
  // Admin -> Telegram bot: hidden from the site until the admin announces it.
  const botShown = useShowTelegramBot();

  const { usage } = useUsage(user?.uid ?? null);
  const paid = isPaidPlan(profile?.plan);
  const used = usage?.count ?? 0;
  const limit = usage?.limit ?? 0;
  const usedShare = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const freeLeft = hasFreeReportThisWeek(profile?.freeUsage);

  const firstName = user?.displayName
    ? user.displayName.split(" ")[0]
    : (user?.email?.split("@")[0] ?? "");

  const handleNavClick = () => {
    if (isMobile) setMobileOpen(false);
  };

  const handleLogout = async () => {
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
          {NAV_GROUPS.map((group) => (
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
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        className="relative gap-2.5 px-3"
                        variant="light"
                        isActive={isActive}
                        tooltip={item.label}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          handleNavClick();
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
                        {item.beta && (open || isMobile) && (
                          <span className="ml-auto inline-flex shrink-0 items-center rounded-full bg-[var(--sidebar-accent)] px-1.5 py-0.5 text-[0.5625rem] font-bold tracking-wide text-[var(--sidebar-primary)]">
                            BETA
                          </span>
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
          <div className="mb-3">
            <Link
              to="/account"
              onClick={handleNavClick}
              title="Open My Account"
              className="flex items-center gap-2.5 rounded-lg px-0.5 py-1 no-underline transition-colors hover:bg-[var(--sidebar-accent)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)]"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" width={36} height={36} className="size-9 rounded-full object-cover shrink-0" />
              ) : (
                <span aria-hidden="true" className="w-9 h-9 rounded-full bg-[var(--sidebar-accent)] text-[var(--sidebar-primary)] flex items-center justify-center text-xs font-bold shrink-0">
                  {firstName.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--sidebar-foreground)] truncate">
                  {profile?.studentLogin ?? user.displayName ?? firstName}
                </p>
                <div className="mt-0.5">
                  <SubscriptionBadge plan={profile?.plan ?? "free"} subscription={profile?.subscription} />
                </div>
              </div>
            </Link>

            {profile && (
              <div className="mt-2.5 px-0.5">
                {paid ? (
                  <>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs text-[var(--sidebar-foreground)]/70">
                      <span>AI analyses left</span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--sidebar-foreground)]">
                        {Math.max(0, limit - used).toLocaleString()}
                      </span>
                    </div>
                    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-[var(--border-color)]">
                      <div
                        className={cn("h-full rounded-full", usedShare >= 85 ? "bg-red-500" : "bg-[var(--sidebar-primary)]")}
                        style={{ width: `${usedShare}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <div className="flex items-baseline justify-between gap-2 text-xs text-[var(--sidebar-foreground)]/70">
                    <span>Free weekly analysis</span>
                    <span className={cn("font-semibold", freeLeft ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--sidebar-foreground)]")}>
                      {freeLeft ? "Available" : "Used"}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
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
