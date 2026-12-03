import type { ReactNode } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { AppShell } from '@/components/layout/AppShell';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { QuestionsShell } from '@/components/questions/QuestionsShell';
import { QuestionView } from '@/components/questions/QuestionView';
import { QuestionList } from '@/components/questions/QuestionList';
import { pageDescription, pageTitle } from '@/lib/questionData';
import { useHead, useQuestionIndex, useQuestionPage } from './questionPageData';

/**
 * /questions and /questions/:taskType/:slug in the app. The build has already
 * put the same page in the HTML (scripts/prerender-questions.tsx); these
 * render it again from the same data, so the content does not change when the
 * app takes over. Imported eagerly in App.tsx for that reason: a lazy page
 * would flash a loading spinner over the finished HTML.
 */

/**
 * A signed-in student reads these pages inside the app, with the sidebar,
 * like the dashboard. Visitors and search engines get the public frame the
 * build renders; it is also what shows while sign-in is still being checked,
 * so the static page does not change before then.
 */
function Frame({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (!loading && user) return <AppShell>{children}</AppShell>;
  return <QuestionsShell>{children}</QuestionsShell>;
}

function Loading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center bg-ds-bg">
      <LogoLoader />
    </div>
  );
}

function Missing({ error }: { error?: boolean }) {
  return (
    <div className="min-h-[60vh] bg-ds-bg px-4 py-20 text-center leading-[normal]">
      <h1 className="m-0 font-display text-[24px] font-extrabold tracking-[-0.02em] text-ds-ink">
        {error ? 'This page could not load.' : 'This question has no sample answer yet.'}
      </h1>
      <p className="m-0 mt-[6px] text-[15px] text-ds-muted">
        {error ? 'Check your connection and try again.' : 'It may have moved, or its answer is still being reviewed.'}
      </p>
      <Link to="/questions" className="mt-[20px] inline-flex h-[42px] items-center rounded-[10px] bg-ds-primary px-[16px] text-[14px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2">
        See all sample answers
      </Link>
    </div>
  );
}

export function QuestionsIndexPage() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const load = useQuestionIndex(pathname);
  const task = params.get('task');
  useHead(
    load.state === 'ready' ? 'Band 7+ IELTS Writing Sample Answers | WriteReady IELTS' : null,
    'Band 7+ IELTS Writing Task 1 and Task 2 sample answers to real exam questions, with outlines, vocabulary in Uzbek and grammar notes.',
    '/questions',
  );
  return (
    <Frame>
      {load.state === 'ready' ? (
        <QuestionList key={task ?? 'all'} data={load.data} initialTask={task === 'task1' || task === 'task2' ? task : 'all'} />
      ) : load.state === 'loading' ? <Loading /> : <Missing error={load.state === 'error'} />}
    </Frame>
  );
}

export function QuestionPage() {
  const { taskType, slug } = useParams<{ taskType: string; slug: string }>();
  const { pathname } = useLocation();
  const load = useQuestionPage(taskType, slug, pathname);
  const data = load.state === 'ready' ? load.data : null;
  useHead(data ? pageTitle(data) : null, data ? pageDescription(data) : null, pathname);
  return (
    <Frame>
      {data ? <QuestionView key={pathname} data={data} /> : load.state === 'loading' ? <Loading /> : <Missing error={load.state === 'error'} />}
    </Frame>
  );
}
