import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Layout } from '../../components/layout/Layout';
import { getBlogPosts } from '../../firebase/blog';
import type { BlogPost } from '../../types/blog';
import { LogoLoader } from '../../components/ui/LogoLoader';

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
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('All');

  useEffect(() => {
    getBlogPosts('published').then((p) => {
      setPosts(p);
      setLoading(false);
    });
  }, []);

  const filtered = activeCategory === 'All'
    ? posts
    : posts.filter((p) => p.category === activeCategory);

  return (
    <Layout brandHeader>
      {/* Header band on the brand field, with the category filters in it */}
      <header className="bg-brand-700 text-white dark:bg-brand-900">
        <div className="mx-auto max-w-[1280px] px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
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
                    on ? 'bg-[#ffdf8a] text-[#14132b]' : 'bg-white/15 text-white hover:bg-white/25'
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
        {loading ? (
          <div className="flex justify-center py-20">
            <LogoLoader size={56} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="grid items-center gap-6 rounded-3xl bg-brand-700 px-6 py-12 text-white sm:px-12 sm:py-14 md:grid-cols-[minmax(0,1fr)_auto] dark:bg-brand-900">
            <div>
              <h2 className="font-display text-[clamp(1.75rem,3.4vw,2.25rem)] font-extrabold tracking-[-0.03em]">
                {activeCategory === 'All' ? 'Posts are coming soon' : 'No posts in this category yet'}
              </h2>
              <p className="mt-2 max-w-[44ch] text-base leading-relaxed text-white/85">
                Check back for IELTS tips and guides. Until then, read Band 7+ sample answers, open to everyone with no account.
              </p>
            </div>
            <Link
              to="/questions"
              className="inline-flex h-[52px] items-center justify-center gap-2 rounded-xl bg-[#ffdf8a] px-6 text-base font-bold text-[#14132b] no-underline transition-colors hover:bg-[#ffe8a8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700"
            >
              Browse sample answers
              <ArrowRight className="size-[1.125rem]" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-x-7 gap-y-12 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((post, index) => {
              const minutes = readTime(post.content);
              return (
                <li key={post.id}>
                  <Link to={`/blog/${post.slug}`} className="group block rounded-[18px] no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2">
                    {post.featuredImage ? (
                      <img
                        src={post.featuredImage}
                        alt=""
                        width={400}
                        height={260}
                        loading={index < 3 ? undefined : 'lazy'}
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
      </div>
    </Layout>
  );
}
