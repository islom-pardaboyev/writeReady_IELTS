import { useState, type ComponentType, type ReactNode } from 'react';
import { SwipeRow } from '../motion/SwipeRow';
import { foldAway } from '../../lib/foldAway';
import { Link } from 'react-router';
import { Popover } from 'radix-ui';
import {
  ArrowUpRight,
  Bell,
  CheckCheck,
  Download,
  ExternalLink,
  Gift,
  Heart,
  MessageCircle,
  Newspaper,
  Send,
  X,
} from 'lucide-react';
import type { Announcement } from '../../firebase/firestore';
import type { Notification } from '../../types/blog';
import { categoryOf, sitePath } from '@/lib/announcements';
import { useGlide } from '@/hooks/useMotion';
import { BusyBar } from '@/components/ui/BusyBar';
import { TELEGRAM_CHANNEL_URL } from '@/lib/links';
import { cn } from '@/lib/utils';
import { SkeletonSwap } from './SkeletonSwap';

// The panel from design_handoff_notifications_panel, drawn with the site's own
// tokens. One thing the handoff has no token for: its "muted" surface (tabs,
// row hover, footer). ds-chip is that colour in light mode, but in dark mode
// it is the panel's own colour, so dark uses ds-track instead.
const MUTED = 'bg-ds-chip dark:bg-ds-track';
const MUTED_HOVER = 'hover:bg-ds-chip dark:hover:bg-ds-track';

type Tab = 'all' | 'reviews' | 'blog';
type Group = 'reviews' | 'blog' | null;

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "13 min ago" for today, "6 Nov" before that. */
function when(d: Date | null): string {
  if (!d) return '';
  if (!sameDay(d, new Date())) return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ago`;
}

// Previews written for the site start with an emoji ("🎁 Congratulations!");
// the row already has an icon, so drop it.
const stripLeadingEmoji = (text: string) => text.replace(/^[\p{Extended_Pictographic}\p{Emoji_Modifier}\s]+/u, '');

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || 'T';

// The handoff's three colour fields, picked from the post's slug so a post
// keeps its colour. Decoration only, never a status.
const FIELDS = [
  'bg-ds-mode-relax-bg text-ds-mode-relax-fg',
  'bg-ds-mode-practice-bg text-ds-mode-practice-fg',
  'bg-ds-mode-quick-bg text-ds-mode-quick-fg',
];
const fieldFor = (key: string) => FIELDS[[...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % FIELDS.length];

const groupOf = (n: Notification): Group =>
  n.type === 'human_feedback' ? 'reviews' : n.type === 'new_post' || n.type === 'like' || n.type === 'comment' ? 'blog' : null;

interface Described {
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  title: ReactNode;
  body?: string;
  href?: string;
}

/** Rows other than reviews and blog posts: the handoff's row base with an icon tile. */
function describe(n: Notification): Described {
  const name = n.fromUserName || 'Someone';
  const preview = stripLeadingEmoji(n.preview ?? '');
  const postHref = n.postSlug ? `/blog/${n.postSlug}` : '/blog';
  switch (n.type) {
    case 'like':
      return { icon: Heart, title: <><strong className="font-semibold text-ds-ink">{name}</strong> liked your comment</>, body: preview, href: postHref };
    case 'comment':
      return { icon: MessageCircle, title: <><strong className="font-semibold text-ds-ink">{name}</strong> left a comment</>, body: preview, href: postHref };
    case 'sample_published':
      // The server writes the whole sentence (api/_lib/samples/review.ts).
      return { icon: Gift, title: <strong className="font-semibold text-ds-ink">Your essay was published</strong>, body: preview, href: '/questions' };
    case 'promo':
      // The server writes the whole sentence (api/_lib/promo.ts).
      return { icon: Gift, title: <strong className="font-semibold text-ds-ink">Promo code used</strong>, body: preview, href: '/pricing' };
    case 'bonus': {
      // Grants made before this line was translated are stored in Uzbek, so the
      // sentence is rebuilt here from the count instead of shown as stored.
      const count = Number(preview.match(/\d+/)?.[0] ?? NaN);
      const one = count === 1;
      return {
        icon: Gift,
        title: <strong className="font-semibold text-ds-ink">Free AI {one ? 'analysis' : 'analyses'} added</strong>,
        body: count > 0
          ? `You got ${count} free AI ${one ? 'analysis' : 'analyses'}. Send your essay and see your result!`
          : 'Send your essay and see your result!',
      };
    }
    default:
      return { icon: Bell, title: <strong className="font-semibold text-ds-ink">{name}</strong>, body: preview };
  }
}

const rowBase = 'relative grid w-full grid-cols-[40px_minmax(0,1fr)] gap-[12px] rounded-[10px] p-[12px] text-left';
const rowLink = cn(rowBase, MUTED_HOVER, 'cursor-pointer border-0 font-[inherit] text-ds-ink no-underline transition-colors hover:text-ds-ink hover:no-underline focus-ring-ds');

function UnreadDot({ unread }: { unread: boolean }) {
  if (!unread) return null;
  return (
    <span className="absolute right-[14px] top-[18px] size-[8px] rounded-full bg-ds-primary">
      <span className="sr-only">Unread</span>
    </span>
  );
}

function Meta({ children }: { children: ReactNode }) {
  return <span className="flex flex-wrap items-center gap-[6px] text-[12px] leading-[20px] text-ds-muted">{children}</span>;
}

/** A row that goes somewhere: a site link, an outside link, or (no link) just marks itself read. */
function RowShell({ href, unread, onActivate, children }: { href?: string; unread: boolean; onActivate: () => void; children: ReactNode }) {
  const cls = cn(rowLink, unread ? 'bg-ds-primary-tint' : 'bg-transparent');
  if (!href) {
    return (
      <button type="button" onClick={onActivate} className={cls}>
        {children}
      </button>
    );
  }
  const path = sitePath(href);
  return (
    <Popover.Close asChild>
      {path ? (
        <Link to={path} onClick={onActivate} className={cls}>
          {children}
        </Link>
      ) : (
        <a href={href} target="_blank" rel="noopener noreferrer" onClick={onActivate} className={cls}>
          {children}
        </a>
      )}
    </Popover.Close>
  );
}

function IconTile({ icon: Icon, className }: { icon: Described['icon']; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('grid size-[40px] place-items-center rounded-[10px]', className ?? 'bg-ds-primary-soft text-ds-primary-text')}>
      <Icon size={17} aria-hidden />
    </span>
  );
}

function ReviewRow({
  n,
  downloaded,
  downloading,
  onMarkRead,
  onDownload,
  onOpen,
}: {
  n: Notification;
  downloaded: boolean;
  downloading: boolean;
  onMarkRead: () => void;
  onDownload: () => void;
  onOpen: () => void;
}) {
  const unread = !n.read;
  const name = n.fromUserName || 'Your teacher';
  return (
    // Not a link: it holds two buttons. A click on the row only marks it read;
    // the buttons are the way in, by mouse and by keyboard.
    <div onClick={onMarkRead} className={cn(rowBase, MUTED_HOVER, 'cursor-pointer transition-colors', unread ? 'bg-ds-primary-tint' : 'bg-transparent')}>
      <span aria-hidden="true" className="grid size-[40px] place-items-center rounded-full bg-ds-primary text-[13px] font-bold text-white">
        {initials(name)}
      </span>
      <span className="flex min-w-0 flex-col gap-[4px] pr-[14px]">
        <span className="text-[14px] leading-[1.45] text-ds-muted [text-wrap:pretty]">
          <strong className="font-semibold text-ds-ink">{name}</strong> reviewed your essay
        </span>
        <span className="text-[13px] leading-[1.45] text-ds-muted">Your feedback is ready to download.</span>
        <Meta>
          <span className="inline-flex h-[20px] items-center rounded-full bg-ds-success-bg px-[7px] font-semibold text-ds-success-text">Human Check</span>
          <span className="font-mono" title={n.createdAt?.toLocaleString('en-GB')}>{when(n.createdAt)}</span>
        </Meta>
        <span className="mt-[8px] flex flex-wrap gap-[8px]">
          <button
            type="button"
            disabled={downloading}
            onClick={(e) => { e.stopPropagation(); onDownload(); }}
            className="inline-flex h-[32px] cursor-pointer items-center gap-[6px] rounded-[8px] border-0 bg-ds-primary px-[12px] font-[inherit] text-[13px] font-semibold text-white transition-[filter] hover:brightness-[1.08] focus-ring-ds disabled:cursor-wait relative isolate overflow-hidden"
          >
            <BusyBar busy={downloading} />
            <Download size={14} strokeWidth={2.2} aria-hidden />
            {downloading ? 'Preparing…' : downloaded ? 'Downloaded' : 'Download feedback'}
          </button>
          <Popover.Close asChild>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onOpen(); }}
              className={cn('h-[32px] cursor-pointer rounded-[8px] border border-solid border-ds-border-hover bg-transparent px-[12px] font-[inherit] text-[13px] font-semibold text-ds-ink transition-colors focus-ring-ds', MUTED_HOVER)}
            >
              Open essay
            </button>
          </Popover.Close>
        </span>
      </span>
      <UnreadDot unread={unread} />
    </div>
  );
}

function BlogPostRow({ n, onActivate }: { n: Notification; onActivate: () => void }) {
  const unread = !n.read;
  // Posts published before this line was translated stored the title behind
  // an Uzbek label; the row says what it is, so drop the label.
  const title = stripLeadingEmoji(n.preview ?? '').replace(/^Yangi maqola:\s*/i, '').replace(/^"(.*)"$/, '$1') || 'New blog post';
  return (
    <RowShell href={n.postSlug ? `/blog/${n.postSlug}` : '/blog'} unread={unread} onActivate={onActivate}>
      <IconTile icon={Newspaper} className={fieldFor(n.postSlug || n.id)} />
      <span className="flex min-w-0 flex-col gap-[4px] pr-[14px]">
        <span className={cn('text-[14px] leading-[1.4] text-ds-ink [text-wrap:pretty]', unread ? 'font-semibold' : 'font-medium')}>{title}</span>
        <Meta>
          <span>New blog post</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono" title={n.createdAt?.toLocaleString('en-GB')}>{when(n.createdAt)}</span>
        </Meta>
      </span>
      <UnreadDot unread={unread} />
    </RowShell>
  );
}

function OtherRow({ n, onActivate }: { n: Notification; onActivate: () => void }) {
  const { icon, title, body, href } = describe(n);
  const unread = !n.read;
  return (
    <RowShell href={href} unread={unread} onActivate={onActivate}>
      <IconTile icon={icon} />
      <span className="flex min-w-0 flex-col gap-[4px] pr-[14px]">
        <span className="break-words text-[14px] leading-[1.45] text-ds-muted [text-wrap:pretty]">{title}</span>
        {body && <span className="line-clamp-2 break-words text-[13px] leading-[1.45] text-ds-muted">{body}</span>}
        <Meta>
          <span className="font-mono" title={n.createdAt?.toLocaleString('en-GB')}>{when(n.createdAt)}</span>
        </Meta>
      </span>
      <UnreadDot unread={unread} />
    </RowShell>
  );
}

// News the admin posted for everyone, alongside the student's own notifications.
function AnnouncementRow({ a, unread, onActivate }: { a: Announcement; unread: boolean; onActivate: () => void }) {
  const meta = categoryOf(a);
  const title = a.title || a.text;
  const body = a.title ? a.text.replace(/\s*\n\s*/g, ' ') : '';
  const link = a.link?.trim() || undefined;
  const outside = !!link && !sitePath(link);
  return (
    <RowShell href={link} unread={unread} onActivate={onActivate}>
      <IconTile icon={meta.icon} className={meta.tint} />
      <span className="flex min-w-0 flex-col gap-[4px] pr-[14px]">
        <span className="break-words text-[14px] font-semibold leading-[1.45] text-ds-ink [text-wrap:pretty]">{title}</span>
        {body && <span className="line-clamp-3 break-words text-[13px] leading-[1.45] text-ds-muted">{body}</span>}
        <Meta>
          <span>{meta.label}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono" title={a.createdAt?.toLocaleString('en-GB')}>{when(a.createdAt)}</span>
          {outside && (
            <>
              <ExternalLink size={12} aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </>
          )}
        </Meta>
      </span>
      <UnreadDot unread={unread} />
    </RowShell>
  );
}

/** The account's own message (a bonus, a note from the team), written on the user document. */
function NoteRow({ note, onDismiss }: { note: string; onDismiss: () => void }) {
  return (
    <div data-fold="note" className={cn(rowBase, 'bg-ds-primary-tint')}>
      <IconTile icon={Gift} className="bg-ds-warning-bg text-ds-warning-text-2" />
      <span className="flex min-w-0 flex-col gap-[4px] pr-[22px]">
        <span className="break-words text-[14px] leading-[1.45] text-ds-ink [text-wrap:pretty]">{note}</span>
        <Meta>
          <span>From the WriteReady team</span>
        </Meta>
      </span>
      <button
        type="button"
        onClick={() => void foldAway('note').then(onDismiss)}
        aria-label="Dismiss this message"
        className={cn('absolute right-[8px] top-[10px] grid size-[28px] cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-ds-muted focus-ring-ds', MUTED_HOVER)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function GroupLabel({ children }: { children: ReactNode }) {
  return <li className="list-none px-[12px] pb-[6px] pt-[14px] text-[12px] font-semibold text-ds-muted">{children}</li>;
}

type Entry =
  | { kind: 'notification'; key: string; date: Date | null; group: Group; n: Notification }
  | { kind: 'announcement'; key: string; date: Date | null; group: Group; a: Announcement };

export interface NotificationPanelProps {
  side: 'top' | 'right' | 'bottom' | 'left';
  align: 'start' | 'center' | 'end';
  sideOffset: number;
  status: 'idle' | 'loading' | 'error';
  items: Notification[];
  announcements: Announcement[];
  /** Announcement ids this browser has already seen. */
  seen: Set<string>;
  note: string | null;
  /** Everything unread, the ones past the 20 loaded included. */
  unreadTotal: number;
  downloaded: Set<string>;
  downloadingId: string | null;
  onRetry: () => void;
  onMarkAllRead: () => void;
  onMarkRead: (n: Notification) => void;
  onAnnouncementSeen: (a: Announcement) => void;
  onDismissNote: () => void;
  onDownload: (n: Notification) => void;
  onOpenReview: (n: Notification) => void;
}

export function NotificationPanel(p: NotificationPanelProps) {
  const [tab, setTab] = useState<Tab>('all');

  const entries: Entry[] = [
    ...p.items.map((n): Entry => ({ kind: 'notification', key: `n-${n.id}`, date: n.createdAt, group: groupOf(n), n })),
    ...p.announcements.map((a): Entry => ({ kind: 'announcement', key: `a-${a.id}`, date: a.createdAt, group: null, a })),
  ].sort((x, y) => (y.date?.getTime() ?? 0) - (x.date?.getTime() ?? 0));

  const counts: Record<Tab, number> = {
    all: entries.length + (p.note ? 1 : 0),
    reviews: entries.filter((e) => e.group === 'reviews').length,
    blog: entries.filter((e) => e.group === 'blog').length,
  };
  const shown = tab === 'all' ? entries : entries.filter((e) => e.group === tab);
  const showNote = tab === 'all' && !!p.note;
  const now = new Date();
  const today = shown.filter((e) => e.date && sameDay(e.date, now));
  const earlier = shown.filter((e) => !(e.date && sameDay(e.date, now)));
  const loaded = p.status === 'idle';

  const renderEntry = (e: Entry) => {
    if (e.kind === 'announcement') {
      return (
        <li key={e.key} className="list-none">
          <SwipeRow label="Mark read" disabled={p.seen.has(e.a.id)} onSwipe={() => p.onAnnouncementSeen(e.a)}>
            <AnnouncementRow a={e.a} unread={!p.seen.has(e.a.id)} onActivate={() => p.onAnnouncementSeen(e.a)} />
          </SwipeRow>
        </li>
      );
    }
    const n = e.n;
    const markRead = () => p.onMarkRead(n);
    return (
      <li key={e.key} className="list-none">
        {/* On a phone, an unread row can be swiped to mark it read. A tap does
            the same, so nothing needs the swipe. */}
        <SwipeRow label="Mark read" disabled={n.read} onSwipe={markRead}>
        {n.type === 'human_feedback' ? (
          <ReviewRow
            n={n}
            downloaded={p.downloaded.has(n.id)}
            downloading={p.downloadingId === n.id}
            onMarkRead={markRead}
            onDownload={() => p.onDownload(n)}
            onOpen={() => p.onOpenReview(n)}
          />
        ) : n.type === 'new_post' ? (
          <BlogPostRow n={n} onActivate={markRead} />
        ) : (
          <OtherRow n={n} onActivate={markRead} />
        )}
        </SwipeRow>
      </li>
    );
  };

  const glide = useGlide<HTMLDivElement>();
  return (
    <Popover.Content
      side={p.side}
      align={p.align}
      sideOffset={p.sideOffset}
      collisionPadding={12}
      aria-label="Notifications"
      className="origin-pop z-[300] flex max-h-[min(640px,var(--radix-popover-content-available-height))] w-[400px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[18px] border border-ds-border bg-ds-raised text-ds-ink shadow-[0_1px_2px_rgba(15,23,42,.08),0_16px_40px_rgba(15,23,42,.08)] outline-none dark:shadow-[0_16px_48px_rgba(0,0,0,.4)]"
    >
      <div className="flex shrink-0 flex-col gap-[16px] px-[20px] pb-[12px] pt-[20px]">
        <div className="flex items-center justify-between gap-[12px]">
          <div className="flex min-w-0 items-center gap-[8px]">
            <h2 className="m-0 whitespace-nowrap font-display text-[18px] font-extrabold leading-[1.2] text-ds-ink">Notifications</h2>
            {loaded && p.unreadTotal > 0 && (
              <span className="inline-flex h-[20px] shrink-0 items-center whitespace-nowrap rounded-full bg-ds-primary-soft px-[8px] font-mono text-[12px] font-semibold text-ds-primary-text">
                {p.unreadTotal} new
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={p.onMarkAllRead}
            disabled={!loaded || p.unreadTotal === 0}
            title="Mark all as read"
            className={cn(
              'inline-flex h-[32px] shrink-0 cursor-pointer items-center gap-[6px] rounded-[8px] border-0 bg-transparent px-[10px] font-[inherit] text-[13px] font-medium text-ds-primary-text transition-colors focus-ring-ds disabled:cursor-default disabled:text-ds-muted disabled:hover:bg-transparent',
              MUTED_HOVER,
            )}
          >
            <CheckCheck size={15} aria-hidden />
            {/* On a phone the title, the count and this label don't fit on one line: the icon stays. */}
            <span className="whitespace-nowrap max-[400px]:sr-only">Mark all as read</span>
          </button>
        </div>

        <div ref={glide} role="tablist" aria-label="Show" className={cn('glide flex gap-[2px] rounded-[10px] p-[3px] [--gl-bg:var(--ds-raised)] [--gl-shadow:0_1px_2px_rgba(15,23,42,.08)]', MUTED)}>
          {(
            [
              ['all', 'All'],
              ['reviews', 'Reviews'],
              ['blog', 'Blog'],
            ] as const
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(key)}
                className={cn(
                  'inline-flex h-[30px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-[8px] border-0 font-[inherit] text-[13px] font-semibold transition-colors focus-ring-ds',
                  active ? 'bg-ds-raised text-ds-ink shadow-[0_1px_2px_rgba(15,23,42,.08)]' : 'bg-transparent text-ds-muted hover:text-ds-ink',
                )}
              >
                {label}
                {loaded && <span className="font-mono text-[11px] font-medium text-ds-muted">{counts[key]}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 max-h-[440px] flex-1 overflow-y-auto overscroll-contain border-t border-ds-border px-[8px] pb-[8px]">
        {/* Written on the account itself, so it shows while the rest loads or fails too. */}
        {showNote && (
          <ul className="m-0 flex flex-col gap-[2px] p-0">
            <GroupLabel>Message</GroupLabel>
            <li className="list-none">
              <NoteRow note={p.note!} onDismiss={p.onDismissNote} />
            </li>
          </ul>
        )}
        <SkeletonSwap
          loading={p.status === 'loading'}
          skeleton={
          <ul aria-label="Loading notifications" className="m-0 flex flex-col gap-[2px] p-0 pt-[8px]">
            {[0, 1, 2].map((i) => (
              <li key={i} className="grid list-none grid-cols-[40px_minmax(0,1fr)] gap-[12px] p-[12px]">
                <span className="size-[40px] animate-pulse rounded-[10px] bg-ds-track motion-reduce:animate-none" />
                <span className="flex flex-col gap-[8px] pt-[4px]">
                  <span className="h-[12px] w-3/4 animate-pulse rounded bg-ds-track motion-reduce:animate-none" />
                  <span className="h-[12px] w-1/2 animate-pulse rounded bg-ds-track motion-reduce:animate-none" />
                </span>
              </li>
            ))}
          </ul>
          }
        >
        {p.status === 'error' ? (
          <div role="alert" className="flex flex-col items-center gap-[12px] px-[24px] py-[40px] text-center">
            <p className="m-0 text-[13px] text-ds-muted">Couldn't load your notifications.</p>
            <button
              type="button"
              onClick={p.onRetry}
              className={cn('h-[32px] cursor-pointer rounded-[8px] border border-solid border-ds-border-hover bg-transparent px-[12px] font-[inherit] text-[13px] font-semibold text-ds-ink transition-colors focus-ring-ds', MUTED_HOVER)}
            >
              Try again
            </button>
          </div>
        ) : shown.length === 0 ? (showNote ? null : (
          <div className="flex flex-col items-center gap-[6px] px-[24px] py-[40px] text-center">
            <p className="m-0 text-[14px] font-semibold text-ds-ink">You're all caught up</p>
            <p className="m-0 text-[13px] text-ds-muted">New reviews and posts will show up here.</p>
          </div>
        )) : (
          <ul className="m-0 flex flex-col gap-[2px] p-0">
            {today.length > 0 && <GroupLabel>Today</GroupLabel>}
            {today.map(renderEntry)}
            {earlier.length > 0 && <GroupLabel>Earlier</GroupLabel>}
            {earlier.map(renderEntry)}
          </ul>
        )}
        </SkeletonSwap>
      </div>

      {/* Always here, so news stays one click away after an announcement is closed. */}
      <Popover.Close asChild>
        <a
          href={TELEGRAM_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'flex shrink-0 items-center gap-[12px] border-t border-ds-border px-[20px] py-[14px] text-ds-ink no-underline transition-colors hover:bg-ds-primary-soft hover:text-ds-ink hover:no-underline focus-visible:bg-ds-primary-soft focus-visible:outline-none',
            MUTED,
          )}
        >
          <span aria-hidden="true" className="grid size-[32px] shrink-0 place-items-center rounded-[8px] bg-ds-primary-soft text-ds-primary-text">
            <Send size={16} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-[1px]">
            <span className="text-[13px] font-semibold">Join us on Telegram</span>
            <span className="text-[12px] text-ds-muted">Product news and new posts first</span>
          </span>
          <ArrowUpRight size={16} className="shrink-0 text-ds-muted" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </Popover.Close>
    </Popover.Content>
  );
}
