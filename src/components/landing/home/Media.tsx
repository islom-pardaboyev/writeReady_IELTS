import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { VideoPlayer } from '@/components/landing/VideoPlayer';
import { REPORTS_URL } from '@/lib/links';
import type { BlogPost } from '@/types/blog';
import { BTN, FOCUS, H2_SMALL, H3, LIFT, SECTION, external } from './ui';

/* The videos of the site at work, and the newest articles. */

const VIDEOS = [
  {
    title: 'The website, step by step',
    desc: 'From choosing a task to reading your report.',
    src: '/WriteReady_website_video_EN_v4.mp4',
    poster: '/video-website-poster-v4.jpg',
  },
  {
    title: 'Check your essay in Telegram',
    desc: 'Send the bot your essay and get your result back in the chat.',
    src: '/WriteReady_telegram_bot_video_EN_v4.mp4',
    poster: '/video-telegram-bot-poster-v4.jpg',
  },
];

export function Videos() {
  return (
    <section id="videos" aria-labelledby="videos-title" className={SECTION}>
      <div className="rounded-[32px] bg-[#14132b] p-[clamp(20px,3.4vw,44px)] text-white dark:ring-1 dark:ring-white/10">
        <h2 id="videos-title" className={`${H2_SMALL} mb-8 text-white`}>See it working.</h2>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_210px]">
          {VIDEOS.map((v) => (
            <div key={v.src} className="flex min-w-0 flex-col gap-3.5">
              <div className="overflow-hidden rounded-[18px]">
                <VideoPlayer src={v.src} poster={v.poster} title={v.title} />
              </div>
              <div>
                <h3 className="m-0 font-display text-[19px] font-extrabold text-white">{v.title}</h3>
                <p className="m-0 mt-1 text-base text-[#d5d3ee]">{v.desc}</p>
              </div>
            </div>
          ))}
          <div className="flex flex-col gap-3.5 max-lg:items-center max-lg:text-center md:max-lg:col-span-2">
            <div className="w-[210px] max-w-full overflow-hidden rounded-[18px]">
              <VideoPlayer portrait src="/WriteReady_reports_reel_v1.mp4" poster="/video-reports-reel-poster-v1.jpg" title="How to use WriteReady Reports" />
            </div>
            <div>
              <h3 className="m-0 font-display text-[19px] font-extrabold text-white">WriteReady Reports</h3>
              <p className="m-0 mt-1 text-base text-[#d5d3ee]">Recent questions, in 44 seconds (in Uzbek).</p>
              <a href={REPORTS_URL} {...external} className={`inline-flex min-h-11 items-center font-semibold text-[var(--lime)] hover:text-[var(--lime)] ${FOCUS}`}>
                Open Reports<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// Shown until real posts load (or when there are none yet): what the blog covers.
const TOPICS = [
  { category: 'Writing tips', title: 'How to plan and structure a Task 2 essay', desc: 'A plan you can write in five minutes.' },
  { category: 'Vocabulary', title: 'Words that sound natural in IELTS essays', desc: 'Natural word pairs, with example sentences.' },
  { category: 'Band score', title: 'How your band is really marked', desc: 'What each criterion asks for, in plain words.' },
];

const TAG: Record<string, string> = {
  'Writing tips': 'bg-field-lilac',
  Writing: 'bg-field-lilac',
  Vocabulary: 'bg-field-mint',
  Grammar: 'bg-field-amber',
  News: 'bg-field-mint',
};

export function Blog() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  useEffect(() => {
    let cancelled = false;
    // Loaded after the page is up, so Firestore stays out of the first bundle.
    import('@/firebase/blog')
      .then((m) => m.getBlogPosts('published'))
      .then((all) => { if (!cancelled) setPosts(all.slice(0, 3)); })
      .catch(() => { /* keep the topic list */ });
    return () => { cancelled = true; };
  }, []);

  const box = 'flex h-full flex-col gap-3 rounded-[22px] border border-ds-border bg-ds-surface p-6 text-ds-ink no-underline';
  return (
    <section aria-labelledby="blog-title" className={SECTION}>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <h2 id="blog-title" className={H2_SMALL}>Read before you write.</h2>
        <Link to="/blog" className={BTN}>All articles</Link>
      </div>
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
        {(posts.length > 0 ? posts : TOPICS).map((item) => {
          const post = 'slug' in item ? item : null;
          const desc = post ? post.excerpt : (item as (typeof TOPICS)[number]).desc;
          const body = (
            <>
              <span className="flex items-center gap-2.5 text-sm">
                <span className={`rounded-full px-2.5 py-1 font-semibold text-field-ink ${TAG[item.category] ?? 'bg-field-lilac'}`}>{item.category}</span>
                {post && <span className="text-ds-muted">{Math.max(1, Math.ceil(post.content.split(' ').length / 200))} min read</span>}
              </span>
              <h3 className={`${H3} !text-[21px] leading-[1.3]`}>{item.title}</h3>
              {desc && <p className="m-0 line-clamp-3 text-base text-ds-muted">{desc}</p>}
            </>
          );
          return (
            <li key={item.title} data-reveal>
              {post ? (
                <Link to={`/blog/${post.slug}`} className={`${box} hover:border-ds-primary hover:text-ds-ink hover:no-underline ${LIFT} ${FOCUS}`}>{body}</Link>
              ) : (
                <div className={box}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
