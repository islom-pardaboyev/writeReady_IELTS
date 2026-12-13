import { ALargeSmall, CircleUser, House, PenLine, RotateCcw, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type Tab = 'home' | 'write' | 'words' | 'mistakes' | 'profile';

const TABS: { id: Tab; label: string; Icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', Icon: House },
  { id: 'write', label: 'Write', Icon: PenLine },
  { id: 'words', label: 'Vocabulary', Icon: ALargeSmall },
  { id: 'mistakes', label: 'Mistakes', Icon: RotateCcw },
  { id: 'profile', label: 'Profile', Icon: CircleUser },
];

/**
 * The Mini App's bottom tab bar (handoff "design_handoff_mini_app"): Home ·
 * Write · Words · Mistakes · Profile, with a red count on Mistakes. Fixed to
 * the bottom of the screen, above Telegram's own bottom inset.
 */
export function TabBar({ active, mistakes, onPick }: { active: Tab; mistakes: number; onPick: (tab: Tab) => void }) {
  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--ma-tabbar-line)] bg-[var(--ma-tabbar)] pb-[max(18px,calc(var(--tg-bottom,0px)+8px))]"
    >
      <div className="mx-auto grid w-full max-w-[480px] grid-cols-5 px-1.5 pt-2">
        {TABS.map(({ id, label, Icon }) => {
          const on = active === id;
          const badge = id === 'mistakes' && mistakes > 0 ? String(mistakes) : '';
          return (
            <button
              key={id}
              type="button"
              aria-current={on ? 'page' : undefined}
              aria-label={badge ? `${label}, ${badge} to fix` : label}
              onClick={() => onPick(id)}
              className="relative flex flex-col items-center gap-1 py-1.5 focus-visible:outline-none [&:focus-visible>span:first-child]:ring-2 [&:focus-visible>span:first-child]:ring-[var(--ma-lilac)]"
            >
              <span
                aria-hidden
                className={cn(
                  'box-border flex h-[26px] min-w-11 items-center justify-center rounded-[13px] px-2 transition-colors duration-150',
                  on ? 'bg-[var(--ma-soft)] text-[var(--ma-lilac)]' : 'text-[var(--ma-nav-idle)]',
                )}
              >
                <Icon className="size-[18px]" strokeWidth={on ? 2.4 : 2} />
              </span>
              <span aria-hidden className={cn('text-[11px]', on ? 'font-bold text-[var(--ma-text)]' : 'font-medium text-[var(--ma-nav-idle)]')}>{label}</span>
              {badge && (
                <span
                  aria-hidden
                  className="absolute top-0.5 left-1/2 ml-2.5 box-border flex h-4 min-w-4 items-center justify-center rounded-lg bg-[var(--ma-err)] px-1 text-[10px] font-bold text-white"
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Room under a tab's content for the fixed tab bar. */
export const TAB_BAR_ROOM = 'pb-[calc(106px+var(--tg-bottom,0px))]';
