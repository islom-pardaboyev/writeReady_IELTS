import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { LogOut } from "lucide-react";
import Logo from "/logo.svg";
import { LazyChatBot } from "../ui/LazyChatBot";
import { AppSidebar } from "./AppSidebar";
import { SkipLink } from "./SkipLink";
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { ShortcutsButton } from "@/components/shortcuts/ShortcutsButton";
import { useAuth } from "../../hooks/useAuth";
import { useScrolled } from "../../hooks/useMotion";

interface AppShellProps {
  children: ReactNode;
  /** Render a slim top bar instead of the full app sidebar — for immersive, full-width surfaces like the feedback report. */
  minimal?: boolean;
  /** With `minimal`: a page's own top bar in place of the slim one (the feedback report has its own). */
  topBar?: ReactNode;
}

function MinimalTopBar() {
  const { logOut } = useAuth();
  const navigate = useNavigate();
  const scrolled = useScrolled();

  const handleLogout = async () => {
    await logOut();
    navigate("/");
  };

  return (
    <header data-scrolled={scrolled} className="hdr-shrink liquid-glass liquid-glass-bar sticky top-0 z-30 flex items-center justify-between h-14 px-4 sm:px-6">
      <Link to="/dashboard" className="flex items-center gap-2 no-underline min-w-0">
        <img src={Logo} width={28} height={28} alt="" className="shrink-0" />
        <span className="font-bold text-sm text-[var(--text-primary)] truncate hidden sm:inline">
          WriteReady
        </span>
      </Link>
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <NotificationBell />
        <ShortcutsButton />
        <button
          onClick={handleLogout}
          aria-label="Log out"
          title="Log out"
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] cursor-pointer text-[var(--text-secondary)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}

/** The signed-in phone bar. Its own component, so scrolling redraws only the bar. */
function PhoneBar() {
  const scrolled = useScrolled();
  return (
    <div data-scrolled={scrolled} className="hdr-shrink-pad liquid-glass liquid-glass-bar md:hidden sticky top-0 z-20 flex items-center gap-2 px-3 py-2 [--lg-tint:var(--ds-surface)]">
      <SidebarTrigger className="text-ds-ink-2 dark:text-ds-ink-2 hover:bg-ds-nav-hover dark:hover:bg-ds-nav-hover" />
      <Link to="/dashboard" className="flex items-center gap-2 no-underline">
        <img src={Logo} width={24} height={24} alt="" className="rounded-[7px]" />
        <span className="font-display text-[15px] font-extrabold tracking-[-0.01em] text-ds-ink">WriteReady</span>
      </Link>
    </div>
  );
}

export function AppShell({ children, minimal = false, topBar }: AppShellProps) {
  if (minimal) {
    return (
      <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)]">
        <SkipLink />
        {topBar ?? <MinimalTopBar />}
        {/* The bottom padding keeps the assistant button from covering the last row of a page. */}
        <main id="main-content" tabIndex={-1} className="outline-none bg-[var(--bg-base)] pb-20">{children}</main>
        <LazyChatBot />
      </div>
    );
  }

  return (
    <SidebarProvider>
      <SkipLink />
      <div className="flex min-h-screen bg-ds-bg text-ds-ink">
        <AppSidebar />
        {/* The window scrolls these pages, not the inset, so the inset must not
            be a scroll container: its overflow-y-auto made every sticky element
            inside (this top bar, the My Account card) scroll away. Clip still
            stops wide content from scrolling the page sideways. */}
        <SidebarInset className="overflow-x-clip overflow-y-visible">
          <PhoneBar />
          <main id="main-content" tabIndex={-1} className="outline-none flex-1 bg-ds-bg pb-20">{children}</main>
        </SidebarInset>
      </div>
      <LazyChatBot />
    </SidebarProvider>
  );
}
