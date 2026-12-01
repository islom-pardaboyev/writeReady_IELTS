import { lazy, Suspense, useEffect, useRef, useSyncExternalStore } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { Download, LayoutDashboard, LogOut, Menu, Star, User, Wallet } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { canInstall, getVersion, install, subscribe } from "@/lib/pwaInstall";
// A file in public/: a plain address, so the build's Node render of the sample pages can load this header too.
const Logo = "/logo.svg";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Button } from "../ui/Button";
// Loaded only for a signed-in student: it reads the database, which the build's Node render of the sample pages must not load.
const NotificationBell = lazy(() => import("../ui/NotificationBell").then((m) => ({ default: m.NotificationBell })));
import { formatUZS } from '@/lib/money';


export function SubscriptionBadge({
  plan,
  subscription,
}: {
  plan: string;
  subscription?: string;
}) {
  if (plan === "forever" || subscription === "forever") {
    return (
      <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wider bg-amber-100 text-amber-700 border border-amber-200 rounded-full px-2 py-0.5 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700">
        <span aria-hidden="true">♾️</span> LIFETIME
      </span>
    );
  }
  if (plan === "premium") {
    return (
      <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wider bg-brand-50 text-brand-700 border border-brand-200 rounded-full px-2 py-0.5 dark:bg-brand-900/30 dark:text-brand-300 dark:border-brand-700">
        <span aria-hidden="true">✓</span> PREMIUM
      </span>
    );
  }
  if (plan === "standard") {
    return (
      <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wider bg-brand-50 text-brand-700 border border-brand-200 rounded-full px-2 py-0.5 dark:bg-brand-900/30 dark:text-brand-300 dark:border-brand-700">
        <span aria-hidden="true">⭐</span> STANDARD
      </span>
    );
  }
  if (plan === "custom") {
    return (
      <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wider bg-brand-50 text-brand-700 border border-brand-200 rounded-full px-2 py-0.5 dark:bg-brand-900/30 dark:text-brand-300 dark:border-brand-700">
        <span aria-hidden="true">✓</span> CUSTOM
      </span>
    );
  }
  if (plan === "basic") {
    return (
      <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wider bg-brand-50 text-brand-600 border border-brand-200 rounded-full px-2 py-0.5 dark:bg-brand-900/30 dark:text-brand-300 dark:border-brand-700">
        <span aria-hidden="true">✓</span> BASIC
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wider bg-slate-100 text-slate-500 border border-slate-200 rounded-full px-2 py-0.5 dark:bg-neutral-800 dark:text-neutral-400 dark:border-neutral-700">
      Free
    </span>
  );
}

const navLinkClass =
  "text-[var(--text-primary)] text-[0.9375rem] font-semibold px-3.5 py-2 rounded-full no-underline hover:bg-[var(--bg-subtle)] transition-colors aria-[current=page]:bg-[var(--accent)] aria-[current=page]:text-[var(--accent-foreground)]";

// The site's main links, in order. This is the one header of the whole site,
// including the sample-answer pages (src/components/questions/QuestionsShell.tsx).
const NAV_LINKS: [to: string, label: string][] = [
  ["/writing/mock", "Writing"],
  ["/level-test", "Level test"],
  ["/questions", "Sample answers"],
  ["/blog", "Blog"],
  ["/pricing", "Pricing"],
];

const dropdownLinkClass =
  "flex items-center gap-2.5 px-3 py-2 text-sm text-[var(--text-primary)] no-underline cursor-pointer hover:bg-[var(--bg-subtle)] rounded-md mx-1";

/**
 * The breakpoint is lg: below 1024px the full row (logo, four links, theme
 * toggle, sign in and the Start Free button) adds up to more than the screen,
 * so tablets and phones get the menu button instead.
 */
/**
 * `onBrand` is for pages that open on the brand colour (the home page, the
 * pricing page and the blog): at the top of the page the bar has no background
 * of its own, so it reads as part of that band, with white text and an amber
 * button. As the page scrolls it narrows into a white pill and the colours
 * turn to the normal ink, so it stays readable over anything.
 */
export function Header({ onBrand = false }: { onBrand?: boolean } = {}) {
  const { user, profile, logOut, avatarUrl } = useAuth();
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  // The bar is a floating pill. As the page scrolls (the first 140px) it narrows
  // and shortens, its glass gets denser and the shadow comes in: --hp runs 0 to 1
  // on the header and everything below reads it. Under reduced motion it simply
  // stays in its scrolled form.
  // GSAP arrives in its own download a moment after the page, so it is not
  // part of every page's first load (the Mini App and dashboard never use it).
  useEffect(() => {
    let revert: (() => void) | undefined;
    let live = true;
    void import("@/lib/gsapSetup").then(({ gsap }) => {
      if (!live || !root.current || !bar.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const scrollTrigger = { start: 0, end: 140, scrub: 0.4 };
        gsap.to(root.current, { "--hp": 1, ease: "none", scrollTrigger });
        // The band behind a brand-field header stays opaque until the hero has scrolled up under it.
        gsap.to(root.current, { "--wb": 0, ease: "none", scrollTrigger: { start: 76, end: 84, scrub: true } });
        gsap.to(bar.current, { maxWidth: 1040, height: 56, ease: "none", scrollTrigger });
      });
      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set(root.current, { "--hp": 1, "--wb": 0 });
        gsap.set(bar.current, { maxWidth: 1040, height: 56 });
      });
      revert = () => mm.revert();
    });
    return () => {
      live = false;
      revert?.();
    };
  }, []);

  // Re-render when the browser decides the app became installable, which it
  // does a moment after load rather than at mount.
  useSyncExternalStore(subscribe, getVersion, getVersion);
  const installable = canInstall();

  // Admin accounts should not appear as regular users in the header
  const isAdminAccount = user?.email?.endsWith("@writeready.internal") ?? false;

  const firstName = user?.displayName
    ? user.displayName.split(" ")[0]
    : (user?.email?.split("@")[0] ?? "");

  const handleLogout = async () => {
    await logOut();
    navigate("/");
  };

  return (
    <>
      <header
        ref={root}
        data-site-header
        className={`pointer-events-none sticky top-0 z-30 px-2 pb-3 pt-3 [--hdr-card:var(--bg-card)] [--hdr-border:var(--border-color)] [--hdr-ink:var(--ink-blue)] [--hdr-accent-fg:var(--accent-foreground)] [--hdr-accent:var(--accent)] [--hdr-subtle:var(--bg-subtle)] [--hdr-t2:var(--text-secondary)] [--hdr-text:var(--text-primary)] [--hp:0] sm:px-4${onBrand ? " hdr-brand [--wb:1] [--hdr-bg:var(--color-brand-700)] dark:[--hdr-bg:var(--color-brand-900)]" : ""}`}
        style={
          onBrand
            ? ({
                // --sw: 0 to 1 over a narrow stretch, where the text and buttons change colour; --bw: the pill's glass coming in just before it.
                "--sw": "clamp(0, calc((var(--hp) - 0.38) * 10), 1)",
                "--bw": "clamp(0, calc((var(--hp) - 0.15) * 3), 1)",
                background: "color-mix(in srgb, var(--hdr-bg) calc(var(--wb, 1) * 100%), transparent)",
              } as React.CSSProperties)
            : undefined
        }
      >
        <div
          ref={bar}
          className="pointer-events-auto mx-auto grid h-[68px] max-w-[1280px] grid-cols-[1fr_auto] items-center gap-2 rounded-full lg:grid-cols-[1fr_auto_1fr] border border-[var(--border-color)] px-4 sm:px-6"
          style={
            onBrand
              ? {
                  "--text-primary": "color-mix(in srgb, var(--hdr-text) calc(var(--sw) * 100%), #fff)",
                  "--text-secondary": "color-mix(in srgb, var(--hdr-t2) calc(var(--sw) * 100%), rgb(255 255 255 / 0.85))",
                  "--border-color": "color-mix(in srgb, var(--hdr-border) calc(var(--sw) * 100%), rgb(255 255 255 / 0))",
                  "--ink-blue": "color-mix(in srgb, var(--hdr-ink) calc(var(--sw) * 100%), var(--lime))",
                  "--bg-card": "color-mix(in srgb, var(--hdr-card) calc(var(--sw) * 100%), transparent)",
                  // The account button, the current page's pill and link hovers use these two pairs.
                  "--bg-subtle": "color-mix(in srgb, var(--hdr-subtle) calc(var(--sw) * 100%), rgb(255 255 255 / 0.16))",
                  "--accent": "color-mix(in srgb, var(--hdr-accent) calc(var(--sw) * 100%), rgb(255 255 255 / 0.2))",
                  "--accent-foreground": "color-mix(in srgb, var(--hdr-accent-fg) calc(var(--sw) * 100%), #fff)",
                  background: "color-mix(in srgb, var(--hdr-card) calc(var(--bw) * 94%), transparent)",
                  backdropFilter: "blur(calc(var(--bw) * 22px))",
                  WebkitBackdropFilter: "blur(calc(var(--bw) * 22px))",
                  boxShadow: "0 14px 34px -18px rgb(15 23 42 / calc(0.32 * var(--bw)))",
                } as React.CSSProperties
              : {
                  background: "color-mix(in srgb, var(--bg-card) calc(70% + 22% * var(--hp)), transparent)",
                  backdropFilter: "blur(calc(10px + 12px * var(--hp))) saturate(1.5)",
                  WebkitBackdropFilter: "blur(calc(10px + 12px * var(--hp))) saturate(1.5)",
                  boxShadow: "0 14px 34px -18px rgb(15 23 42 / calc(0.1 + 0.32 * var(--hp)))",
                }
          }
        >
        <Link to="/" className="flex shrink-0 items-center gap-2 no-underline">
          <img
            src={Logo}
            width={40}
            height={40}
            className="size-8 sm:size-[40px]"
            alt=""
          />
          <span className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] whitespace-nowrap">
            WriteReady{" "}
            <span className="hidden text-[var(--ink-blue)] sm:inline">
              IELTS
            </span>
          </span>
        </Link>

        {/* Logo at the left, the links in the middle, the account and sign-in at the right. */}
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map(([to, label]) => (
            <NavLink key={to} to={to} className={navLinkClass}>
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center justify-self-end gap-1">
          <ThemeToggle />
          {user && <Suspense fallback={null}><NotificationBell /></Suspense>}

          {user && !isAdminAccount ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                {/* Avatar only on a phone; the name and chevron need room the
                    row does not have next to the menu button. */}
                <Button variant="secondary" className="px-2 md:px-4">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={firstName}
                      width={30}
                      height={30}
                      className="size-[30px] rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0">
                      {firstName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden md:inline">{firstName}</span>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    className="hidden opacity-60 shrink-0 md:block"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 4l4 4 4-4"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                sideOffset={8}
                className="w-56 py-1 bg-[var(--bg-card)] border-[var(--border-color)]"
              >
                <div className="px-3 py-2.5 border-b border-[var(--border-color)]">
                  <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                    {profile?.studentLogin ?? user.displayName ?? firstName}
                  </p>
                  {profile?.centerName ? (
                    <p className="text-xs text-brand-blue-600 font-medium truncate mt-0.5">
                      <span aria-hidden="true">🏫</span> {profile.centerName}
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {user.email}
                    </p>
                  )}
                  <div className="mt-2">
                    <SubscriptionBadge
                      plan={profile?.plan ?? "free"}
                      subscription={profile?.subscription}
                    />
                  </div>
                </div>

                <Link
                  to="/pricing"
                  className="flex items-center justify-between gap-2 px-3 py-2.5 mx-1 mt-1 rounded-md no-underline cursor-pointer hover:bg-[var(--bg-subtle)] transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-sm text-[var(--text-primary)]">
                    <Wallet className="size-4 text-[var(--text-secondary)]" aria-hidden="true" /> Balance
                  </span>
                  <span className="text-sm font-bold font-mono text-emerald-600">
                    {formatUZS(profile?.balanceUZS ?? 0)}
                  </span>
                </Link>

                <DropdownMenuItem asChild>
                  <Link
                    to="/dashboard"
                    className="flex items-center gap-2.5 px-3 py-2 text-sm text-[var(--text-primary)] no-underline cursor-pointer hover:bg-[var(--bg-subtle)] rounded-md mx-1"
                  >
                    <LayoutDashboard className="size-4 text-[var(--text-secondary)]" aria-hidden="true" /> Dashboard
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem asChild>
                  <Link
                    to="/account"
                    className="flex items-center gap-2.5 px-3 py-2 text-sm text-[var(--text-primary)] no-underline cursor-pointer hover:bg-[var(--bg-subtle)] rounded-md mx-1"
                  >
                    <User className="size-4 text-[var(--text-secondary)]" aria-hidden="true" /> My Account
                  </Link>
                </DropdownMenuItem>

                {(profile?.plan === "free" || !profile) && (
                  <DropdownMenuItem asChild>
                    <Link
                      to="/pricing"
                      className="flex items-center gap-2.5 px-3 py-2 text-sm text-amber-700 font-semibold no-underline cursor-pointer hover:bg-amber-50 rounded-md mx-1 dark:text-amber-400 dark:hover:bg-amber-900/20"
                    >
                      <Star className="size-4" aria-hidden="true" /> Upgrade plan
                    </Link>
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator className="my-1 bg-[var(--border-color)]" />

                <DropdownMenuItem
                  onSelect={handleLogout}
                  className="flex items-center gap-2.5 px-3 py-2 text-sm text-red-600 cursor-pointer hover:bg-red-50 rounded-md mx-1 dark:text-red-400 dark:hover:bg-red-900/20"
                >
                  <LogOut className="size-4" aria-hidden="true" /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Link
                to="/auth?mode=login"
                className={`hidden lg:inline-block ${navLinkClass}`}
              >
                Sign in
              </Link>
              <Link
                to="/auth?mode=signup"
                data-cta
                className="ml-1 bg-[var(--ink-blue-solid)] text-white text-sm font-bold px-4 md:px-5 py-2.5 rounded-full no-underline whitespace-nowrap hover:opacity-90 transition-opacity dark:bg-brand-600"
              >
                Start Free
              </Link>
            </>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              align="end"
              sideOffset={8}
              className="w-48 py-1 bg-[var(--bg-card)] border-[var(--border-color)]"
            >
              {installable && (
                <>
                  <DropdownMenuItem
                    onSelect={install}
                    className={`${dropdownLinkClass} font-semibold text-[var(--ink-blue)]`}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download app
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1 bg-[var(--border-color)]" />
                </>
              )}

              {NAV_LINKS.map(([to, label]) => (
                <DropdownMenuItem key={to} asChild>
                  <Link to={to} className={dropdownLinkClass}>
                    {label}
                  </Link>
                </DropdownMenuItem>
              ))}

              {!user && (
                <>
                  <DropdownMenuSeparator className="my-1 bg-[var(--border-color)]" />
                  <DropdownMenuItem asChild>
                    <Link to="/auth?mode=login" className={dropdownLinkClass}>
                      Sign in
                    </Link>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        </div>
      </header>
    </>
  );
}
