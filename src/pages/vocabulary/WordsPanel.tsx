import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { splitExample, wordKey, type TopicView, type VocabWord } from './api';
import { BTN_PRIMARY, CARD, CefrBadge, FOCUS, Uz } from './parts';

/** The Words tab (design 02-Words): the list on the left, the open word on the right. On a phone the word comes first. */

export function ExampleSentence({ text, className }: { text: string; className?: string }) {
  const parts = splitExample(text);
  if (!parts) return <span className={className}>{text}</span>;
  return (
    <span className={className}>
      {parts.before}<strong className="font-bold text-ds-ink underline decoration-2 underline-offset-4">{parts.hit}</strong>{parts.after}
    </span>
  );
}

function Chips({ label, items }: { label: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <h4 className="m-0 text-[14px] font-semibold text-ds-ink-2">{label}</h4>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {items.map((x) => <li key={x} className="rounded-full border border-ds-border bg-ds-surface px-3.5 py-1.5 text-[14px] text-ds-ink">{x}</li>)}
      </ul>
    </div>
  );
}

export function WordsPanel({ topic, error, onLearned, onPractise }: {
  topic: TopicView;
  error: string | null;
  onLearned: (word: string, on: boolean) => void;
  onPractise: () => void;
}) {
  const learned = useMemo(() => new Set(topic.learned), [topic.learned]);
  const [filter, setFilter] = useState<'all' | 'todo'>('all');
  const firstToLearn = topic.words.find((w) => !learned.has(wordKey(w.word)));
  const [selKey, setSelKey] = useState(() => wordKey((firstToLearn ?? topic.words[0])?.word ?? ''));
  const detailRef = useRef<HTMLElement>(null);

  // Another topic starts on its own first word to learn.
  const topicId = topic.id;
  useEffect(() => {
    setSelKey(wordKey((topic.words.find((w) => !new Set(topic.learned).has(wordKey(w.word))) ?? topic.words[0])?.word ?? ''));
    setFilter('all');
    // Only when the topic changes, not on every word marked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicId]);

  const words = topic.words;
  const index = Math.max(0, words.findIndex((w) => wordKey(w.word) === selKey));
  const word: VocabWord | undefined = words[index];
  const todo = words.filter((w) => !learned.has(wordKey(w.word)));
  const list = filter === 'todo' ? todo : words;

  if (!word) return <div className={cn(CARD, 'p-8 text-center text-ds-muted')}>This topic has no words yet.</div>;

  const choose = (w: VocabWord) => {
    setSelKey(wordKey(w.word));
    // On a phone the word is above the list: bring it into view.
    if (window.matchMedia('(max-width: 1023px)').matches) {
      detailRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  };
  const step = (d: number) => {
    const next = words[(index + d + words.length) % words.length];
    if (next) setSelKey(wordKey(next.word));
  };

  const key = wordKey(word.word);
  const known = learned.has(key);
  const mark = () => {
    onLearned(word.word, !known);
    // Marking a word opens the next one that is not learned yet.
    if (!known) {
      const after = [...words.slice(index + 1), ...words.slice(0, index)].find((w) => !learned.has(wordKey(w.word)));
      if (after) setSelKey(wordKey(after.word));
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
      <section aria-label="Words" className={cn(CARD, 'order-2 flex flex-col gap-3 p-3 lg:order-1')}>
        <div role="group" aria-label="Show words" className="grid grid-cols-2 gap-1 rounded-[14px] bg-ds-chip p-1">
          {([['all', 'All', words.length], ['todo', 'To learn', todo.length]] as const).map(([id, label, n]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={cn('min-h-11 cursor-pointer rounded-[11px] border-0 font-[inherit] text-[14px] font-semibold', filter === id ? 'bg-ds-surface text-ds-primary-text shadow-sm' : 'bg-transparent text-ds-muted', FOCUS)}>
              {label} <span className="font-mono text-[12px] tabular-nums">{n}</span>
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <p className="m-0 px-3 py-6 text-center text-[14px] text-ds-muted">All words are learned. Well done.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {list.map((w) => {
              const k = wordKey(w.word);
              const on = k === selKey;
              const isKnown = learned.has(k);
              return (
                <li key={k}>
                  <button
                    type="button"
                    aria-current={on ? 'true' : undefined}
                    onClick={() => choose(w)}
                    className={cn('flex min-h-[54px] w-full cursor-pointer items-center gap-3 rounded-[12px] border-0 px-3 py-2 text-left font-[inherit] transition-colors', on ? 'bg-ds-primary-soft' : 'bg-transparent hover:bg-ds-chip', FOCUS)}
                  >
                    <span aria-hidden className={cn('flex size-[26px] shrink-0 items-center justify-center rounded-full border-[1.5px]', isKnown ? 'border-ds-success bg-ds-success text-white' : 'border-ds-faint-2')}>
                      {isKnown && <Check className="size-4" strokeWidth={3} />}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[16px] font-bold text-ds-ink">{w.word}</span>
                      <span className="text-[13px] text-ds-muted">{w.pos}{isKnown ? ' · learned' : ''}</span>
                    </span>
                    {w.cefr && <CefrBadge level={w.cefr} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" onClick={onPractise} className={cn('inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-ds-input-border bg-ds-surface font-[inherit] text-[15px] font-bold text-ds-ink hover:border-ds-border-hover', FOCUS)}>
          Practise these words <ArrowRight className="size-4" aria-hidden />
        </button>
      </section>

      <article ref={detailRef} aria-label={word.word} className={cn(CARD, 'order-1 flex scroll-mt-20 flex-col gap-5 p-5 sm:p-7 lg:order-2')}>
        <div className="flex items-center justify-between gap-3">
          <p className="m-0 flex items-center gap-2.5 text-[15px] text-ds-muted">{word.cefr && <CefrBadge level={word.cefr} />}{word.pos}</p>
          <p className="m-0 text-[14px] text-ds-muted">Word <strong className="text-ds-ink tabular-nums">{index + 1}</strong> of {words.length}</p>
        </div>
        <h2 className="m-0 font-display text-[clamp(2.25rem,5vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-ds-ink">{word.word}</h2>
        <p className="m-0 text-[18px] leading-[1.5] text-ds-ink-2">{word.meaning}</p>
        {word.uz && <Uz className="text-[17px]">{word.uz}</Uz>}

        <div className="rounded-[18px] bg-ds-mode-relax-bg p-5">
          <p className="m-0 text-[14px] font-semibold text-ds-ink-2">In an essay</p>
          <p className="mt-2 mb-0 text-[19px] leading-[1.5] text-ds-ink"><ExampleSentence text={word.example} /></p>
        </div>

        {(word.pattern || word.warning) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {word.pattern && (
              <div className="rounded-[16px] bg-ds-panel p-4">
                <h3 className="m-0 text-[15px] font-bold text-ds-ink">Pattern</h3>
                <p className="mt-2 mb-0 font-mono text-[14px] leading-[1.5] text-ds-ink-2">{word.pattern}</p>
              </div>
            )}
            {word.warning && (
              <div className="rounded-[16px] bg-ds-warning-bg p-4">
                <h3 className="m-0 flex items-center gap-2 text-[15px] font-bold text-ds-warning-text"><TriangleAlert className="size-4" aria-hidden />Common mistake</h3>
                <p className="mt-2 mb-0 text-[15px] leading-[1.5] text-ds-warning-ink">{word.warning}</p>
              </div>
            )}
          </div>
        )}

        {(word.collocations?.length || word.family?.length || word.synonyms?.length || word.antonyms?.length) ? (
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <Chips label="Goes with" items={word.collocations} />
            <Chips label="Word family" items={word.family} />
            <Chips label="Synonyms" items={word.synonyms} />
            <Chips label="Opposites" items={word.antonyms} />
          </div>
        ) : null}

        {error && <p role="alert" className="m-0 text-[14px] font-semibold text-ds-danger-text">{error}</p>}

        <div className="flex items-center gap-3 border-t border-ds-border-soft pt-5">
          <button type="button" aria-pressed={known} onClick={mark} className={cn(BTN_PRIMARY, 'h-[52px] flex-1 px-6 sm:flex-none sm:min-w-[210px]', known && 'border border-ds-success bg-ds-success-bg text-ds-success-text hover:bg-ds-success-bg hover:text-ds-success-text')}>
            <Check className="size-5" aria-hidden />
            {known ? 'Learned' : 'Mark as learned'}
          </button>
          <span className="flex-1 max-sm:hidden" />
          {[{ d: -1, label: 'Previous word', Icon: ChevronLeft }, { d: 1, label: 'Next word', Icon: ChevronRight }].map(({ d, label, Icon }) => (
            <button key={label} type="button" aria-label={label} onClick={() => step(d)} className={cn('inline-flex size-[52px] cursor-pointer items-center justify-center rounded-[12px] border border-ds-input-border bg-ds-surface text-ds-ink hover:border-ds-border-hover', FOCUS)}>
              <Icon className="size-5" aria-hidden />
            </button>
          ))}
        </div>
      </article>
    </div>
  );
}
