import { useEffect, useMemo, useState } from 'react';
import { DrawCheck } from '@/components/motion/DrawCheck';
import { Timer } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LEVEL_SCALE, QUESTIONS } from '@/lib/levelTestQuestions';
import {
  IELTS_GUIDE, IELTS_RANGE, TEST_LENGTH, TEST_MINUTES, clearProgress, clockOf, emptyAnswers, levelIndexOf, loadProgress,
  saveProgress, scoreOf, shuffledOrders, type Answers, type OptionOrders,
} from '@/lib/levelTest';
import { OptionRow, OutlineButton, PrimaryButton } from './ui';
import { ToolHeader } from './ToolHeader';

/**
 * The level test as a Mini App screen: the site's 40 grammar questions
 * (A1 to C2), one at a time, then the CEFR level and what it usually means for
 * IELTS Writing. Same bank, scoring and in-tab progress as /level-test
 * (src/lib/levelTest.ts); nothing is sent to the server.
 */

type View = 'start' | 'question' | 'result';

/** The question's words with each blank drawn as a line. */
function QuestionText({ text }: { text: string }) {
  const parts = text.split('___');
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (
            <>
              <span aria-hidden className="mx-1 inline-block w-12 border-b-2 border-[var(--ma-faint)] align-baseline" />
              <span className="sr-only"> blank </span>
            </>
          )}
        </span>
      ))}
    </>
  );
}

export function LevelTestScreen({ onBack, onWrite }: { onBack: () => void; onWrite: () => void }) {
  const saved = useMemo(loadProgress, []);
  const savedCount = saved ? saved.answers.filter((a) => a !== null).length : 0;
  const [view, setView] = useState<View>('start');
  const [answers, setAnswers] = useState<Answers>(() => saved?.answers ?? emptyAnswers());
  const [orders, setOrders] = useState<OptionOrders>(() => saved?.orders ?? shuffledOrders());
  const [index, setIndex] = useState(saved?.index ?? 0);
  const [seconds, setSeconds] = useState(saved?.seconds ?? 0);

  // A test in progress survives a reload (this tab only).
  useEffect(() => {
    if (view === 'question') saveProgress({ answers, orders, index, seconds });
  }, [view, answers, orders, index, seconds]);

  // The clock runs only while a question is on screen, counted from the wall clock.
  useEffect(() => {
    if (view !== 'question') return;
    const startedAt = Date.now() - seconds * 1000;
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-anchor only when the view changes, not on every tick
  }, [view]);

  const question = QUESTIONS[index];
  const chosen = answers[index];
  const shown = orders[index];
  const answered = answers.filter((a) => a !== null).length;
  const score = scoreOf(answers);
  const level = LEVEL_SCALE[levelIndexOf(score)];
  const left = TEST_MINUTES * 60 - seconds;

  const next = () => {
    if (index < TEST_LENGTH - 1) {
      setIndex(index + 1);
    } else {
      clearProgress();
      setView('result');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const begin = (fresh: boolean) => {
    if (fresh) {
      clearProgress();
      setAnswers(emptyAnswers());
      setOrders(shuffledOrders());
      setIndex(0);
      setSeconds(0);
    } else {
      const firstOpen = answers.findIndex((a) => a === null);
      setIndex(firstOpen === -1 ? TEST_LENGTH - 1 : firstOpen);
    }
    setView('question');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  if (view === 'question') {
    return (
      <div className="flex flex-col gap-4">
        <ToolHeader title="Level test" onBack={onBack} />
        <div className="flex items-center justify-between text-[14px] text-[var(--ma-muted)]">
          <span>Question <b className="text-[var(--ma-text)]">{index + 1}</b> of {TEST_LENGTH}</span>
          <span
            role="timer"
            aria-label={left >= 0 ? `${clockOf(left)} left` : `${clockOf(-left)} over the suggested time`}
            className={cn('mx-mono flex items-center gap-1.5 text-[13px] font-semibold tabular-nums', left <= 120 ? 'text-[var(--ma-warn-text)]' : 'text-[var(--ma-text)]')}
          >
            <Timer className="size-4 text-[var(--ma-faint)]" aria-hidden />
            {left >= 0 ? clockOf(left) : `+${clockOf(-left)}`}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--ma-raised)]" role="progressbar" aria-label="Answered" aria-valuemin={0} aria-valuemax={TEST_LENGTH} aria-valuenow={answered}>
          <div className="h-full rounded-full bg-[var(--ma-btn)] transition-[width]" style={{ width: `${(answered / TEST_LENGTH) * 100}%` }} />
        </div>

        <div className="flex flex-col gap-3 ma-card p-4">
          <p className="text-[12px] font-semibold text-[var(--ma-faint)]">Choose the correct answer.</p>
          <h2 className="text-[20px] font-bold leading-[1.35] text-[var(--ma-text)]"><QuestionText text={question.question} /></h2>
          <div className="mt-1 flex flex-col gap-2">
            {shown.map((optionIndex, i) => (
              <OptionRow
                key={`${question.id}-${i}`}
                letter={'ABCD'[i]}
                size="lg"
                state={chosen === optionIndex ? 'pick' : 'idle'}
                onClick={() => setAnswers((prev) => prev.map((a, n) => (n === index ? optionIndex : a)))}
              >
                {question.options[optionIndex]}
              </OptionRow>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <OutlineButton className="w-28" disabled={index === 0} onClick={() => setIndex(index - 1)}>Back</OutlineButton>
          <PrimaryButton disabled={chosen === null} onClick={next}>{index === TEST_LENGTH - 1 ? 'Finish' : 'Next'}</PrimaryButton>
        </div>
      </div>
    );
  }

  if (view === 'result') {
    return (
      <div className="mx-stagger flex flex-col gap-4">
        <ToolHeader title="Level test" onBack={onBack} />
        <div className="flex flex-col gap-4 ma-card p-5">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--ma-ok-text)]"><DrawCheck className="size-[18px]" /> Test complete</p>
          <div className="flex items-end gap-4">
            <div>
              <div className="text-[12px] font-semibold text-[var(--ma-faint)]">Your level</div>
              <div className="mx-mono text-[60px] font-semibold leading-none text-[var(--ma-lilac)]">{level.code}</div>
            </div>
            <div className="pb-1.5">
              <div className="text-[17px] font-extrabold text-[var(--ma-text)]">{level.label}</div>
              <div className="text-[13px] text-[var(--ma-muted)]">Usually means IELTS Writing <b className="text-[var(--ma-text)]">{IELTS_RANGE[level.code]}</b></div>
            </div>
          </div>
          <p className="text-[14px] leading-relaxed text-[var(--ma-muted)]">
            You answered <b className="mx-mono text-[var(--ma-text)]">{score}</b> of {TEST_LENGTH} correctly. {IELTS_GUIDE[level.code]}
          </p>
          <p className="border-t border-[var(--ma-divide)] pt-3 text-[12px] text-[var(--ma-faint)]">This test shows your English level. It is not an IELTS score.</p>
        </div>
        <PrimaryButton onClick={onWrite}>Write an essay</PrimaryButton>
        <OutlineButton onClick={() => begin(true)}>Take the test again</OutlineButton>
      </div>
    );
  }

  return (
    <div className="mx-stagger flex flex-col gap-4">
      <ToolHeader title="Level test" onBack={onBack} />
      <div className="flex flex-col gap-3 rounded-[20px] bg-[var(--ma-btn)] p-5 text-white">
        <p className="text-[12px] font-bold uppercase tracking-[.06em] text-white/70">Free level test</p>
        <h2 className="text-[26px] font-extrabold leading-[1.1]">Find your English level in {TEST_MINUTES} minutes</h2>
        <p className="text-[14px] leading-normal text-white/80">Questions start easy and get harder. You get your CEFR level and what it usually means for IELTS Writing.</p>
        <p className="text-[13px] text-white/70">{TEST_LENGTH} questions · about {TEST_MINUTES} minutes · free</p>
      </div>
      <p lang="uz" className="text-[13px] text-[var(--ma-muted)]">Ingliz tili darajangizni bepul aniqlang: {TEST_LENGTH} ta savol, taxminan {TEST_MINUTES} daqiqa.</p>
      {savedCount > 0 ? (
        <>
          <PrimaryButton onClick={() => begin(false)}>Continue ({savedCount} of {TEST_LENGTH} answered)</PrimaryButton>
          <OutlineButton onClick={() => begin(true)}>Start again</OutlineButton>
        </>
      ) : (
        <PrimaryButton onClick={() => begin(true)}>Start the test</PrimaryButton>
      )}
    </div>
  );
}
