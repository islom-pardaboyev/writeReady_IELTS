import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CircleCheck, Clock, Info, ListChecks, Tag, Timer, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Layout } from '@/components/layout/Layout';
import { AppShell } from '@/components/layout/AppShell';
import { LEVEL_SCALE, QUESTIONS } from '@/lib/levelTestQuestions';
import {
  TEST_LENGTH, TEST_MINUTES, clearProgress, clockOf, emptyAnswers, levelIndexOf, loadProgress,
  saveProgress, scoreOf, shuffledOrders, type Answers, type OptionOrders,
} from '@/lib/levelTest';

/**
 * The level test (/level-test): 40 multiple-choice grammar questions, from
 * A1 to C2, one at a time. The score gives a CEFR level. It is open to
 * everyone, signed in or not, and nothing is saved on the server.
 *
 * Laid out from design_handoff_writeready_app (Level Test.dc.html): an
 * indigo intro with the level ladder, one question per card, then the result.
 * The bank and the score bands are the owner's (src/lib/levelTestQuestions.ts).
 */

const RUNGS = LEVEL_SCALE.map((s) => s.code);

/** What each level usually means for IELTS Writing (the ladder and the result). A guide, never a score. */
const IELTS_RANGE: Record<string, string> = {
  A1: '2–3', A2: '3–4', B1: '4–5', 'B1+': '5–5.5', B2: '5.5–6.5', C1: '7–8', C2: '8.5–9',
};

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

const BTN_PRIMARY =
  'inline-flex h-[46px] cursor-pointer items-center justify-center rounded-[12px] border-0 bg-ds-primary px-[20px] font-[inherit] text-[15px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover hover:text-white hover:no-underline disabled:cursor-not-allowed disabled:bg-ds-send-off focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2';
const BTN_SECONDARY =
  'inline-flex h-[46px] cursor-pointer items-center justify-center rounded-[12px] border border-ds-border bg-ds-surface px-[20px] font-[inherit] text-[15px] font-semibold text-ds-ink-2 no-underline transition-colors hover:border-ds-border-hover hover:text-ds-ink-2 hover:no-underline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary';

function Note() {
  return (
    <p className="m-0 flex items-center gap-[8px] border-t border-ds-border-soft pt-[14px] text-[12px] text-ds-faint">
      <Info className="size-[16px] shrink-0" aria-hidden="true" />
      This test shows your English level. It is not an IELTS score.
    </p>
  );
}

/** The ladder in the indigo field: seven steps, taller as the level rises. */
function Ladder({ marked }: { marked?: number }) {
  return (
    <ol className="m-0 mt-[28px] grid h-[140px] list-none grid-cols-7 items-end gap-[6px] p-0" aria-label={`Levels ${RUNGS[0]} to ${RUNGS[RUNGS.length - 1]}`}>
      {RUNGS.map((code, i) => {
        const me = marked === i;
        return (
          <li
            key={code}
            aria-current={me ? 'step' : undefined}
            className={`rounded-t-[10px] px-[4px] py-[10px] text-center ${me ? 'bg-ds-lime text-[#14142B]' : 'bg-white/[0.16]'}`}
            style={{ height: `${34 + i * 11}%` }}
          >
            <div className="font-mono text-[13px] font-semibold">{code}</div>
            <div className={`mt-[2px] text-[11px] max-sm:hidden ${me ? 'text-[#14142B]/75' : 'text-[#D9D5FF]'}`}>IELTS {IELTS_RANGE[code]}</div>
          </li>
        );
      })}
    </ol>
  );
}

function Pill({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex h-[34px] items-center gap-[6px] rounded-full bg-ds-primary-soft px-[12px] text-[13px] font-bold text-ds-ai-suggest-text dark:text-ds-primary-text">
      {icon}
      {children}
    </li>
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
              <span aria-hidden="true" className="ml-1 inline-block w-14 border-b-2 border-ds-subtle align-baseline" />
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
      <div className="min-h-screen bg-ds-bg px-4 pb-[48px] pt-[24px] leading-[normal] text-ds-ink sm:p-[32px]">
        <div className="mx-auto max-w-[880px]">
          {view === 'start' && (
            <section className="overflow-hidden rounded-[20px] border border-ds-border bg-ds-surface">
              <div className="bg-ds-hero px-[36px] pt-[36px] text-white max-sm:px-[20px] max-sm:pt-[28px]">
                <p className="m-0 text-[13px] font-bold uppercase tracking-[0.06em] text-ds-lime">Free level test</p>
                <h1 ref={titleRef} tabIndex={-1} className="m-0 mt-[10px] font-display text-[40px] font-extrabold leading-[1.05] tracking-[-0.035em] outline-none max-sm:text-[32px]">
                  Find your English level in <em className="font-accent font-normal tracking-normal text-ds-lime">{TEST_MINUTES} minutes</em>
                </h1>
                <p className="m-0 mt-[12px] max-w-[560px] text-[16px] leading-[1.55] text-[#E6E3FF]">
                  Questions start easy and get harder. You get your CEFR level and what it usually means for IELTS Writing.
                </p>
                <Ladder />
              </div>
              <div className="flex flex-col gap-[18px] px-[36px] pb-[32px] pt-[28px] max-sm:px-[20px] max-sm:pb-[24px]">
                <ul className="m-0 flex list-none flex-wrap gap-[8px] p-0">
                  <Pill icon={<Tag className="size-[17px]" aria-hidden="true" />}>Free</Pill>
                  <Pill icon={<ListChecks className="size-[17px]" aria-hidden="true" />}>{TEST_LENGTH} questions</Pill>
                  <Pill icon={<Clock className="size-[17px]" aria-hidden="true" />}>About {TEST_MINUTES} minutes</Pill>
                </ul>
                <p lang="uz" className="m-0 text-[14px] text-ds-muted">
                  Ingliz tili darajangizni bepul aniqlang: {TEST_LENGTH} ta savol, taxminan {TEST_MINUTES} daqiqa.
                </p>
                <div className="flex flex-wrap items-center gap-[14px]">
                  {savedCount > 0 ? (
                    <>
                      <button type="button" className={`${BTN_PRIMARY} h-[48px] px-[28px]`} onClick={() => begin(false)}>
                        Continue ({savedCount} of {TEST_LENGTH} answered)
                      </button>
                      <button type="button" className={`${BTN_SECONDARY} h-[48px]`} onClick={() => begin(true)}>Start again</button>
                    </>
                  ) : (
                    <button type="button" className={`${BTN_PRIMARY} h-[48px] px-[28px]`} onClick={() => begin(true)}>Start the test</button>
                  )}
                  <span className="text-[13px] text-ds-subtle">You can leave and come back in this tab. Answers are kept.</span>
                </div>
                <Note />
              </div>
            </section>
          )}

          {view === 'question' && (
            <section className="mx-auto flex max-w-[720px] flex-col gap-[16px]">
              <div className="flex flex-wrap items-center justify-between gap-[12px]">
                <div className="text-[14px] text-ds-muted">
                  Question <b className="text-ds-ink">{index + 1}</b> of {TEST_LENGTH}
                </div>
                <div className="flex items-center gap-[12px]">
                  <span
                    role="timer"
                    aria-label={left >= 0 ? `${clockOf(left)} left` : `${clockOf(-left)} over the suggested time`}
                    className={`flex h-[32px] items-center gap-[6px] rounded-[8px] border px-[10px] font-mono text-[13px] font-semibold tabular-nums ${
                      left < 0
                        ? 'border-ds-warning-icon bg-ds-warning-bg text-ds-warning-text'
                        : left <= 120
                          ? 'border-ds-warning-icon bg-ds-surface text-ds-warning-text'
                          : 'border-ds-border bg-ds-surface text-ds-ink'
                    }`}
                  >
                    <Timer className="size-[17px] text-ds-subtle" aria-hidden="true" />
                    {left >= 0 ? clockOf(left) : `+${clockOf(-left)}`}
                  </span>
                  <span className="text-[13px] text-ds-muted">
                    Level <b className="font-mono text-ds-primary-text">{question.level}</b>
                  </span>
                  <button
                    type="button"
                    onClick={() => setView('start')}
                    aria-label="Leave the test. Your answers are kept in this tab."
                    title="Pause and exit"
                    className="grid size-[32px] cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-ds-subtle hover:bg-ds-nav-hover hover:text-ds-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                  >
                    <X className="size-[20px]" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="h-[6px] overflow-hidden rounded-full bg-ds-plan-track" role="progressbar" aria-label="Answered" aria-valuemin={0} aria-valuemax={TEST_LENGTH} aria-valuenow={answered}>
                <div className="h-full rounded-full bg-ds-primary transition-[width]" style={{ width: `${(answered / TEST_LENGTH) * 100}%` }} />
              </div>

              <fieldset className="m-0 flex min-w-0 flex-col gap-[14px] rounded-[16px] border border-ds-border bg-ds-surface p-[24px] max-sm:p-[18px]">
                <legend className="sr-only">Question {index + 1}</legend>
                <p className="m-0 text-[13px] font-semibold text-ds-subtle">Choose the correct answer.</p>
                <h1 ref={titleRef} tabIndex={-1} className="m-0 font-display text-[24px] font-extrabold leading-[1.3] tracking-[-0.02em] outline-none max-sm:text-[20px]">
                  <QuestionText text={question.question} />
                </h1>
                <div className="mt-[4px] flex flex-col gap-[8px]">
                  {shown.map((optionIndex, i) => (
                    <label
                      key={`${question.id}-${i}`}
                      className="group flex min-h-[54px] cursor-pointer items-center gap-[14px] rounded-[12px] border-[1.5px] border-ds-border bg-ds-surface px-[14px] py-[10px] text-[16px] text-ds-ink transition-colors hover:border-ds-primary has-[:checked]:border-ds-primary has-[:checked]:bg-ds-primary-tint has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ds-primary"
                    >
                      <input
                        type="radio"
                        name={`q-${question.id}`}
                        checked={chosen === optionIndex}
                        onChange={() => choose(optionIndex)}
                        className="peer sr-only"
                      />
                      <span className="grid size-[30px] shrink-0 place-items-center rounded-[8px] bg-ds-chip font-mono text-[13px] font-semibold text-ds-ink-2 peer-checked:bg-ds-primary peer-checked:text-white">
                        {'ABCD'[i]}
                      </span>
                      <span className="min-w-0">{question.options[optionIndex]}</span>
                    </label>
                  ))}
                </div>
                <div className="mt-[6px] flex gap-[8px]">
                  <button type="button" className={BTN_SECONDARY} onClick={() => setIndex(index - 1)} disabled={index === 0}>Back</button>
                  <button type="button" className={`${BTN_PRIMARY} flex-1`} onClick={next} disabled={chosen === null}>
                    {index === TEST_LENGTH - 1 ? 'Finish' : 'Next'}
                  </button>
                </div>
              </fieldset>
              <p className="sr-only" aria-live="polite">{answered} of {TEST_LENGTH} answered</p>
              <p className="m-0 text-center text-[12px] text-ds-faint max-md:hidden">
                Keys: <b>A–D</b> to answer · <b>Enter</b> next · <b>←</b> back
              </p>
            </section>
          )}

          {view === 'result' && (
            <section className="mx-auto flex max-w-[720px] flex-col gap-[20px] rounded-[20px] border border-ds-border bg-ds-surface p-[32px] max-sm:p-[20px]">
              <p className="m-0 flex items-center gap-[6px] text-[13px] font-bold text-ds-success-text">
                <CircleCheck className="size-[18px]" aria-hidden="true" />
                Test complete
              </p>
              <div className="flex flex-wrap items-end gap-[20px]">
                <div>
                  <div className="text-[13px] font-semibold text-ds-subtle">Your level</div>
                  <div className="font-mono text-[64px] font-semibold leading-none tracking-[-0.04em] text-ds-primary-text">{level.code}</div>
                </div>
                <div className="pb-[6px]">
                  <h1 ref={titleRef} tabIndex={-1} className="m-0 text-[18px] font-extrabold outline-none">{level.label}</h1>
                  <div className="text-[14px] text-ds-muted">
                    Usually means IELTS Writing <b className="text-ds-ink">{IELTS_RANGE[level.code]}</b>
                  </div>
                </div>
              </div>
              <p className="m-0 text-[15px] leading-[1.6] text-ds-muted">
                You answered <b className="font-mono text-ds-ink">{score}</b> of {TEST_LENGTH} questions correctly. {IELTS_GUIDE[level.code]}
              </p>
              <div className="flex flex-wrap gap-[8px]">
                {user ? (
                  <Link to="/writing/mock" className={BTN_PRIMARY}>Try a free mock exam</Link>
                ) : (
                  <Link to="/auth?mode=signup" className={BTN_PRIMARY}>Create a free account</Link>
                )}
                <button type="button" className={BTN_SECONDARY} onClick={() => begin(true)}>Take the test again</button>
              </div>
              <Note />
            </section>
          )}
        </div>
      </div>
    </Frame>
  );
}
