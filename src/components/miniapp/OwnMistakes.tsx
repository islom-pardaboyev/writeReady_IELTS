import { useState } from 'react';
import { FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Feedback, OptionRow, type OptionState } from './ui';
import { answerHaptic, type OwnMistakeCard } from './practice';

/**
 * "From your essays" on My mistakes: sentences the student wrote that a full
 * report corrected (api/_lib/miniAppExtras.ts). Each is asked back as "which
 * is better?", the student's own version against the report's. Right clears
 * it from the list (on the server); wrong keeps it for next time. The
 * sentences are the student's and the AI's text, so they are shown as plain
 * text, never as HTML.
 */

const KIND: Record<OwnMistakeCard['kind'], string> = {
  grammar: 'Grammar',
  word_choice: 'Word choice',
  structure: 'Sentence structure',
  coherence: 'Linking',
};

export function OwnMistakes({
  cards,
  connected,
  onAnswer,
}: {
  /** null while loading. */
  cards: OwnMistakeCard[] | null;
  connected: boolean;
  /** Saves the answer; false when it could not be saved (the page shows why). */
  onAnswer: (card: OwnMistakeCard, option: number) => Promise<boolean>;
}) {
  const [picked, setPicked] = useState<Record<string, number>>({});

  const intro = (
    <div className="flex items-center gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ma-soft)] text-[var(--ma-lilac)]">
        <FileText className="size-4" aria-hidden />
      </span>
      <h2 className="text-[17px] font-bold text-[var(--ma-text)]">From your essays</h2>
      {cards && cards.length > 0 && (
        <span className="mx-mono ml-auto text-[13px] text-[var(--ma-muted)]">{cards.filter((c) => !(c.id in picked && picked[c.id] === c.answer)).length} left</span>
      )}
    </div>
  );

  if (!connected || (cards && cards.length === 0)) {
    return (
      <section aria-label="From your essays" className="flex flex-col gap-2 rounded-[18px] border border-dashed border-[var(--ma-line)] px-4 py-3.5">
        {intro}
        <p className="text-[13px] leading-normal text-[var(--ma-muted)]">
          {connected
            ? 'After each full report, the sentences it corrected come here, so you fix them before your next essay.'
            : 'Connect your WriteReady account in Profile. After each full report, the sentences it corrected come here to practise.'}
        </p>
      </section>
    );
  }

  if (!cards) {
    return (
      <section aria-label="From your essays" aria-busy className="flex flex-col gap-3">
        {intro}
        <div className="h-[200px] animate-pulse rounded-[20px] bg-[var(--ma-surface)] motion-reduce:animate-none" />
      </section>
    );
  }

  const pick = async (c: OwnMistakeCard, option: number) => {
    if (c.id in picked) return;
    const right = option === c.answer;
    answerHaptic(right);
    setPicked((p) => ({ ...p, [c.id]: option }));
    const saved = await onAnswer(c, option);
    if (!saved) {
      setPicked((p) => {
        const n = { ...p };
        delete n[c.id];
        return n;
      });
    }
  };

  return (
    <section aria-label="From your essays" className="flex flex-col gap-3">
      {intro}
      {cards.map((c) => {
        const chosen = c.id in picked ? picked[c.id] : null;
        const done = chosen !== null;
        const stateOf = (i: number): OptionState => (!done ? 'idle' : i === c.answer ? 'right' : i === chosen ? 'wrong' : 'dim');
        return (
          <article
            key={c.id}
            aria-label={KIND[c.kind]}
            className={cn(
              'mx-rise flex flex-col gap-3 rounded-[20px] border bg-[var(--ma-surface)] p-4 transition-[opacity,border-color] duration-300',
              done && chosen === c.answer ? 'border-[var(--ma-ok-line)]' : 'border-[var(--ma-line)]',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-[var(--ma-soft)] px-[9px] py-1 text-[11px] font-bold uppercase tracking-[.06em] text-[var(--ma-lilac)]">{KIND[c.kind]}</span>
              <span className="text-[12px] text-[var(--ma-muted)]">Which one is better?</span>
            </div>
            <div className="flex flex-col gap-2" role="group" aria-label="Two versions">
              {c.options.map((text, i) => (
                <OptionRow key={i} letter={i === 0 ? 'A' : 'B'} state={stateOf(i)} disabled={done} onClick={() => void pick(c, i)}>
                  {text}
                </OptionRow>
              ))}
            </div>
            {done && (
              <Feedback ok={chosen === c.answer} title={chosen === c.answer ? 'Right. Cleared from your list.' : 'Not this time. It stays on your list.'}>
                {c.why}
              </Feedback>
            )}
          </article>
        );
      })}
    </section>
  );
}
