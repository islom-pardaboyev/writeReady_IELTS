import { useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { LayoutGrid, RefreshCw } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { sizedImage } from '@/lib/sizedImage';
import { peekHome } from './api';

/** The shared frame of the Vocabulary pages: the app shell, the sign-in gate and the page width. */

export const BTN_PRIMARY =
  'inline-flex h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border-0 bg-ds-primary px-[20px] font-[inherit] text-[15px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover hover:text-white hover:no-underline disabled:cursor-not-allowed disabled:bg-ds-send-off focus-ring-ds focus-visible:ring-offset-2';
export const BTN_SECONDARY =
  'inline-flex h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-ds-border bg-ds-surface px-[20px] font-[inherit] text-[15px] font-semibold text-ds-ink-2 no-underline transition-colors hover:border-ds-border-hover hover:text-ds-ink-2 hover:no-underline disabled:cursor-not-allowed disabled:opacity-50 focus-ring-ds';
export const CARD = 'rounded-[20px] border border-ds-border bg-ds-surface';
export const FOCUS = 'focus-ring-ds focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg';

/** Signed-in students only: a visitor goes to sign-in and comes back to this address. */
export function VocabShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  if (!loading && !user) return <Navigate to={`/auth?next=${encodeURIComponent(pathname + search)}`} replace />;
  return (
    <AppShell>
      <div className="min-h-full bg-ds-bg">
        <div className="mx-auto w-full max-w-[1232px] px-4 py-6 sm:px-8 sm:py-8 lg:py-10">{loading || !user ? <PageSkeleton /> : children}</div>
      </div>
    </AppShell>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-[16px] bg-ds-track motion-reduce:animate-none', className)} />;
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-5">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-[166px]" />
      <div className="grid gap-5 md:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-[270px]" />)}
      </div>
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className={cn(CARD, 'flex flex-col items-start gap-3 p-6')}>
      <p className="m-0 text-[15px] font-semibold text-ds-ink">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className={BTN_SECONDARY}>Try again</button>}
    </div>
  );
}

/** Topics · Review. The Notebook tab joins in phase 3. */
export function SectionTabs({ active }: { active: 'topics' | 'review' }) {
  const home = peekHome();
  const tabs = [
    { id: 'topics' as const, to: '/vocabulary', label: 'Topics', icon: LayoutGrid, count: home?.topics.length },
    { id: 'review' as const, to: '/vocabulary/review', label: 'Review', icon: RefreshCw, count: home?.due },
  ];
  return (
    <nav aria-label="Vocabulary" className="flex w-full gap-1 rounded-[16px] border border-ds-border bg-ds-surface p-1 sm:w-auto">
      {tabs.map(({ id, to, label, icon: Icon, count }) => {
        const on = id === active;
        return (
          <Link
            key={id}
            to={to}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[12px] px-4 text-[14px] font-semibold no-underline transition-colors sm:flex-none',
              on ? 'bg-ds-primary-soft text-ds-primary-text' : 'text-ds-muted hover:bg-ds-chip hover:text-ds-ink',
              FOCUS,
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
            {label}
            {count !== undefined && <span className="font-mono text-[12px] tabular-nums opacity-80">{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function PageHeader({ title, sub, active }: { title: string; sub: string; active: 'topics' | 'review' }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="m-0 font-display text-[clamp(2rem,4.6vw,2.75rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-ds-ink">{title}</h1>
        <p className="mt-2 mb-0 text-[16px] leading-[1.5] text-ds-muted">{sub}</p>
      </div>
      <SectionTabs active={active} />
    </header>
  );
}

/** A word's CEFR level, beside its part of speech. */
export function CefrBadge({ level, className }: { level: string; className?: string }) {
  return (
    <span className={cn('shrink-0 rounded-md bg-ds-primary-soft px-1.5 py-[3px] font-mono text-[11px] font-bold leading-none text-ds-primary-text', className)}>{level}</span>
  );
}

/** "UZ" tag and the Uzbek text. */
export function Uz({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span aria-hidden className="rounded-md bg-ds-primary-soft px-1.5 py-[3px] font-mono text-[11px] font-bold leading-none text-ds-primary-text">UZ</span>
      <span lang="uz" className="font-semibold text-ds-ink">{children}</span>
    </span>
  );
}

/** A topic's picture, or its tint with the first letter while it has none. */
export function TopicCover({ name, tint, image, width, className, eager }: { name: string; tint: string; image?: string; width: number; className?: string; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={cn('overflow-hidden dark:brightness-[.85]', className)} style={{ background: tint }}>
      {image && !broken ? (
        <img src={sizedImage(image, width)} alt="" width={width} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setBroken(true)} className="size-full object-cover" />
      ) : (
        <div aria-hidden className="flex size-full items-center justify-center font-display text-[56px] font-extrabold text-[#14142b]/25">{name.slice(0, 1)}</div>
      )}
    </div>
  );
}

export function ProgressBar({ value, max, label, tone = 'primary', className }: { value: number; max: number; label: string; tone?: 'primary' | 'success' | 'lime'; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className={cn('h-1.5 overflow-hidden rounded-full bg-ds-track', tone === 'lime' && 'bg-white/25', className)}>
      <div className={cn('h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none', tone === 'success' ? 'bg-ds-success' : tone === 'lime' ? 'bg-ds-lime' : 'bg-ds-primary')} style={{ width: `${pct}%` }} />
    </div>
  );
}
