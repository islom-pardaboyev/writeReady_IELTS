import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Html } from './ui';
import { answerHaptic, plainTitle, rightValueOf, splitPrompt, type MistakeQuestion } from './practice';

/**
 * My mistakes in the Telegram Mini App (handoff "design_handoff_mini_app",
 * screen 5): how many are fixed, filter chips by kind, and a card per
 * question with what the student chose, the right answer and why. "Try
 * again" puts the options back: right marks it fixed (server: off the list),
 * wrong marks the pick red and shows the explanation. Fixed cards fade and
 * move to the bottom, and offer "Practise again".
 */

interface Props {
  mistakes: MistakeQuestion[] | null;
  loading: boolean;
  error: string | null;
  onReload: () => void;
  /** Saves a retry; false when it could not be saved (the page shows why). */
  onRetry: (q: MistakeQuestion, option: number) => Promise<boolean>;
  /** "From your essays" (OwnMistakes), shown above the daily questions. */
  own?: ReactNode;
  /** Nothing to fix yet: where to go to make some (the Write tab). */
  onWrite?: () => void;
}

const ALL = 'All';

export function MistakesScreen({ mistakes, loading, error, onReload, onRetry, own, onWrite }: Props) {
  const [filter, setFilter] = useState(ALL);
  const [fixed, setFixed] = useState<ReadonlySet<string>>(new Set());
  /** Cards showing their options again, with the option picked so far (null: none yet). */
  const [retry, setRetry] = useState<Record<string, number | null>>({});
  /** The latest wrong pick made here, over what the server kept. */
  const [picked, setPicked] = useState<Record<string, number>>({});

  const list = mistakes ?? [];
  const tags = [ALL, ...new Set(list.map((q) => plainTitle(q.title)))];
  const active = tags.includes(filter) ? filter : ALL;
  const cards = list
    .filter((q) => active === ALL || plainTitle(q.title) === active)
    .map((q, i) => ({ q, i }))
    .sort((a, b) => Number(fixed.has(a.q.id)) - Number(fixed.has(b.q.id)) || a.i - b.i)
    .map(({ q }) => q);
  const fixedN = list.filter((q) => fixed.has(q.id)).length;
  const total = list.length;

  const setFix = (id: string, on: boolean) =>
    setFixed((f) => {
      const n = new Set(f);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const setRetryOf = (id: string, pick: number | null | undefined) =>
    setRetry((r) => {
      const n = { ...r };
      if (pick === undefined) delete n[id];
      else n[id] = pick;
      return n;
    });

  const pick = async (q: MistakeQuestion, option: number) => {
    const right = rightValueOf(q) === option;
    answerHaptic(right);
    if (right) {
      setFix(q.id, true);
      setRetryOf(q.id, undefined);
    } else {
      setRetryOf(q.id, option);
      setPicked((p) => ({ ...p, [q.id]: option }));
    }
    const saved = await onRetry(q, option);
    // Not saved: a "fixed" that the server never heard of would come back next time, so it is taken back now.
    if (!saved && right) {
      setFix(q.id, false);
      setRetryOf(q.id, null);
    }
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-extrabold tracking-[-.02em] text-[var(--ma-text)]">My mistakes</h1>
        <p className="text-[14px] leading-normal text-[var(--ma-muted)]">
          Answer each one correctly to clear it. Missed ones come back in your daily review.
        </p>
      </div>

      {own}
      {own && <h2 className="mt-2 text-[17px] font-bold text-[var(--ma-text)]">Daily questions</h2>}

      {error && (
        <p role="alert" className="rounded-[14px] bg-[var(--ma-err-bg)] px-3.5 py-3 text-[14px] leading-normal text-[var(--ma-err-text-2)]">{error}</p>
      )}

      {!mistakes ? (
        loading || !error ? (
          <div role="status" aria-busy aria-label="Loading your mistakes" className="flex animate-pulse flex-col gap-3.5 motion-reduce:animate-none">
            <div className="h-[66px] rounded-[18px] bg-[var(--ma-surface)]" />
            <div className="flex gap-2">
              {[56, 110, 96].map((w) => <div key={w} className="h-[34px] rounded-full bg-[var(--ma-surface)]" style={{ width: w }} />)}
            </div>
            {[0, 1].map((i) => <div key={i} className="h-[248px] rounded-[20px] bg-[var(--ma-surface)]" />)}
          </div>
        ) : (
          <button
            type="button"
            onClick={onReload}
            className="h-11 rounded-xl border border-[var(--ma-line)] text-[14px] font-bold text-[var(--ma-lilac)] focus-ring-ma"
          >
            Try again
          </button>
        )
      ) : (
        <>
          {total > 0 && (
            <div className="mx-rise flex flex-col gap-2.5 ma-card px-4 py-3.5">
              <div className="flex items-baseline justify-between">
                <span className="text-[14px] font-semibold text-[var(--ma-text)]">{fixedN} of {total} fixed</span>
                <span className="text-[12px] text-[var(--ma-muted)]">{fixedN === total ? 'Great work!' : `${total - fixedN} left`}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-[3px] bg-[var(--ma-line)]" role="progressbar" aria-label="Fixed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={fixedN}>
                <div className="h-full rounded-[3px] bg-[var(--ma-ok)] transition-[width] duration-300" style={{ width: `${(fixedN / total) * 100}%` }} />
              </div>
            </div>
          )}

          {total > 0 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter by kind">
              {tags.map((t) => {
                const on = t === active;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(t)}
                    className={cn(
                      'h-[34px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors focus-ring-ma',
                      on ? 'border-[var(--ma-text)] bg-[var(--ma-text)] text-[var(--ma-bg)]' : 'border-[var(--ma-line)] bg-transparent text-[var(--ma-text-2)]',
                    )}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          )}

          {cards.map((q) => (
            <MistakeCard
              key={q.id}
              q={q}
              chosen={picked[q.id] ?? q.chosen}
              fixed={fixed.has(q.id)}
              retry={q.id in retry ? retry[q.id] : undefined}
              onPick={(o) => void pick(q, o)}
              onTryAgain={() => {
                setFix(q.id, false);
                setRetryOf(q.id, null);
              }}
              onShowAnswer={() => setRetryOf(q.id, undefined)}
            />
          ))}

          {cards.length === 0 && (
            <div className="flex flex-col items-center gap-1.5 px-4 py-7 text-center">
              <span className="text-[16px] font-bold text-[var(--ma-text)]">All clear here</span>
              <span className="text-pretty text-[14px] text-[var(--ma-muted)]">
                {total
                  ? 'No mistakes in this category.'
                  : 'Wrong answers to the daily questions come here, so you can try them again.'}
              </span>
              {!total && onWrite && (
                <button
                  type="button"
                  onClick={onWrite}
                  className="mt-2 h-11 rounded-[12px] bg-[var(--ma-btn)] px-4 text-[14px] font-bold text-white focus-ring-ma"
                >
                  Write an essay
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function MistakeCard({
  q, chosen, fixed, retry, onPick, onTryAgain, onShowAnswer,
}: {
  q: MistakeQuestion;
  chosen: number | null;
  fixed: boolean;
  /** undefined: not retrying; null: options shown, none picked; a number: the (wrong) pick. */
  retry: number | null | undefined;
  onPick: (option: number) => void;
  onTryAgain: () => void;
  onShowAnswer: () => void;
}) {
  const retrying = retry !== undefined && !fixed;
  const wrongRetry = retrying && retry !== null;
  const { ask, text } = splitPrompt(q.prompt);
  const right = q.options.find((o) => o.letter === q.rightLetter);
  const yours = chosen === null ? undefined : q.options.find((o) => o.value === chosen);
  const outline = fixed || retrying;

  return (
    <article
      aria-label={plainTitle(q.title)}
      className={cn(
        'mx-rise flex flex-col gap-3 rounded-[20px] border bg-[var(--ma-surface)] p-4 transition-[opacity,border-color] duration-300',
        fixed ? 'border-[var(--ma-ok-line)] opacity-70' : 'border-[var(--ma-line)]',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[var(--ma-soft)] px-[9px] py-1 text-[11px] font-bold uppercase tracking-[.06em] text-[var(--ma-lilac)]">{plainTitle(q.title)}</span>
        {fixed ? (
          <span role="status" className="text-[12px] font-bold text-[var(--ma-ok-text)]">✓ Fixed</span>
        ) : wrongRetry ? (
          <span role="status" className="text-[12px] font-bold text-[var(--ma-warn-text)]">Try once more</span>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        {ask && <Html html={ask} className="whitespace-pre-line text-[14px] text-[var(--ma-muted)] [&_b]:font-semibold [&_b]:text-[var(--ma-text-2)]" />}
        <Html html={text} className="whitespace-pre-line text-pretty text-[16px] font-semibold leading-[1.45] text-[var(--ma-text)] [&_i]:not-italic" />
      </div>

      {!retrying ? (
        <dl className="flex flex-col gap-1.5 text-[14px]">
          {yours && (
            <div className="flex items-baseline gap-2">
              <dt className="w-[78px] shrink-0 text-[12px] text-[var(--ma-muted)]">You chose</dt>
              <dd className="text-[var(--ma-err-text)] line-through"><Html html={yours.text} /></dd>
            </div>
          )}
          {right && (
            <div className="flex items-baseline gap-2">
              <dt className="w-[78px] shrink-0 text-[12px] text-[var(--ma-muted)]">Correct</dt>
              <dd className="font-semibold text-[var(--ma-ok-text)]"><Html html={right.text} /></dd>
            </div>
          )}
        </dl>
      ) : (
        <div className="flex flex-col gap-2" role="group" aria-label="Answers">
          {q.options.map((o) => {
            const wrong = retry === o.value;
            return (
              <button
                key={o.letter}
                type="button"
                onClick={() => onPick(o.value)}
                className={cn(
                  'flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] py-2 pr-3.5 pl-2.5 text-left text-[15px] text-[var(--ma-text)] transition-colors',
                  'focus-ring-ma',
                  wrong ? 'border-[var(--ma-err)] bg-[var(--ma-err-bg)]' : 'border-[var(--ma-line)] bg-[var(--ma-raised)] active:border-[var(--ma-lilac-2)]',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold',
                    wrong ? 'bg-[var(--ma-err)] text-[var(--ma-on-mark)]' : 'bg-[var(--ma-line)] text-[var(--ma-lilac)]',
                  )}
                >
                  {o.letter}
                </span>
                <Html html={o.text} className="flex-1" />
              </button>
            );
          })}
        </div>
      )}

      {(!retrying || wrongRetry) && (
        <div className="whitespace-pre-line rounded-xl bg-[var(--ma-raised)] px-3 py-2.5 text-[14px] leading-normal text-[var(--ma-text-2)]">
          <Html html={q.explain} />
        </div>
      )}

      <button
        type="button"
        onClick={retrying ? onShowAnswer : onTryAgain}
        className={cn(
          'h-11 rounded-xl text-[14px] font-bold focus-ring-ma',
          outline ? 'border border-[var(--ma-line)] bg-transparent text-[var(--ma-lilac)]' : 'bg-[var(--ma-btn)] text-white',
        )}
      >
        {fixed ? 'Practise again' : retrying ? 'Show answer' : 'Try again'}
      </button>
    </article>
  );
}
