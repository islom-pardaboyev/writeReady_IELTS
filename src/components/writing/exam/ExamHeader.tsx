import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { NavLink } from "react-router";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Menu,
  Send,
  Type,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
  ArrowRightLeft,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { useTheme } from "@/hooks/useTheme";
import { inTelegram, matchTelegramColours, telegramWebAppLoaded } from "@/lib/telegramWebApp";
import {
  EXAM_ZOOMS,
  WRITING_FONTS,
  fontFamilyOf,
  updateWritingSettings,
  useWritingSettings,
  zoomOf,
  type ExamZoom,
  type WritingFont,
} from "@/lib/writingSettings";

/*
 * The top of every writing mode, made like the real IELTS on computer screen
 * (Inspera): the IELTS mark, the test taker's name, a connection icon, a
 * messages bell and the ☰ Options button. Options opens a full screen page as
 * on the test: "Go to submission page" in red, then Contrast and Text size,
 * plus WriteReady's own Font, Go to (the other modes) and the mode's actions.
 */

export type WritingMode = "mock" | "practice" | "quick" | "relax";

const MODES: { mode?: WritingMode; to: string; label: string }[] = [
  { mode: "mock", to: "/writing/mock", label: "Mock Exam" },
  { mode: "practice", to: "/writing/practice", label: "Practice" },
  { mode: "quick", to: "/writing/quick", label: "Quick Write" },
  { mode: "relax", to: "/writing/relax", label: "Relax" },
  { to: "/dashboard", label: "Dashboard" },
];

const FONT_LABELS: Record<WritingFont, string> = { exam: "Arial", sans: "Inter", serif: "Source Serif" };

export interface ExamAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
}

/** The registered name in place of the test's "Test taker ID". */
function useTestTakerName(): string {
  const { user, profile } = useAuth();
  return (
    user?.displayName?.trim() ||
    profile?.studentLogin?.trim() ||
    user?.email?.split("@")[0] ||
    "Test taker"
  );
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

/**
 * Props for a writing screen's root element: the exam look, the chosen font,
 * the contrast and the text size, so every mode applies them the same way.
 */
export function useExamScreenProps() {
  const writing = useWritingSettings();
  const { resolvedTheme } = useTheme();
  return {
    "data-exam-look": writing.examLook ? "" : undefined,
    "data-contrast": writing.yellow && resolvedTheme === "dark" ? "yellow" : undefined,
    style: { fontFamily: fontFamilyOf(writing), "--exam-zoom": zoomOf(writing) } as CSSProperties,
  };
}

/** The IELTS word mark, drawn as text so nothing is fetched. */
function IeltsMark({ className = "" }: { className?: string }) {
  return (
    <span
      aria-label="IELTS"
      role="img"
      className={`select-none font-black leading-none tracking-[-0.02em] text-[#e31837] ${className}`}
      style={{ fontFamily: 'Arial, "Helvetica Neue", Helvetica, sans-serif' }}
    >
      IELTS
    </span>
  );
}

export function ExamHeader({
  mode,
  status,
  submitLabel,
  onSubmit,
  submitDisabled,
  actions = [],
  confirmLeave,
}: {
  mode: WritingMode;
  /**
   * The clock. As on the real test it sits large in the middle of the bar; on
   * a phone there is no room there, so it goes under the name instead. It is
   * drawn twice (one hidden by screen width), so it sizes itself in `em`.
   */
  status?: ReactNode;
  /** The red first row of Options, e.g. "Finish exam". */
  submitLabel: string;
  onSubmit: () => void;
  submitDisabled?: boolean;
  /** The mode's own buttons (New question, Start over…), listed in Options. */
  actions?: ExamAction[];
  /** Asks about unsaved work before going to another mode; calls preventDefault to stay. */
  confirmLeave?: (e: MouseEvent) => void;
}) {
  const name = useTestTakerName();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  const close = () => {
    setOpen(false);
    menuButton.current?.focus();
  };

  // Inside Telegram the bar above the page takes this header's colour, so the two read as one.
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (!inTelegram()) return;
    let live = true;
    const paint = () => telegramWebAppLoaded().then((app) => { if (live && app) matchTelegramColours(app); });
    requestAnimationFrame(paint);
    return () => {
      live = false;
      // Header gone from the page: the bar goes back to the page colour.
      setTimeout(() => void telegramWebAppLoaded().then((app) => { if (app) matchTelegramColours(app); }), 0);
    };
  }, [resolvedTheme]);

  return (
    <header data-exam-header className="exam-header sticky top-0 z-30 flex h-14 shrink-0 items-stretch border-b border-neutral-300 bg-white text-black dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
      <div className="flex min-w-0 flex-1 items-start gap-4 pl-4 sm:gap-8">
        <IeltsMark className="mt-[13px] shrink-0 text-[27px] sm:text-[30px]" />
        <div className="min-w-0 pt-2 leading-tight">
          <p className="truncate text-[15px] font-semibold sm:text-base" title="Test taker">
            {name}
          </p>
          {status && (
            <div className="mt-0.5 text-sm sm:hidden">
              <span data-tour="timer" className="inline-flex">{status}</span>
            </div>
          )}
        </div>
      </div>

      {status && (
        <div className="exam-header-center pointer-events-none absolute inset-y-0 left-1/2 flex -translate-x-1/2 items-center text-base max-sm:hidden [&>*]:pointer-events-auto">
          <span data-tour="timer" className="inline-flex px-1">{status}</span>
        </div>
      )}

      <div className="flex shrink-0 items-stretch">
        <span
          role="img"
          aria-label={online ? "Connected" : "Offline"}
          title={online ? "Connected" : "Offline: your writing is kept in this browser"}
          className={`flex w-12 items-center justify-center max-sm:hidden ${online ? "" : "text-red-600 dark:text-red-400"}`}
        >
          {online ? <Wifi aria-hidden="true" className="size-6" strokeWidth={2.5} /> : <WifiOff aria-hidden="true" className="size-6" strokeWidth={2.5} />}
        </span>
        {/* Messages: the site's own notifications and WriteReady news. */}
        <div className="flex items-stretch">
          <NotificationBell variant="exam" />
        </div>
        <button
          ref={menuButton}
          type="button"
          data-tour="options"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="flex w-[53px] items-center justify-center bg-black/5 transition-colors hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 dark:bg-white/10 dark:hover:bg-white/15"
        >
          <span className="sr-only">Options</span>
          <Menu aria-hidden="true" className="size-7" strokeWidth={2.75} />
        </button>
      </div>

      {open && (
        <ExamOptions
          mode={mode}
          submitLabel={submitLabel}
          submitDisabled={submitDisabled}
          onSubmit={() => {
            setOpen(false);
            onSubmit();
          }}
          actions={actions.map((a) => ({
            ...a,
            onClick: () => {
              setOpen(false);
              a.onClick();
            },
          }))}
          confirmLeave={confirmLeave}
          onClose={close}
        />
      )}
    </header>
  );
}

type Page = "main" | "contrast" | "size" | "font" | "goto";
const PAGE_TITLES: Record<Page, string> = {
  main: "Options",
  contrast: "Contrast",
  size: "Text size",
  font: "Font",
  goto: "Go to",
};

const group = "w-full overflow-hidden rounded-[5px] border border-[#c1c1c1] dark:border-neutral-600";
const rowBase =
  "flex h-[75px] w-full items-center gap-5 px-8 text-left text-[17.6px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 disabled:opacity-50";
const row = `${rowBase} border-b border-[#c1c1c1] bg-white text-black last:border-b-0 hover:bg-[#e6e6e6] dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800`;

function Choice({ selected, label, onClick, style }: { selected: boolean; label: ReactNode; onClick: () => void; style?: CSSProperties }) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onClick} className={row} style={style}>
      <span className="flex w-6 shrink-0 justify-center">{selected && <Check aria-hidden="true" className="size-5" strokeWidth={3.5} />}</span>
      <span className="min-w-0 flex-1">{label}</span>
    </button>
  );
}

function Item({ icon: Icon, label, value, onClick }: { icon: LucideIcon; label: string; value?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={row}>
      <Icon aria-hidden="true" className="size-5 shrink-0 text-[#c1c1c1] dark:text-neutral-500" />
      <span className="min-w-0 flex-1">{label}</span>
      {value && <span className="text-[15px] text-neutral-500 dark:text-neutral-400">{value}</span>}
      <ChevronRight aria-hidden="true" className="size-5 shrink-0" strokeWidth={3} />
    </button>
  );
}

function ExamOptions({
  mode,
  submitLabel,
  submitDisabled,
  onSubmit,
  actions,
  confirmLeave,
  onClose,
}: {
  mode: WritingMode;
  submitLabel: string;
  submitDisabled?: boolean;
  onSubmit: () => void;
  actions: ExamAction[];
  confirmLeave?: (e: MouseEvent) => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState<Page>("main");
  const writing = useWritingSettings();
  const { resolvedTheme, setTheme } = useTheme();
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Each page starts with its title, so a screen reader reads where it is.
  useEffect(() => titleRef.current?.focus(), [page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (page === "main") onClose();
      else setPage("main");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, onClose]);

  const contrast = resolvedTheme === "dark" ? (writing.yellow ? "yellow" : "dark") : "light";
  const setContrast = (c: "light" | "dark" | "yellow") => {
    setTheme(c === "light" ? "light" : "dark");
    updateWritingSettings({ yellow: c === "yellow" });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[200] overflow-y-auto bg-white pt-[var(--tg-top,0px)] text-black dark:bg-neutral-900 dark:text-neutral-100"
    >
      <div className="relative flex h-16 items-start justify-center">
        {page !== "main" && (
          <button
            type="button"
            onClick={() => setPage("main")}
            className="absolute left-1 top-2 flex items-center gap-0.5 rounded px-1.5 py-1 text-[27px] leading-none hover:bg-black/5 focus-ring-exam dark:hover:bg-white/10"
          >
            <ChevronLeft aria-hidden="true" className="size-7" strokeWidth={3} />
            <span className="max-sm:sr-only">Options</span>
          </button>
        )}
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className="mt-[21px] text-[27.2px] leading-none outline-none">
          {PAGE_TITLES[page]}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close options"
          className="absolute right-0 top-0 flex size-16 items-center justify-center bg-black/5 transition-colors hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 dark:bg-white/10 dark:hover:bg-white/15"
        >
          <X aria-hidden="true" className="size-7" strokeWidth={3.5} />
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-[700px] flex-col gap-4 px-4 pb-10 pt-2">
        {page === "main" && (
          <>
            <div className={group}>
              <button
                type="button"
                onClick={onSubmit}
                disabled={submitDisabled}
                className={`${rowBase} bg-[#e31837] text-white hover:bg-[#c8102e]`}
              >
                <Send aria-hidden="true" className="size-5 shrink-0" />
                <span className="min-w-0 flex-1">{submitLabel}</span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0" strokeWidth={3} />
              </button>
            </div>

            <div className={group}>
              <Item icon={Contrast} label="Contrast" onClick={() => setPage("contrast")} />
              <Item icon={ZoomIn} label="Text size" onClick={() => setPage("size")} />
              <Item icon={Type} label="Font" value={FONT_LABELS[writing.font]} onClick={() => setPage("font")} />
              <Item icon={ArrowRightLeft} label="Go to" onClick={() => setPage("goto")} />
            </div>

            {actions.length > 0 && (
              <div className={group}>
                {actions.map(({ label, icon: Icon, onClick, disabled }) => (
                  <button key={label} type="button" onClick={onClick} disabled={disabled} className={row}>
                    <Icon aria-hidden="true" className="size-5 shrink-0 text-[#c1c1c1] dark:text-neutral-500" />
                    <span className="min-w-0 flex-1">{label}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {page === "contrast" && (
          <div role="radiogroup" aria-label="Contrast" className={group}>
            <Choice selected={contrast === "light"} label="Black on white" onClick={() => setContrast("light")} />
            <Choice selected={contrast === "dark"} label="White on black" onClick={() => setContrast("dark")} />
            <Choice selected={contrast === "yellow"} label="Yellow on black" onClick={() => setContrast("yellow")} />
          </div>
        )}

        {page === "size" && (
          <div role="radiogroup" aria-label="Text size" className={group}>
            {EXAM_ZOOMS.map((z) => (
              <Choice
                key={z.id}
                selected={writing.zoom === z.id}
                label={z.label}
                onClick={() => updateWritingSettings({ zoom: z.id as ExamZoom })}
              />
            ))}
          </div>
        )}

        {page === "font" && (
          <div role="radiogroup" aria-label="Font" className={group}>
            {WRITING_FONTS.map((f) => (
              <Choice
                key={f.id}
                selected={writing.font === f.id}
                label={
                  <>
                    {FONT_LABELS[f.id]}
                    {f.id === "exam" && <span className="ml-2 text-[15px] text-neutral-500 dark:text-neutral-400">as on the test</span>}
                  </>
                }
                style={{ fontFamily: f.family }}
                onClick={() => updateWritingSettings({ font: f.id })}
              />
            ))}
          </div>
        )}

        {page === "goto" && (
          <nav aria-label="Go to" className={group}>
            {MODES.map(({ mode: m, to, label }) => (
              <NavLink
                key={to}
                to={to}
                aria-current={m === mode ? "page" : undefined}
                onClick={(e) => {
                  if (m === mode) {
                    e.preventDefault();
                    onClose();
                    return;
                  }
                  confirmLeave?.(e);
                }}
                className={row}
              >
                <span className="flex w-6 shrink-0 justify-center">{m === mode && <Check aria-hidden="true" className="size-5" strokeWidth={3.5} />}</span>
                <span className="min-w-0 flex-1">{label}</span>
                {m !== mode && <ChevronRight aria-hidden="true" className="size-5 shrink-0" strokeWidth={3} />}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
