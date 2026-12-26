import { useEffect, useRef, useState } from 'react';
import { DrawCheck } from '@/components/motion/DrawCheck';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { Popover } from 'radix-ui';
import { Bell } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getUnreadNotificationCount, getNotifications, markNotificationRead, markNotificationsRead } from '../../firebase/blog';
import type { Announcement } from '../../firebase/firestore';
import type { Notification } from '../../types/blog';
import { loadAnnouncements, markAnnouncementsSeen, useSeenAnnouncements } from '@/lib/announcements';
import { NOTIFICATIONS_CHANGED } from '@/lib/notificationEvents';
import { cn } from '@/lib/utils';
import { isPaidPlan } from '@/lib/plans';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { NotificationPanel } from './NotificationPanel';

interface NotificationBellProps {
  /** Which side of the bell the panel opens on; it flips if there's no room. */
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** "exam": a plain black bell for the writing modes' IELTS-style top bar; "sidebar": no box, for the sidebar's own row. */
  variant?: 'default' | 'exam' | 'sidebar';
}

export function NotificationBell({ side = 'bottom', align = 'end', variant = 'default' }: NotificationBellProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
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
  const seen = useSeenAnnouncements();
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [open, setOpen] = useState(false);
  const [downloaded, setDownloaded] = useState<Set<string>>(new Set());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [sideOffset, setSideOffset] = useState(8);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The green "Downloaded" pill. The browser may first ask where to save the
  // file, and that window covers the page, so the pill's time starts only when
  // the student is back: the first pointer move, tap or key press.
  const [toast, setToast] = useState(false);
  // Said when a row marked read at once was refused (or never arrived), after it has been put back.
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    if (!failure) return;
    const id = window.setTimeout(() => setFailure(null), 5000);
    return () => window.clearTimeout(id);
  }, [failure]);
  useEffect(() => {
    if (!toast) return;
    let id: number | undefined;
    const events = ['pointermove', 'pointerdown', 'keydown'] as const;
    const start = () => {
      events.forEach((e) => window.removeEventListener(e, start));
      id = window.setTimeout(() => setToast(false), 4000);
    };
    events.forEach((e) => window.addEventListener(e, start));
    return () => {
      events.forEach((e) => window.removeEventListener(e, start));
      window.clearTimeout(id);
    };
  }, [toast]);

  // Counted once per page view, like the rest of the site's status checks,
  // and again when this page changes one (a promo code, a row marked read).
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

  // Opening no longer marks everything read: a row is read when it is
  // clicked, or with "Mark all as read".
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
      setStatus('idle');
    } catch (e) {
      console.error(e);
      setStatus('error');
    }
  };

  if (!user) return null;

  const changed = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));

  const markRead = (n: Notification) => {
    if (n.read) return;
    // Read at once; if the database refuses, the row and the badge go back, so neither claims it was saved.
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    setUnreadCount((c) => Math.max(0, c - 1));
    markNotificationRead(user.uid, n.id).then(changed, (e) => {
      console.error(e);
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: false } : x)));
      setUnreadCount((c) => c + 1);
      setFailure('Could not mark that as read. Please try again.');
      // The badge is counted again by the database, in case another change crossed this one.
      changed();
    });
  };

  const markAllRead = () => {
    const before = { items, unreadCount };
    setItems((list) => list.map((x) => ({ ...x, read: true })));
    setUnreadCount(0);
    markAnnouncementsSeen(announcements.map((a) => a.id));
    if (note) dismissNote();
    // Only the notifications are put back on a failure: announcements are seen on this device, and the
    // account's note has its own write, so neither depends on this one.
    markNotificationsRead(user.uid).then(changed, (e) => {
      console.error(e);
      setItems(before.items);
      setUnreadCount(before.unreadCount);
      setFailure('Could not mark them all as read. Please try again.');
      // Rows saved before it failed are read for real: the badge is counted again by the database.
      changed();
    });
  };

  const openReview = (n: Notification) => {
    markRead(n);
    navigate(n.reviewId ? `/human-review/${n.reviewId}` : '/dashboard');
  };

  // The same file the review page hands out, without going there. The Word
  // helpers load only now: the docx library is large.
  const download = async (n: Notification) => {
    markRead(n);
    if (!n.reviewId) return openReview(n);
    setDownloadingId(n.id);
    try {
      const [{ getHumanReview }, { base64ToBlob, downloadBlob }] = await Promise.all([
        import('../../firebase/teachers'),
        import('../../lib/reviewDocx'),
      ]);
      const review = await getHumanReview(n.reviewId);
      if (!review?.feedbackDocBase64 || review.uid !== user.uid) {
        setOpen(false);
        openReview(n);
        return;
      }
      const blob = base64ToBlob(
        review.feedbackDocBase64,
        /\.doc$/i.test(review.feedbackFileName ?? '')
          ? 'application/msword'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      );
      downloadBlob(blob, review.feedbackFileName || 'feedback.docx');
      setDownloaded((s) => new Set(s).add(n.id));
      setToast(true);
    } catch (e) {
      console.error(e);
      setOpen(false);
      openReview(n);
    } finally {
      setDownloadingId(null);
    }
  };

  const unreadAnnouncements = announcements.filter((a) => !seen.has(a.id)).length;
  const badgeCount = unreadCount + unreadAnnouncements + (note ? 1 : 0);

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) return;
        // Opening sideways from inside the sidebar: clear its edge instead of
        // covering the name and buttons beside the bell.
        const trigger = triggerRef.current;
        const edge = side === 'right' ? trigger?.closest('aside')?.getBoundingClientRect().right : undefined;
        setSideOffset(trigger && edge ? Math.max(8, edge - trigger.getBoundingClientRect().right + 8) : 8);
        load();
      }}
    >
      {/* On the body, so the sidebar cannot clip it. The status box is always
          there, or a screen reader may not announce what appears in it. */}
      {createPortal(
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-[310] flex justify-center px-4">
          {toast && (
            <span className="flex items-center gap-2 rounded-full bg-[#0b7a55] px-5 py-2.5 text-sm font-bold text-white shadow-lg motion-safe:animate-[rise-in_0.25s_ease-out] [--rise:12px]">
              <DrawCheck className="size-4" />
              Downloaded
            </span>
          )}
          {failure && (
            <span className="rounded-full bg-ds-danger px-5 py-2.5 text-sm font-bold text-white shadow-lg motion-safe:animate-[rise-in_0.25s_ease-out] [--rise:12px]">
              {failure}
            </span>
          )}
        </div>,
        document.body,
      )}
      <Popover.Trigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label={badgeCount > 0 ? `Notifications, ${badgeCount} unread` : 'Notifications'}
          className={
            variant === 'exam'
              ? 'relative flex h-full w-12 cursor-pointer items-center justify-center text-current transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 data-[state=open]:bg-black/5 dark:hover:bg-white/10 dark:data-[state=open]:bg-white/10'
              : variant === 'sidebar'
                ? 'relative grid size-[34px] shrink-0 cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-ds-subtle transition-colors hover:bg-ds-chip hover:text-ds-ink focus-ring-ds data-[state=open]:bg-ds-chip data-[state=open]:text-ds-ink dark:hover:bg-ds-track dark:data-[state=open]:bg-ds-track'
                : 'relative grid size-[40px] shrink-0 cursor-pointer place-items-center rounded-[10px] border border-ds-border bg-ds-surface text-ds-ink transition-colors hover:bg-ds-chip focus-ring-ds data-[state=open]:bg-ds-chip dark:hover:bg-ds-track dark:data-[state=open]:bg-ds-track'
          }
        >
          {variant === 'exam'
            ? <Bell size={24} strokeWidth={1.75} aria-hidden="true" />
            : <Bell size={18} strokeWidth={2} aria-hidden="true" />}
          {badgeCount > 0 && (
            <span
              key={badgeCount}
              aria-hidden="true"
              className={cn(
                'badge-pop pointer-events-none absolute grid place-items-center rounded-full leading-none tabular-nums',
                variant === 'exam'
                  // The writing modes copy the exam screen: their bell keeps its own plain badge.
                  ? 'right-[6px] top-[8px] h-[16px] min-w-[16px] bg-ds-danger px-[4px] text-[10px] font-bold text-white'
                  // The handoff's badge: a 2px ring in the colour behind the bell cuts it out.
                  : cn(
                      'h-[18px] min-w-[18px] border-2 border-solid border-ds-surface bg-ds-primary px-[5px] font-mono text-[11px] font-semibold text-white',
                      variant === 'sidebar' ? '-right-[4px] -top-[3px]' : '-right-[5px] -top-[5px]',
                    ),
              )}
            >
              {badgeCount > 9 ? '9+' : badgeCount}
            </span>
          )}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <NotificationPanel
          side={side}
          align={align}
          sideOffset={sideOffset}
          status={status}
          items={items}
          announcements={announcements}
          seen={seen}
          note={note}
          unreadTotal={badgeCount}
          downloaded={downloaded}
          downloadingId={downloadingId}
          onRetry={load}
          onMarkAllRead={markAllRead}
          onMarkRead={markRead}
          onAnnouncementSeen={(a) => markAnnouncementsSeen([a.id])}
          onDismissNote={dismissNote}
          onDownload={download}
          onOpenReview={openReview}
        />
      </Popover.Portal>
    </Popover.Root>
  );
}
