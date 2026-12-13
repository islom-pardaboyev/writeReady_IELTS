import { useState, type ReactNode } from 'react';
import { Check, ChevronRight, Coffee, FileText, Loader2, RotateCcw, Send, Timer, Zap, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TelegramWebApp } from '@/lib/telegramWebApp';
import { Html, TopicPicture } from './ui';
import type { TopicSummary } from './api';
import { fullNameOf, initialsOf, plainTitle, rightValueOf, splitPrompt, type Answered, type AppState, type Question } from './practice';

/**
 * Home of the Telegram Mini App (handoff "design_handoff_mini_app", screen 1):
 * who is signed in and the streak, this week, the daily question, the
 * Vocabulary topic to continue, My mistakes / Check an essay, and the
 * writing modes. All sizes and colours are the README's; colours are the
 * --ma-* tokens in src/index.css.
 */

type TgUser = NonNullable<NonNullable<TelegramWebApp['initDataUnsafe']>['user']>;

export type WriteMode = 'mock' | 'quick' | 'relax';


export interface HomeProps {
  state: AppState;
  tgUser: TgUser | undefined;
  /** The question in the card: today's, then the ones "Next question" brought. */
  question: Question | null;
  /** 1 for today's question, then 2, 3… for each "Next question". */
  questionNo: number;
  review: boolean;
  answered: Answered | null;
  onAnswer: (value: number) => void;
  onNext: () => void;
  nextLoading: boolean;
  error: string | null;
  /** The exam countdown card (ExamCard), under the greeting. */
  exam?: ReactNode;
  /** The Vocabulary topic to continue (or to start, when none is begun). */
  topic: { summary: TopicSummary; started: boolean } | null;
  onTopic: () => void;
  onMistakes: () => void;
  onCheckEssay: () => void;
  onMode: (mode: WriteMode) => void;
  /** The free AI report (or, before sign-in, the example report): one tappable card under the daily question. */
  reportCard?: { title: string; sub: string; ready: boolean; onPress: () => void };
}

const card = 'rounded-[20px] border border-[var(--ma-line)] bg-[var(--ma-surface)]';
const press = 'transition-colors active:bg-[var(--ma-raised)] focus-ring-ma';

export function HomeScreen(p: HomeProps) {
  return (
    <div className="mx-stagger flex flex-col gap-3.5">
      <Header state={p.state} tgUser={p.tgUser} />
      {p.exam}
      <WeekCard state={p.state} />
      <DailyCard {...p} />
      {p.error && (
        <p role="alert" className="rounded-[14px] bg-[var(--ma-err-bg)] px-3.5 py-3 text-[14px] leading-normal text-[var(--ma-err-text-2)]">
          {p.error}
        </p>
      )}
      {p.reportCard && <ReportCard {...p.reportCard} />}
      {p.topic && <ContinueCard topic={p.topic.summary} started={p.topic.started} onOpen={p.onTopic} />}
      <Shortcuts mistakes={p.state.mistakes + (p.state.ownMistakes ?? 0)} onMistakes={p.onMistakes} onCheckEssay={p.onCheckEssay} />
      <WriteToday onMode={p.onMode} />
    </div>
  );
}

// ── Header ───────────────────────────────────────────────────────────────────

/** "Good morning" by the phone's clock. */
function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** The student's Telegram photo, or their initials when they hide it or it will not load. */
export function Avatar({ user, name, size }: { user: TgUser | undefined; name: string; size: number }) {
  const [broken, setBroken] = useState(false);
  const box = 'shrink-0 rounded-full';
  if (user?.photo_url && !broken) {
    return (
      <img
        src={user.photo_url}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className={cn(box, 'object-cover')}
      />
    );
  }
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size === 44 ? 15 : Math.round(size / 3) }}
      className={cn(box, 'flex items-center justify-center bg-[var(--ma-soft)] font-bold text-[var(--ma-lilac)]')}
    >
      {initialsOf(name)}
    </span>
  );
}

function Header({ state, tgUser }: { state: AppState; tgUser: TgUser | undefined }) {
  const name = fullNameOf(tgUser, state.name);
  return (
    <div className="flex items-center gap-3">
      <Avatar user={tgUser} name={name} size={44} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[13px] text-[var(--ma-muted)]">{greeting()}</span>
        <h1 className="truncate text-[19px] font-bold text-[var(--ma-text)]">{name}</h1>
      </div>
      <p className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--ma-line)] bg-[var(--ma-raised)] px-[11px] py-[7px] text-[13px] font-semibold text-[var(--ma-text)]">
        <span aria-hidden className="size-2 rounded-full bg-[var(--ma-lime)]" />
        {state.streak > 0 ? `${state.streak}-day streak` : 'No streak yet'}
      </p>
    </div>
  );
}

// ── This week ────────────────────────────────────────────────────────────────

function WeekCard({ state }: { state: AppState }) {
  const { answered, right } = state.week;
  return (
    <section aria-label="This week" className="flex flex-col gap-3.5 rounded-[20px] bg-[#4b3cf0] p-4 text-white">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[14px] font-semibold">This week</span>
        <span className="text-[13px] text-[#dcd8ff]">
          <strong className="mx-mono font-semibold text-white">{answered}</strong> {answered === 1 ? 'question' : 'questions'}
          {answered > 0 && <> · <strong className="mx-mono font-semibold text-white">{right}</strong> right</>}
        </span>
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {state.days.map((d) => (
          <li key={d.label} className="flex flex-col items-center gap-1.5" aria-label={`${d.label}${d.today ? ', today' : ''}: ${d.answered ? 'done' : 'not done'}`}>
            <span
              aria-hidden
              className={cn(
                'box-border flex size-[34px] items-center justify-center rounded-full transition-colors duration-300',
                d.answered ? 'bg-white text-[#4b3cf0]' : d.today ? 'border-2 border-[#c8f03c]' : 'border-[1.5px] border-white/35',
              )}
            >
              {d.answered && <Check className="size-4" strokeWidth={3} />}
            </span>
            <span aria-hidden className={cn('text-[11px]', d.today ? 'font-bold text-white' : 'font-medium text-[#cfcaff]')}>{d.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ── Daily question ───────────────────────────────────────────────────────────

const LETTER_TONE = {
  idle: { row: 'border-[var(--ma-line)] bg-[var(--ma-raised)] text-[var(--ma-text)]', badge: 'bg-[var(--ma-line)] text-[var(--ma-lilac)]' },
  right: { row: 'border-[var(--ma-ok)] bg-[var(--ma-ok-bg)] text-[var(--ma-text)]', badge: 'bg-[var(--ma-ok)] text-[var(--ma-on-mark)]' },
  wrong: { row: 'border-[var(--ma-err)] bg-[var(--ma-err-bg)] text-[var(--ma-text)]', badge: 'bg-[var(--ma-err)] text-[var(--ma-on-mark)]' },
  dim: { row: 'border-[var(--ma-line)] bg-[var(--ma-raised)] text-[var(--ma-faint)]', badge: 'bg-[var(--ma-line)] text-[var(--ma-faint)]' },
} as const;

function DailyCard({ question, questionNo, review, answered, onAnswer, onNext, nextLoading }: HomeProps) {
  if (!question) {
    return (
      <section aria-label="Daily question" className={cn(card, 'flex flex-col gap-2 p-4')}>
        <span className="text-[16px] font-semibold text-[var(--ma-text)]">No question today</span>
        <span className="text-[14px] text-[var(--ma-muted)]">Come back tomorrow for a new one.</span>
      </section>
    );
  }
  const rightValue = rightValueOf(question);
  const { ask, text } = splitPrompt(question.prompt);
  const toneOf = (value: number): keyof typeof LETTER_TONE => {
    if (!answered) return 'idle';
    if (value === rightValue) return 'right';
    return value === answered.chosen ? 'wrong' : 'dim';
  };
  return (
    <section aria-label="Daily question" className={cn(card, 'flex flex-col gap-3.5 p-4')}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[var(--ma-soft)] px-[9px] py-[5px] text-[11px] font-bold uppercase tracking-[.06em] text-[var(--ma-lilac)]">
          {questionNo === 1 ? (review ? 'Review' : 'Daily') : 'One more'} · {plainTitle(question.title)}
        </span>
        <span className="mx-mono shrink-0 text-[12px] text-[var(--ma-muted)]">Question {questionNo}</span>
      </div>
      <div className="flex flex-col gap-2">
        {ask && <Html html={ask} className="whitespace-pre-line text-[14px] text-[var(--ma-muted)] [&_b]:font-semibold [&_b]:text-[var(--ma-text-2)]" />}
        <Html html={text} className="whitespace-pre-line text-pretty text-[18px] font-semibold leading-[1.4] text-[var(--ma-text)] [&_i]:not-italic" />
      </div>
      <div className="flex flex-col gap-2" role="group" aria-label="Answers">
        {question.options.map((o) => {
          const tone = toneOf(o.value);
          const t = LETTER_TONE[tone];
          return (
            <button
              key={o.letter}
              type="button"
              disabled={!!answered}
              aria-pressed={answered ? answered.chosen === o.value : undefined}
              onClick={() => onAnswer(o.value)}
              className={cn(
                'flex min-h-[52px] items-center gap-3 rounded-[14px] border-[1.5px] py-2 pr-3.5 pl-2.5 text-left text-[15px] transition-[background-color,border-color,color] duration-150',
                'focus-ring-ma',
                !answered && 'cursor-pointer active:border-[var(--ma-lilac-2)]',
                t.row,
              )}
            >
              <span aria-hidden className={cn('flex size-[30px] shrink-0 items-center justify-center rounded-full text-[13px] font-bold', t.badge)}>{o.letter}</span>
              <Html html={o.text} className="flex-1" />
              {tone === 'right' && <span className="text-[13px] font-semibold"><Check className="size-4" strokeWidth={3} aria-label="Right answer" /></span>}
              {tone === 'wrong' && <span className="text-[13px] font-semibold">Your answer</span>}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className="mx-rise flex flex-col gap-2.5">
          <div
            role="status"
            className={cn(
              'whitespace-pre-line rounded-[14px] px-3.5 py-3 text-[14px] leading-normal',
              answered.right ? 'bg-[var(--ma-ok-bg)] text-[var(--ma-ok-text-2)]' : 'bg-[var(--ma-err-bg)] text-[var(--ma-err-text-2)]',
            )}
          >
            <strong>{answered.right ? 'Correct!' : `Not quite. It’s ${question.rightLetter}.`}</strong> <Html html={question.explain} />
          </div>
          <button
            type="button"
            onClick={onNext}
            disabled={nextLoading}
            className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[var(--ma-btn)] text-[15px] font-bold text-white focus-ring-ma focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ma-surface)] disabled:opacity-70"
          >
            {nextLoading ? <><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Finding a question…</> : 'Next question →'}
          </button>
        </div>
      )}
    </section>
  );
}

// ── Continue · Vocabulary ────────────────────────────────────────────────────

function ContinueCard({ topic, started, onOpen }: { topic: TopicSummary; started: boolean; onOpen: () => void }) {
  const share = topic.words ? topic.learned / topic.words : 0;
  return (
    <button type="button" onClick={onOpen} className={cn(card, press, 'flex items-center gap-3 p-3.5 text-left text-[var(--ma-text)]')}>
      <TopicPicture name={topic.name} tint={topic.tint} image={topic.image} width={52} eager className="size-[52px] shrink-0 rounded-[14px]" letterClass="text-xl" />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[11px] font-bold uppercase tracking-[.06em] text-[var(--ma-lilac-2)]">{started ? 'Continue' : 'Start'} · Vocabulary</span>
        <span className="truncate text-[15px] font-semibold">{topic.name}</span>
        <span className="flex items-center gap-2">
          <span className="h-[5px] flex-1 overflow-hidden rounded-[3px] bg-[var(--ma-line)]">
            <span className="block h-full rounded-[3px] bg-[var(--ma-btn)] transition-[width] duration-300" style={{ width: `${Math.round(share * 100)}%` }} />
          </span>
          <span className="mx-mono text-[12px] text-[var(--ma-muted)]">{topic.learned}/{topic.words}</span>
        </span>
      </span>
      <ChevronRight className="size-[18px] shrink-0 text-[var(--ma-faint)]" aria-hidden />
    </button>
  );
}

// ── Free report · Example report ─────────────────────────────────────────────

function ReportCard({ title, sub, ready, onPress }: { title: string; sub: string; ready: boolean; onPress: () => void }) {
  return (
    <button type="button" onClick={onPress} className={cn(press, 'flex items-center gap-3 ma-card p-3.5 text-left text-[var(--ma-text)]')}>
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-[11px]', ready ? 'bg-[var(--ma-ok-bg)] text-[var(--ma-ok-text)]' : 'bg-[var(--ma-soft)] text-[var(--ma-lilac)]')}>
        <FileText className="size-[18px]" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{title}</span>
        <span className="text-[12px] text-[var(--ma-muted)]">{sub}</span>
      </span>
      <ChevronRight className="size-4 text-[var(--ma-faint)]" aria-hidden />
    </button>
  );
}

// ── My mistakes · Check an essay ─────────────────────────────────────────────

function Shortcuts({ mistakes, onMistakes, onCheckEssay }: { mistakes: number; onMistakes: () => void; onCheckEssay: () => void }) {
  const tile = cn(press, 'flex flex-col gap-2.5 ma-card p-3.5 text-left text-[var(--ma-text)]');
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button type="button" onClick={onMistakes} className={tile} aria-label={mistakes ? `My mistakes, ${mistakes} to fix` : 'My mistakes'}>
        <span className="flex w-full items-center justify-between">
          <span className="flex size-9 items-center justify-center rounded-[11px] bg-[var(--ma-err-bg)] text-[var(--ma-err-text)]">
            <RotateCcw className="size-[18px]" aria-hidden />
          </span>
          {mistakes > 0 && (
            <span aria-hidden className="box-border flex h-[22px] min-w-[22px] items-center justify-center rounded-[11px] bg-[var(--ma-err)] px-1.5 text-[12px] font-bold text-white">
              {mistakes}
            </span>
          )}
        </span>
        <span className="flex flex-col gap-0.5">
          <span className="text-[15px] font-bold">My mistakes</span>
          <span className="text-[12px] text-[var(--ma-muted)]">Review &amp; fix</span>
        </span>
      </button>
      <button type="button" onClick={onCheckEssay} className={tile}>
        <span className="flex size-9 items-center justify-center rounded-[11px] bg-[var(--ma-soft)] text-[var(--ma-lilac)]">
          <Send className="size-[17px]" aria-hidden />
        </span>
        <span className="flex flex-col gap-0.5">
          <span className="text-[15px] font-bold">Check an essay</span>
          <span className="text-[12px] text-[var(--ma-muted)]">Full report as a PDF</span>
        </span>
      </button>
    </div>
  );
}

// ── Write today ──────────────────────────────────────────────────────────────

/** The modes' colours in the design: Mock amber, Quick write green, Relax indigo. Icons are the site's (dashboard ModeCards). */
const HOME_MODES: { mode: WriteMode; name: string; sub: string; meta: string; Icon: LucideIcon; tile: string }[] = [
  { mode: 'mock', name: 'Mock exam', sub: 'Both tasks, like test day', meta: 'Free to write', Icon: Timer, tile: 'bg-[var(--ma-warn-bg)] text-[var(--ma-warn-text)]' },
  { mode: 'quick', name: 'Quick write', sub: 'One task. Start here', meta: 'Free', Icon: Zap, tile: 'bg-[var(--ma-ok-bg)] text-[var(--ma-ok-text)]' },
  { mode: 'relax', name: 'Relax', sub: 'Your own question, no clock', meta: 'Free', Icon: Coffee, tile: 'bg-[var(--ma-soft)] text-[var(--ma-lilac)]' },
];

function WriteToday({ onMode }: { onMode: (mode: WriteMode) => void }) {
  return (
    <section aria-labelledby="write-today" className="flex flex-col gap-2">
      <p id="write-today" className="pl-0.5 text-[13px] font-semibold text-[var(--ma-muted)]">Write today</p>
      <div className="overflow-hidden ma-card">
        {HOME_MODES.map(({ mode, name, sub, meta, Icon, tile }) => (
          <button
            key={mode}
            type="button"
            onClick={() => onMode(mode)}
            className="flex w-full items-center gap-3 border-b border-[var(--ma-divide)] px-3.5 py-[13px] text-left text-[var(--ma-text)] transition-colors active:bg-[var(--ma-raised)] focus-visible:bg-[var(--ma-raised)] focus-visible:outline-none"
          >
            <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-[11px]', tile)}>
              <Icon className="size-[17px]" aria-hidden />
            </span>
            <span className="flex flex-1 flex-col gap-px">
              <span className="text-[15px] font-semibold">{name}</span>
              <span className="text-[12px] text-[var(--ma-muted)]">{sub}</span>
            </span>
            <span className="mx-mono text-[12px] text-[var(--ma-muted)]">{meta}</span>
            <ChevronRight className="size-4 text-[var(--ma-faint)]" aria-hidden />
          </button>
        ))}
      </div>
    </section>
  );
}
