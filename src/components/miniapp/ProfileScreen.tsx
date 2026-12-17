import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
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
  progress,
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
  /** The "My progress" block (signed-in students): band trend and recent reports. */
  progress?: ReactNode;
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
        <div className="overflow-hidden ma-card">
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

      {progress}

      <FaqSection />

      <AppearanceSwitch value={theme} onChange={onTheme} />

      {children}
    </div>
  );
}

const FAQ: { q: string; a: string }[] = [
  {
    q: 'How do I get an AI report for free?',
    a: 'Every 30 days you get one full AI report at no cost. Write in Quick Write or Relax (a Mock Exam is free to write, but AI feedback on it needs a paid plan or a report pack, and Practice is for paid plans), submit your essay, and the report opens when it is ready. The "Free AI report" row above shows when your next one is back.',
  },
  {
    q: 'Is the free report the full report?',
    a: 'Yes. It is the same marking as a paid report: band scores for all four criteria, feedback and corrections. The one thing it leaves out is "Check with AI" on a report\'s Practice tab, which needs a paid plan or a bonus report.',
  },
  {
    q: 'Can I write from my phone?',
    a: 'Yes, all four modes work on a phone. Mock Exam feels closest to the real test on a laptop or tablet, so use that one there when you can.',
  },
  {
    q: 'Do the app, the site and the bot share one free report?',
    a: 'Yes, once your Telegram account is connected to your WriteReady account they share the same free report.',
  },
  {
    q: 'Where are my reports?',
    a: 'Profile → Dashboard keeps every report. Open one and tap "Send PDF to Telegram" to get it in your chat with the bot.',
  },
  {
    q: 'I need more reports. What now?',
    a: 'Open Profile → Plan to see the plans. Your free report comes back every 30 days either way.',
  },
];

/** Short answers to the questions students ask most, one open at a time. */
function FaqSection() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section aria-label="Help" className="flex flex-col gap-2">
      <h2 className="px-1 text-[15px] font-semibold text-[var(--ma-text)]">Help</h2>
      <div className="overflow-hidden ma-card">
        {FAQ.map((f, i) => {
          const on = open === i;
          return (
            <div key={f.q} className={cn(i > 0 && 'border-t border-[var(--ma-divide)]')}>
              <button
                type="button"
                aria-expanded={on}
                onClick={() => setOpen(on ? null : i)}
                className="flex w-full items-center gap-3 px-4 py-[14px] text-left text-[15px] font-medium text-[var(--ma-text)] transition-colors active:bg-[var(--ma-raised)] focus-visible:bg-[var(--ma-raised)] focus-visible:outline-none"
              >
                <span className="flex-1">{f.q}</span>
                <ChevronDown className={cn('size-4 shrink-0 text-[var(--ma-faint)] transition-transform', on && 'rotate-180')} aria-hidden />
              </button>
              {on && <p className="px-4 pb-4 text-[14px] leading-relaxed text-[var(--ma-muted)]">{f.a}</p>}
            </div>
          );
        })}
      </div>
    </section>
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
    <section aria-label="Appearance" className="flex flex-col gap-2.5 ma-card p-3.5">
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
                'h-9 rounded-[10px] text-[14px] transition-colors focus-ring-ma',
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
