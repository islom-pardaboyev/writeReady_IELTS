import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { getComments, addComment, toggleCommentLike, createLikeNotification } from '../../firebase/blog';
import type { BlogComment } from '../../types/blog';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/textarea';
import { Avatar, AvatarImage, AvatarFallback } from '../ui/avatar';
import { LogoLoader } from '../ui/LogoLoader';
import { InlineState, STATE_ACTION } from '../ui/InlineState';

function relativeTime(d: Date | null): string {
  if (!d) return '';
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(d);
}

/**
 * Only a Google profile picture goes on a comment (firestore.rules refuses any
 * other address), so a comment cannot point readers' browsers at a page of its
 * author's choosing. Anything else is left out, and the initials show instead.
 */
function safeAvatar(url: string | null | undefined): string {
  return url && url.length <= 300 && /^https:\/\/lh[0-9]+\.googleusercontent\.com\//.test(url) ? url : '';
}

function initials(name: string): string {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
}

interface Props {
  postId: string;
}

export function CommentSection({ postId }: Props) {
  const { user } = useAuth();
  const [comments, setComments] = useState<BlogComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  // What went wrong with the last post or like, said once and cleared by the next try.
  const [notice, setNotice] = useState<string | null>(null);
  // Which comments this person has liked, as far as this page has learned from the database's answers.
  // The like documents are not read up front (that would be one read per comment), so a comment
  // not tapped yet is taken as "not liked", and the answer to the tap puts it right.
  const liked = useRef(new Map<string, boolean>());
  // Comments whose like is on its way: a second tap waits, so the two cannot cross.
  const busy = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    getComments(postId)
      .then((c) => {
        if (cancelled) return;
        setComments(c);
        setFailed(c.length === 0 && !navigator.onLine);
      })
      .catch((e) => {
        console.error('Could not load comments', e);
        if (!cancelled) setFailed(true);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [postId, attempt]);

  const handlePost = async () => {
    if (!user || !text.trim() || posting) return;
    setPosting(true);
    const optimistic: BlogComment = {
      id: `temp-${Date.now()}`,
      userId: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 60),
      photoURL: safeAvatar(user.photoURL),
      text: text.trim(),
      createdAt: new Date(),
      likeCount: 0,
    };
    setNotice(null);
    setComments((prev) => [optimistic, ...prev]);
    setText('');
    let id: string;
    try {
      id = await addComment(postId, {
        userId: optimistic.userId,
        displayName: optimistic.displayName,
        photoURL: optimistic.photoURL,
        text: optimistic.text,
      });
    } catch (e) {
      // Not saved: the comment leaves the list and its words go back in the box, unless a new one is being typed.
      console.error(e);
      setComments((prev) => prev.filter((c) => c.id !== optimistic.id));
      setText((now) => now || optimistic.text);
      setNotice('Your comment could not be posted. Check your connection and try again.');
      setPosting(false);
      return;
    }
    // Saved. It takes its real id now, so it can be liked before the list is read again.
    setComments((prev) => prev.map((c) => (c.id === optimistic.id ? { ...c, id } : c)));
    try {
      setComments(await getComments(postId));
    } catch (e) {
      // Only the refresh failed: the comment is posted, so it stays (and is not posted twice).
      console.error(e);
    }
    setPosting(false);
  };

  const handleCommentLike = async (comment: BlogComment) => {
    // A comment that is still being posted has no record to like yet.
    if (!user || comment.id.startsWith('temp-') || busy.current.has(comment.id)) return;
    busy.current.add(comment.id);
    setNotice(null);
    // Shown at once: one more, or one fewer if an earlier tap here already liked it.
    // The database's own count replaces it when it answers.
    const step = liked.current.get(comment.id) ? -1 : 1;
    const bump = (by: number) =>
      setComments((prev) => prev.map((c) => (c.id === comment.id ? { ...c, likeCount: Math.max(0, c.likeCount + by) } : c)));
    bump(step);
    let answer: { liked: boolean; count: number };
    try {
      answer = await toggleCommentLike(postId, comment.id, user.uid);
    } catch (e) {
      console.error(e);
      bump(-step);
      setNotice('Your like could not be saved. Please try again.');
      return;
    } finally {
      busy.current.delete(comment.id);
    }
    liked.current.set(comment.id, answer.liked);
    setComments((prev) =>
      prev.map((c) => (c.id === comment.id ? { ...c, likeCount: answer.count } : c)),
    );
    // Only a new like tells the author; taking a like back stays silent.
    if (!answer.liked) return;
    await createLikeNotification(
      postId,
      '',
      comment.id,
      comment.userId,
      user.uid,
      (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 60),
      comment.text.slice(0, 60),
    ).catch(() => {});
  };

  return (
    <div>
      <h3 className="text-lg font-bold text-[var(--text-primary)] mb-5">
        Comments {comments.length > 0 && `(${comments.length})`}
      </h3>

      {/* Input */}
      <div className="mb-6">
        <Textarea name="comment" autoComplete="off"
          rows={3}
          aria-label="Comment"
          placeholder={user ? 'Write a comment…' : 'Sign in to comment…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!user}
          className="mb-2"
        />
        {!user ? (
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            <a href="/auth?mode=login" className="text-brand-600 hover:underline">Sign in</a> to leave a comment.
          </p>
        ) : (
          <Button
            onClick={handlePost}
            disabled={!text.trim() || posting}
            loading={posting}
            size="sm"
          >
            {posting ? 'Posting…' : 'Post comment'}
          </Button>
        )}
      </div>

      {notice && <p role="alert" className="-mt-3 mb-5 text-sm text-red-600 dark:text-red-400">{notice}</p>}

      {/* Comments list */}
      {loading ? (
        <div className="flex justify-center py-8">
          <LogoLoader size={40} label="Loading comments" />
        </div>
      ) : failed && comments.length === 0 ? (
        <InlineState tone="failed" title="Comments did not load" action={<button type="button" onClick={() => setAttempt((n) => n + 1)} className={STATE_ACTION}>Try again</button>}>
          Check your internet, then try again.
        </InlineState>
      ) : comments.length === 0 ? (
        <InlineState tone="empty" title="No comments yet">Be the first to say what you think.</InlineState>
      ) : (
        <div className="flex flex-col gap-5">
          {comments.map((c) => (
            <div key={c.id} className="flex gap-3">
              <div className="shrink-0">
                <Avatar className="w-9 h-9">
                  {safeAvatar(c.photoURL) ? <AvatarImage src={safeAvatar(c.photoURL)} alt={c.displayName} /> : null}
                  <AvatarFallback className="text-xs">{initials(c.displayName)}</AvatarFallback>
                </Avatar>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">{c.displayName}</span>
                  <span className="text-xs text-[var(--text-secondary)]">{relativeTime(c.createdAt)}</span>
                </div>
                <p className="text-sm text-[var(--text-primary)] leading-6 break-words">{c.text}</p>
                <button
                  onClick={() => handleCommentLike(c)}
                  className="mt-1.5 flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-red-500 transition-colors"
                  disabled={!user}
                  aria-label={c.likeCount > 0 ? `Like comment (${c.likeCount} likes)` : 'Like comment'}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                  </svg>
                  {c.likeCount > 0 && <span>{c.likeCount}</span>}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
