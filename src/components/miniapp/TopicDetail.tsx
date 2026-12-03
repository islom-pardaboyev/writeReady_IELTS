import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Check, ChevronDown, ChevronLeft, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { call, errorText, wordKey, type TopicView } from './api';
import { ArticleBody } from './Article';
import { Collapse, Feedback, TopicPicture } from './ui';
import { answerHaptic } from './practice';

/**
 * A topic in the Telegram Mini App (handoff "design_handoff_mini_app", screen 4):
 * a 180px picture with a round back button, the name, how many words are
 * learned and four tabs (Words · Article · Exercises · Exam). The sticky bottom
 * button changes with the tab. Every tab shares the frame below; only the
 * content changes.
 */

export type TopicTab = 'words' | 'article' | 'exercises' | 'exam';

export interface Cta {
  label: string;
  disabled?: boolean;
  onPress?: () => void;
}

/** The picture, back button, name, progress, tabs and the sticky button. */
export function TopicFrame({
  topic,
  active,
  onTab,
  onBack,
  cta,
  children,
}: {
  topic: TopicView;
  active: TopicTab;
  onTab: (tab: TopicTab) => void;
  onBack: () => void;
  cta: Cta | null;
  children: ReactNode;
}) {
  const learned = topic.learned.length;
  const total = topic.words.length;
  const tabs: { value: TopicTab; label: string }[] = [
    { value: 'words', label: 'Words' },
    ...(topic.article ? [{ value: 'article' as const, label: 'Article' }] : []),
    { value: 'exercises', label: 'Exercises' },
    { value: 'exam', label: 'Exam' },
  ];

  return (
    <div className="relative mx-auto w-full max-w-[480px]">
      <div className="relative">
        <TopicPicture
          name={topic.name}
          tint={topic.tint}
          image={topic.image}
          width={480}
          eager
          className="-mt-[var(--tg-top,0px)] h-[calc(180px+var(--tg-top,0px))] w-full"
          letterClass="text-7xl"
        />
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="absolute top-3 left-3 flex size-[38px] items-center justify-center rounded-full bg-[rgba(15,15,26,.75)] text-[#ececf5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
      </div>

      <div
        className={cn(
          'relative -mt-5 flex flex-col gap-4 rounded-t-[22px] bg-[var(--ma-bg)] px-[18px] pt-[18px]',
          cta ? 'pb-[calc(92px+var(--tg-bottom,0px))]' : 'pb-[calc(24px+var(--tg-bottom,0px))]',
        )}
      >
        <div className="flex flex-col gap-2.5">
          <h1 className="text-[24px] font-extrabold leading-[1.2] tracking-[-.02em] text-[var(--ma-text)]">{topic.name}</h1>
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-[3px] bg-[var(--ma-line)]" role="progressbar" aria-label="Words learned" aria-valuemin={0} aria-valuemax={total} aria-valuenow={learned}>
              <div className="h-full rounded-[3px] bg-[var(--ma-btn)] transition-[width] duration-300" style={{ width: `${total ? (learned / total) * 100 : 0}%` }} />
            </div>
            <span className="shrink-0 text-[13px] text-[var(--ma-text-2)]">
              <span className="mx-mono font-semibold text-[var(--ma-text)]">{learned}</span> / {total} learned
            </span>
          </div>
        </div>

        <div role="tablist" aria-label="Topic" className="grid gap-1 rounded-[14px] border border-[var(--ma-line)] bg-[var(--ma-surface)] p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t, i) => {
            const on = t.value === active;
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => !on && onTab(t.value)}
                className={cn(
                  'flex h-[38px] items-center justify-center gap-1.5 rounded-[10px] text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]',
                  on ? 'bg-[var(--ma-line)] font-bold text-[var(--ma-text)]' : 'font-semibold text-[var(--ma-muted)]',
                )}
              >
                <span aria-hidden className={cn('mx-mono text-[10px]', on ? 'text-[var(--ma-lilac)]' : 'text-[var(--ma-faint)]')}>{i + 1}</span>
                {t.label}
              </button>
            );
          })}
        </div>

        {children}
      </div>

      {cta && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-[var(--ma-tabbar-line)] bg-[var(--ma-bg)] px-4 pt-3 pb-[calc(18px+var(--tg-bottom,0px))]">
          <div className="mx-auto w-full max-w-[480px]">
            <button
              type="button"
              disabled={cta.disabled || !cta.onPress}
              onClick={cta.onPress}
              className={cn(
                'flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ma-bg)]',
                cta.disabled || !cta.onPress ? 'bg-[var(--ma-line)] text-[var(--ma-faint)]' : 'bg-[var(--ma-btn)] text-white active:opacity-90',
              )}
            >
              {cta.label}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The example with the word in brackets set in bold lilac: "Overfishing has [depleted] stocks." */
function ExampleLine({ text }: { text: string }) {
  const m = /^(.*?)\[(.+?)\](.*)$/s.exec(text);
  if (!m) return <>“{text}”</>;
  return (
    <>
      “{m[1]}
      <strong className="font-bold not-italic text-[var(--ma-lilac)]">{m[2]}</strong>
      {m[3]}”
    </>
  );
}

// ── Words ────────────────────────────────────────────────────────────────────

export function TopicScreen({
  topic,
  initData,
  onLearned,
  onTab,
  onBack,
}: {
  topic: TopicView;
  initData: string;
  onLearned: (learned: string[]) => void;
  onTab: (tab: TopicTab) => void;
  onBack: () => void;
}) {
  // One word is open at a time; the first starts open.
  const [open, setOpen] = useState<string | null>(() => topic.words[0]?.word ?? null);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const learned = new Set(topic.learned);

  const toggleLearned = async (index: number) => {
    const word = topic.words[index].word;
    const key = wordKey(word);
    const next = !learned.has(key);
    setSaving(key);
    setError(null);
    // Shown at once; put back if the server says no.
    onLearned(next ? [...topic.learned, key] : topic.learned.filter((k) => k !== key));
    // Marking a word as learned opens the next one.
    if (next && index + 1 < topic.words.length) setOpen(topic.words[index + 1].word);
    try {
      const r = await call<{ learned: string[] }>({ action: 'vocab-learn', initData, topic: topic.id, word, learned: next });
      onLearned(r.learned);
    } catch (e) {
      onLearned(topic.learned);
      setError(errorText(e));
    } finally {
      setSaving(null);
    }
  };

  return (
    <TopicFrame topic={topic} active="words" onTab={onTab} onBack={onBack} cta={{ label: 'Practise these words', onPress: () => onTab('exercises') }}>
      {error && <p role="alert" className="text-[13px] text-[var(--ma-err-text)]">{error}</p>}

      <ul className="mx-stagger flex flex-col gap-2.5">
        {topic.words.map((w, i) => {
          const isOpen = open === w.word;
          const key = wordKey(w.word);
          const known = learned.has(key);
          const panel = `word-${i}`;
          return (
            <li
              key={w.word}
              className={cn(
                'overflow-hidden rounded-[18px] border bg-[var(--ma-surface)] transition-colors duration-200',
                isOpen ? 'border-[var(--ma-lilac-2)]' : 'border-[var(--ma-line)]',
              )}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panel}
                onClick={() => setOpen(isOpen ? null : w.word)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] text-[12px] font-extrabold',
                    known ? 'border-[var(--ma-ok)] bg-[var(--ma-ok)] text-[var(--ma-on-mark)]' : 'border-[var(--ma-faint)] text-transparent',
                  )}
                >
                  {known && <Check className="size-3.5" strokeWidth={3.5} />}
                </span>
                <span className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span className="text-[17px] font-bold text-[var(--ma-text)]">{w.word}</span>
                  <span className="mx-mono text-[12px] text-[var(--ma-faint)]">{w.pos}</span>
                </span>
                <ChevronDown
                  className={cn('size-[18px] shrink-0 text-[var(--ma-muted)] transition-transform duration-200 motion-reduce:transition-none', isOpen && 'rotate-180')}
                  aria-hidden
                />
              </button>
              <Collapse open={isOpen} id={panel}>
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <p className="text-[15px] leading-normal text-[var(--ma-text)]">{w.meaning}</p>
                  {w.uz && (
                    <p className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ma-lilac)]">
                      <span className="mx-mono rounded bg-[var(--ma-soft)] px-1.5 py-0.5 text-[10px]">UZ</span>
                      {w.uz}
                    </p>
                  )}
                  <p className="rounded-[14px] bg-[var(--ma-soft)] px-3.5 py-3 text-[15px] italic leading-normal text-[var(--ma-body-2)]">
                    <ExampleLine text={w.example} />
                  </p>
                  {w.warning && (
                    <div className="flex items-start gap-2.5 rounded-[14px] bg-[var(--ma-warn-bg)] px-3.5 py-3 text-[14px] leading-normal text-[var(--ma-warn-text)]">
                      <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--ma-warn)] text-[12px] font-extrabold text-[var(--ma-on-mark)]">!</span>
                      <span>{w.warning}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={saving === key}
                    onClick={() => toggleLearned(i)}
                    className={cn(
                      'flex h-11 items-center justify-center gap-2 rounded-xl text-[14px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)] disabled:opacity-60',
                      known ? 'border border-[var(--ma-ok-line)] bg-[var(--ma-ok-bg)] text-[var(--ma-ok-text)]' : 'bg-[var(--ma-btn)] text-white',
                    )}
                  >
                    {saving === key && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
                    {known ? '✓ Learned' : 'Mark as learned'}
                  </button>
                </div>
              </Collapse>
            </li>
          );
        })}
      </ul>
    </TopicFrame>
  );
}

// ── Article ──────────────────────────────────────────────────────────────────

export function ArticleScreen({
  topic,
  article,
  onTab,
  onBack,
}: {
  topic: TopicView;
  article: NonNullable<TopicView['article']>;
  onTab: (tab: TopicTab) => void;
  onBack: () => void;
}) {
  return (
    <TopicFrame topic={topic} active="article" onTab={onTab} onBack={onBack} cta={null}>
      <ArticleBody topic={topic} article={article} />
      <button
        type="button"
        onClick={() => onTab('exercises')}
        className="flex h-[46px] items-center justify-center rounded-[14px] border border-[var(--ma-line)] text-[14px] font-bold text-[var(--ma-lilac)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
      >
        Next: Exercises →
      </button>
    </TopicFrame>
  );
}

// ── Exercises ────────────────────────────────────────────────────────────────

type ChipState = 'idle' | 'right' | 'wrong' | 'dim';

const CHIP: Record<ChipState, string> = {
  idle: 'border-[var(--ma-line)] bg-[var(--ma-raised)] text-[var(--ma-text)]',
  right: 'border-[var(--ma-ok)] bg-[var(--ma-ok-bg)] text-[var(--ma-ok-text-2)]',
  wrong: 'border-[var(--ma-err)] bg-[var(--ma-err-bg)] text-[var(--ma-err-text-2)]',
  dim: 'border-[var(--ma-line)] bg-transparent text-[var(--ma-faint)]',
};

/**
 * The Exercises tab: the gap-fill questions on one screen with option chips and
 * a score line, then the story with its drop-down blanks. The sticky button
 * waits for every question, then opens the exam.
 */
export function ExercisesScreen({
  topic,
  onTab,
  onBack,
}: {
  topic: TopicView;
  onTab: (tab: TopicTab) => void;
  onBack: () => void;
}) {
  const [picked, setPicked] = useState<(number | null)[]>(() => topic.abc.map(() => null));
  const total = topic.abc.length;
  const answered = picked.filter((p) => p !== null).length;
  const right = topic.abc.filter((q, i) => picked[i] === q.answer).length;

  const choose = (i: number, option: number) => {
    if (picked[i] !== null) return;
    answerHaptic(option === topic.abc[i].answer);
    setPicked((p) => p.map((v, j) => (j === i ? option : v)));
  };

  const cta: Cta = answered < total
    ? { label: `Answer all ${total} to continue`, disabled: true }
    : { label: 'Take the exam →', onPress: () => onTab('exam') };

  return (
    <TopicFrame topic={topic} active="exercises" onTab={onTab} onBack={onBack} cta={cta}>
      <p className="text-[13px] text-[var(--ma-muted)]">
        {answered ? `${right} of ${total} correct` : 'Choose the right word for each gap.'}
      </p>

      {total === 0 && <p className="py-6 text-center text-[14px] text-[var(--ma-muted)]">No questions for this topic yet.</p>}

      {topic.abc.map((q, i) => {
        const p = picked[i];
        const done = p !== null;
        const ok = p === q.answer;
        const stateOf = (o: number): ChipState => {
          if (!done) return 'idle';
          if (o === q.answer) return 'right';
          return o === p ? 'wrong' : 'dim';
        };
        return (
          <section key={i} className="mx-rise flex flex-col gap-3 rounded-[18px] border border-[var(--ma-line)] bg-[var(--ma-surface)] p-4">
            <p className="text-[15px] font-semibold leading-[1.45] text-[var(--ma-text)]">
              <span aria-hidden className="mx-mono mr-1.5 text-[12px] text-[var(--ma-faint)]">{String(i + 1).padStart(2, '0')}</span>
              {q.sentence.split('___').map((part, k, all) => (
                <span key={k}>
                  {part}
                  {k < all.length - 1 && (
                    <span
                      className={cn(
                        'mx-1 inline-block min-w-16 border-b-2 text-center font-bold',
                        !done ? 'border-[var(--ma-faint)] text-[var(--ma-faint)]' : ok ? 'border-[var(--ma-ok)] text-[var(--ma-ok-text)]' : 'border-[var(--ma-err)] text-[var(--ma-err-text)]',
                      )}
                    >
                      {done ? q.options[p] : '___'}
                    </span>
                  )}
                </span>
              ))}
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label={`Question ${i + 1}`}>
              {q.options.map((o, oi) => (
                <button
                  key={o}
                  type="button"
                  disabled={done}
                  aria-pressed={p === oi}
                  onClick={() => choose(i, oi)}
                  className={cn(
                    'h-10 whitespace-nowrap rounded-xl border-[1.5px] px-3.5 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]',
                    !done && 'cursor-pointer active:border-[var(--ma-lilac-2)]',
                    CHIP[stateOf(oi)],
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
            {done && <Feedback ok={ok} title={ok ? 'Correct!' : 'Not quite'}>{ok ? q.explain : `The answer is “${q.options[q.answer]}”. ${q.explain}`}</Feedback>}
          </section>
        );
      })}

      {topic.stories.length > 0 && <StoryBlock key={topic.id} topic={topic} />}
    </TopicFrame>
  );
}

/** The story with drop-down blanks, under the questions. Its own check button. */
function StoryBlock({ topic }: { topic: TopicView }) {
  const [storyIndex, setStoryIndex] = useState(0);
  const story = topic.stories[storyIndex];
  const [answers, setAnswers] = useState<string[]>(() => (story ? story.blanks.map(() => '') : []));
  const [checked, setChecked] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const blanks = story?.blanks.length ?? 0;
  const filled = answers.filter(Boolean).length;
  const correct = story ? answers.filter((a, i) => a === story.blanks[i].options[story.blanks[i].answer]).length : 0;
  const allRight = checked && correct === blanks;

  const press = () => {
    if (!story) return;
    if (allRight) {
      const nextStory = (storyIndex + 1) % topic.stories.length;
      setStoryIndex(nextStory);
      setAnswers(topic.stories[nextStory].blanks.map(() => ''));
      setChecked(false);
    } else if (filled === blanks) {
      setChecked(true);
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }
  };

  if (!story) return null;
  const label = allRight ? (topic.stories.length > 1 ? 'Next story' : 'Try again') : filled < blanks ? `Fill ${blanks - filled} more` : 'Check answers';

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11px] font-bold tracking-[.06em] text-[var(--ma-subtle)]">STORY</p>
      <section className="flex flex-col gap-3 rounded-[18px] border border-[var(--ma-line)] bg-[var(--ma-surface)] p-4">
        <h2 className="text-[17px] font-bold text-[var(--ma-text)]">{story.title}</h2>
        <p className="text-[16px] leading-[2.1] text-[var(--ma-body)]">
          {story.text.split('{}').map((part, i, all) => {
            if (i === all.length - 1) return <span key={i}>{part}</span>;
            const b = story.blanks[i];
            const v = answers[i];
            const ok = v === b.options[b.answer];
            const tone = !v
              ? 'border-[var(--ma-faint)] bg-[var(--ma-raised)] text-[var(--ma-muted)]'
              : checked
                ? ok
                  ? 'border-[var(--ma-ok)] bg-[var(--ma-ok-bg)] text-[var(--ma-ok-text-2)]'
                  : 'border-[var(--ma-err)] bg-[var(--ma-err-bg)] text-[var(--ma-err-text-2)]'
                : 'border-[var(--ma-btn)] bg-[var(--ma-soft)] text-[var(--ma-lilac)]';
            return (
              <span key={i}>
                {part}
                <select
                  value={v}
                  aria-label={`Blank ${i + 1}`}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAnswers((a) => a.map((x, j) => (j === i ? val : x)));
                    setChecked(false);
                  }}
                  className={cn('cursor-pointer rounded-lg border-[1.5px] border-dashed px-1 py-0.5 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]', tone)}
                >
                  <option value="">choose…</option>
                  {b.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </span>
            );
          })}
        </p>
        <p className="text-[12px] text-[var(--ma-subtle)]">Tap a dashed word to open the list</p>
      </section>
      {checked && (
        <div ref={feedbackRef}>
          <Feedback ok={allRight} title={allRight ? `${blanks} / ${blanks} — great reading!` : `${correct} / ${blanks} correct`}>
            {allRight ? 'All words used in the right context.' : 'Red words don’t fit the sentence. Change them and check again.'}
          </Feedback>
        </div>
      )}
      <button
        type="button"
        disabled={!allRight && filled < blanks}
        onClick={press}
        className="flex h-[46px] items-center justify-center rounded-[14px] border border-[var(--ma-line)] text-[14px] font-bold text-[var(--ma-lilac)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
      >
        {label}
      </button>
    </div>
  );
}

// ── Exam ─────────────────────────────────────────────────────────────────────

/** The Exam tab: the topic's writing prompts, each opened in Mock or Practice mode. */
export function ExamScreen({
  topic,
  initData,
  signedIn,
  onTab,
  onBack,
}: {
  topic: TopicView;
  initData: string;
  signedIn: boolean;
  onTab: (tab: TopicTab) => void;
  onBack: () => void;
}) {
  const navigate = useNavigate();
  const [opening, setOpening] = useState<string | null>(null);

  const open = async (e: TopicView['exam'][number], mode: 'mock' | 'practice') => {
    setOpening(`${e.id}:${mode}`);
    // Only for the "Tried" label: never stops the question from opening.
    await call({ action: 'vocab-exam', initData, topic: topic.id, exam: e.id }).catch(() => undefined);
    navigate(`/writing/${mode === 'mock' ? 'quick' : 'relax'}?task=${e.task}&text=${encodeURIComponent(e.text)}`);
  };

  return (
    <TopicFrame topic={topic} active="exam" onTab={onTab} onBack={onBack} cta={null}>
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] font-extrabold tracking-[-.02em] text-[var(--ma-text)]">Exam questions</h2>
        <p className="text-[14px] leading-normal text-[var(--ma-muted)]">Real exam prompts on this topic. Train in Mock or Practice mode.</p>
      </div>

      {!signedIn && topic.exam.length > 0 && (
        <p className="rounded-[14px] bg-[var(--ma-soft)] px-3.5 py-3 text-[13px] leading-normal text-[var(--ma-body-2)]">
          Mock and Practice open on the WriteReady website. Connect your account on the home screen first.
        </p>
      )}

      {topic.exam.length === 0 ? (
        <p className="rounded-[18px] border border-[var(--ma-line)] bg-[var(--ma-surface)] p-6 text-center text-[14px] text-[var(--ma-muted)]">
          No exam questions for this topic yet.
        </p>
      ) : (
        <ul className="mx-stagger flex flex-col gap-3">
          {topic.exam.map((e) => (
            <li key={e.id} className="flex flex-col gap-3 rounded-[18px] border border-[var(--ma-line)] bg-[var(--ma-surface)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[var(--ma-ok-bg)] px-2.5 py-[5px] text-[11px] font-bold uppercase tracking-[.06em] text-[var(--ma-ok-text)]">Writing task {e.task}</span>
                <span className={cn('text-[13px] font-bold', e.opened ? 'text-[var(--ma-ok-text)]' : 'text-[var(--ma-lilac)]')}>{e.opened ? 'Tried' : 'New'}</span>
              </div>
              <p className="whitespace-pre-line text-[15px] font-semibold leading-normal text-[var(--ma-text)]">{e.text}</p>
              {e.hint && <p className="text-[13px] leading-normal text-[var(--ma-muted)]">Hint: {e.hint}</p>}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!signedIn || !!opening || !e.mock}
                  onClick={() => open(e, 'mock')}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ma-btn)] text-[14px] font-bold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
                >
                  {opening === `${e.id}:mock` ? <><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Opening…</> : 'Mock mode'}
                </button>
                <button
                  type="button"
                  disabled={!signedIn || !!opening || !e.practice}
                  onClick={() => open(e, 'practice')}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl border-[1.5px] border-[var(--ma-lilac-2)] text-[14px] font-bold text-[var(--ma-lilac)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
                >
                  {opening === `${e.id}:practice` ? <><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Opening…</> : 'Practice mode'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </TopicFrame>
  );
}
