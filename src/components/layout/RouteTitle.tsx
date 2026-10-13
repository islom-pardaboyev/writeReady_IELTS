import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { LEVEL_TEST_TITLE } from '@/lib/levelTestMeta';

// The title from index.html, kept for the home page because search results
// show it. Written out rather than read from document.title: a sample-answer
// page arrives from the build with its own title already in place.
const HOME_TITLE = 'WriteReady IELTS — AI Writing Coach for Uzbek Students';

type TitleFor = string | ((query: URLSearchParams) => string);

const ROUTE_TITLES: [RegExp, TitleFor][] = [
  [/^\/auth$/, (q) => (q.get('mode') === 'signup' ? 'Create your account' : q.get('mode') === 'student' ? 'Learning centre sign-in' : 'Sign in')],
  [/^\/dashboard$/, 'Dashboard'],
  [/^\/feedback\/[^/]+$/, 'Feedback report'],
  [/^\/tg\/[^/]+$/, 'Opening your essay'],
  [/^\/join\/[^/]+$/, 'Join your learning center'],
  [/^\/level-test$/, LEVEL_TEST_TITLE],
  [/^\/pricing$/, 'Pricing'],
  [/^\/account$/, 'My Account'],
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
  [/^\/admin$/, 'Admin'],
  [/^\/teacher-portal$/, 'Teacher portal'],
  [/^\/center-admin$/, 'Learning center portal'],
];

/** Names the browser tab after the page, e.g. "Dashboard | WriteReady IELTS". */
export function RouteTitle() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    const match = ROUTE_TITLES.find(([pattern]) => pattern.test(path));
    if (!match) {
      document.title = HOME_TITLE;
      return;
    }
    const [, titleFor] = match;
    const name = typeof titleFor === 'function' ? titleFor(new URLSearchParams(search)) : titleFor;
    document.title = `${name} | WriteReady IELTS`;
  }, [pathname, search]);

  return null;
}
