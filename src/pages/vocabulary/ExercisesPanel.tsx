import { Fragment, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ListChecks, RotateCcw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { exerciseFormats, type Format, type TopicView } from './api';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, FOCUS } from './parts';

/**
 * The Exercises tab (designs 04 and 08): the formats on the right, one at a time on the left. Answers stay in the
 * browser; nothing is saved. A format with no data in the topic is not shown. The other three formats
 * (type the word, match the pairs, build collocations) come in phase 2.
 */


const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function Choose({ topic, picks, setPicks, onDone }: { topic: TopicView; picks: (number | null)[]; setPicks: (p: (number | null)[]) => void; onDone: () => void }) {
  const [at, setAt] = useState(() => Math.max(0, picks.findIndex((p) => p === null)));
  const qs = topic.abc;
  const q = qs[at];
  const pick = picks[at];
  const answered = pick !== null;
  const ok = pick === q.answer;
  const right = qs.filter((x, i) => picks[i] === x.answer).length;
  const parts = q.sentence.split('___');
  const last = at === qs.length - 1;

  return (
    <section aria-labelledby="choose-h" className={cn(CARD, 'flex flex-col gap-6 p-5 sm:p-8')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="choose-h" className="m-0 text-[15px] font-normal text-ds-muted">Question <strong className="text-ds-ink tabular-nums">{at + 1}</strong> of {qs.length}</h2>
        <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Questions">
          {qs.map((x, i) => {
            const state = picks[i] === null ? 'open' : picks[i] === x.answer ? 'right' : 'wrong';
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => setAt(i)}
                  aria-current={i === at ? 'step' : undefined}
                  aria-label={`Question ${i + 1}${state === 'right' ? ', correct' : state === 'wrong' ? ', wrong' : ''}`}
                  className={cn(
                    'inline-flex size-11 cursor-pointer items-center justify-center rounded-[10px] border font-mono text-[14px] font-semibold tabular-nums sm:size-9',
                    state === 'right' ? 'border-ds-success bg-ds-success text-white' : state === 'wrong' ? 'border-ds-danger bg-ds-danger-bg text-ds-danger-text' : 'border-ds-border bg-ds-surface text-ds-muted',
                    i === at && 'ring-2 ring-ds-primary ring-offset-2 ring-offset-ds-surface',
                    FOCUS,
                  )}
                >
                  {state === 'right' ? <Check className="size-4" strokeWidth={3} aria-hidden /> : state === 'wrong' ? <X className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="m-0 font-display text-[clamp(1.4rem,3vw,1.9rem)] font-bold leading-[1.45] text-ds-ink">
        {parts.map((part, k) => (
          <Fragment key={k}>
            {part}
            {k < parts.length - 1 && (
              <span className={cn('mx-1 inline-block min-w-24 border-b-[3px] px-1 text-center', !answered ? 'border-ds-faint-2 text-transparent' : ok ? 'border-ds-success text-ds-success-text' : 'border-ds-danger text-ds-danger-text')}>
                {answered ? q.options[pick] : '___'}
              </span>
            )}
          </Fragment>
        ))}
      </p>

      <div role="group" aria-label="Choose the word" className="flex flex-col gap-3">
        {q.options.map((o, i) => {
          const isRight = answered && i === q.answer;
          const isWrong = answered && i === pick && !ok;
          return (
            <button
              key={i}
              type="button"
              disabled={answered}
              onClick={() => setPicks(picks.map((v, j) => (j === at ? i : v)))}
              className={cn(
                'flex min-h-14 w-full cursor-pointer items-center gap-4 rounded-[14px] border-[1.5px] px-4 text-left font-[inherit] text-[18px] font-semibold transition-colors disabled:cursor-default',
                isRight ? 'border-ds-success bg-ds-success-bg text-ds-success-text' : isWrong ? 'border-ds-danger bg-ds-danger-bg text-ds-danger-text' : answered ? 'border-ds-border bg-ds-surface text-ds-faint' : 'border-ds-border bg-ds-surface text-ds-ink hover:border-ds-primary-mid',
                FOCUS,
              )}
            >
              <span aria-hidden className={cn('flex size-8 shrink-0 items-center justify-center rounded-[8px] font-mono text-[14px] font-bold', isRight ? 'bg-ds-success text-white' : isWrong ? 'bg-ds-danger text-white' : 'bg-ds-chip text-ds-muted')}>{LETTERS[i]}</span>
              <span className="flex-1">{o}</span>
              {isRight && <><Check className="size-5" aria-hidden /><span className="sr-only">Correct answer</span></>}
              {isWrong && <><X className="size-5" aria-hidden /><span className="sr-only">Your answer, wrong</span></>}
            </button>
          );
        })}
      </div>

      {answered && (
        <p role="status" className={cn('m-0 rounded-[14px] px-4 py-3.5 text-[16px] leading-[1.5]', ok ? 'bg-ds-success-bg text-ds-success-text' : 'bg-ds-danger-bg text-ds-danger-text')}>
          <strong>{ok ? 'Correct.' : 'Not quite.'}</strong> {q.explain}
        </p>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-ds-border-soft pt-5">
        <button type="button" onClick={() => setAt(Math.max(0, at - 1))} disabled={at === 0} className={cn(BTN_SECONDARY, 'h-12')}><ArrowLeft className="size-4" aria-hidden />Back</button>
        {last ? (
          <button type="button" disabled={picks.some((p) => p === null)} onClick={onDone} className={cn(BTN_PRIMARY, 'h-12')}>
            {picks.some((p) => p === null) ? `${picks.filter((p) => p === null).length} to answer` : `${right} of ${qs.length} correct. Continue`}
            {!picks.some((p) => p === null) && <ArrowRight className="size-4" aria-hidden />}
          </button>
        ) : (
          <button type="button" onClick={() => setAt(at + 1)} className={cn(BTN_PRIMARY, 'h-12')}>Next question <ArrowRight className="size-4" aria-hidden /></button>
        )}
      </div>
    </section>
  );
}

function Story({ topic, chosen, setChosen, checked, setChecked, onDone }: {
  topic: TopicView;
  chosen: (number | null)[][];
  setChosen: (c: (number | null)[][]) => void;
  checked: boolean;
  setChecked: (v: boolean) => void;
  onDone: () => void;
}) {
  const [si, setSi] = useState(0);
  const story = topic.stories[si];
  const picks = chosen[si];
  const left = picks.filter((p) => p === null).length;
  const right = story.blanks.filter((b, i) => picks[i] === b.answer).length;
  const chunks = story.text.split('{}');

  return (
    <section aria-labelledby="story-h" className={cn(CARD, 'flex flex-col gap-5 p-5 sm:p-8')}>
      <div>
        <h2 id="story-h" className="m-0 font-display text-[26px] font-extrabold text-ds-ink">{story.title || 'Complete the story'}</h2>
        <p className="mt-1 mb-0 text-[16px] text-ds-muted">Choose a word for each gap in the story.</p>
      </div>
      <p className="m-0 text-[18px] leading-[2.6] text-ds-ink-2">
        {chunks.map((chunk, i) => (
          <Fragment key={i}>
            {chunk}
            {i < story.blanks.length && (() => {
              const b = story.blanks[i];
              const p = picks[i];
              const state = !checked || p === null ? null : p === b.answer ? 'right' : 'wrong';
              return (
                <span className="mx-1 inline-flex items-center gap-1 align-middle">
                  <select
                    aria-label={`Gap ${i + 1}`}
                    value={p ?? ''}
                    disabled={checked}
                    onChange={(e) => setChosen(chosen.map((row, r) => (r === si ? row.map((v, k) => (k === i ? Number(e.target.value) : v)) : row)))}
                    className={cn(
                      'h-11 cursor-pointer rounded-[10px] border-[1.5px] bg-ds-surface px-2.5 text-[16px] font-semibold',
                      state === 'right' ? 'border-ds-success text-ds-success-text' : state === 'wrong' ? 'border-ds-danger text-ds-danger-text' : p === null ? 'border-ds-input-border text-ds-muted' : 'border-ds-primary-mid text-ds-primary-text',
                      FOCUS,
                    )}
                  >
                    <option value="" disabled>choose</option>
                    {b.options.map((o, k) => <option key={k} value={k}>{o}</option>)}
                  </select>
                  {state === 'right' && <><Check className="size-5 text-ds-success" aria-hidden /><span className="sr-only">correct</span></>}
                  {state === 'wrong' && <><X className="size-5 text-ds-danger" aria-hidden /><span className="sr-only">wrong, the answer is {b.options[b.answer]}</span><span aria-hidden className="text-[15px] font-semibold text-ds-danger-text">{b.options[b.answer]}</span></>}
                </span>
              );
            })()}
          </Fragment>
        ))}
      </p>
      {checked && <p role="status" className="m-0 rounded-[14px] bg-ds-panel px-4 py-3 text-[16px] text-ds-ink"><strong>{right} of {story.blanks.length} correct.</strong>{right < story.blanks.length ? ' The right word is shown by each wrong gap.' : ' Well done.'}</p>}
      {topic.stories.length > 1 && (
        <div className="flex gap-2">
          {topic.stories.map((_, i) => <button key={i} type="button" aria-pressed={i === si} onClick={() => { setSi(i); setChecked(false); }} className={cn('h-11 cursor-pointer rounded-full border px-4 text-[14px] font-semibold', i === si ? 'border-ds-primary bg-ds-primary-soft text-ds-primary-text' : 'border-ds-border bg-ds-surface text-ds-muted', FOCUS)}>Story {i + 1}</button>)}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ds-border-soft pt-5">
        {checked ? (
          <button type="button" onClick={() => { setChosen(chosen.map((row, r) => (r === si ? row.map(() => null) : row))); setChecked(false); }} className={cn(BTN_SECONDARY, 'h-12')}><RotateCcw className="size-4" aria-hidden />Try again</button>
        ) : (
          <button type="button" disabled={left > 0} onClick={() => setChecked(true)} className={cn(left > 0 ? BTN_SECONDARY : BTN_PRIMARY, 'h-12')}>{left > 0 ? `Fill ${left} more` : 'Check answers'}</button>
        )}
        <button type="button" onClick={onDone} className={cn(BTN_PRIMARY, 'h-12')}>Use them in writing <ArrowRight className="size-4" aria-hidden /></button>
      </div>
    </section>
  );
}

export function ExercisesPanel({ topic, onNext }: { topic: TopicView; onNext: () => void }) {
  const formats = exerciseFormats(topic);
  const [format, setFormat] = useState<Format>(formats[0] ?? 'choose');
  const [picks, setPicks] = useState<(number | null)[]>(() => topic.abc.map(() => null));
  const [chosen, setChosen] = useState<(number | null)[][]>(() => topic.stories.map((s) => s.blanks.map(() => null)));
  const [checked, setChecked] = useState(false);

  if (!formats.length) {
    return <div className={cn(CARD, 'p-8 text-center')}><p className="m-0 text-[16px] font-semibold text-ds-ink">No exercises for this topic yet</p><p className="mt-1 mb-0 text-[14px] text-ds-muted">Read the words and the article, then try the exam.</p></div>;
  }

  const chooseDone = picks.length > 0 && topic.abc.every((q, i) => picks[i] === q.answer);
  const storyDone = checked && topic.stories[0].blanks.every((b, i) => chosen[0][i] === b.answer);
  const items: { id: Format; label: string; sub: string; icon: typeof ListChecks; done: boolean }[] = [
    ...(formats.includes('choose') ? [{ id: 'choose' as const, label: 'Choose the word', sub: `${topic.abc.length} questions`, icon: ListChecks, done: chooseDone }] : []),
    ...(formats.includes('story') ? [{ id: 'story' as const, label: 'Complete the story', sub: `${topic.stories[0].blanks.length} gaps`, icon: BookOpen, done: storyDone }] : []),
  ];
  const next = () => {
    const i = formats.indexOf(format);
    if (i < formats.length - 1) setFormat(formats[i + 1]);
    else onNext();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <div className="order-2 lg:order-1">
        {format === 'choose' && formats.includes('choose') && <Choose topic={topic} picks={picks} setPicks={setPicks} onDone={next} />}
        {format === 'story' && formats.includes('story') && <Story topic={topic} chosen={chosen} setChosen={setChosen} checked={checked} setChecked={setChecked} onDone={onNext} />}
      </div>
      <nav aria-label="Exercise formats" className={cn(CARD, 'order-1 flex flex-col gap-1 p-3 lg:order-2')}>
        {items.map(({ id, label, sub, icon: Icon, done }) => (
          <button key={id} type="button" aria-current={format === id ? 'true' : undefined} onClick={() => setFormat(id)} className={cn('flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[12px] border-0 px-3 py-2 text-left font-[inherit]', format === id ? 'bg-ds-primary-soft text-ds-primary-text' : 'bg-transparent text-ds-ink hover:bg-ds-chip', FOCUS)}>
            <Icon className="size-5 shrink-0" aria-hidden />
            <span className="flex flex-1 flex-col"><span className="text-[15px] font-bold">{label}</span><span className="text-[13px] font-normal text-ds-muted">{sub}</span></span>
            {done && <><Check className="size-5 text-ds-success" aria-hidden /><span className="sr-only">done</span></>}
          </button>
        ))}
        <button type="button" onClick={() => { setPicks(topic.abc.map(() => null)); setChosen(topic.stories.map((s) => s.blanks.map(() => null))); setChecked(false); setFormat(formats[0]); }} className={cn('mt-1 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[12px] border-0 bg-transparent font-[inherit] text-[14px] font-semibold text-ds-muted hover:text-ds-ink', FOCUS)}>
          <RotateCcw className="size-4" aria-hidden />Start again
        </button>
      </nav>
    </div>
  );
}
