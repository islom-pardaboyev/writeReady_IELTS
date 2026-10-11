import type { MouseEvent } from "react";
import { NavLink } from "react-router";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type WritingMode = "mock" | "practice" | "quick" | "relax";

const DESTINATIONS: { mode?: WritingMode; to: string; label: string }[] = [
  { mode: "mock", to: "/writing/mock", label: "Mock Exam" },
  { mode: "practice", to: "/writing/practice", label: "Practice" },
  { mode: "quick", to: "/writing/quick", label: "Quick Write" },
  { mode: "relax", to: "/writing/relax", label: "Relax" },
  { to: "/", label: "Home" },
];

/**
 * One "Go to" menu in the top bar of every writing mode, listing the other
 * modes and Home. Tablet and desktop only: a phone's bar has no room for it.
 * `current` leaves the screen the student is already on out of the list.
 * `confirmLeave` asks about unsaved work, and calls preventDefault when the
 * student stays.
 */
export function ModeMenu({
  current,
  confirmLeave,
  tone = "ink",
}: {
  current: WritingMode;
  confirmLeave?: (e: MouseEvent) => void;
  /** "slate" is the softer border and text of Mock, Practice and Quick Write's buttons; "ink" is Relax's. */
  tone?: "ink" | "slate";
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "hidden items-center gap-1 rounded-md border px-3 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 sm:inline-flex dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-white",
            tone === "slate"
              ? "border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900"
              : "border-black/20 text-black/70 hover:border-black/40 hover:text-black",
          )}
        >
          Go to
          <ChevronDown aria-hidden="true" className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-40 border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900"
      >
        {DESTINATIONS.filter((d) => d.mode !== current).map(({ to, label }) => (
          <DropdownMenuItem
            key={to}
            asChild
            className="cursor-pointer text-slate-800 dark:text-neutral-200 dark:focus:bg-neutral-800"
          >
            <NavLink to={to} onClick={confirmLeave}>
              {label}
            </NavLink>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
