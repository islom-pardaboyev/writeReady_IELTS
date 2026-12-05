import { Lock } from 'lucide-react';
import { Link } from 'react-router';
import { CARD, FOCUS, OUTLINE_BTN, SectionHead } from './ui';
import type { QuizItem } from './model';

export interface WordCheck {
  loading?: boolean;
  ok?: boolean;
  msg?: string;
}

export interface PracticeWord {
  word: string;
  uz: string;
  example: string;
}

function SummaryTile({ letter, label, value, tone }: { letter: string; label: string; value: string; tone: 'primary' | 'success' }) {
  return (
    <div className={`${CARD} flex items-center gap-3.5 px-5 py-[18px]`}>
      <span
        aria-hidden
        className={`flex size-10 items-center justify-center rounded-[12px] font-mono font-semibold ${
          tone === 'primary' ? 'bg-ds-primary-soft text-ds-primary-deep' : 'bg-ds-success-bg text-ds-success-text'
        }`}
      >
        {letter}
      </span>
      <div className="flex flex-col gap-0.5">
        <span className="text-[13px] text-ds-muted">{label}</span>
        <span className="text-[16px] font-semibold text-ds-ink">{value}</span>
      </div>
    </div>
  );
}

export function PracticeTab({
  quiz, answers, onAnswer, onResetQuiz,
  words, sent, onSent, checks, onCheck, canCheck, ex, onToggleEx,
}: {
  quiz: QuizItem[];
  answers: Record<number, number>;
  onAnswer: (q: number, option: number) => void;
  onResetQuiz: () => void;
  words: PracticeWord[];
  sent: Record<number, string>;
  onSent: (i: number, text: string) => void;
  checks: Record<number, WordCheck | null>;
  onCheck: (i: number) => void;
  /** False on a free report: checking a sentence with AI comes with paid and bonus reports. */
  canCheck: boolean;
  ex: Record<number, boolean>;
  onToggleEx: (i: number) => void;
}) {
  const right = quiz.filter((q, i) => answers[i] === q.ans).length;
  const used = words.filter((_, i) => checks[i]?.ok).length;

  return (
    <div id="fr-panel-practice" role="tabpanel" aria-labelledby="fr-tab-practice" className="flex flex-col gap-5">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-4">
        <SummaryTile letter="A" label="Quick quiz" value={`${right} / ${quiz.length} correct`} tone="primary" />
        <SummaryTile letter="B" label="New words used" value={`${used} / ${words.length} words`} tone="success" />
      </div>

      <section aria-labelledby="fr-quiz" className={`${CARD} flex flex-col gap-[18px] p-6`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-[1_1_260px]">
            <SectionHead
              id="fr-quiz"
              eyebrow="Part A"
              title="Quick quiz: your mistakes"
              sub={quiz.length ? `${quiz.length} question${quiz.length === 1 ? '' : 's'} built from errors in this essay.` : 'No mistakes in this essay to build a quiz from.'}
            />
          </div>
          {quiz.length > 0 && (
            <button type="button" onClick={onResetQuiz} className={`${OUTLINE_BTN} h-[34px] px-3 text-[13px] font-normal`}>Try again</button>
          )}
        </div>
        {quiz.map((q, qi) => {
          const a = answers[qi];
          const answered = a !== undefined && a !== null;
          const isRight = a === q.ans;
          return (
            <div key={qi} className="flex flex-col gap-2.5 border-t border-ds-border-soft pt-4">
              <div className="text-[15px] leading-[1.5] text-ds-ink">
                <span className="mr-2 font-mono text-ds-faint">{String(qi + 1).padStart(2, '0')}</span>
                {q.q}
              </div>
              <div role="group" aria-label={`Question ${qi + 1} answers`} className="flex flex-wrap gap-2">
                {q.opts.map((label, oi) => {
                  const isAns = oi === q.ans;
                  const isPick = oi === a;
                  const look = !answered
                    ? 'border-ds-input-border bg-ds-surface text-ds-ink-2 hover:bg-ds-panel cursor-pointer'
                    : isAns
                      ? 'border-ds-success bg-ds-success-bg text-ds-success-text'
                      : isPick
                        ? 'border-ds-danger bg-ds-danger-bg text-ds-danger-text'
                        : 'border-ds-input-border bg-ds-surface text-ds-faint';
                  return (
                    <button
                      key={oi}
                      type="button"
                      aria-pressed={isPick}
                      aria-disabled={answered}
                      title={label}
                      onClick={() => { if (!answered) onAnswer(qi, oi); }}
                      className={`h-10 max-w-full truncate whitespace-nowrap rounded-[10px] border px-4 font-[inherit] text-[15px] font-medium transition-colors ${answered ? 'cursor-default' : ''} ${FOCUS} ${look}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              {answered && (
                <div role="status" className={`text-[14px] ${isRight ? 'text-ds-success-text' : 'text-ds-danger-text'}`}>
                  {isRight ? 'Correct. ' : 'Not quite. '}{q.why}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section aria-labelledby="fr-words" className={`${CARD} flex flex-col gap-[18px] p-6`}>
        <SectionHead
          id="fr-words"
          eyebrow="Part B"
          eyebrowClass="text-ds-success-text"
          title="Use new words in your own sentence"
          sub="Writing a word once helps you remember it. AI checks your sentence and suggests a fix."
        />
        {words.length === 0 && <p className="m-0 border-t border-ds-border-soft pt-4 text-[14px] text-ds-muted">No new words in this report.</p>}
        {words.map((w, i) => {
          const c = checks[i];
          const val = sent[i] ?? '';
          const empty = !val.trim();
          const loading = !!c?.loading;
          const result = c && !c.loading ? c : null;
          const exOpen = !!ex[i];
          return (
            <div key={i} className="flex flex-col gap-2.5 border-t border-ds-border-soft pt-[18px]">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="font-display text-[18px] font-bold text-ds-ink">{w.word}</span>
                <span className="text-[14px] text-ds-muted" lang="uz">{w.uz}</span>
                {result && (
                  <span
                    className={`ml-auto rounded-[6px] px-2 py-[3px] text-[12px] font-semibold ${
                      result.ok ? 'bg-ds-success-bg text-ds-success-text' : 'bg-ds-warning-bg text-ds-warning-text'
                    }`}
                  >
                    {result.ok ? '✓ Done' : 'Try again'}
                  </span>
                )}
              </div>
              <textarea
                rows={2}
                name={`practice-word-${i}`}
                autoComplete="off"
                aria-label={`A sentence using ${w.word}`}
                placeholder={`Write a sentence using "${w.word}"…`}
                value={val}
                onChange={(e) => onSent(i, e.target.value)}
                className="box-border min-h-16 w-full resize-y rounded-[10px] border border-ds-input-border bg-ds-thead px-3.5 py-3 font-sans text-[15px] leading-[1.5] text-ds-ink outline-none transition-[border-color,box-shadow,background-color] placeholder:text-ds-faint focus:border-ds-primary focus:bg-ds-surface focus:shadow-[0_0_0_3px_var(--ds-primary-soft)]"
              />
              {result?.msg && (
                <div
                  role="status"
                  className={`rounded-[10px] px-3 py-2.5 text-[14px] leading-[1.5] ${
                    result.ok ? 'bg-ds-success-bg text-ds-success-text' : 'bg-ds-warning-bg text-ds-warning-ink'
                  }`}
                >
                  {result.msg}
                </div>
              )}
              {exOpen && (
                <div className="rounded-[10px] bg-ds-primary-tint px-3 py-2.5 text-[14px] leading-[1.5] text-ds-ink-2">
                  <strong className="text-ds-primary-deep">Example:</strong> {w.example}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onCheck(i)}
                  disabled={!canCheck || empty || loading}
                  className={`flex h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[10px] border-0 px-4 font-[inherit] text-[14px] font-semibold transition-colors ${FOCUS} ${
                    !canCheck || empty ? 'cursor-not-allowed bg-ds-track text-ds-faint' : 'bg-ds-primary text-white hover:bg-ds-primary-hover'
                  } ${loading ? 'cursor-not-allowed opacity-70' : canCheck && !empty ? 'cursor-pointer' : ''}`}
                >
                  {!canCheck && <Lock className="size-3.5" aria-hidden="true" />}
                  {loading ? 'Checking…' : 'Check with AI'}
                </button>
                {!canCheck && (
                  <Link to="/pricing" className={`rounded text-[13px] font-semibold text-ds-primary hover:underline ${FOCUS}`}>
                    Comes with paid plans
                  </Link>
                )}
                {w.example && (
                  <button
                    type="button"
                    onClick={() => onToggleEx(i)}
                    aria-expanded={exOpen}
                    className={`cursor-pointer rounded border-0 bg-transparent p-0 font-[inherit] text-[14px] font-semibold text-ds-primary hover:underline ${FOCUS}`}
                  >
                    {exOpen ? 'Hide example' : 'Show example'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
