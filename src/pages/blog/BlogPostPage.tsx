import { useRevealAfterLoading } from '../../hooks/useRevealAfterLoading';
import { Odometer } from '../../components/motion/Odometer';
import { LiquidHeart } from '../../components/blog/LiquidHeart';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router';
import { Layout } from '../../components/layout/Layout';
import { getBlogPost, getBlogPosts, togglePostLike, isPostLiked } from '../../firebase/blog';
import { CommentSection } from '../../components/blog/CommentSection';
import { useAuth } from '../../hooks/useAuth';
import type { BlogPost } from '../../types/blog';
import { Button } from '../../components/ui/Button';
import { ArticleBody } from '../../components/blog/ArticleBody';
import { articleOutline } from '../../lib/articleOutline';
import { ArticleRail } from '../../components/blog/ArticleRail';
import { Skeleton } from '../../components/ui/Skeleton';
import { CharacterNote } from '../../components/ui/CharacterNote';
import { STATE_ACTION } from '../../components/ui/InlineState';
import concernedArt from '../../assets/people/concerned.svg';
import explainingArt from '../../assets/people/explaining.svg';

export function BlogPostPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [loading, setLoading] = useState(true);
  // The article could not be read (as opposed to not existing); `attempt` reads it again.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [related, setRelated] = useState<BlogPost[]>([]);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  // A like is on its way: a second tap waits, because the database flips whatever it holds, so two crossing would undo each other.
  const likeBusy = useRef(false);
  // The person has tapped on this post, so a slower "did I like it already?" answer must not overwrite their tap.
  const likeTapped = useRef(false);
  const [likeError, setLikeError] = useState(false);
  // The heart only moves for a like made now, not for one already there on arrival.
  const [likeTouched, setLikeTouched] = useState(false);
  const sweep = useRevealAfterLoading(loading);
  const outline = useMemo(() => (post ? articleOutline(post.content) : []), [post]);
  useEffect(() => {
    if (!slug) return;
    // Guards against a stale response overwriting the page: if the user
    // navigates to another post (e.g. via a related-post link) while this
    // fetch is still in flight, an out-of-order response must not replace
    // the newer post's data.
    let cancelled = false;
    likeTapped.current = false;
    setLoading(true);
    setFailed(false);

    getBlogPost(slug)
      .catch((err) => {
        // Offline, or the database refused: say so instead of loading forever.
        console.error('Could not load the blog post', err);
        if (!cancelled) setFailed(true);
        return null;
      })
      .then(async (p) => {
        if (cancelled) return;
        setPost(p);
        setLoading(false);
        if (p) {
          document.title = p.seo.metaTitle || `${p.title} | WriteReady IELTS`;
          let metaEl = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
          if (!metaEl) {
            metaEl = document.createElement('meta');
            metaEl.name = 'description';
            document.head.appendChild(metaEl);
          }
          metaEl.content = p.seo.metaDescription || p.excerpt;
          setLikeCount(p.likeCount);
          const all = await getBlogPosts('published');
          if (cancelled) return;
          setRelated(all.filter((r) => r.category === p.category && r.id !== p.id).slice(0, 3));
          if (user) {
            const isLiked = await isPostLiked(p.id, user.uid);
            if (cancelled || likeTapped.current) return;
            setLiked(isLiked);
          }
        }
      })
      .catch((err) => console.error('Could not load related posts or likes', err));

    return () => { cancelled = true; };
  }, [slug, user, attempt]);

  const handleLike = async () => {
    if (!post || !user || likeBusy.current) return;
    likeBusy.current = true;
    likeTapped.current = true;
    setLikeTouched(true);
    setLikeError(false);
    // Shown at once; the database's answer follows. A like it refuses goes back to how it was.
    const wasLiked = liked;
    const wasCount = likeCount;
    setLiked(!wasLiked);
    setLikeCount(wasLiked ? Math.max(0, wasCount - 1) : wasCount + 1);
    try {
      const nowLiked = await togglePostLike(post.id, user.uid);
      // The database flips what it holds, which may not be what the page believed (a like made on
      // another device, or the page's own check not arrived yet): its answer wins, and so does its
      // direction for the count, which moves one up for a like and one down for a taken-back one.
      if (nowLiked !== !wasLiked) {
        setLiked(nowLiked);
        setLikeCount(Math.max(0, wasCount + (nowLiked ? 1 : -1)));
      }
    } catch (e) {
      console.error(e);
      setLiked(wasLiked);
      setLikeCount(wasCount);
      setLikeError(true);
    } finally {
      likeBusy.current = false;
    }
  };

  if (loading) {
    return (
      <Layout>
        <div role="status" aria-label="Loading the article" className="mx-auto max-w-[680px] px-4 py-10">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-6 h-6 w-28 rounded-full" />
          <Skeleton className="mt-4 h-9 w-full" />
          <Skeleton className="mt-3 h-9 w-3/4" />
          <Skeleton className="mt-5 h-4 w-52" />
          <Skeleton className="mt-8 h-64 w-full rounded-xl" />
          <div className="mt-8 space-y-3">
            {['w-full', 'w-[96%]', 'w-full', 'w-[90%]', 'w-3/5'].map((w, i) => <Skeleton key={i} className={`h-4 ${w}`} />)}
          </div>
        </div>
      </Layout>
    );
  }

  if (!post) {
    // With no connection the database answers "no such post" from its empty cache.
    const unread = failed || !navigator.onLine;
    return (
      <Layout>
        <div className="px-4 py-12">
          <CharacterNote
            as="h1"
            art={unread ? concernedArt : explainingArt}
            field={unread ? 'bg-field-amber' : 'bg-field-lilac'}
            title={unread ? 'This article did not load' : 'Post not found'}
            action={
              <>
                {unread && <button type="button" onClick={() => setAttempt((n) => n + 1)} className={STATE_ACTION}>Try again</button>}
                <Link to="/blog" className={STATE_ACTION}>Back to the blog</Link>
              </>
            }
          >
            {unread ? 'Check your internet, then try again.' : 'It may have been moved or removed. The other articles are on the blog.'}
          </CharacterNote>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className={`mx-auto grid max-w-[1080px] grid-cols-1 gap-x-14 px-4 py-10 xl:grid-cols-[minmax(0,680px)_280px] xl:justify-center ${sweep}`}>
        <div className="mx-auto w-full max-w-[680px] min-w-0">
        <ArticleBody post={post} />

        {/* Like button */}
        <div className="flex items-center gap-3 mt-10 pt-6 border-t border-[var(--border-color)]">
          <Button
            variant="outline"
            onClick={handleLike}
            disabled={!user}
            className={liked ? 'bg-red-50 border-red-300 text-red-600 dark:bg-red-900/20 dark:border-red-700 hover:bg-red-50' : ''}
          >
            <LiquidHeart full={liked} live={likeTouched} />
            {likeCount > 0 && <Odometer value={String(likeCount)} />}
            <span>{liked ? 'Liked' : 'Like'}</span>
          </Button>
          {!user && <span className="text-xs text-[var(--text-secondary)]">Sign in to like this post</span>}
          {likeError && <span role="alert" className="text-xs text-red-600 dark:text-red-400">Your like could not be saved. Please try again.</span>}
        </div>

        {/* Comments */}
        <div className="mt-10">
          <CommentSection postId={post.id} />
        </div>

        {/* Related posts */}
        {related.length > 0 && (
          <div className="mt-12 pt-8 border-t border-[var(--border-color)]">
            <h3 className="text-lg font-bold text-[var(--text-primary)] mb-5">Related Posts</h3>
            <div className="flex flex-col gap-4">
              {related.map((r) => (
                <Link
                  key={r.id}
                  to={`/blog/${r.slug}`}
                  className="no-underline flex gap-4 group"
                >
                  {r.featuredImage ? (
                    <img
                      src={r.featuredImage}
                      alt={r.title}
                      width={80}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      className="w-20 h-16 object-cover rounded-lg shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-16 bg-slate-100 dark:bg-neutral-900 rounded-lg shrink-0 flex items-center justify-center text-2xl">📝</div>
                  )}
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-brand-600 transition-colors line-clamp-2">{r.title}</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">{r.author}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
        </div>
        <ArticleRail outline={outline} />
      </div>
    </Layout>
  );
}
