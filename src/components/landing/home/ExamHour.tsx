import { useEffect, useState } from 'react';
import awe from '@/assets/people/awe.svg';
import calm from '@/assets/people/calm.svg';
import concerned from '@/assets/people/concerned.svg';
import explaining from '@/assets/people/explaining.svg';
import smile from '@/assets/people/smile.svg';
import eyesclosed from '@/assets/people/eyesclosed.svg';
import cute from '@/assets/people/cute.svg';
import { FOCUS, H2, H3, LIFT } from './ui';

/*
 * "Know the screen before the test": the hour as something to drag through,
 * with the student's face at each point, then the two things worth trying
 * before the day, the screen's tools and its review page.
 */

/** minute, face, what the student thinks, what to do, why, the stage's colour, the jump button. */
type Phase = [number, number, string, string, string, string, string];

const READ: Phase = [0, 0, 'Two tasks. One clock.', 'Read both tasks.', 'Task 2 counts twice as much as Task 1. Know what both ask before you write.', 'bg-field-amber', 'Read'];
const CHECK: Phase = [55, 5, 'Read it once. Slowly.', 'Check your work.', 'Look for missing words, plurals and verb endings. Do not start a new idea.', 'bg-field-amber', 'Check'];
const TIME: Phase = [60, 6, 'That was one hour.', 'Time.', 'Now you know how 60 minutes feel. On exam day it will not be new.', 'bg-[var(--lime)]', 'Time'];

/** Which task comes first is the student's choice in the real test, so both orders are here. */
const PHASES: Record<1 | 2, Phase[]> = {
  1: [
    READ,
    [3, 1, 'Overview first.', 'Write Task 1.', 'Say the main trend first, then the numbers that matter. At least 150 words.', 'bg-field-mint', 'Write Task 1'],
    [18, 2, '18 minutes already?', 'Check and move on.', 'Fix verbs and spelling, then open Task 2, even if Task 1 is not perfect.', 'bg-field-amber', 'Move on'],
    [20, 3, 'What is my opinion?', 'Plan Task 2.', 'One opinion, two main ideas and one example for each.', 'bg-field-lilac', 'Plan'],
    [25, 4, 'One idea, one paragraph.', 'Write Task 2.', 'Start each paragraph with its idea, then explain it. At least 250 words.', 'bg-ds-primary-soft', 'Write Task 2'],
    CHECK,
    TIME,
  ],
  2: [
    READ,
    [3, 3, 'What is my opinion?', 'Plan Task 2.', 'One opinion, two main ideas and one example for each.', 'bg-field-lilac', 'Plan'],
    [8, 4, 'One idea, one paragraph.', 'Write Task 2.', 'Start each paragraph with its idea, then explain it. At least 250 words.', 'bg-ds-primary-soft', 'Write Task 2'],
    [38, 2, '38 minutes already?', 'Check and move on.', 'Fix verbs and spelling, then open Task 1, even if Task 2 is not perfect.', 'bg-field-amber', 'Move on'],
    [40, 1, 'Overview first.', 'Write Task 1.', 'Say the main trend first, then the numbers that matter. At least 150 words.', 'bg-field-mint', 'Write Task 1'],
    CHECK,
    TIME,
  ],
};

const FACES = [awe, calm, concerned, explaining, smile, eyesclosed, cute];

const ramp = (m: number, from: number, to: number, max: number) =>
  m < from ? 0 : m < to ? Math.round(((m - from) / (to - from)) * max) : max;

function Words({ label, words, of, bar, order }: { label: string; words: number; of: number; bar: string; order: string }) {
  return (
    <div className={order}>
      <p className="m-0 mb-1.5 flex justify-between gap-3 text-[15px]">
        <span>{label}</span>
        <span className="font-mono">{words} words</span>
      </p>
      <div className="h-2.5 overflow-hidden rounded-[5px] bg-[#33315a]">
        <div className={`h-full transition-[width] duration-200 ${bar}`} style={{ width: `${Math.min(100, (words / of) * 100)}%` }} />
      </div>
    </div>
  );
}

function Clock() {
  const [first, setFirst] = useState<1 | 2>(2);
  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setMinute((m) => Math.min(60, m + 1)), 170);
    return () => window.clearInterval(id);
  }, [playing]);
  useEffect(() => {
    if (minute >= 60) setPlaying(false);
  }, [minute]);

  const phases = PHASES[first];
  const phase = phases.reduce((found, p) => (minute >= p[0] ? p : found), phases[0]);
  const [, face, says, title, why, stage] = phase;
  const task2First = first === 2;
  const words1 = task2First ? ramp(minute, 40, 55, 170) : ramp(minute, 3, 18, 170);
  const words2 = task2First ? ramp(minute, 8, 38, 270) : ramp(minute, 25, 55, 270);
  const halves = task2First
    ? [{ flex: 40, label: 'Task 2, 40 min' }, { flex: 20, label: 'Task 1, 20 min' }]
    : [{ flex: 20, label: 'Task 1, 20 min' }, { flex: 40, label: 'Task 2, 40 min' }];
  const seek = (m: number) => { setPlaying(false); setMinute(m); };

  return (
    <div className="grid overflow-hidden rounded-[32px] bg-[#14132b] text-white lg:col-span-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] dark:ring-1 dark:ring-white/10">
      <div className={`flex min-w-0 flex-col items-center justify-end text-ds-ink transition-colors duration-300 ${stage}`}>
        <p aria-hidden="true" className="relative mx-5 mb-0 mt-7 rounded-[18px] bg-ds-surface px-5 py-3 text-center font-display text-[17px] font-extrabold tracking-[-0.01em] text-ds-ink after:absolute after:-bottom-[7px] after:left-1/2 after:-ml-2 after:size-4 after:rotate-45 after:rounded-[3px] after:bg-ds-surface after:content-[''] lg:text-[21px]">
          {says}
        </p>
        <div aria-hidden="true" className="relative mt-4 aspect-[1010/1140] w-[min(64%,250px)] lg:w-[min(92%,430px)]">
          {FACES.map((src, i) => (
            <img key={src} src={src} alt="" loading="lazy" decoding="async" className={`absolute inset-0 size-full object-contain object-bottom transition-opacity duration-200 ${face === i ? 'opacity-100' : 'opacity-0'}`} />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-[22px] p-[clamp(22px,3.4vw,44px)]">
        <div>
          <h3 className={`${H3} mb-1.5 text-white`}>The clock</h3>
          <p className="m-0 text-[#d5d3ee]">Drag through your 60 minutes and see what to do at each point.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
          <span className="text-[15px] text-[#d5d3ee]">Which do you write first?</span>
          <div role="group" aria-label="Which task you write first" className="inline-flex gap-1 rounded-xl bg-[#2a2850] p-1">
            {([2, 1] as const).map((n) => (
              <button key={n} type="button" aria-pressed={first === n} onClick={() => { seek(0); setFirst(n); }} className={`min-h-[38px] cursor-pointer rounded-[9px] border-0 px-3.5 font-[inherit] text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-[var(--lime)] ${first === n ? 'bg-[var(--lime)] text-[#14132b]' : 'bg-transparent text-white'}`}>
                Task {n} first
              </button>
            ))}
          </div>
        </div>
        <p className="m-0 flex flex-wrap items-baseline gap-3.5">
          <span className="font-mono text-[clamp(76px,9vw,128px)] font-semibold leading-[0.9] tracking-[-0.04em] tabular-nums">
            {String(60 - minute).padStart(2, '0')}:00
          </span>
          <span className="text-lg text-[#d5d3ee]">left</span>
        </p>
        <div aria-live="polite" className="min-h-[112px]">
          <strong className="block font-display text-[30px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[var(--lime)]">{title}</strong>
          <p className="m-0 mt-2 max-w-[520px] text-lg">{why}</p>
        </div>
        <div className="flex max-w-[520px] flex-col gap-3.5">
          <p className="m-0 text-sm text-[#b9b6e0]">Words you should have by now</p>
          <Words order={task2First ? 'order-2' : 'order-1'} label="Task 1, at least 150" words={words1} of={170} bar="bg-[#eef2ff]" />
          <Words order={task2First ? 'order-1' : 'order-2'} label="Task 2, at least 250" words={words2} of={270} bar="bg-[#dcd0ff]" />
        </div>
      </div>
      <div className="min-w-0 border-t border-[#2f2d55] px-[clamp(20px,3.4vw,44px)] pb-[clamp(22px,2.8vw,36px)] pt-1 lg:col-span-2">
        <div className="relative mt-2 h-16">
          <div aria-hidden="true" className="absolute inset-x-0 top-6 flex h-4 gap-[3px] overflow-hidden rounded-lg">
            <span style={{ flex: `${halves[0].flex} 1 0` }} className="bg-[#4b497c]" />
            <span style={{ flex: `${halves[1].flex} 1 0` }} className="bg-[#33315a]" />
          </div>
          <div aria-hidden="true" style={{ width: `calc(18px + (100% - 36px) * ${minute / 60})` }} className="absolute left-0 top-6 h-4 rounded-lg bg-[var(--lime)]" />
          <input
            type="range"
            min={0}
            max={60}
            step={1}
            value={minute}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Minute of the exam"
            aria-valuetext={`${60 - minute} minutes left. ${title}`}
            className="exam-range absolute left-0 top-2.5 h-11 w-full"
          />
        </div>
        <div aria-hidden="true" className="flex text-sm text-[#b9b6e0]">
          {halves.map((h) => <span key={h.label} style={{ flex: `${h.flex} 1 0` }}>{h.label}</span>)}
        </div>
        <div className="mt-[18px] flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            onClick={() => {
              if (!playing && minute >= 60) setMinute(0);
              setPlaying(!playing);
            }}
            className={`inline-flex min-h-[50px] cursor-pointer items-center gap-2.5 rounded-xl border-0 bg-[var(--lime)] px-[22px] font-[inherit] text-base font-bold text-[#14132b] ${LIFT} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white`}
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M6 3l15 9-15 9z'} /></svg>
            {playing ? 'Pause' : minute >= 60 ? 'Play again' : 'Play the hour'}
          </button>
          <div role="group" aria-label="Jump to" className="flex min-w-0 max-w-full gap-1.5 overflow-x-auto sm:flex-wrap">
            {phases.map((p) => (
              <button key={p[6]} type="button" aria-pressed={p === phase} onClick={() => seek(p[0])} className={`min-h-11 flex-none cursor-pointer whitespace-nowrap rounded-full border border-solid px-[13px] font-[inherit] text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-[var(--lime)] ${p === phase ? 'border-white bg-white text-[#14132b]' : 'border-[#4b497c] bg-transparent text-white'}`}>
                {p[6]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const PANEL = 'flex flex-col justify-between gap-6 rounded-[32px] p-[clamp(24px,3.4vw,44px)]';
const PAPER = 'rounded-[14px] bg-white p-[18px] font-[Arial,sans-serif] text-[#111111]';

function Tools() {
  const [marked, setMarked] = useState(false);
  const [size, setSize] = useState(18);
  // Marks itself shortly after it appears, so the highlighter is seen to work.
  useEffect(() => {
    const id = window.setTimeout(() => setMarked(true), 2500);
    return () => window.clearTimeout(id);
  }, []);
  const mark = (text: string) => (
    <span className={`bg-[linear-gradient(#ffe680,#ffe680)] bg-no-repeat transition-[background-size] duration-500 ${marked ? 'bg-[length:100%_100%]' : 'bg-[length:0%_100%]'}`}>{text}</span>
  );
  return (
    <div data-reveal className={`${PANEL} bg-field-lilac text-field-ink`}>
      <div>
        <h3 className={`${H3} mb-2`}>The tools</h3>
        <p className="m-0 max-w-[440px]">Highlight the question, change the text size, watch your word count.</p>
      </div>
      <div className={PAPER}>
        <div className="flex items-center justify-between gap-2 border-b border-[#d5d5d5] pb-2.5">
          <button type="button" aria-pressed={marked} onClick={() => setMarked((m) => !m)} className={`min-h-11 cursor-pointer rounded border border-[#8a8a8a] px-3.5 font-[inherit] text-sm font-bold text-[#111111] ${marked ? 'bg-[#ffe680]' : 'bg-white'} ${FOCUS}`}>
            Highlight
          </button>
          <div>
            {([[14, 'Small text', 15], [18, 'Medium text', 18], [24, 'Large text', 22]] as const).map(([label, name, px]) => (
              <button key={name} type="button" aria-label={name} aria-pressed={size === px} onClick={() => setSize(px)} style={{ fontSize: label }} className={`size-11 cursor-pointer border-0 bg-transparent font-[inherit] font-bold text-[#111111] ${FOCUS}`}>
                A
              </button>
            ))}
          </div>
        </div>
        <p style={{ fontSize: size }} className="m-0 mt-3.5 min-h-[104px] font-bold leading-[1.45]">
          In many cities, {mark('people are moving out of the centre')}. What are {mark('the reasons')} for this? Is it {mark('a positive or a negative')} change?
        </p>
        <p className="m-0 mt-3 border-t border-[#d5d5d5] pt-3 text-right text-sm font-bold">Words: 168</p>
      </div>
    </div>
  );
}

function Review() {
  return (
    <div data-reveal className={`${PANEL} bg-ds-primary-soft text-ds-ink`}>
      <div>
        <h3 className={`${H3} mb-2`}>The review page</h3>
        <p className="m-0">Check both answers before you submit.</p>
      </div>
      <div className={`${PAPER} text-base`}>
        <strong>Review your answers</strong>
        <dl className="m-0 mt-3">
          {[['Part 1', '168 words'], ['Part 2', '274 words'], ['Time left', '03:12']].map(([k, v]) => (
            <div key={k} className="flex justify-between border-t border-[#d5d5d5] py-3.5">
              <dt>{k}</dt>
              <dd className="m-0 font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        <div aria-hidden="true" className="mt-1 flex flex-wrap justify-end gap-2.5 text-sm font-bold">
          <span className="rounded-[3px] border border-[#a3a3a3] px-3.5 py-2.5">Back to my answers</span>
          <span className="rounded-[3px] border border-[#111111] bg-[#111111] px-[18px] py-2.5 text-white">Submit</span>
        </div>
      </div>
    </div>
  );
}

export function ExamHour() {
  return (
    <>
      <h2 id="screen-title" className={`${H2} mb-8`}>Know the screen before the test.</h2>
      <div className="grid gap-4 lg:grid-cols-[7fr_5fr]">
        <Clock />
        <Tools />
        <Review />
      </div>
    </>
  );
}
