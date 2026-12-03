import { useEffect, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

// The priority-fix checklist the report loader shows while the AI writes the
// report. The finished report has its own "next steps" card
// (ScoreCard.tsx, NextSteps), which keeps its ticks under the same key.
function readDone(key: string, count: number): boolean[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.from({ length: count }, (_, i) => saved[i] === true);
  } catch {
    return Array.from({ length: count }, () => false);
  }
}

/**
 * The report's priority fixes, one at a time: the first one not yet done is
 * the card, with a button that takes the student to where it shows in their
 * essay. The rest wait behind "Then: N more", where every step can be ticked
 * or unticked. Ticks are remembered on this device for this report and task,
 * and nowhere else.
 */
export function FixSteps({ fixes, storageKey, onShow }: { fixes: string[]; storageKey: string; onShow?: () => void }) {
  const [done, setDone] = useState<boolean[]>(() => readDone(storageKey, fixes.length));
  const [listOpen, setListOpen] = useState(false);
  useEffect(() => setDone(readDone(storageKey, fixes.length)), [storageKey, fixes.length]);

  const toggle = (i: number) => {
    setDone((prev) => {
      const next = prev.map((d, j) => (j === i ? !d : d));
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* private window or storage full: the tick lasts for this visit */
      }
      return next;
    });
  };

  if (fixes.length === 0) return null;
  const count = done.filter(Boolean).length;
  const current = done.findIndex((d) => !d);
  const finished = current === -1;
  const rest = fixes.length - 1;

  return (
    <section aria-labelledby="fp-fixes" className="mt-4 rounded-[28px] border-2 border-[var(--ink-blue)] bg-[var(--bg-card)] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="fp-fixes" className="m-0 font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">
          {finished ? 'All fixes done' : 'Fix this first'}
        </h2>
        <p className="m-0 text-sm text-[var(--text-secondary)]" aria-live="polite">
          <span className="font-mono tabular-nums">{count}</span> of {fixes.length} done
        </p>
      </div>

      {finished ? (
        <p className="m-0 mt-3 text-base leading-relaxed text-[var(--text-primary)]">
          You have worked through every fix. Rewrite your essay with them, then check it again to see what moved.
        </p>
      ) : (
        <>
          {current === 0 && <span className="mt-3 inline-block rounded-full bg-[#ffdf8a] px-2.5 py-0.5 text-xs font-bold text-[#14132b]">Start here</span>}
          <p className="m-0 mt-2 font-display text-xl font-extrabold leading-snug tracking-[-0.01em] text-[var(--text-primary)]">{fixes[current]}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {onShow && (
              <button
                type="button"
                onClick={onShow}
                className="inline-flex h-11 cursor-pointer items-center rounded-full border-0 bg-[var(--ink-blue-solid)] px-5 text-[0.9375rem] font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
              >
                Find it in my essay
              </button>
            )}
            <button
              type="button"
              onClick={() => toggle(current)}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <Check className="size-4" aria-hidden="true" /> Mark done
            </button>
          </div>
        </>
      )}

      {(rest > 0 || finished) && (
        <>
          <button
            type="button"
            onClick={() => setListOpen((v) => !v)}
            aria-expanded={listOpen}
            aria-controls="fp-fix-list"
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <ChevronDown className={`size-4 transition-transform ${listOpen ? 'rotate-180' : ''} motion-reduce:transition-none`} aria-hidden="true" />
            {finished ? 'See all steps' : `Then: ${rest} more ${rest === 1 ? 'step' : 'steps'}`}
          </button>
          <ol id="fp-fix-list" hidden={!listOpen} className="m-0 mt-3 flex list-none flex-col gap-1 p-0">
            {fixes.map((fix, i) => (
              <li key={i}>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 hover:bg-[var(--bg-base)]">
                  <input
                    type="checkbox"
                    checked={done[i] ?? false}
                    onChange={() => toggle(i)}
                    className="mt-1 size-[18px] shrink-0 cursor-pointer accent-[var(--ink-blue)]"
                  />
                  <span className={`text-base leading-relaxed ${done[i] ? 'text-[var(--text-secondary)] line-through decoration-1' : 'text-[var(--text-primary)]'} ${i === current ? 'font-semibold' : ''}`}>
                    {fix}
                  </span>
                </label>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
