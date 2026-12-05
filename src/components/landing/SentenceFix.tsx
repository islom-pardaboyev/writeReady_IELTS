import { useId, useState } from 'react';
import { SAMPLE_FEEDBACK } from '@/components/report/sampleReport';

/**
 * One sentence of the sample report on the home page, with a three-stop slider:
 * the student's sentence (what goes wrong underlined), what changed (struck-out
 * and added words), and the corrected sentence. The sentences and the English
 * notes come from the made-up essay on /sample-report; the Uzbek notes are
 * written for this card.
 */

const PICKS = [
  {
    label: 'Grammar',
    i: 5,
    uz: 'Egalik uchun “there” emas, “their” kerak: ularning darslari. “Pay money” ortiqcha: to‘lov haqida gap ketayotgani tushunarli.',
  },
  {
    label: 'Word choice',
    i: 0,
    uz: '“Hot topic” og‘zaki ibora. Akademik yozuvda betaraf ibora kerak: “a widely debated issue”, ya’ni keng muhokama qilinadigan masala.',
  },
  {
    label: 'Coherence',
    i: 6,
    uz: '“Many students” juda keng umumlashtirish. “Some” deb yumshatilsa, misol ishonarliroq bo‘ladi.',
  },
] as const;

const STOPS = ['Your sentence', 'What changed', 'Corrected'] as const;
/** The same stops, short enough to sit side by side on a phone. */
const SHORT = ['Yours', 'Changes', 'Fixed'] as const;

type Piece = { kind: 'same' | 'del' | 'ins'; text: string };

/** A word-level diff (longest common subsequence), with neighbouring words of one kind joined. */
function diffWords(from: string, to: string): Piece[] {
  const a = from.split(' ');
  const b = to.split(' ');
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let x = a.length - 1; x >= 0; x--)
    for (let y = b.length - 1; y >= 0; y--) lcs[x][y] = a[x] === b[y] ? lcs[x + 1][y + 1] + 1 : Math.max(lcs[x + 1][y], lcs[x][y + 1]);
  const out: Piece[] = [];
  const push = (kind: Piece['kind'], word: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += ` ${word}`;
    else out.push({ kind, text: word });
  };
  let x = 0;
  let y = 0;
  while (x < a.length && y < b.length) {
    if (a[x] === b[y]) { push('same', a[x]); x++; y++; }
    else if (lcs[x + 1][y] >= lcs[x][y + 1]) push('del', a[x++]);
    else push('ins', b[y++]);
  }
  while (x < a.length) push('del', a[x++]);
  while (y < b.length) push('ins', b[y++]);
  return out;
}

const SENTENCES = PICKS.map((p) => {
  const s = SAMPLE_FEEDBACK.sentenceAnalysis![p.i];
  return { ...p, why: s.feedback, pieces: diffWords(s.sentence, s.improved) };
});

export function SentenceFix() {
  const [pick, setPick] = useState(0);
  const [stop, setStop] = useState(1);
  const sliderId = useId();
  const s = SENTENCES[pick];

  return (
    <div className="relative rounded-[22px] bg-ds-surface p-[clamp(20px,3vw,28px)] text-ds-ink shadow-[0_26px_50px_-28px_rgb(20_19_43/0.55)] dark:ring-1 dark:ring-white/10">
      <div role="group" aria-label="Mistake type" className="mb-5 flex flex-wrap items-center gap-1.5">
        {SENTENCES.map((x, n) => (
          <button
            key={x.label}
            type="button"
            aria-pressed={n === pick}
            onClick={() => setPick(n)}
            className={`cursor-pointer rounded-full border-0 px-3 py-1.5 text-[12.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary ${
              n === pick ? 'bg-field-lilac text-field-ink' : 'bg-ds-chip text-ds-muted hover:text-ds-ink'
            }`}
          >
            {x.label}
          </button>
        ))}
        <span className="ml-auto font-mono text-[12.5px] font-bold text-ds-muted">sentence {s.i + 1}</span>
      </div>

      <p aria-live="polite" className="m-0 min-h-[5.25em] text-[clamp(17px,1.6vw,20px)] leading-[1.75] text-ds-ink-2">
        {s.pieces.map((p, n) => {
          const sp = n > 0 ? ' ' : '';
          if (p.kind === 'same') return sp + p.text;
          if (p.kind === 'del') {
            if (stop === 2) return null;
            return (
              <span key={n}>
                {sp}
                {stop === 0 ? (
                  <span className="underline decoration-ds-danger decoration-wavy decoration-[1.5px] underline-offset-[5px]">{p.text}</span>
                ) : (
                  <del className="rounded bg-ds-danger-bg px-[3px] text-ds-danger-text decoration-2">{p.text}</del>
                )}
              </span>
            );
          }
          if (stop === 0) return null;
          return (
            <span key={n}>
              {sp}
              <ins
                className={`rounded px-[3px] font-semibold text-ds-success-text no-underline ${stop === 1 ? 'bg-ds-success-bg' : 'bg-transparent px-0'}`}
              >
                {p.text}
              </ins>
            </span>
          );
        })}
      </p>

      <div className="my-5">
        <label htmlFor={sliderId} className="sr-only">
          Show the sentence as
        </label>
        <div className="relative h-[26px]">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[linear-gradient(90deg,var(--ds-danger),var(--ds-chip)_50%,var(--ds-success))] opacity-55"
          />
          <input
            id={sliderId}
            type="range"
            min={0}
            max={2}
            step={1}
            value={stop}
            aria-valuetext={STOPS[stop]}
            onChange={(e) => setStop(Number(e.target.value))}
            className="relative m-0 h-[26px] w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-none [&::-moz-range-thumb]:size-[18px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-4 [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-ds-surface [&::-moz-range-thumb]:bg-ds-ink [&::-webkit-slider-thumb]:size-[26px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-4 [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-ds-surface [&::-webkit-slider-thumb]:bg-ds-ink [&::-webkit-slider-thumb]:shadow-[0_2px_8px_rgb(20_20_43/0.3)] focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-ds-primary"
          />
        </div>
        <div aria-hidden="true" className="mt-2 flex justify-between gap-3 text-[12.5px] font-bold">
          {STOPS.map((label, n) => (
            <button
              key={label}
              type="button"
              tabIndex={-1}
              onClick={() => setStop(n)}
              className={`cursor-pointer border-0 bg-transparent p-0 font-bold ${n === stop ? 'text-ds-ink' : 'text-ds-muted hover:text-ds-ink'}`}
            >
              <span className="max-sm:hidden">{label}</span>
              <span className="sm:hidden">{SHORT[n]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-3">
        <p className="m-0 rounded-[14px] bg-ds-panel px-4 py-3.5 text-sm leading-[1.55] text-ds-ink-2" lang="uz">
          <span className="mb-1 block text-[11.5px] font-extrabold tracking-[0.06em] text-ds-muted uppercase">O‘zbekcha</span>
          {s.uz}
        </p>
        <p className="m-0 rounded-[14px] bg-ds-panel px-4 py-3.5 text-sm leading-[1.55] text-ds-ink-2">
          <span className="mb-1 block text-[11.5px] font-extrabold tracking-[0.06em] text-ds-muted uppercase">English</span>
          {s.why}
        </p>
      </div>
    </div>
  );
}
