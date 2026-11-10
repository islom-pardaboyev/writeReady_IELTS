import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, PenLine, Search, Send } from 'lucide-react';
import { fmtBand, questionPath, taskLabel, titleCase, type QuestionIndexData, type QuestionSummary, type QuestionTask } from '@/lib/questionData';
import { TELEGRAM_CHANNEL_URL } from '@/lib/links';

/**
 * Every question with a published sample, with Task 1 / Task 2 tabs, a topic
 * filter and a search box. The build renders it with no filter applied, so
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

const GROUPS: { task: QuestionTask; title: string }[] = [
  { task: 'task1', title: 'Task 1 · Charts, tables and maps' },
  { task: 'task2', title: 'Task 2 · Essays' },
];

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

export function QuestionCard({ q, grouped = false }: { q: QuestionSummary; /** Shown under its essay-type heading, so the card leaves the type out. */ grouped?: boolean }) {
  const chart = q.taskType === 'task1' ? q.image : undefined;
  return (
    <Link
      to={questionPath(q.taskType, q.slug)}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] no-underline transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      {chart && (
        // The chart itself: students know a question by its picture. Charts are
        // white images, so the frame stays white in dark mode too.
        <span className="relative block h-44 overflow-hidden border-b border-[var(--border-color)] bg-white">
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
      )}
      <span className="flex flex-1 flex-col px-[1.125rem] pb-4 pt-4">
        <span className="flex items-center justify-between gap-3">
          <span className="block text-xs font-semibold text-[var(--ink-blue)]">{q.taskType === 'task2' && grouped ? q.topic : kindOf(q)}</span>
          <span className="shrink-0 rounded-full bg-field-mint px-3 py-1 font-mono text-sm font-semibold tabular-nums text-field-ink">Band {fmtBand(q.bestBand)}</span>
        </span>
        <span className="mb-3 mt-1.5 block font-display text-lg font-bold leading-tight tracking-[-0.01em] text-[var(--text-primary)]">
          {titleCase(q.title)}
        </span>
        {q.taskType === 'task2' && (
          <span className="mb-4 block rounded-xl bg-[var(--bg-subtle)] px-4 py-3 text-sm leading-6 text-[var(--text-secondary)]">{q.excerpt}</span>
        )}
        <span className="mt-auto flex items-center gap-x-2 border-t border-[var(--border-color)] pt-3 text-sm">
          <span className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
            {q.hasStudentSample ? 'Student answer' : 'Model answer'}
            {q.sampleCount > 1 && <> · <span className="font-mono tabular-nums">{q.sampleCount}</span> answers</>}
          </span>
          <span className="ml-auto inline-flex items-center gap-1 font-semibold text-[var(--ink-blue)]">
            Read
            <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
          </span>
        </span>
      </span>
    </Link>
  );
}

export function QuestionList({ data, initialTask = 'all' }: { data: QuestionIndexData; initialTask?: TaskFilter }) {
  const [task, setTask] = useState<TaskFilter>(initialTask);
  const [topic, setTopic] = useState('');
  const [essay, setEssay] = useState('');
  const [query, setQuery] = useState('');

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
    return data.questions.filter((q, i) => {
      if (task !== 'all' && q.taskType !== task) return false;
      if (topic && q.topic !== topic) return false;
      if (essay && (q.taskType !== 'task2' || typeOf(q) !== essay)) return false;
      return words.every((w) => searchable[i].includes(w));
    });
  }, [data.questions, searchable, task, topic, essay, deferredQuery]);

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

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <header className="grid gap-8 rounded-[32px] bg-brand-600 px-6 py-10 text-white sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-12 lg:px-14 lg:py-16">
        <div>
          <h1 className="m-0 max-w-[20ch] font-display text-[clamp(2.25rem,5vw,3.75rem)] font-extrabold leading-[1.04] tracking-[-0.04em] text-balance">
            Band 7+ IELTS Writing <em className="font-accent inline-block text-[1.08em] text-[var(--lime)]">sample</em> answers
          </h1>
          <p className="m-0 mt-5 max-w-[56ch] text-[1.0625rem] leading-relaxed text-white/85">
            Real exam questions with Band 7 and higher answers from WriteReady students and model answers, each with
            an outline, vocabulary in Uzbek and grammar notes. Write your own answer to any question and get your band score.
          </p>
        </div>
        {data.questions.length > 0 && (
          <dl className="m-0 grid grid-cols-2 gap-6 border-t border-white/20 pt-6 lg:border-t-0 lg:pt-0">
            {GROUPS.map(({ task: g }) => (
              <div key={g}>
                <dd className="m-0 font-mono text-[clamp(3.5rem,7vw,5.5rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--lime)]">{count(g)}</dd>
                <dt className="mt-2 font-display text-lg font-extrabold tracking-[-0.01em]">{taskLabel(g)} answers</dt>
              </div>
            ))}
          </dl>
        )}
      </header>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div role="group" aria-label="Task" className="inline-flex w-full rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] p-1 sm:w-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={task === t.id}
              onClick={() => { setTask(t.id); setTopic(''); setEssay(''); }}
              className={`flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border-0 px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)] sm:flex-none ${
                task === t.id
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label} <span className="font-mono text-xs tabular-nums opacity-70">{count(t.id)}</span>
            </button>
          ))}
        </div>
        {showTopicFilter && (
          <>
            <label className="sr-only" htmlFor="question-topic">Topic</label>
            <select
              id="question-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="h-11 rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-4 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:w-48"
            >
              <option value="">All topics</option>
              {topics.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </>
        )}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" aria-hidden />
          <label className="sr-only" htmlFor="question-search">Search questions</label>
          <input
            id="question-search"
            name="q"
            type="search"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search, e.g. technology, line graph…"
            className="h-11 w-full rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          />
        </div>
      </div>

      {task === 'task2' && essayTypes.length > 1 && (
        <div role="group" aria-label="Essay type" className="mt-4 flex flex-wrap gap-2">
          {[{ type: '', count: count('task2') }, ...essayTypes].map((e) => (
            <button
              key={e.type || 'all'}
              type="button"
              aria-pressed={essay === e.type}
              onClick={() => setEssay(e.type)}
              className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                essay === e.type
                  ? 'border-[var(--ink-blue-solid)] bg-[var(--ink-blue-solid)] text-white'
                  : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {e.type || 'All types'} <span className="font-mono text-xs tabular-nums opacity-70">{e.count}</span>
            </button>
          ))}
        </div>
      )}

      <p className={`m-0 mt-4 text-sm text-[var(--text-secondary)] ${filtered ? '' : 'sr-only'}`} aria-live="polite">
        <span className="font-mono tabular-nums">{shown.length}</span> {shown.length === 1 ? 'question' : 'questions'}
      </p>

      {shown.length === 0 ? (
        <div className="mt-4 rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] px-6 py-12 text-center">
          <p className="m-0 font-display text-lg font-extrabold text-[var(--text-primary)]">
            {data.questions.length ? 'No questions match.' : 'Sample answers are on their way.'}
          </p>
          <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">
            {data.questions.length ? 'Try another topic or a shorter search.' : 'New Band 7+ answers are added every day.'}
          </p>
          {filtered && (
            <button
              type="button"
              onClick={() => { setTask('all'); setTopic(''); setEssay(''); setQuery(''); }}
              className="mt-5 inline-flex h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              Show every question
            </button>
          )}
        </div>
      ) : (
        <div className="mt-2">
          {GROUPS.map(({ task: g, title }) => {
            const inGroup = shown.filter((q) => q.taskType === g);
            if (!inGroup.length) return null;
            return (
              <section key={g} aria-labelledby={`group-${g}`} className="mt-9">
                <h2 id={`group-${g}`} className="m-0 font-display text-[clamp(1.5rem,2.6vw,2rem)] font-extrabold tracking-[-0.03em] text-[var(--text-primary)]">
                  {title}
                  <span className="ml-3 whitespace-nowrap font-sans text-sm font-normal tracking-normal text-[var(--text-secondary)]">
                    <span className="font-mono tabular-nums">{inGroup.length}</span> {inGroup.length === 1 ? 'question' : 'questions'}
                  </span>
                </h2>
                {g === 'task1' ? (
                  <ul className="m-0 mt-4 grid list-none grid-cols-1 gap-[1.125rem] p-0 md:grid-cols-2 xl:grid-cols-3">
                    {inGroup.map((q) => <li key={`${q.taskType}/${q.slug}`}><QuestionCard q={q} /></li>)}
                  </ul>
                ) : (
                  [...ESSAY_TYPES.map((e) => e.type), OTHER_TYPE].map((type) => {
                    const ofType = inGroup.filter((q) => typeOf(q) === type);
                    if (!ofType.length) return null;
                    const hint = ESSAY_TYPES.find((e) => e.type === type)?.hint;
                    return (
                      <div key={type} className="mt-6">
                        <h3 className="m-0 flex flex-wrap items-baseline gap-x-3 font-display text-lg font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">
                          {type}
                          {hint && <span className="font-sans text-sm font-normal tracking-normal text-[var(--text-secondary)]">{hint}</span>}
                        </h3>
                        <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-[1.125rem] p-0 md:grid-cols-2 xl:grid-cols-3">
                          {ofType.map((q) => <li key={`${q.taskType}/${q.slug}`}><QuestionCard q={q} grouped /></li>)}
                        </ul>
                      </div>
                    );
                  })
                )}
              </section>
            );
          })}
        </div>
      )}

      <section className="mt-12 rounded-[32px] bg-brand-600 px-6 py-10 text-center sm:py-12">
        <h2 className="m-0 font-display text-2xl font-extrabold tracking-[-0.02em] text-white sm:text-[1.75rem]">Don't see your question?</h2>
        <p className="m-0 mx-auto mt-2 max-w-[52ch] text-[0.9375rem] leading-relaxed text-white/85">Write any Task 1 or Task 2 question in Quick Write and see your band for each criterion.</p>
        <Link
          to="/writing/quick"
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-center text-[0.9375rem] font-bold text-brand-700 no-underline transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600 motion-reduce:hover:translate-y-0 sm:w-auto"
        >
          <PenLine className="h-4 w-4 shrink-0" aria-hidden />
          Write any question in Quick Write
        </Link>
        <p className="m-0 mt-5 text-sm">
          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded text-white/85 no-underline hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Send className="h-4 w-4" aria-hidden />
            Follow us on Telegram for new sample answers
          </a>
        </p>
      </section>
    </div>
  );
}
