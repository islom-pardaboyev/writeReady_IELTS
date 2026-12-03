import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, ArrowUpDown, PenLine, Search, Send } from 'lucide-react';
import { fmtBand, questionPath, taskLabel, titleCase, type QuestionIndexData, type QuestionSummary, type QuestionTask } from '@/lib/questionData';
import { TELEGRAM_CHANNEL_URL } from '@/lib/links';

/**
 * Every question with a published sample, with Task 1 / Task 2 tabs, a topic
 * filter, a search box and a sort (design_handoff_writeready_app, Sample
 * Answers.dc.html). The build renders it with no filter applied, so
 * search engines see every link; filtering happens in the browser.
 */
type TaskFilter = 'all' | QuestionTask;

const TABS: { id: TaskFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'task1', label: 'Task 1' },
  { id: 'task2', label: 'Task 2' },
];

/** Lower case and without accents, so "café" and "cafe" match the same search. */
const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const GROUPS: QuestionTask[] = ['task1', 'task2'];

/** What each Task 2 essay type asks the writer to do, shown under its heading. */
const ESSAY_TYPES: { type: string; hint: string }[] = [
  { type: 'Agree or disagree', hint: 'Pick a side and defend it. The question ends “To what extent do you agree or disagree?”' },
  { type: 'Advantages and disadvantages', hint: 'Weigh both sides, then give your judgement.' },
  { type: 'Causes and effects', hint: 'Explain why it happens and what follows.' },
  { type: 'Causes and solutions', hint: 'Explain why it happens and what can be done.' },
  { type: 'Discuss both views', hint: 'Present both opinions, then give your own.' },
];
const OTHER_TYPE = 'Other questions';
const typeOf = (q: QuestionSummary) => q.essayType ?? OTHER_TYPE;

/** What a card says about the question: the chart type (Task 1) or what the essay asks for (Task 2), then the topic. */
const kindOf = (q: QuestionSummary) => [q.taskType === 'task1' ? q.chartType : q.essayType, q.topic].filter(Boolean).join(' · ');

export function QuestionCard({ q, grouped = false }: { q: QuestionSummary; /** Under an essay-type filter, so the card leaves the type out. */ grouped?: boolean }) {
  const chart = q.taskType === 'task1' ? q.image : undefined;
  return (
    <Link
      to={questionPath(q.taskType, q.slug)}
      className="group flex h-full flex-col overflow-hidden rounded-[16px] border border-ds-border bg-ds-surface leading-[normal] text-ds-ink no-underline transition-[border-color,box-shadow] duration-150 hover:border-ds-primary hover:text-ds-ink hover:no-underline hover:shadow-[0_6px_20px_rgba(75,60,240,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
    >
      {chart ? (
        // The chart itself: students know a question by its picture. Charts are
        // white images, so the frame stays white in dark mode too.
        <span className="relative block h-[170px] shrink-0 overflow-hidden border-b border-ds-border-soft bg-white">
          <img
            src={chart.src}
            width={chart.width}
            height={chart.height}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-2.5 size-[calc(100%-1.25rem)] object-contain"
          />
        </span>
      ) : q.taskType === 'task2' ? (
        <span className="block h-[170px] shrink-0 overflow-hidden border-b border-ds-border-soft bg-ds-panel p-[18px] text-[14px] leading-[1.55] text-ds-muted">
          “{q.excerpt}”
        </span>
      ) : null}
      <span className="flex flex-1 flex-col gap-[8px] p-[16px]">
        <span className="flex items-center justify-between gap-[8px]">
          <span className="min-w-0 truncate text-[12px] font-semibold text-ds-primary-text">
            {taskLabel(q.taskType)} · {q.taskType === 'task2' && grouped ? q.topic : kindOf(q)}
          </span>
          <span className="shrink-0 whitespace-nowrap rounded-[6px] bg-ds-success-bg px-[7px] py-[2px] font-mono text-[12px] font-semibold tabular-nums text-ds-success-text">Band {fmtBand(q.bestBand)}</span>
        </span>
        <span className="block font-display text-[17px] font-bold leading-[1.3] tracking-[-0.01em]">{titleCase(q.title)}</span>
        <span className="mt-auto flex justify-between gap-[8px] border-t border-ds-border-soft pt-[10px] text-[13px]">
          <span className="text-ds-subtle">
            {q.hasStudentSample ? 'Student answer' : 'Model answer'}
            {q.sampleCount > 1 && <> · <span className="font-mono tabular-nums">{q.sampleCount}</span> answers</>}
          </span>
          <span className="inline-flex items-center gap-[4px] font-bold text-ds-primary-text">
            Read
            <ArrowRight className="size-[16px] transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
          </span>
        </span>
      </span>
    </Link>
  );
}

type Sort = 'band' | 'title';

export function QuestionList({ data, initialTask = 'all' }: { data: QuestionIndexData; initialTask?: TaskFilter }) {
  const [task, setTask] = useState<TaskFilter>(initialTask);
  const [topic, setTopic] = useState('');
  const [essay, setEssay] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('band');

  // Typing always updates the box at once; the list catches up behind it, so
  // a slow phone never drops keystrokes.
  const deferredQuery = useDeferredValue(query);

  // Each question's searchable text, built once per loaded index instead of
  // on every keystroke. The positions match data.questions.
  const searchable = useMemo(
    () => data.questions.map((q) => fold(`${q.title} ${q.topic} ${q.chartType ?? ''} ${q.essayType ?? ''} ${q.excerpt}`)),
    [data.questions],
  );

  const shown = useMemo(() => {
    const words = fold(deferredQuery).split(/\s+/).filter(Boolean);
    const list = data.questions.filter((q, i) => {
      if (task !== 'all' && q.taskType !== task) return false;
      if (topic && q.topic !== topic) return false;
      if (essay && (q.taskType !== 'task2' || typeOf(q) !== essay)) return false;
      return words.every((w) => searchable[i].includes(w));
    });
    // The index comes Task 1 first, highest band first within each task.
    return sort === 'band'
      ? [...list].sort((a, b) => b.bestBand - a.bestBand)
      : [...list].sort((a, b) => titleCase(a.title).localeCompare(titleCase(b.title)));
  }, [data.questions, searchable, task, topic, essay, deferredQuery, sort]);

  // A topic earns a spot in the dropdown once at least two questions share
  // it; one question per topic just means every option narrows to a single
  // card. The dropdown itself waits for the bank to be large enough (~30
  // questions) that filtering by topic is worth the extra control.
  const topics = useMemo(
    () => data.topics.filter((t) => data.questions.filter((q) => q.topic === t && (task === 'all' || q.taskType === task)).length >= 2),
    [data, task],
  );
  const showTopicFilter = data.questions.length >= 30 && topics.length > 0;
  const count = (t: TaskFilter) => (t === 'all' ? data.questions.length : data.questions.filter((q) => q.taskType === t).length);
  const filtered = task !== 'all' || topic !== '' || essay !== '' || query.trim() !== '';
  // The Task 2 essay types that have at least one question, in teaching order, with their counts.
  const essayTypes = useMemo(() => {
    const t2 = data.questions.filter((q) => q.taskType === 'task2');
    return [...ESSAY_TYPES.map((e) => e.type), OTHER_TYPE]
      .map((type) => ({ type, count: t2.filter((q) => typeOf(q) === type).length }))
      .filter((e) => e.count > 0);
  }, [data.questions]);
  const hint = ESSAY_TYPES.find((e) => e.type === essay)?.hint;

  return (
    <div className="min-h-screen bg-ds-bg px-4 pb-[48px] pt-[24px] leading-[normal] text-ds-ink sm:p-[32px]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[20px]">
        <header className="flex flex-wrap items-end justify-between gap-[16px]">
          <div>
            <h1 className="m-0 font-display text-[32px] font-extrabold tracking-[-0.03em] max-sm:text-[28px]">
              Band 7+ <em className="font-accent text-[36px] font-normal tracking-normal text-ds-primary-text max-sm:text-[32px]">sample</em> answers
            </h1>
            <p className="m-0 mt-[6px] max-w-[620px] text-[15px] text-ds-muted">
              Real exam questions with an outline, vocabulary in Uzbek and grammar notes. Read one, then write your own and get a band score.
            </p>
          </div>
          {data.questions.length > 0 && (
            <dl className="m-0 flex gap-[20px]">
              {GROUPS.map((g) => (
                <div key={g} className="flex flex-col-reverse">
                  <dt className="text-[12px] text-ds-subtle">{taskLabel(g)}</dt>
                  <dd className="m-0 font-mono text-[24px] font-semibold tabular-nums">{count(g)}</dd>
                </div>
              ))}
            </dl>
          )}
        </header>

        <div className="sticky top-0 z-[2] flex flex-wrap items-center gap-[10px] bg-ds-bg py-[8px] max-md:top-[49px]">
          <div role="group" aria-label="Task" className="flex gap-[4px] rounded-[10px] bg-[#EBEBF1] p-[3px] dark:bg-ds-chip">
            {TABS.map((t) => {
              const on = task === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => { setTask(t.id); setTopic(''); setEssay(''); }}
                  className={`h-[32px] cursor-pointer rounded-[8px] border-0 px-[12px] font-[inherit] text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary ${
                    on ? 'bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]' : 'bg-transparent text-ds-subtle hover:text-ds-ink'
                  }`}
                >
                  {t.label} <span className="font-medium tabular-nums text-ds-faint-2">{count(t.id)}</span>
                </button>
              );
            })}
          </div>
          <label className="flex h-[38px] flex-[1_1_260px] items-center gap-[8px] rounded-[10px] border border-ds-border bg-ds-surface px-[12px] focus-within:border-ds-primary">
            <Search className="size-[19px] shrink-0 text-ds-faint" aria-hidden />
            <span className="sr-only">Search questions</span>
            <input
              id="question-search"
              name="q"
              type="search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topic or chart type, e.g. technology, line graph"
              className="min-w-0 flex-1 border-0 bg-transparent font-[inherit] text-[14px] text-ds-ink outline-none placeholder:text-ds-faint"
            />
          </label>
          {showTopicFilter && (
            <>
              <label className="sr-only" htmlFor="question-topic">Topic</label>
              <select
                id="question-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="h-[38px] cursor-pointer rounded-[10px] border border-ds-border bg-ds-surface px-[10px] font-[inherit] text-[13px] font-semibold text-ds-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
              >
                <option value="">All topics</option>
                {topics.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </>
          )}
          <button
            type="button"
            onClick={() => setSort(sort === 'band' ? 'title' : 'band')}
            aria-label={`Sorted by ${sort === 'band' ? 'highest band' : 'title, A to Z'}. Change the order`}
            className="flex h-[38px] cursor-pointer items-center gap-[6px] rounded-[10px] border border-ds-border bg-ds-surface px-[12px] font-[inherit] text-[13px] font-semibold text-ds-ink-2 hover:border-ds-border-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
          >
            <ArrowUpDown className="size-[18px]" aria-hidden />
            {sort === 'band' ? 'Highest band' : 'A–Z'}
          </button>
        </div>

        {task === 'task2' && essayTypes.length > 1 && (
          <div className="-mt-[8px] flex flex-col gap-[8px]">
            <div role="group" aria-label="Essay type" className="flex flex-wrap gap-[8px]">
              {[{ type: '', count: count('task2') }, ...essayTypes].map((e) => {
                const on = essay === e.type;
                return (
                  <button
                    key={e.type || 'all'}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setEssay(e.type)}
                    className={`h-[34px] cursor-pointer rounded-full border border-solid px-[14px] font-[inherit] text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary ${
                      on ? 'border-ds-ink bg-ds-ink text-ds-bg' : 'border-ds-border bg-ds-surface text-ds-ink-2 hover:border-ds-border-hover'
                    }`}
                  >
                    {e.type || 'All types'} <span className="font-medium tabular-nums opacity-70">{e.count}</span>
                  </button>
                );
              })}
            </div>
            {hint && <p className="m-0 text-[13px] text-ds-subtle">{hint}</p>}
          </div>
        )}

        <p className="m-0 text-[13px] text-ds-subtle" aria-live="polite">
          <span className="tabular-nums">{shown.length}</span> {shown.length === 1 ? 'answer' : 'answers'}
        </p>

        {shown.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-ds-border-hover bg-ds-surface p-[32px] text-center text-[14px] text-ds-subtle">
            {data.questions.length
              ? query.trim()
                ? <>Nothing matches “{query.trim()}”. Try a broader word like “education” or “bar chart”.</>
                : 'Nothing matches these filters.'
              : 'Sample answers are on their way. New Band 7+ answers are added every day.'}
            {filtered && (
              <div>
                <button
                  type="button"
                  onClick={() => { setTask('all'); setTopic(''); setEssay(''); setQuery(''); }}
                  className="mt-[14px] h-[38px] cursor-pointer rounded-[10px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-semibold text-ds-ink-2 hover:border-ds-border-hover"
                >
                  Show every question
                </button>
              </div>
            )}
          </div>
        ) : (
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-[16px] p-0">
            {shown.map((q) => <li key={`${q.taskType}/${q.slug}`}><QuestionCard q={q} grouped={essay !== ''} /></li>)}
          </ul>
        )}

        <section className="mt-[8px] flex flex-wrap items-center gap-[14px] rounded-[16px] bg-[#14142B] p-[18px] text-white dark:border dark:border-ds-border dark:bg-ds-raised">
          <div className="flex-[1_1_260px]">
            <h2 className="m-0 text-[16px] font-extrabold">Don't see your question?</h2>
            <p className="m-0 mt-[2px] text-[13px] text-[#B9B9CF] dark:text-ds-muted">
              Write any Task 1 or Task 2 question in Quick Write and see your band for each criterion.{' '}
              <a href={TELEGRAM_CHANNEL_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-[4px] text-[#D9D5FF] hover:text-white">
                <Send className="size-[13px]" aria-hidden />
                New answers on Telegram
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </p>
          </div>
          <Link to="/writing/quick" className="flex h-[40px] items-center gap-[6px] rounded-[10px] bg-ds-lime px-[16px] text-[14px] font-bold text-[#14142B] no-underline hover:bg-ds-lime-hover hover:text-[#14142B] hover:no-underline">
            <PenLine className="size-[16px]" aria-hidden />
            Write it in Quick Write
          </Link>
        </section>
      </div>
    </div>
  );
}
