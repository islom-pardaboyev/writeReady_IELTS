import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import type { OutlineItem } from '../../lib/articleOutline';

/**
 * The column beside a post on wide screens: the sections of the article, the one being
 * read marked, and a way to try WriteReady. It stays in view while the article scrolls.
 */
export function ArticleRail({ outline }: { outline: OutlineItem[] }) {
  const { user } = useAuth();
  const [active, setActive] = useState(outline[0]?.id ?? '');

  // The section nearest the top of the screen is the one being read.
  useEffect(() => {
    if (outline.length === 0) return;
    const onScroll = () => {
      // Looked up each time: the article's text can be drawn again, which makes new elements.
      let current = outline[0].id;
      for (const o of outline) {
        const h = document.getElementById(o.id);
        if (h && h.getBoundingClientRect().top <= 140) current = o.id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [outline]);

  return (
    <aside aria-label="Beside the article" className="hidden xl:block">
      <div className="sticky top-28 flex flex-col gap-6">
        {outline.length > 1 && (
          <nav aria-label="In this article">
            <p className="m-0 mb-3 text-sm font-bold text-[var(--text-primary)]">In this article</p>
            <ol className="m-0 flex list-none flex-col p-0">
              {outline.map((o) => (
                <li key={o.id}>
                  <a
                    href={`#${o.id}`}
                    aria-current={active === o.id ? 'location' : undefined}
                    className={`block border-l-2 py-1.5 pl-3.5 text-sm leading-snug no-underline transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                      active === o.id
                        ? 'border-[var(--ink-blue)] font-semibold text-[var(--text-primary)]'
                        : 'border-[var(--border-color)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {o.text}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        <div className="rounded-2xl bg-brand-700 p-5 text-white dark:bg-brand-900">
          <p className="m-0 font-display text-lg font-extrabold leading-snug tracking-[-0.02em]">Write one answer and see your band</p>
          <p className="mt-2 text-sm leading-relaxed text-white/85">A free report marks your essay against the IELTS band descriptors, with a note on every sentence.</p>
          <Link
            to={user ? '/writing/quick' : '/auth?mode=signup'}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--lime)] px-4 text-sm font-bold text-[#14132b] no-underline transition-colors hover:bg-[var(--lime-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700"
          >
            {user ? 'Start writing' : 'Try a free report'}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </aside>
  );
}
