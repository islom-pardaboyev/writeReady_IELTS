import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Clock, Info, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Layout } from '@/components/layout/Layout';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { LEVEL_SCALE, QUESTIONS } from '@/lib/levelTestQuestions';
import {
  TEST_LENGTH, TEST_MINUTES, clearProgress, clockOf, emptyAnswers, levelIndexOf, loadProgress, questionLevelIndex,
  saveProgress, scoreOf, shuffledOrders, type Answers, type OptionOrders,
} from '@/lib/levelTest';

/**
 * The level test (/level-test): 40 multiple-choice grammar questions, from
 * A1 to C2, one at a time. The score gives a CEFR level. It is open to
 * everyone, signed in or not, and nothing is saved on the server.
 *
 * One colour card in a 560px column, like the join page: an indigo field with
 * the level ladder, then the question or the result below it. The ladder is
 * the one idea: the questions climb it, and the result shows where you
 * stopped. The bank and the score bands are the owner's
 * (src/lib/levelTestQuestions.ts).
 */

const BIG = 'h-12 w-full rounded-full text-base font-bold';
const RUNGS = LEVEL_SCALE.map((s) => s.code);

/** A rough guide from each level to IELTS Writing, shown on the result. Worded as "around", never as a score. */
const IELTS_GUIDE: Record<string, string> = {
  A1: 'IELTS Writing starts at around level B1. Keep building your English, then try a mock exam.',
  A2: 'IELTS Writing starts at around level B1. Keep building your English, then try a mock exam.',
  B1: 'Most B1 writers score around 4.0 to 5.0 on IELTS Writing.',
  'B1+': 'Most writers at this level score around 5.0 on IELTS Writing.',
  B2: 'Most B2 writers score around 5.5 to 6.5 on IELTS Writing.',
  C1: 'Most C1 writers score around 7.0 to 8.0 on IELTS Writing.',
  C2: 'Most C2 writers score around 8.5 to 9.0 on IELTS Writing.',
};

type View = 'start' | 'question' | 'result';

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-[var(--shadow-sm)]">
      {children}
    </div>
  );
}

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="mx-0.5 inline-block min-w-5 rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1.5 py-px text-center font-mono text-[0.6875rem] font-semibold text-[var(--text-primary)]">
      {children}
    </kbd>
  );
}

function Note() {
  return (
    <p className="mt-3.5 flex gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
      <Info size={16} className="mt-px shrink-0" aria-hidden="true" />
      <span>This test shows your English level. It is not an IELTS score.</span>
    </p>
  );
}

/** The big ladder in the indigo field: seven steps, taller as the level rises. */
function Ladder({ height, marked }: { height: number; marked?: number }) {
  return (
    <ol className="flex items-end gap-1.5" style={{ height }} aria-label={`Levels ${RUNGS[0]} to ${RUNGS[RUNGS.length - 1]}`}>
      {RUNGS.map((code, i) => {
        const me = marked === i;
        const done = marked !== undefined && i < marked;
        return (
          <li
            key={code}
            aria-current={me ? 'step' : undefined}
            className={[
              'relative flex flex-1 items-start justify-center rounded-t-xl rounded-b-md pt-2 font-mono text-xs font-semibold',
              me ? 'bg-white text-[#14132b]' : done ? 'bg-white/50 text-white' : 'bg-white/20 text-white',
            ].join(' ')}
            style={{ height: `${30 + (i * 70) / (RUNGS.length - 1)}%` }}
          >
            {me && (
              <span className="absolute -top-8 left-1/2 -translate-x-1/2 rounded-full bg-field-ink px-2.5 py-0.5 font-sans text-xs font-semibold text-[var(--bg-card)]">
                You
              </span>
            )}
            {code}
          </li>
        );
      })}
    </ol>
  );
}

/** The small ladder over a question: the levels done, the one the question is from, the rest. */
function MiniLadder({ now }: { now: number }) {
  return (
    <ol className="flex items-end gap-1.5" aria-label="Question level">
      {RUNGS.map((code, i) => (
        <li
          key={code}
          aria-current={i === now ? 'step' : undefined}
          className={[
            'flex flex-1 items-start justify-center rounded-[10px] pt-1.5 font-mono text-xs font-semibold',
            i < now ? 'bg-field-mint text-field-ink' : i === now ? 'bg-[var(--ink-blue-solid)] text-white' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
          ].join(' ')}
          style={{ height: 28 + i * 5 }}
        >
          {code}
        </li>
      ))}
    </ol>
  );
}

/** The question's words, with each blank drawn as a line (and read out as "blank"). */
function QuestionText({ text }: { text: string }) {
  const parts = text.split('___');
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (
            <>
              <span aria-hidden="true" className="ml-1 inline-block w-14 border-b-2 border-[var(--text-secondary)] align-baseline" />
              <span className="sr-only"> blank </span>
            </>
          )}
        </span>
      ))}
    </>
  );
}

export function LevelTestPage() {
  const { user } = useAuth();
  const Frame = user ? AppShell : Layout;

  const saved = useMemo(loadProgress, []);
  const savedCount = saved ? saved.answers.filter((a) => a !== null).length : 0;
  const [view, setView] = useState<View>('start');
  const [answers, setAnswers] = useState<Answers>(() => saved?.answers ?? emptyAnswers());
  // Where each question's options sit on screen; drawn again for every new attempt.
  const [orders, setOrders] = useState<OptionOrders>(() => saved?.orders ?? shuffledOrders());
  const [index, setIndex] = useState(saved?.index ?? 0);
  const [seconds, setSeconds] = useState(saved?.seconds ?? 0);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Keep a test in progress through a reload (this tab only).
  useEffect(() => {
    if (view === 'question') saveProgress({ answers, orders, index, seconds });
  }, [view, answers, orders, index, seconds]);

  // The clock runs only while a question is on screen. It counts from the
  // wall clock, so a throttled background tab does not lose time.
  useEffect(() => {
    if (view !== 'question') return;
    const startedAt = Date.now() - seconds * 1000;
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-anchor only when the view changes, not on every tick
  }, [view]);

  // A new screen: start reading from its heading.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [view, index]);

  const question = QUESTIONS[index];
  const chosen = answers[index];
  // Screen position i shows the bank's option shown[i]; an answer is kept as the bank's index.
  const shown = orders[index];
  const answered = answers.filter((a) => a !== null).length;
  const score = scoreOf(answers);
  const levelIndex = levelIndexOf(score);
  const level = LEVEL_SCALE[levelIndex];
  const left = TEST_MINUTES * 60 - seconds;

  const choose = (i: number) => setAnswers((prev) => prev.map((a, n) => (n === index ? i : a)));
  const next = () => {
    if (index < TEST_LENGTH - 1) {
      setIndex(index + 1);
    } else {
      clearProgress();
      setView('result');
    }
  };
  // Keyboard: 1-4 or A-D picks an answer, Enter or the right arrow goes on, the left arrow goes back.
  useEffect(() => {
    if (view !== 'question') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const onControl = !!target?.closest('button, a, select, textarea, input[type="text"], input[type="search"]');
      const pick = e.key.length === 1 ? Math.max('1234'.indexOf(e.key), 'abcd'.indexOf(e.key.toLowerCase())) : -1;
      if (pick >= 0 && pick < shown.length) {
        e.preventDefault();
        choose(shown[pick]);
      } else if ((e.key === 'Enter' && !onControl) || e.key === 'ArrowRight') {
        if (chosen === null) return;
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft' && index > 0) {
        e.preventDefault();
        setIndex(index - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- choose and next only read the current state this effect already lists
  }, [view, index, chosen, question, orders]);

  const begin = (fresh: boolean) => {
    if (fresh) {
      clearProgress();
      setAnswers(emptyAnswers());
      setOrders(shuffledOrders());
      setIndex(0);
      setSeconds(0);
    } else {
      // Continue at the first question without an answer.
      const firstOpen = answers.findIndex((a) => a === null);
      setIndex(firstOpen === -1 ? TEST_LENGTH - 1 : firstOpen);
    }
    setView('question');
  };

  return (
    <Frame>
      <div className={`mx-auto w-full px-4 pb-16 pt-6 sm:pt-10 ${view === 'question' ? 'max-w-[560px]' : 'max-w-[880px]'}`}>
        {view === 'start' && (
          <Card>
            <div className="bg-brand-600 px-5 pt-10 text-white sm:px-10 sm:pt-14">
              <h1 ref={titleRef} tabIndex={-1} className="m-0 max-w-[18ch] text-balance font-display text-[clamp(2.25rem,5vw,3.75rem)] font-extrabold leading-[1.04] tracking-[-0.04em] outline-none">
                Find your English level in <em className="font-accent inline-block text-[1.08em] text-[var(--lime)]">{TEST_MINUTES} minutes</em>
              </h1>
              <p className="m-0 mt-4 max-w-[52ch] text-[1.0625rem] leading-relaxed text-white/85">
                Questions start easy and get harder, from {RUNGS[0]} to {RUNGS[RUNGS.length - 1]}. You get your level and what it means for your IELTS writing.
              </p>
              <div className="mt-10 sm:mt-14">
                <Ladder height={200} />
              </div>
            </div>
            <div className="px-[18px] pb-[18px] pt-[22px] sm:px-10 sm:pb-10 sm:pt-8">
              <p lang="uz" className="m-0 text-sm leading-relaxed text-[var(--text-secondary)]">
                Ingliz tili darajangizni bepul aniqlang: {TEST_LENGTH} ta savol, taxminan {TEST_MINUTES} daqiqa.
              </p>
              <ul className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0 text-sm font-bold">
                {['Free', `${TEST_LENGTH} questions`, `About ${TEST_MINUTES} minutes`].map((c) => (
                  <li key={c} className="rounded-full bg-[var(--bg-subtle)] px-4 py-2 text-[var(--ink-blue)]">{c}</li>
                ))}
              </ul>
              <div className="mt-5 flex flex-col gap-2.5 sm:max-w-[420px]">
                {savedCount > 0 ? (
                  <>
                    <Button className={BIG} onClick={() => begin(false)}>
                      Continue ({savedCount} of {TEST_LENGTH} answered)
                    </Button>
                    <Button variant="outline" className={BIG} onClick={() => begin(true)}>Start again</Button>
                  </>
                ) : (
                  <Button className={BIG} onClick={() => begin(true)}>Start the test</Button>
                )}
              </div>
              <Note />
            </div>
          </Card>
        )}

        {view === 'question' && (
          <div>
            <div className="mb-2.5 flex items-center justify-between px-1 text-sm text-[var(--text-secondary)]">
              <span>
                Question <b className="font-mono text-[var(--text-primary)]">{index + 1}</b> of <span className="font-mono">{TEST_LENGTH}</span>
              </span>
              <span className="flex items-center gap-3">
                <span
                  role="timer"
                  aria-label={left >= 0 ? `${clockOf(left)} left` : `${clockOf(-left)} over the suggested time`}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono font-semibold tabular-nums',
                    left < 0
                      ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                      : left <= 120
                        ? 'border-amber-300 text-amber-800 dark:border-amber-500/40 dark:text-amber-300'
                        : 'border-[var(--border-color)] text-[var(--text-primary)]',
                  ].join(' ')}
                >
                  <Clock size={14} aria-hidden="true" />
                  {left >= 0 ? clockOf(left) : `+${clockOf(-left)}`}
                </span>
                <span>Now: <b className="font-mono text-[var(--text-primary)]">{question.level}</b></span>
                <button
                  type="button"
                  onClick={() => setView('start')}
                  aria-label="Leave the test. Your answers are kept in this tab."
                  title="Leave the test"
                  className="grid size-8 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </span>
            </div>
            <MiniLadder now={questionLevelIndex(question)} />

            <fieldset className="mt-3.5 overflow-hidden rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-[var(--shadow-sm)]">
              <legend className="sr-only">Question {index + 1}</legend>
              <div className="px-[18px] pb-5 pt-[18px]">
                <p className="mb-2 text-sm text-[var(--text-secondary)]">Choose the correct answer.</p>
                <h1 ref={titleRef} tabIndex={-1} className="font-display text-xl font-extrabold leading-snug tracking-[-0.01em] outline-none">
                  <QuestionText text={question.question} />
                </h1>
              </div>
              <div className="flex flex-col gap-2.5 px-3.5 pb-3.5">
                {shown.map((optionIndex, i) => (
                  <label
                    key={`${question.id}-${i}`}
                    className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3.5 py-3 text-base transition-colors has-[:checked]:border-[var(--ink-blue)] has-[:checked]:bg-[var(--accent)] has-[:checked]:font-semibold has-[:checked]:text-[var(--accent-foreground)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)] hover:bg-[var(--bg-subtle)] has-[:checked]:hover:bg-[var(--accent)] motion-reduce:transition-none"
                  >
                    <input
                      type="radio"
                      name={`q-${question.id}`}
                      checked={chosen === optionIndex}
                      onChange={() => choose(optionIndex)}
                      className="peer sr-only"
                    />
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--bg-subtle)] text-sm font-bold peer-checked:bg-[var(--ink-blue-solid)] peer-checked:text-white">
                      {'ABCD'[i]}
                    </span>
                    <span className="min-w-0">{question.options[optionIndex]}</span>
                  </label>
                ))}
              </div>
              <div className="flex gap-2.5 px-3.5 pb-4">
                <Button
                  variant="outline"
                  className="h-12 w-28 shrink-0 rounded-full text-base font-bold"
                  onClick={() => setIndex(index - 1)}
                  disabled={index === 0}
                >
                  Back
                </Button>
                <Button className="h-12 flex-1 rounded-full text-base font-bold" onClick={next} disabled={chosen === null}>
                  {index === TEST_LENGTH - 1 ? 'See my level' : 'Next'}
                </Button>
              </div>
            </fieldset>
            <p className="mt-3 text-center text-xs text-[var(--text-secondary)]" aria-live="polite">
              <span className="font-mono">{answered}</span> of <span className="font-mono">{TEST_LENGTH}</span> answered
            </p>
            <p className="mt-2 hidden text-center text-xs text-[var(--text-secondary)] md:block">
              Press <Key>A</Key>–<Key>D</Key> or <Key>1</Key>–<Key>4</Key> to answer, <Key>Enter</Key> for next, <Key>←</Key> to go back
            </p>
          </div>
        )}

        {view === 'result' && (
          <Card>
            <div className="bg-brand-600 px-5 pb-5 pt-8 text-white sm:px-10 sm:pb-8 sm:pt-12">
              <p className="m-0 font-display text-xl font-extrabold tracking-[-0.01em]">You reached</p>
              <p className="m-0 mt-2 font-mono text-[clamp(5rem,16vw,8.5rem)] font-semibold leading-none tracking-[-0.06em] text-[var(--lime)]">{level.code}</p>
              <div className="mt-14">
                <Ladder height={200} marked={levelIndex} />
              </div>
            </div>
            <div className="px-[18px] pb-[18px] pt-[22px] sm:px-10 sm:pb-10 sm:pt-8">
              <h1 ref={titleRef} tabIndex={-1} className="m-0 font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.1] tracking-[-0.03em] outline-none">
                {level.label}
              </h1>
              <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
                You answered <b className="font-mono font-semibold text-[var(--text-primary)]">{score}</b> of <span className="font-mono">{TEST_LENGTH}</span> questions correctly.
              </p>
              <div className="mt-5 rounded-2xl bg-[var(--bg-subtle)] px-5 py-4">
                <p className="m-0 font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">What {level.code} means for IELTS</p>
                <p className="m-0 mt-1.5 text-[0.9375rem] leading-relaxed text-[var(--text-primary)]">{IELTS_GUIDE[level.code]}</p>
              </div>
              <div className="mt-5 flex flex-col gap-2.5 sm:max-w-[420px]">
                {user ? (
                  <Button asChild className={BIG}><Link to="/writing/mock">Try a free mock exam</Link></Button>
                ) : (
                  <Button asChild className={BIG}><Link to="/auth?mode=signup">Create a free account</Link></Button>
                )}
                <Button variant="outline" className={BIG} onClick={() => begin(true)}>Take the test again</Button>
              </div>
              <Note />
            </div>
          </Card>
        )}
      </div>
    </Frame>
  );
}
