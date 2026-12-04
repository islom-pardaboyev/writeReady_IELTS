import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Popover } from 'radix-ui';
import { ArrowUpRight, Bell, ExternalLink, Gift, GraduationCap, Heart, MessageCircle, Newspaper, Send } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getUnreadNotificationCount, getNotifications, markNotificationsRead } from '../../firebase/blog';
import type { Announcement } from '../../firebase/firestore';
import type { Notification } from '../../types/blog';
import {
  categoryOf,
  loadAnnouncements,
  markAnnouncementsSeen,
  sitePath,
  useSeenAnnouncements,
} from '@/lib/announcements';
import { TELEGRAM_CHANNEL_URL } from '@/lib/links';
import { NOTIFICATIONS_CHANGED } from '@/lib/notificationEvents';
import { cn } from '@/lib/utils';
import { isPaidPlan } from '@/lib/plans';
import { doc, updateDoc } from 'firebase/firestore';
import { X } from 'lucide-react';
import { db } from '../../firebase/config';

function relativeTime(d: Date | null): string {
  if (!d) return '';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// Previews written for the site start with an emoji ("🎁 Congratulations!");
// the row already has an icon, so drop it.
const stripLeadingEmoji = (text: string) => text.replace(/^[\p{Extended_Pictographic}\p{Emoji_Modifier}\s]+/u, '');

interface Described {
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  title: ReactNode;
  body?: string;
  href?: string;
}

function describe(n: Notification): Described {
  const name = n.fromUserName || 'Someone';
  const preview = stripLeadingEmoji(n.preview ?? '');
  const postHref = n.postSlug ? `/blog/${n.postSlug}` : '/blog';
  switch (n.type) {
    case 'like':
      return { icon: Heart, title: <><strong className="font-semibold">{name}</strong> liked your comment</>, body: preview, href: postHref };
    case 'comment':
      return { icon: MessageCircle, title: <><strong className="font-semibold">{name}</strong> left a comment</>, body: preview, href: postHref };
    case 'new_post':
      // Posts published before this line was translated stored the title behind
      // an Uzbek label; the row's own title says what it is, so drop the label.
      return {
        icon: Newspaper,
        title: <strong className="font-semibold">New blog post</strong>,
        body: preview.replace(/^Yangi maqola:\s*/i, '').replace(/^"(.*)"$/, '$1'),
        href: postHref,
      };
    case 'human_feedback':
      return {
        icon: GraduationCap,
        title: <><strong className="font-semibold">{name}</strong> reviewed your essay</>,
        body: 'Your feedback is ready to download.',
        href: n.reviewId ? `/human-review/${n.reviewId}` : '/dashboard',
      };
    case 'sample_published':
      // The server writes the whole sentence (api/_lib/samples/review.ts).
      return {
        icon: Gift,
        title: <strong className="font-semibold">Your essay was published</strong>,
        body: preview,
        href: '/questions',
      };
    case 'promo':
      // The server writes the whole sentence (api/_lib/promo.ts).
      return { icon: Gift, title: <strong className="font-semibold">Promo code used</strong>, body: preview, href: '/pricing' };
    case 'bonus': {
      // Grants made before this line was translated are stored in Uzbek, so the
      // sentence is rebuilt here from the count instead of shown as stored.
      const count = Number(preview.match(/\d+/)?.[0] ?? NaN);
      const one = count === 1;
      return {
        icon: Gift,
        title: <strong className="font-semibold">Free AI {one ? 'analysis' : 'analyses'} added</strong>,
        body: count > 0
          ? `You got ${count} free AI ${one ? 'analysis' : 'analyses'}. Send your essay and see your result!`
          : 'Send your essay and see your result!',
      };
    }
    default:
      return { icon: Bell, title: <strong className="font-semibold">{name}</strong>, body: preview };
  }
}

function NotificationRow({ n }: { n: Notification }) {
  const { icon: Icon, title, body, href } = describe(n);
  const unread = !n.read;
  const content = (
    <>
      <span
        className={cn(
          'mt-0.5 flex size-[32px] shrink-0 items-center justify-center rounded-[9px]',
          unread ? 'bg-ds-primary-soft text-ds-primary-text' : 'bg-ds-chip text-ds-subtle',
        )}
      >
        <Icon size={15} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[13px] leading-[1.45] text-ds-ink">{title}</span>
        {body && (
          <span className="mt-[2px] line-clamp-2 break-words text-[12px] leading-[1.45] text-ds-muted">{body}</span>
        )}
        <span className="mt-[4px] block text-[12px] text-ds-faint" title={n.createdAt?.toLocaleString('en-GB')}>
          {relativeTime(n.createdAt)}
        </span>
      </span>
      {unread && (
        <span className="mt-2 size-[8px] shrink-0 rounded-full bg-ds-primary">
          <span className="sr-only">New</span>
        </span>
      )}
    </>
  );
  const rowClass = cn('flex gap-[12px] px-[16px] py-[12px]', unread && 'bg-ds-primary-tint');

  if (!href) return <div className={rowClass}>{content}</div>;
  return (
    <Popover.Close asChild>
      <Link
        to={href}
        className={cn(
          rowClass,
          'no-underline transition-colors hover:bg-ds-row-hover hover:no-underline focus-visible:bg-ds-row-hover focus-visible:outline-none',
        )}
      >
        {content}
      </Link>
    </Popover.Close>
  );
}

// News the admin posted for everyone, alongside the student's own notifications.
function AnnouncementRow({ a, unread }: { a: Announcement; unread: boolean }) {
  const meta = categoryOf(a);
  const Icon = meta.icon;
  const title = a.title || a.text;
  // One line of preview text; the panel clamps it.
  const body = a.title ? a.text.replace(/\s*\n\s*/g, ' ') : '';
  const link = a.link?.trim() ?? '';
  const path = link ? sitePath(link) : null;
  const content = (
    <>
      <span className={cn('mt-0.5 flex size-[32px] shrink-0 items-center justify-center rounded-[9px]', meta.tint)}>
        <Icon size={15} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block break-words text-[13px] font-semibold leading-[1.45] text-ds-ink">{title}</strong>
        {body && (
          <span className="mt-[2px] line-clamp-3 break-words text-[12px] leading-[1.45] text-ds-muted">
            {body}
          </span>
        )}
        <span className="mt-[4px] flex items-center gap-1 text-[12px] text-ds-faint">
          <span title={a.createdAt?.toLocaleString('en-GB')}>
            {meta.label} · {relativeTime(a.createdAt)}
          </span>
          {link && !path && (
            <>
              <ExternalLink size={12} aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </>
          )}
        </span>
      </span>
      {unread && (
        <span className="mt-2 size-[8px] shrink-0 rounded-full bg-ds-primary">
          <span className="sr-only">New</span>
        </span>
      )}
    </>
  );
  const rowClass = cn('flex gap-[12px] px-[16px] py-[12px]', unread && 'bg-ds-primary-tint');
  const linkClass = cn(
    rowClass,
    'no-underline transition-colors hover:bg-ds-row-hover hover:no-underline focus-visible:bg-ds-row-hover focus-visible:outline-none',
  );

  if (!link) return <div className={rowClass}>{content}</div>;
  return (
    <Popover.Close asChild>
      {path ? (
        <Link to={path} className={linkClass}>
          {content}
        </Link>
      ) : (
        <a href={link} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {content}
        </a>
      )}
    </Popover.Close>
  );
}

type Entry =
  | { kind: 'notification'; date: number; n: Notification }
  | { kind: 'announcement'; date: number; a: Announcement; unread: boolean };

interface NotificationBellProps {
  /** Which side of the bell the panel opens on; it flips if there's no room. */
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** "exam": a plain black bell for the writing modes' IELTS-style top bar. */
  variant?: 'default' | 'exam';
}

export function NotificationBell({ side = 'bottom', align = 'end', variant = 'default' }: NotificationBellProps) {
  const { user, profile } = useAuth();
  // The account's own message (a bonus, a note from the team), written on the
  // user document. Free plans only, as the dashboard banner was.
  const [noteHidden, setNoteHidden] = useState(false);
  const note = !noteHidden && profile?.notification && !isPaidPlan(profile.plan) ? String(profile.notification) : null;
  const dismissNote = () => {
    setNoteHidden(true);
    if (user) updateDoc(doc(db, 'users', user.uid), { notification: '' }).catch(() => {});
  };
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<Notification[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  // Which announcements were unread when the panel opened; opening marks them
  // read, but they keep their "new" look until it's opened again.
  const [newAnnouncementIds, setNewAnnouncementIds] = useState<Set<string>>(new Set());
  const seen = useSeenAnnouncements();
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [sideOffset, setSideOffset] = useState(10);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Counted once per page view, like the rest of the site's status checks,
  // and again when this page adds one (a promo code, NOTIFICATIONS_CHANGED).
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const count = () => getUnreadNotificationCount(user.uid)
      .then((n) => { if (!cancelled) setUnreadCount(n); })
      .catch(() => {});
    count();
    window.addEventListener(NOTIFICATIONS_CHANGED, count);
    loadAnnouncements()
      .then((list) => { if (!cancelled) setAnnouncements(list); })
      .catch(() => {});
    return () => { cancelled = true; window.removeEventListener(NOTIFICATIONS_CHANGED, count); };
  }, [user]);

  const load = async () => {
    if (!user) return;
    setStatus('loading');
    try {
      const [list, news] = await Promise.all([
        getNotifications(user.uid),
        loadAnnouncements().catch(() => [] as Announcement[]),
      ]);
      setItems(list);
      setAnnouncements(news);
      setNewAnnouncementIds(new Set(news.filter((a) => !seen.has(a.id)).map((a) => a.id)));
      markAnnouncementsSeen(news.map((a) => a.id));
      setStatus('idle');
      // The rows keep their "new" look until the panel is opened again.
      if (unreadCount > 0 || list.some((n) => !n.read)) {
        markNotificationsRead(user.uid).then(() => setUnreadCount(0)).catch(() => {});
      }
    } catch (e) {
      console.error(e);
      setStatus('error');
    }
  };

  if (!user) return null;

  const unreadAnnouncements = announcements.filter((a) => !seen.has(a.id)).length;
  const badgeCount = unreadCount + unreadAnnouncements + (note ? 1 : 0);
  const entries: Entry[] = [
    ...items.map((n): Entry => ({ kind: 'notification', date: n.createdAt?.getTime() ?? 0, n })),
    ...announcements.map((a): Entry => ({
      kind: 'announcement',
      date: a.createdAt?.getTime() ?? 0,
      a,
      unread: newAnnouncementIds.has(a.id),
    })),
  ].sort((x, y) => y.date - x.date);
  const newCount = items.filter((n) => !n.read).length + newAnnouncementIds.size;

  return (
    <Popover.Root
      onOpenChange={(open) => {
        if (!open) return;
        // Opening sideways from inside the sidebar: clear its edge instead of
        // covering the name and buttons beside the bell.
        const trigger = triggerRef.current;
        const edge = side === 'right' ? trigger?.closest('aside')?.getBoundingClientRect().right : undefined;
        setSideOffset(trigger && edge ? Math.max(10, edge - trigger.getBoundingClientRect().right + 10) : 10);
        load();
      }}
    >
      <Popover.Trigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label={badgeCount > 0 ? `Notifications, ${badgeCount} unread` : 'Notifications'}
          className={
            variant === 'exam'
              ? 'relative flex h-full w-12 cursor-pointer items-center justify-center text-current transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 data-[state=open]:bg-black/5 dark:hover:bg-white/10 dark:data-[state=open]:bg-white/10'
              : 'relative grid size-[40px] shrink-0 cursor-pointer place-items-center rounded-[10px] border border-ds-border bg-ds-surface text-ds-ink-2 transition-colors hover:border-ds-border-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary data-[state=open]:border-ds-border-hover'
          }
        >
          <Bell size={variant === 'exam' ? 24 : 20} strokeWidth={1.75} aria-hidden="true" />
          {badgeCount > 0 && (
            <span
              aria-hidden="true"
              className={
                variant === 'exam'
                  ? 'absolute right-[11px] top-[14px] size-[9px] rounded-full bg-[#e31837]'
                  : 'absolute right-[10px] top-[9px] size-[7px] rounded-full border-2 border-solid border-ds-surface bg-ds-danger'
              }
            />
          )}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          aria-label="Notifications"
          className="z-[300] flex max-h-[min(480px,var(--radix-popover-content-available-height))] w-[360px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[14px] border border-ds-border bg-ds-raised shadow-[0_12px_40px_rgba(20,20,43,0.12)] dark:shadow-[var(--ds-shadow-panel)] outline-none"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-ds-border-soft px-[16px] py-[14px]">
            <h2 className="m-0 text-[15px] font-extrabold text-ds-ink">Notifications</h2>
            {status === 'idle' && newCount > 0 && (
              <span className="text-xs font-medium tabular-nums text-ds-primary-text">{newCount} new</span>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {note && (
              <div className="flex gap-[12px] border-b border-ds-border-soft bg-ds-warning-bg-2 px-[16px] py-[12px]">
                <span aria-hidden="true" className="mt-0.5 flex size-[32px] shrink-0 items-center justify-center rounded-[9px] bg-ds-warning-bg text-ds-warning-text-2">
                  <Gift size={15} />
                </span>
                <p className="m-0 min-w-0 flex-1 break-words text-[13px] leading-[1.45] text-ds-ink">{note}</p>
                <button
                  type="button"
                  onClick={dismissNote}
                  aria-label="Dismiss this message"
                  className="grid size-[28px] shrink-0 cursor-pointer place-items-center rounded-[6px] border-0 bg-transparent text-ds-subtle hover:bg-ds-chip focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            )}
            {status === 'loading' ? (
              <ul aria-label="Loading notifications" className="divide-y divide-ds-border-soft">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="flex gap-3 px-4 py-3">
                    <span className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-ds-chip motion-reduce:animate-none" />
                    <span className="flex flex-1 flex-col gap-2 pt-1">
                      <span className="h-3 w-3/4 animate-pulse rounded bg-ds-chip motion-reduce:animate-none" />
                      <span className="h-3 w-1/2 animate-pulse rounded bg-ds-chip motion-reduce:animate-none" />
                    </span>
                  </li>
                ))}
              </ul>
            ) : status === 'error' ? (
              <div role="alert" className="flex flex-col items-center gap-3 px-6 py-8 text-center">
                <p className="text-sm text-ds-subtle">Couldn't load your notifications.</p>
                <button
                  type="button"
                  onClick={load}
                  className="h-8 cursor-pointer rounded-md border border-ds-border-soft bg-ds-raised px-3 text-xs font-semibold text-ds-ink transition-colors hover:bg-ds-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                >
                  Try again
                </button>
              </div>
            ) : entries.length === 0 && !note ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-ds-chip text-ds-subtle">
                  <Bell size={18} aria-hidden="true" />
                </span>
                <p className="text-sm font-semibold text-ds-ink">You're all caught up</p>
                <p className="mt-1 max-w-[34ch] text-xs leading-[18px] text-ds-subtle">
                  Likes on your comments, teacher feedback, new blog posts and news from WriteReady will show up here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-ds-border-soft">
                {entries.map((e) =>
                  e.kind === 'notification' ? (
                    <li key={`n-${e.n.id}`}>
                      <NotificationRow n={e.n} />
                    </li>
                  ) : (
                    <li key={`a-${e.a.id}`}>
                      <AnnouncementRow a={e.a} unread={e.unread} />
                    </li>
                  ),
                )}
              </ul>
            )}
          </div>

          {/* Always here, so news stays one click away after an announcement is closed. */}
          <div className="shrink-0 border-t border-ds-border-soft bg-ds-panel">
            <Popover.Close asChild>
              <a
                href={TELEGRAM_CHANNEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-2.5 px-4 py-2.5 text-sm no-underline text-ds-subtle transition-colors hover:bg-ds-row-hover hover:text-ds-ink focus-visible:bg-ds-row-hover focus-visible:outline-none"
              >
                <Send size={15} className="shrink-0 text-ds-primary-text" aria-hidden />
                <span className="flex-1">Follow our Telegram channel for news</span>
                <ArrowUpRight size={14} className="shrink-0 opacity-60 transition-opacity group-hover:opacity-100" aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
