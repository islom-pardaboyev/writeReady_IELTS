import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { LEVEL_TEST_TITLE } from '@/lib/levelTestMeta';
import { HOME_DESCRIPTION, HOME_TITLE, analyticsPath, isIndexable, publicPageFor } from '@/lib/pageSeo';
import { trackPageView } from '@/lib/analytics';
import { SITE_URL } from '@/lib/questionData';

function setMeta(name: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.name = name;
    document.head.appendChild(el);
  }
  el.content = content;
}

function setCanonical(path: string) {
  document.head.querySelector('link[rel="canonical"]')?.setAttribute('href', `${SITE_URL}${path}`);
}

type TitleFor = string | ((query: URLSearchParams) => string);

const ROUTE_TITLES: [RegExp, TitleFor][] = [
  [/^\/auth$/, (q) => (q.get('mode') === 'signup' ? 'Create your account' : q.get('mode') === 'student' ? 'Learning centre sign-in' : 'Sign in')],
  [/^\/welcome$/, 'Your goal'],
  [/^\/dashboard$/, 'Dashboard'],
  [/^\/feedback\/[^/]+$/, 'Feedback report'],
  [/^\/tg\/[^/]+$/, 'Opening your essay'],
  [/^\/join\/[^/]+$/, 'Join your learning center'],
  [/^\/setup\/[^/]+$/, 'Choose your password'],
  [/^\/vocabulary$/, 'Vocabulary'],
  [/^\/vocabulary\/review$/, 'Smart review'],
  [/^\/vocabulary\/[^/]+(\/[^/]+)?$/, 'Vocabulary topic'],
  [/^\/level-test$/, LEVEL_TEST_TITLE],
  [/^\/pricing$/, 'Pricing'],
  [/^\/account$/, 'My Account'],
  [/^\/support$/, 'Help & support'],
  [/^\/support-the-project$/, 'Support the project'],
  [/^\/writing\/mock$/, 'Mock Exam'],
  [/^\/writing\/practice$/, 'Practice Mode'],
  [/^\/writing\/relax$/, 'Relax Mode'],
  [/^\/writing\/quick$/, 'Quick Write'],
  [/^\/human-review\/[^/]+$/, 'Human Check'],
  // A verification swaps in the person's name once it has loaded.
  [/^\/v(\/[^/]+)?$/i, 'Verify a score'],
  // A blog post swaps in its own title once the post has loaded.
  [/^\/blog(\/[^/]+)?$/, 'IELTS Blog'],
  // The pages set their full title themselves once their data is in.
  [/^\/questions(\/[^/]+\/[^/]+)?$/, 'IELTS Writing Sample Answers'],
  [/^\/admin(\/[^/]+)?$/, 'Admin'],
  [/^\/teacher-portal$/, 'Teacher portal'],
  [/^\/center-admin$/, 'Learning center portal'],
];

/**
 * Names the browser tab after the page, e.g. "Dashboard | WriteReady IELTS",
 * and keeps the description, robots, canonical address and analytics page
 * view in step with the page. Public pages get their own description; any
 * other address is kept out of search.
 */
export function RouteTitle() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    const page = publicPageFor(path);
    setMeta('description', page?.description ?? HOME_DESCRIPTION);
    setMeta('robots', isIndexable(path) ? 'index, follow, max-image-preview:large' : 'noindex, nofollow');
    setCanonical(path);
    if (page) {
      document.title = page.path === '/' ? HOME_TITLE : `${page.title} | WriteReady IELTS`;
      return;
    }
    const match = ROUTE_TITLES.find(([pattern]) => pattern.test(path));
    if (!match) {
      document.title = HOME_TITLE;
      return;
    }
    const [, titleFor] = match;
    const name = typeof titleFor === 'function' ? titleFor(new URLSearchParams(search)) : titleFor;
    document.title = `${name} | WriteReady IELTS`;
  }, [pathname, search]);

  // Runs after the title is set above, so the page view carries the right name.
  useEffect(() => {
    trackPageView(analyticsPath(pathname), document.title);
  }, [pathname]);

  return null;
}
