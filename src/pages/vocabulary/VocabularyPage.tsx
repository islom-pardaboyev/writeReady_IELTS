import { useEffect, useMemo, useState } from 'react';
import { useFlip } from '../../hooks/useMotion';
import { Link } from 'react-router';
import { ArrowRight, Check, CircleCheck, Flame, Layers, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { wordKey, useHome, plural, type Home, type TopicSummary } from './api';
import { CharacterNote } from '@/components/ui/CharacterNote';
import explainingArt from '@/assets/people/explaining.svg';
import { CARD, CefrBadge, ErrorPanel, FOCUS, PageHeader, PageSkeleton, ProgressBar, TopicCover, VocabShell } from './parts';

/** /vocabulary: all topics (design 01-All-topics). */

const SHOWN_AT_FIRST = 12;
type Filter = 'all' | 'progress' | 'new' | 'done';

const stateOf = (t: TopicSummary): Exclude<Filter, 'all'> => (t.learned <= 0 ? 'new' : t.words > 0 && t.learned >= t.words ? 'done' : 'progress');

function ContinueCard({ home }: { home: Home }) {
  const topic = home.topics.find((t) => t.id === home.continueId);
  if (!topic || !home.next) return null;
  return (
    <section aria-label="Continue" className="flex flex-col gap-5 rounded-[24px] bg-ds-hero p-4 text-white sm:flex-row sm:items-center sm:gap-6 sm:p-5">
      <TopicCover name={topic.name} tint={topic.tint} image={topic.image} width={240} eager className="h-[150px] w-full shrink-0 rounded-[16px] sm:h-[126px] sm:w-[236px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <p className="m-0 text-[14px] font-semibold text-white/80">Continue where you stopped</p>
        <h2 className="m-0 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.02em]">{topic.name}</h2>
        <div className="flex items-center gap-3">
          <ProgressBar value={topic.learned} max={topic.words} label={`${topic.name}: words learned`} tone="lime" className="flex-1" />
          <span className="font-mono text-[14px] font-semibold tabular-nums">{topic.learned} / {topic.words}</span>
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="rounded-[16px] bg-ds-surface px-4 py-3 text-ds-ink sm:min-w-[200px]">
          <p className="m-0 text-[12px] text-ds-muted">Next word</p>
          <p className="m-0 mt-1 flex items-center gap-2 text-[20px] font-bold">{home.next.word}{home.next.cefr && <CefrBadge level={home.next.cefr} />}</p>
        </div>
        <Link
          to={`/vocabulary/${topic.id}`}
          className={cn('inline-flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-ds-surface px-6 text-[16px] font-bold text-ds-primary-text no-underline hover:bg-ds-primary-tint hover:text-ds-primary-text hover:no-underline', FOCUS)}
        >
          Continue <ArrowRight className="size-[18px]" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en', { weekday: 'short' });

function GoalCard({ home }: { home: Home }) {
  const max = Math.max(1, ...home.week.map((d) => d.count));
  const { daily, today } = home.goal;
  return (
    <section aria-labelledby="goal-title" className={cn(CARD, 'flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-center lg:gap-8')}>
      <div className="flex min-w-0 flex-col gap-3 lg:w-[220px] lg:shrink-0">
        <h2 id="goal-title" className="m-0 text-[15px] font-semibold text-ds-ink-2">Daily goal</h2>
        <p className="m-0 text-ds-muted"><span className="font-display text-[34px] font-extrabold text-ds-ink tabular-nums">{today}</span> <span className="text-[15px]">of {daily} words today</span></p>
        <ProgressBar value={today} max={daily} label="Words learned today" />
      </div>
      <ol aria-label="Words learned in the last 7 days" className="m-0 flex flex-1 list-none items-end justify-between gap-2 p-0 sm:gap-3">
        {home.week.map((d, i) => {
          const isToday = i === home.week.length - 1;
          return (
            <li key={d.day} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="font-mono text-[12px] tabular-nums text-ds-muted">{d.count}</span>
              <span aria-hidden className={cn('w-full max-w-[40px] rounded-[8px]', isToday ? 'bg-ds-primary' : 'bg-ds-primary-soft')} style={{ height: d.count ? 10 + (d.count / max) * 44 : 3 }} />
              <span className={cn('text-[12px]', isToday ? 'font-bold text-ds-ink' : 'text-ds-muted')}>{weekday(d.day)}</span>
            </li>
          );
        })}
      </ol>
      <ul className="m-0 flex list-none flex-col gap-3 p-0 text-[15px] font-semibold text-ds-ink lg:shrink-0">
        <li className="flex items-center gap-2.5"><Flame className="size-5 text-ds-warning-icon" aria-hidden />{plural(home.streak, 'day')} streak</li>
        <li className="flex items-center gap-2.5"><CircleCheck className="size-5 text-ds-success" aria-hidden />{home.learnedTotal} words learned</li>
        <li className="flex items-center gap-2.5"><Layers className="size-5 text-ds-primary-text" aria-hidden />{home.topicsDone} of {home.topics.length} topics done</li>
      </ul>
    </section>
  );
}

function ReviewCard({ home }: { home: Home }) {
  const ready = home.due > 0;
  return (
    <section aria-labelledby="review-title" className="flex flex-col justify-between gap-4 rounded-[20px] bg-ds-mode-quick-bg p-5 sm:p-6">
      <div className="flex flex-col gap-2">
        <h2 id="review-title" className="m-0 text-[14px] font-semibold text-ds-mode-quick-fg">Smart review</h2>
        <p className="m-0 font-display text-[21px] font-bold leading-[1.25] text-ds-ink">
          {ready ? `${plural(home.due, 'word')} ${home.due === 1 ? 'is' : 'are'} ready. Review ${home.due === 1 ? 'it' : 'them'} before you forget.` : home.learnedTotal > 0 ? 'Nothing to review right now. Your words are fresh.' : 'Words you mark as learned come back here before you forget them.'}
        </p>
      </div>
      <Link to="/vocabulary/review" className={cn('inline-flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-ds-cta px-5 text-[16px] font-bold text-white no-underline hover:bg-ds-cta-hover hover:text-white hover:no-underline', FOCUS)}>
        {ready ? 'Start review' : 'Open review'} <ArrowRight className="size-[18px]" aria-hidden />
      </Link>
    </section>
  );
}

function TopicCard({ topic, match }: { topic: TopicSummary; match: string | null }) {
  const done = stateOf(topic) === 'done';
  return (
    <li className="list-none" data-flip={topic.id}>
      <Link
        to={`/vocabulary/${topic.id}`}
        className={cn(CARD, 'group flex h-full flex-col overflow-hidden text-ds-ink no-underline transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-ds-border-hover hover:text-ds-ink hover:no-underline motion-reduce:transition-none motion-reduce:hover:translate-y-0', FOCUS)}
      >
        <div className="relative">
          <TopicCover name={topic.name} tint={topic.tint} image={topic.image} width={320} className="h-[140px] w-full" />
          {done && (
            <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-ds-surface px-2.5 py-1 text-[12px] font-bold text-ds-success-text shadow-sm">
              <Check className="size-3.5" strokeWidth={3} aria-hidden /> Done
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <h3 className="m-0 text-[17px] font-bold leading-[1.25]">{topic.name}</h3>
          <p className="m-0 line-clamp-2 text-[14px] leading-[1.45] text-ds-muted">
            {match ? <>Has the word <strong className="text-ds-ink">{match}</strong></> : topic.wordList.slice(0, 3).join(', ')}
          </p>
          <div className="mt-auto flex items-center gap-3 pt-2">
            <ProgressBar value={topic.learned} max={topic.words} label={`${topic.name}: words learned`} tone={done ? 'success' : 'primary'} className="flex-1" />
            <span className="font-mono text-[13px] tabular-nums text-ds-muted">{topic.learned}/{topic.words}</span>
          </div>
        </div>
      </Link>
    </li>
  );
}

export function VocabularyPage() {
  const { data: home, error, reload } = useHome();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [all, setAll] = useState(false);

  useEffect(() => { document.title = 'Vocabulary | WriteReady'; }, []);

  const counts = useMemo(() => {
    const c = { all: 0, progress: 0, new: 0, done: 0 };
    for (const t of home?.topics ?? []) {
      c.all++;
      c[stateOf(t)]++;
    }
    return c;
  }, [home]);

  const q = query.trim().toLowerCase();
  const flip = useFlip<HTMLUListElement>(`${filter}|${q}|${all}`);
  const shown = useMemo(() => {
    return (home?.topics ?? []).flatMap((t) => {
      if (filter !== 'all' && stateOf(t) !== filter) return [];
      if (!q) return [{ topic: t, match: null as string | null }];
      if (t.name.toLowerCase().includes(q)) return [{ topic: t, match: null }];
      const word = t.wordList.find((w) => wordKey(w).includes(q));
      return word ? [{ topic: t, match: word }] : [];
    });
  }, [home, filter, q]);

  const visible = all || q ? shown : shown.slice(0, SHOWN_AT_FIRST);
  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' }, { id: 'progress', label: 'In progress' }, { id: 'new', label: 'New' }, { id: 'done', label: 'Done' },
  ];

  return (
    <VocabShell>
      <div className="flex flex-col gap-6">
        <PageHeader title="Vocabulary" sub="Learn the words, practise them, then use them in your essay." active="topics" />
        {error && !home ? (
          <ErrorPanel message={error} onRetry={reload} />
        ) : !home ? (
          <PageSkeleton />
        ) : home.topics.length === 0 ? (
          <CharacterNote art={explainingArt} title="No topics yet" action={<Link to="/dashboard" className={cn('inline-flex h-11 items-center rounded-full bg-ds-primary px-6 text-[15px] font-bold text-white no-underline hover:no-underline', FOCUS)}>Back to dashboard</Link>}>
            New vocabulary topics will appear here soon.
          </CharacterNote>
        ) : (
          <>
            <ContinueCard home={home} />
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
              <GoalCard home={home} />
              <ReviewCard home={home} />
            </div>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
              <label className="relative block flex-1">
                <span className="sr-only">Search a topic or a word</span>
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ds-faint" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search a topic or a word, like evacuate"
                  autoComplete="off"
                  className={cn('h-[52px] w-full rounded-[14px] border border-ds-input-border bg-ds-surface pr-4 pl-12 text-[15px] text-ds-ink placeholder:text-ds-faint', FOCUS)}
                />
              </label>
              <div role="group" aria-label="Show topics" className="flex gap-2 overflow-x-auto pb-1 lg:pb-0">
                {filters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={filter === f.id}
                    onClick={() => setFilter(f.id)}
                    className={cn(
                      'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition-colors',
                      filter === f.id ? 'border-ds-primary bg-ds-primary-soft text-ds-primary-text' : 'border-ds-border bg-ds-surface text-ds-muted hover:border-ds-border-hover',
                      FOCUS,
                    )}
                  >
                    {f.label}<span className="font-mono text-[12px] tabular-nums">{counts[f.id]}</span>
                  </button>
                ))}
              </div>
            </div>
            {shown.length === 0 ? (
              <div className={cn(CARD, 'p-8 text-center')}>
                <p className="m-0 text-[16px] font-semibold text-ds-ink">{q ? `Nothing matches “${query.trim()}”` : 'No topics here'}</p>
                <p className="mt-1 mb-0 text-[14px] text-ds-muted">{q ? 'Try another word, or clear the search.' : 'Pick another filter.'}</p>
              </div>
            ) : (
              <ul ref={flip} className="m-0 grid list-none grid-cols-1 gap-5 p-0 min-[560px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map(({ topic, match }) => <TopicCard key={topic.id} topic={topic} match={match} />)}
              </ul>
            )}
            {!q && !all && shown.length > SHOWN_AT_FIRST && (
              <div className="flex justify-center">
                <button type="button" onClick={() => setAll(true)} className={cn('inline-flex h-12 cursor-pointer items-center rounded-[12px] border border-ds-input-border bg-ds-surface px-6 text-[15px] font-bold text-ds-ink hover:border-ds-border-hover', FOCUS)}>
                  Show {shown.length - SHOWN_AT_FIRST} more topics
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </VocabShell>
  );
}

export default VocabularyPage;
