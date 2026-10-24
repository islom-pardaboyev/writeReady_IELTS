import { useMemo } from 'react';
import { findReductiveWords } from '@shared/reductiveWords';
import { stockHits } from '@shared/stockPhrases';

// The student's general words and memorised phrases, each with its count, the
// sentence it sits in and plainer choices. Phrases also get one better example
// sentence. One white sheet on an amber field, as the report shows every
// rewrite of the student's words. Found in the browser from the essay the
// student already has (api/_lib/reductiveWords.ts, api/_lib/stockPhrases.ts),
// so the server does no work for it.
interface Row {
  key: string;
  label: string;
  kind: 'Word' | 'Phrase';
  count: number;
  before: string;
  match: string;
  after: string;
  better: string[];
  example?: string;
}

export function WordsToUpgrade({ essay, question }: { essay: string; question: string }) {
  const rows = useMemo<Row[]>(() => {
    const phrases: Row[] = stockHits(essay, question).map((h) => ({
      key: `phrase-${h.phrase}`, label: h.phrase, kind: 'Phrase', count: h.count,
      before: h.before, match: h.match, after: h.after, better: h.better, example: h.example,
    }));
    const words: Row[] = findReductiveWords(essay, question).map((h) => ({
      key: `word-${h.word}`, label: h.word, kind: 'Word', count: h.count,
      before: h.before, match: h.match, after: h.after, better: h.better,
    }));
    // Phrases come first, so they stay ahead of words used as often.
    return [...phrases, ...words].sort((a, b) => b.count - a.count);
  }, [essay, question]);
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="fp-words-to-upgrade" className="rounded-[32px] bg-field-amber p-5 text-field-ink sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 id="fp-words-to-upgrade" className="m-0 font-display text-2xl font-extrabold leading-tight">Words and phrases to upgrade</h3>
        <span className="rounded-full bg-[var(--bg-card)] px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">{rows.length} found</span>
      </div>
      <p className="m-0 mb-5 text-sm leading-snug text-field-ink/80">
        General words that shrink what you mean, and memorised phrases that read like a template. Swap each for a plainer, precise one.
      </p>

      <div className="rounded-[22px] bg-[var(--bg-card)] px-5 py-1 text-[var(--text-primary)] sm:px-6 sm:py-2">
        <table className="block w-full border-collapse sm:table">
          <thead className="sr-only sm:table-header-group">
            <tr>
              <th scope="col" className="px-3 pb-2.5 pt-3 text-left text-xs font-semibold text-[var(--text-secondary)]">Your words</th>
              <th scope="col" className="px-3 pb-2.5 pt-3 text-left text-xs font-semibold text-[var(--text-secondary)]">Used</th>
              <th scope="col" className="px-3 pb-2.5 pt-3 text-left text-xs font-semibold text-[var(--text-secondary)]">Better choices</th>
            </tr>
          </thead>
          <tbody className="block sm:table-row-group">
            {rows.map((r) => (
              <tr key={r.key} className="block border-t border-[var(--border-color)] py-4 first:border-t-0 sm:table-row sm:py-0">
                <td className="block px-0 py-0 align-top sm:table-cell sm:px-3 sm:py-3.5 sm:max-w-[340px]">
                  <p className="m-0 flex flex-wrap items-center gap-2 font-display text-lg font-extrabold leading-snug">
                    {r.label}
                    <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-sans text-[11px] font-semibold text-[var(--text-secondary)]">{r.kind}</span>
                  </p>
                  <p className="m-0 mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    {r.before}
                    <span className="font-semibold text-[var(--text-primary)] underline decoration-[#f59e0b] decoration-2 underline-offset-[3px]">{r.match}</span>
                    {r.after}
                  </p>
                </td>
                <td className="block px-0 pt-2 align-top font-mono text-sm tabular-nums text-[var(--text-secondary)] sm:table-cell sm:px-3 sm:pt-3.5">
                  <span className="sm:hidden">Used </span>{r.count}×
                </td>
                <td className="block px-0 pt-2.5 align-top sm:table-cell sm:px-3 sm:pt-3">
                  <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                    {r.better.map((b) => (
                      <li key={b} className="rounded-full bg-field-mint px-2.5 py-1 text-xs font-semibold leading-tight text-field-ink">{b}</li>
                    ))}
                  </ul>
                  {r.example && (
                    <div className="mt-2.5 rounded-[10px] bg-[var(--bg-subtle)] px-2.5 py-2 text-[13px] leading-relaxed text-[var(--text-primary)]">
                      <span className="mb-0.5 block text-xs font-semibold text-[var(--text-secondary)]">Better example</span>
                      &ldquo;{r.example}&rdquo;
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
