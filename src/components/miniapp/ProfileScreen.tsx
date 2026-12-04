import type { ReactNode } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import type { Theme } from '@/contexts/themeContextDef';
import { cn } from '@/lib/utils';
import type { TelegramWebApp } from '@/lib/telegramWebApp';
import { Avatar } from './HomeScreen';
import { fullNameOf } from './practice';

/**
 * The Profile tab of the Telegram Mini App (handoff "design_handoff_mini_app",
 * screen 6): the avatar, name and plan, three stat tiles and the link list.
 * The account block (sign in / sign out, connect) is passed in as children.
 */

type TgUser = NonNullable<NonNullable<TelegramWebApp['initDataUnsafe']>['user']>;

export interface ProfileLink {
  label: string;
  meta?: ReactNode;
  disabled?: boolean;
  onPress: () => void;
}

export function ProfileScreen({
  tgUser,
  name,
  plan,
  stats,
  links,
  theme,
  onTheme,
  children,
}: {
  tgUser: TgUser | undefined;
  name: string;
  /** The plan's name when the account is signed in ("Lifetime plan"). */
  plan?: string;
  stats: { label: string; value: number }[];
  links: ProfileLink[];
  /** The colour mode the student picked: light, dark, or the phone's (Telegram's) own. */
  theme: Theme;
  onTheme: (t: Theme) => void;
  children: ReactNode;
}) {
  const full = fullNameOf(tgUser, name);
  return (
    <div className="mx-stagger flex flex-col gap-4">
      <div className="flex items-center gap-3.5">
        <Avatar user={tgUser} name={full} size={60} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="truncate text-[20px] font-bold text-[var(--ma-text)]">{full}</h1>
          {plan && (
            <span className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-[var(--ma-lime)] px-2 py-[3px] text-[11px] font-bold text-[#14142b]">{plan}</span>
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col gap-1 rounded-2xl border border-[var(--ma-line)] bg-[var(--ma-surface)] p-3">
            <span className="mx-mono text-[22px] font-semibold text-[var(--ma-text)]">{s.value}</span>
            <span className="text-[12px] leading-tight text-[var(--ma-muted)]">{s.label}</span>
          </div>
        ))}
      </div>

      {links.length > 0 && (
        <div className="overflow-hidden rounded-[18px] border border-[var(--ma-line)] bg-[var(--ma-surface)]">
          {links.map((l, i) => (
            <button
              key={l.label}
              type="button"
              disabled={l.disabled}
              onClick={l.onPress}
              className={cn(
                'flex w-full items-center gap-3 px-4 py-[15px] text-left text-[15px] font-medium text-[var(--ma-text)] transition-colors active:bg-[var(--ma-raised)] focus-visible:bg-[var(--ma-raised)] focus-visible:outline-none disabled:opacity-50',
                i > 0 && 'border-t border-[var(--ma-divide)]',
              )}
            >
              <span className="flex-1">{l.label}</span>
              {l.meta !== undefined && <span className="text-[13px] text-[var(--ma-muted)]">{l.meta}</span>}
              <ChevronRight className="size-4 text-[var(--ma-faint)]" aria-hidden />
            </button>
          ))}
        </div>
      )}

      <AppearanceSwitch value={theme} onChange={onTheme} />

      {children}
    </div>
  );
}

const MODES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

/** Light, Dark or System: the same choice as the site's menu, kept on this phone. */
export function AppearanceSwitch({ value, onChange }: { value: Theme; onChange: (t: Theme) => void }) {
  return (
    <section aria-label="Appearance" className="flex flex-col gap-2.5 rounded-[18px] border border-[var(--ma-line)] bg-[var(--ma-surface)] p-3.5">
      <span className="text-[15px] font-semibold text-[var(--ma-text)]">Appearance</span>
      <div role="radiogroup" aria-label="Colour mode" className="grid grid-cols-3 gap-1 rounded-[14px] bg-[var(--ma-raised)] p-1">
        {MODES.map((m) => {
          const on = value === m.value;
          return (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(m.value)}
              className={cn(
                'h-9 rounded-[10px] text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]',
                on ? 'bg-[var(--ma-surface)] font-bold text-[var(--ma-text)] shadow-[0_1px_2px_rgba(0,0,0,.08)]' : 'font-semibold text-[var(--ma-muted)]',
              )}
            >
              {m.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** A spinner for a value still on its way (the plan, while the profile loads). */
export const LoadingValue = () => <Loader2 className="size-3.5 animate-spin text-[var(--ma-muted)] motion-reduce:animate-none" aria-label="Loading" />;
