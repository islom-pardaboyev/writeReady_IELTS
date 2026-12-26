import { useMemo } from 'react';
import { Link } from 'react-router';
import type { BlogPost } from '../../types/blog';
import { Badge } from '../ui/badge';
import { Card, CardContent } from '../ui/Card';
import { sanitizeHtml } from '../../lib/sanitizeHtml';
import { withHeadingIds } from '../../lib/articleOutline';

/** The part of a blog post a reader sees first: breadcrumb, title, byline, picture, text and the call to action. */
export type ArticleFields = Pick<BlogPost, 'title' | 'content' | 'category' | 'author' | 'publishedAt' | 'featuredImage'> &
  Partial<Pick<BlogPost, 'ctaText' | 'ctaLink'>>;

function renderMarkdown(content: string) {
  const blocks = content.split(/\n\n+/);
  return blocks.map((block, i) => {
    const trimmed = block.trim();
    if (trimmed.startsWith('### ')) {
      return <h4 key={i} className="text-lg font-bold mt-6 mb-2 text-[var(--text-primary)]">{trimmed.slice(4)}</h4>;
    }
    if (trimmed.startsWith('## ')) {
      return <h3 key={i} className="text-xl font-bold mt-8 mb-3 text-[var(--text-primary)]">{trimmed.slice(3)}</h3>;
    }
    if (trimmed.startsWith('# ')) {
      return <h2 key={i} className="text-2xl font-bold mt-8 mb-3 text-[var(--text-primary)]">{trimmed.slice(2)}</h2>;
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const items = trimmed.split('\n').filter((l) => l.startsWith('- ') || l.startsWith('* '));
      return (
        <ul key={i} className="list-disc pl-5 my-3 space-y-1">
          {items.map((item, j) => (
            <li key={j} className="text-[var(--text-primary)] leading-7">{item.slice(2)}</li>
          ))}
        </ul>
      );
    }
    if (!trimmed) return null;
    return <p key={i} className="text-[var(--text-primary)] leading-7 my-3">{trimmed}</p>;
  });
}

function formatDate(d: Date | null): string {
  if (!d) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Used by the public post page and by the admin's Preview, so what the admin
 * previews is the page a reader gets. In a preview the links do not go anywhere
 * and an unpublished post shows today's date.
 */
export function ArticleBody({ post, preview = false }: { post: ArticleFields; preview?: boolean }) {
  // A post is stored as HTML. It is cleaned before it goes on the page, so a
  // script or handler that got into a stored post never runs for a reader.
  const isHtml = post.content.trimStart().startsWith('<');
  const safeContent = useMemo(() => (isHtml ? withHeadingIds(sanitizeHtml(post.content)).html : ''), [post.content, isHtml]);

  // Older posts are Markdown; the call to action goes about 40% of the way in.
  const paragraphs = isHtml ? [] : post.content.split(/\n\n+/).filter((b) => b.trim());
  const ctaIndex = Math.floor((isHtml ? 1 : paragraphs.length) * 0.4);
  const beforeCTA = isHtml ? safeContent : paragraphs.slice(0, ctaIndex).join('\n\n');
  const afterCTA = isHtml ? '' : paragraphs.slice(ctaIndex).join('\n\n');
  const date = post.publishedAt ?? (preview ? new Date() : null);

  const ctaClass =
    'inline-block bg-brand-600 text-white font-semibold px-6 py-2.5 rounded-lg no-underline hover:bg-brand-700 transition-colors';

  return (
    <>
      {/* Breadcrumb */}
      <div className="text-sm text-[var(--text-secondary)] mb-6">
        {preview ? <span>Blog</span> : <Link to="/blog" className="hover:text-brand-600 no-underline">Blog</Link>}
        <span className="mx-2">›</span>
        <span>{post.category}</span>
      </div>

      {/* Header */}
      <Badge variant="info" className="mb-3 text-[0.7rem] uppercase tracking-wide">{post.category}</Badge>
      <h1 className="text-3xl font-bold text-[var(--text-primary)] mb-3 leading-tight">{post.title || 'Untitled post'}</h1>
      <p className="text-[var(--text-secondary)] text-sm mb-6">
        By {post.author} · {formatDate(date)}
      </p>

      {post.featuredImage && (
        <img
          src={post.featuredImage}
          alt={post.title}
          width={680}
          height={320}
          // The post's cover sits right under the title: fetched first, never lazily.
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="w-full rounded-xl mb-8 object-cover max-h-80"
        />
      )}

      {/* Content before the call to action. Only ever given cleaned HTML: the one place stored HTML is inserted as HTML. */}
      {isHtml ? (
        // The same .article rules as the editor (src/index.css), in both themes.
        <div className="article" dangerouslySetInnerHTML={{ __html: beforeCTA }} />
      ) : (
        <div className="article">{renderMarkdown(beforeCTA)}</div>
      )}

      {/* Call to action */}
      <Card className="my-8 p-6 text-center bg-brand-50 dark:bg-brand-900/20 border-brand-200 dark:border-brand-800">
        <CardContent className="p-0">
          <p className="font-semibold text-[var(--text-primary)] mb-3">
            {post.ctaText || 'Want feedback like this on your own essay? Try WriteReady free.'}
          </p>
          {preview ? (
            <span className={ctaClass}>Get Started Free</span>
          ) : (
            <Link to={post.ctaLink || '/auth?mode=signup'} className={ctaClass}>Get Started Free</Link>
          )}
        </CardContent>
      </Card>

      {/* Content after the call to action (older posts only) */}
      {afterCTA && <div className="article">{renderMarkdown(afterCTA)}</div>}
    </>
  );
}
