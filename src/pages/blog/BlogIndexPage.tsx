import wordsArt from '@/assets/people/words.svg';
import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Layout } from '../../components/layout/Layout';
import { getBlogPosts } from '../../firebase/blog';
import type { BlogPost } from '../../types/blog';
import { Skeleton } from '../../components/ui/Skeleton';
import { SkeletonSwap } from '../../components/ui/SkeletonSwap';
import { useAuth } from '../../hooks/useAuth';
import { useFlip } from '../../hooks/useMotion';
import { useLoad } from '../../hooks/useLoad';
import { CharacterNote } from '../../components/ui/CharacterNote';
import { STATE_ACTION } from '../../components/ui/InlineState';
import concernedArt from '../../assets/people/concerned.svg';
import explainingArt from '../../assets/people/explaining.svg';

/** The colour field of a post's cover, by category: the same fields as the home page's band strip. */
const COVER: Record<string, string> = {
  'Writing tips': 'bg-field-lilac text-field-ink',
  Vocabulary: 'bg-field-mint text-field-ink',
  'Band score': 'bg-field-amber text-field-ink',
  Grammar: 'bg-brand-600 text-white',
  News: 'bg-tint text-[var(--text-primary)]',
};

const CATEGORIES = ['All', 'Writing tips', 'Vocabulary', 'Band score', 'Grammar', 'News'] as const;

function formatDate(d: Date | null): string {
  if (!d) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function readTime(content: string): number {
  return Math.ceil(content.split(' ').length / 200);
}

export function BlogIndexPage() {
  const { data, loading, failed, retry } = useLoad(() => getBlogPosts('published'), []);
  return <BlogIndexView posts={data ?? []} loading={loading} failed={failed} onRetry={retry} />;
}

/** The blog list for the posts it is given (the page above fetches them; a design preview can pass its own). */
function BlogIndexView({ posts, loading, failed, onRetry }: { posts: BlogPost[]; loading: boolean; failed: boolean; onRetry: () => void }) {
  const { user } = useAuth();
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const gridRef = useFlip<HTMLUListElement>(activeCategory);

  const filtered = activeCategory === 'All'
    ? posts
    : posts.filter((p) => p.category === activeCategory);

  return (
    <Layout brandHeader>
      {/* Header band on the brand field, with the category filters in it */}
      <header className="bg-brand-700 text-white dark:bg-brand-900">
        <div className="relative mx-auto max-w-[1280px] px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
          <img src={wordsArt} alt="" aria-hidden="true" className="absolute bottom-0 right-6 hidden h-[190px] w-auto md:block lg:right-16" />
          <h1 className="font-display text-[clamp(2.5rem,6vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.04em]">IELTS Blog</h1>
          <p className="mt-3 text-lg text-white/85">Tips, strategies and insights for IELTS success.</p>
          <div role="group" aria-label="Categories" className="mt-8 flex flex-wrap gap-2.5">
            {CATEGORIES.map((cat) => {
              const on = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setActiveCategory(cat)}
                  className={`h-10 rounded-full px-[18px] text-[0.9375rem] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700 ${
                    on ? 'bg-[var(--lime)] text-[#14132b]' : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1280px] px-4 pb-20 pt-12 sm:px-6 sm:pb-24 sm:pt-14">
        {failed ? (
          <CharacterNote art={concernedArt} field="bg-field-amber" title="The posts did not load" action={<button type="button" onClick={onRetry} className={STATE_ACTION}>Try again</button>}>
            Check your internet, then try again.
          </CharacterNote>
        ) : (
        <SkeletonSwap
          loading={loading}
          skeleton={
          <div role="status" aria-label="Loading posts">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
              <Skeleton className="h-[260px] rounded-[22px] sm:h-[340px] lg:h-[400px]" />
              <div className="flex flex-col justify-center gap-3">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-4/5" />
                <Skeleton className="mt-2 h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            </div>
            <div className="mt-14 grid grid-cols-1 gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i}>
                  <Skeleton className="h-[260px] rounded-[18px]" />
                  <Skeleton className="mt-5 h-4 w-44" />
                  <Skeleton className="mt-3 h-6 w-full" />
                  <Skeleton className="mt-2 h-6 w-2/3" />
                </div>
              ))}
            </div>
          </div>
          }
        >
        {filtered.length === 0 ? (
          <div className="grid grid-cols-1 items-center gap-6 rounded-3xl bg-brand-700 px-6 py-12 text-white sm:px-12 sm:py-14 md:grid-cols-[minmax(0,1fr)_auto] dark:bg-brand-900">
            <div>
              <h2 className="font-display text-[clamp(1.75rem,3.4vw,2.25rem)] font-extrabold tracking-[-0.03em]">
                {activeCategory === 'All' ? 'Posts are coming soon' : 'No posts in this category yet'}
              </h2>
              <p className="mt-2 max-w-[44ch] text-base leading-relaxed text-white/85">
                Check back for IELTS tips and guides. Until then, read Band 7+ sample answers, open to everyone with no account.
              </p>
            </div>
            <div className="flex flex-col items-start gap-4 md:items-center">
              <img src={explainingArt} alt="" width={1010} height={1140} className="hidden h-44 w-auto drop-shadow-[0_0_2px_rgb(255_255_255/0.9)] md:block" />
              <Link
              to="/questions"
              className="inline-flex h-[52px] items-center justify-center gap-2 rounded-xl bg-[var(--lime)] px-6 text-base font-bold text-[#14132b] no-underline transition-colors hover:bg-[var(--lime-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700"
            >
              Browse sample answers
              <ArrowRight className="size-[1.125rem]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* The newest post, large */}
            {(() => {
              const post = filtered[0];
              const minutes = readTime(post.content);
              return (
                <Link
                  to={`/blog/${post.slug}`}
                  className="group grid grid-cols-1 items-center gap-6 rounded-[22px] no-underline focus-ring focus-visible:ring-offset-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12"
                >
                  {post.featuredImage ? (
                    <img
                      src={post.featuredImage}
                      alt=""
                      width={760}
                      height={400}
                      // The biggest picture in the first screen: fetched first, never lazily.
                      loading="eager"
                      fetchPriority="high"
                      decoding="async"
                      className="h-[260px] w-full rounded-[22px] object-cover transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none sm:h-[340px] lg:h-[400px]"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className={`flex h-[260px] flex-col justify-between rounded-[22px] p-8 transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none sm:h-[340px] lg:h-[400px] ${COVER[post.category] ?? COVER.News}`}
                    >
                      <span className="text-sm font-bold opacity-80">{post.category}</span>
                      <span className="font-mono text-[6rem] font-semibold leading-none tracking-[-0.05em] tabular-nums">
                        {minutes}
                        <span className="ml-2 font-sans text-xl font-semibold tracking-normal opacity-80">min read</span>
                      </span>
                    </div>
                  )}
                  <div>
                    <p className="m-0 text-sm font-semibold text-[var(--text-secondary)]">
                      {post.category} · {minutes} min read{formatDate(post.publishedAt) ? ` · ${formatDate(post.publishedAt)}` : ''}
                    </p>
                    <h2 className="mt-2 font-display text-[clamp(1.75rem,3.2vw,2.625rem)] font-extrabold leading-[1.1] tracking-[-0.03em] text-[var(--text-primary)] text-balance">
                      {post.title}
                    </h2>
                    <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)] line-clamp-4">{post.excerpt}</p>
                    <span className="mt-5 inline-flex items-center gap-1.5 text-[0.9375rem] font-bold text-[var(--ink-blue)]">
                      Read the article
                      <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              );
            })()}

            {filtered.length > 1 && (
              <ul ref={gridRef} className="m-0 mt-14 grid grid-cols-1 list-none gap-x-7 gap-y-12 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.slice(1).map((post, index) => {
              const minutes = readTime(post.content);
              return (
                <li key={post.id} data-flip={post.id}>
                  <Link to={`/blog/${post.slug}`} className="group block rounded-[18px] no-underline focus-ring focus-visible:ring-offset-2">
                    {post.featuredImage ? (
                      <img
                        src={post.featuredImage}
                        alt=""
                        width={400}
                        height={260}
                        loading={index < 3 ? undefined : 'lazy'}
                        decoding="async"
                        className="h-[260px] w-full rounded-[18px] object-cover transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none"
                      />
                    ) : (
                      // No picture: the cover is drawn, a colour field with the read time set large.
                      <div
                        aria-hidden="true"
                        className={`flex h-[260px] flex-col justify-between rounded-[18px] p-7 transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none ${COVER[post.category] ?? COVER.News}`}
                      >
                        <span className="text-sm font-bold opacity-80">{post.category}</span>
                        <span className="font-mono text-[4.25rem] font-semibold leading-none tracking-[-0.05em] tabular-nums">
                          {minutes}
                          <span className="ml-1.5 font-sans text-base font-semibold tracking-normal opacity-80">min read</span>
                        </span>
                      </div>
                    )}
                    <p className="m-0 mt-5 text-sm font-semibold text-[var(--text-secondary)]">
                      {post.category} · {minutes} min read{formatDate(post.publishedAt) ? ` · ${formatDate(post.publishedAt)}` : ''}
                    </p>
                    <h2 className="mt-1.5 font-display text-[1.5625rem] font-extrabold leading-[1.18] tracking-[-0.02em] text-[var(--text-primary)] line-clamp-3">
                      {post.title}
                    </h2>
                    <p className="mt-2 text-[0.9375rem] leading-relaxed text-[var(--text-secondary)] line-clamp-2">{post.excerpt}</p>
                  </Link>
                </li>
              );
            })}
              </ul>
            )}

            {/* Keep going: from reading to writing */}
            <div className="mt-16 grid grid-cols-1 items-center gap-6 rounded-3xl bg-brand-700 px-6 py-10 text-white sm:px-12 sm:py-12 md:grid-cols-[minmax(0,1fr)_auto] dark:bg-brand-900">
              <div>
                <h2 className="font-display text-[clamp(1.5rem,3vw,2.125rem)] font-extrabold leading-[1.1] tracking-[-0.03em]">Put it into your own essay</h2>
                <p className="mt-2 max-w-[46ch] text-base leading-relaxed text-white/85">
                  Write one answer and get your band, with a note on every sentence. One full report every 30 days is free.
                </p>
              </div>
              <Link
                to={user ? '/writing/quick' : '/auth?mode=signup'}
                className="inline-flex h-[52px] items-center justify-center gap-2 rounded-xl bg-[var(--lime)] px-6 text-base font-bold text-[#14132b] no-underline transition-colors hover:bg-[var(--lime-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700"
              >
                {user ? 'Start writing' : 'Try a free report'}
                <ArrowRight className="size-[1.125rem]" aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
        </SkeletonSwap>
        )}
      </div>
    </Layout>
  );
}
