import { useEffect, useState } from 'react';
import { useSweepTabs } from '../../hooks/useMotion';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { background } from '@/lib/background';
import { exerciseFormats, patchHomeAfterLearn, updateKeptHome, useTopic, vocabCall, errorMessage, wordKey, type TopicView } from './api';
import { CARD, CefrBadge, ErrorPanel, FOCUS, ProgressBar, Skeleton, TopicCover, VocabShell } from './parts';
import { WordsPanel } from './WordsPanel';
import { ArticlePanel } from './ArticlePanel';
import { ExercisesPanel } from './ExercisesPanel';
import { ExamPanel } from './ExamPanel';

/** /vocabulary/:topicId and its tabs (designs 02 to 09): the same header, then one panel. */

type Tab = 'words' | 'article' | 'exercises' | 'exam';
const TABS: Tab[] = ['words', 'article', 'exercises', 'exam'];

function TopicSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading topic" className="flex flex-col gap-5">
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-[126px]" />
      <Skeleton className="h-[64px]" />
      <Skeleton className="h-[420px]" />
    </div>
  );
}

export function TopicPage() {
  const { topicId = '', tab: tabParam } = useParams();
  const navigate = useNavigate();
  const { data: topic, error, reload, set } = useTopic(topicId);
  const [saveError, setSaveError] = useState<string | null>(null);

  const tab: Tab = (TABS as string[]).includes(tabParam ?? '') ? (tabParam as Tab) : 'words';
  const tabsRef = useSweepTabs<HTMLDivElement>(tab);
  const unknownTab = tabParam !== undefined && !(TABS as string[]).includes(tabParam);

  useEffect(() => {
    if (topic) document.title = `${topic.name} | Vocabulary | WriteReady`;
  }, [topic]);

  if (unknownTab) return <Navigate to={`/vocabulary/${topicId}`} replace />;
  // A topic with no article has no Article tab.
  if (topic && tab === 'article' && !topic.article) return <Navigate to={`/vocabulary/${topicId}`} replace />;

  const go = (t: Tab) => navigate(t === 'words' ? `/vocabulary/${topicId}` : `/vocabulary/${topicId}/${t}`);

  /** Marks a word at once; the server hears it in the background, in order, and the word goes back only if every try fails. */
  const setLearned = (word: string, on: boolean) => {
    const key = wordKey(word);
    const change = (learned: string[], mark: boolean) => (mark ? [...learned.filter((k) => k !== key), key] : learned.filter((k) => k !== key));
    const had = topic?.learned.includes(key) ?? false;
    set((t) => ({ ...t, learned: change(t.learned, on) }));
    const count = topic?.learned.length ?? 0;
    const newly = on && !had ? 1 : 0;
    updateKeptHome((h) => patchHomeAfterLearn(h, topicId, count + (on === had ? 0 : on ? 1 : -1), newly));
    setSaveError(null);
    void background(`vocab:${topicId}`, () => vocabCall<{ learned: string[] }>({ action: 'learn', topic: topicId, word, learned: on }), {
      // The server's own count replaces the guess.
      onSaved: ({ learned }) => updateKeptHome((h) => patchHomeAfterLearn(h, topicId, learned.length, 0)),
      onFail: (e) => {
        set((t) => ({ ...t, learned: change(t.learned, had) }));
        updateKeptHome((h) => patchHomeAfterLearn(h, topicId, count, -newly));
        setSaveError(`Not saved: ${errorMessage(e)}`);
      },
    });
  };

  const tabs: { id: Tab; label: string; hint: string; count?: number }[] = topic
    ? [
        { id: 'words', label: 'Words', hint: 'Learn', count: topic.words.length },
        ...(topic.article ? [{ id: 'article' as const, label: 'Article', hint: 'Understand' }] : []),
        { id: 'exercises', label: 'Exercises', hint: 'Practise', count: exerciseFormats(topic).length },
        { id: 'exam', label: 'Exam', hint: 'Use in an essay', count: topic.exam.length },
      ]
    : [];

  return (
    <VocabShell>
      <div className="flex flex-col gap-5">
        <Link to="/vocabulary" className={cn('inline-flex w-fit items-center gap-1 rounded text-[14px] font-semibold text-ds-ink-2 no-underline hover:text-ds-ink hover:no-underline', FOCUS)}>
          <ChevronLeft className="size-4" aria-hidden /> All topics
        </Link>

        {error && !topic ? (
          <ErrorPanel message={error} onRetry={reload} />
        ) : !topic ? (
          <TopicSkeleton />
        ) : (
          <>
            <TopicHeader topic={topic} />
            <div ref={tabsRef} role="tablist" aria-label="Topic" className={cn(CARD, 'sweep-tabs grid gap-1 rounded-[16px] p-1')} style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
              {tabs.map((t) => {
                const on = t.id === tab;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    id={`vtab-${t.id}`}
                    aria-selected={on}
                    aria-controls="vocab-panel"
                    onClick={() => !on && go(t.id)}
                    className={cn(
                      'flex min-h-[52px] cursor-pointer flex-col items-center justify-center rounded-[12px] border-0 px-1 py-1.5 font-[inherit] transition-colors sm:min-h-[56px]',
                      on ? 'bg-ds-primary-soft text-ds-primary-text' : 'bg-transparent text-ds-muted hover:bg-ds-chip',
                      FOCUS,
                    )}
                  >
                    <span className="text-[14px] font-bold">{t.label}{t.count !== undefined && <span className="ml-1.5 font-mono text-[12px] tabular-nums">{t.count}</span>}</span>
                    <span className="hidden text-[12px] sm:block">{t.hint}</span>
                  </button>
                );
              })}
            </div>

            <div id="vocab-panel" role="tabpanel" aria-labelledby={`vtab-${tab}`}>
              {tab === 'words' && <WordsPanel topic={topic} error={saveError} onLearned={setLearned} onPractise={() => go('exercises')} />}
              {tab === 'article' && topic.article && <ArticlePanel topic={topic} article={topic.article} onNext={() => go('exercises')} />}
              {tab === 'exercises' && <ExercisesPanel topic={topic} onNext={() => go('exam')} />}
              {tab === 'exam' && <ExamPanel topic={topic} onOpened={(examId) => set((t: TopicView) => ({ ...t, exam: t.exam.map((e) => (e.id === examId ? { ...e, opened: true } : e)) }))} />}
            </div>
          </>
        )}
      </div>
    </VocabShell>
  );
}

function TopicHeader({ topic }: { topic: TopicView }) {
  const total = topic.words.length;
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex items-center gap-4 sm:contents">
        <TopicCover name={topic.name} tint={topic.tint} image={topic.image} width={240} eager className="h-[84px] w-[110px] shrink-0 rounded-[14px] sm:h-[126px] sm:w-[236px] sm:rounded-[16px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:order-2">
          <h1 className="m-0 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ds-ink sm:text-[34px]">{topic.name}</h1>
          {topic.description && <p className="m-0 text-[15px] leading-[1.45] text-ds-muted">{topic.description}</p>}
          {topic.level && <CefrBadge level={topic.level} className="w-fit" />}
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:order-3 sm:w-[260px] sm:shrink-0">
        <p className="m-0 text-[15px] text-ds-muted"><span className="font-display text-[24px] font-extrabold text-ds-ink tabular-nums">{topic.learned.length}</span> of {total} words learned</p>
        <ProgressBar value={topic.learned.length} max={total} label="Words learned in this topic" />
      </div>
    </header>
  );
}

export default TopicPage;
