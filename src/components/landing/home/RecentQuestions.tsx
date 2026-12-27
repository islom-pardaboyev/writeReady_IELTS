import { useState } from 'react';
import { Link } from 'react-router';
import { REPORTS_URL } from '@/lib/links';
import { useRecentExams, type City, type ExamTask } from '@/lib/recentExams';
import { reportsTypeLabel } from '@/lib/reportsQuestions';
import { CITY_POINTS, MAP, OUTLINE } from './uzMap';
import { BTN, FOCUS, H2, external } from './ui';

/*
 * "Asked in recent exams": the reported questions by city, on a map of
 * Uzbekistan. Each dot and chip is a city; the panel shows the newest exam
 * reported there, with a button that opens those two questions on the exam
 * screen. Exams reported from outside the country are named under the map.
 */

type Which = 'both' | 'task1' | 'task2';

const PROVIDERS: Record<string, string> = { idp: 'IDP', bc: 'British Council' };

function shortDate(iso: string): string {
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]}`;
}

/** A dot's size: more exams, a bigger dot (by area). */
const size = (count: number) => 2 * (8.5 + Math.sqrt(count) * 2.4);
const percent = (value: number, of: number) => `${((value / of) * 100).toFixed(2)}%`;

function Question({ task, n }: { task: ExamTask; n: 1 | 2 }) {
  const type = reportsTypeLabel(task.type);
  return (
    <article className="rounded-[18px] border border-ds-border bg-ds-surface px-[22px] pb-5 pt-[18px]">
      <p className="m-0 mb-2.5 flex items-center gap-2.5 text-[15px] font-bold text-ds-ink">
        Task {n}
        {type && (
          <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold text-field-ink ${n === 1 ? 'bg-field-amber' : 'bg-field-lilac'}`}>{type}</span>
        )}
      </p>
      {/* The exam screen's own type, so the question reads as it will there. */}
      <p className="m-0 line-clamp-6 text-pretty font-[Arial,sans-serif] text-base font-bold leading-[1.55] text-ds-ink">{task.text}</p>
    </article>
  );
}

function Panel({ city }: { city: City }) {
  const [which, setWhich] = useState<Which>('both');
  const { latest, count, name } = city;
  const has = { task1: latest.task1, task2: latest.task2 };
  // A task the chosen city's exam lacks cannot stay picked.
  const picked: Which = which !== 'both' && !has[which] ? 'both' : which;
  const only = picked !== 'both' ? has[picked] : latest.task1 && latest.task2 ? null : (latest.task1 ?? latest.task2);
  const href = only
    ? `/writing/report-quick?task=${only === latest.task1 ? 1 : 2}&q=${encodeURIComponent(only.id)}&ref=home`
    : `/writing/report-mock?report=${encodeURIComponent(latest.id)}&ref=home`;
  const by = latest.providers.map((p) => PROVIDERS[p]).filter(Boolean).join(' and ');

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div aria-live="polite">
          <h3 className="m-0 font-display text-4xl font-extrabold leading-[1.1] tracking-[-0.03em] text-ds-ink">{name}</h3>
          <p className="m-0 text-[15px] text-ds-muted">
            {count} {count === 1 ? 'exam' : 'exams'} reported. Latest: {shortDate(latest.date)}
            {by ? `, ${by}` : ''}.
          </p>
        </div>
        {latest.task1 && latest.task2 && (
          <div role="group" aria-label="Task" className="inline-flex rounded-[14px] bg-ds-primary-soft p-1">
            {(['both', 'task1', 'task2'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={picked === id}
                onClick={() => setWhich(id)}
                className={`min-h-10 cursor-pointer rounded-[10px] border-0 px-3.5 font-[inherit] text-[15px] font-semibold text-ds-ink ${picked === id ? 'bg-ds-surface' : 'bg-transparent'} ${FOCUS}`}
              >
                {id === 'both' ? 'Both' : id === 'task1' ? 'Task 1' : 'Task 2'}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3">
        {latest.task1 && picked !== 'task2' && <Question task={latest.task1} n={1} />}
        {latest.task2 && picked !== 'task1' && <Question task={latest.task2} n={2} />}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link to={href} className={`${BTN} max-sm:w-full`}>
          {only ? `Write Task ${only === latest.task1 ? 1 : 2} on the exam screen` : 'Write these on the exam screen'}
        </Link>
        <a href={REPORTS_URL} {...external} className={`inline-flex min-h-11 items-center font-semibold text-ds-primary-text ${FOCUS}`}>
          All questions on Reports<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
    </div>
  );
}

export default function RecentQuestions() {
  const { data, failed } = useRecentExams();
  const [pick, setPick] = useState<string | null>(null);

  const onMap = data ? data.cities.filter((c) => CITY_POINTS[c.name]) : [];
  const elsewhere = data ? data.cities.filter((c) => !CITY_POINTS[c.name]) : [];
  const city = data ? (data.cities.find((c) => c.name === pick) ?? onMap[0] ?? data.cities[0]) : null;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <h2 id="questions-title" className={H2}>Asked in recent exams.</h2>
        <p className="m-0 max-w-[440px] text-pretty text-ds-muted">
          Students report the questions they got.
          {data ? ` ${data.total} exams so far${data.week > 0 ? `, ${data.week} of them in the last 7 days` : ''}. Pick a city and write what was asked there.` : ''}
        </p>
      </div>

      {failed ? (
        <div className="mt-8 flex flex-col items-start gap-4 rounded-[32px] bg-ds-primary-soft p-[clamp(24px,4vw,44px)]">
          <p className="m-0 text-lg text-ds-ink">The map could not load just now. Every question is on WriteReady Reports.</p>
          <a href={REPORTS_URL} {...external} className={BTN}>
            Open WriteReady Reports<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      ) : !data || !city ? (
        <div role="status" aria-label="Loading the questions" className="mt-8 h-[520px] animate-pulse rounded-[32px] bg-ds-primary-soft motion-reduce:animate-none" />
      ) : (
        <div className="mt-8 grid items-stretch gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="flex min-w-0 flex-col justify-between gap-[18px] rounded-[32px] bg-ds-primary-soft p-[clamp(14px,2vw,28px)]">
            <div className="@container relative">
              <svg aria-hidden="true" viewBox={`0 0 ${MAP.width} ${MAP.height}`} className="block h-auto w-full">
                <path d={OUTLINE} className="fill-ds-surface" stroke="#8f8ad6" strokeWidth="2" strokeLinejoin="round" />
              </svg>
              {onMap.map((c) => {
                const [x, y] = CITY_POINTS[c.name];
                const on = c.name === city.name;
                return (
                  // The chips below say the same thing to a keyboard, so the dots are for the pointer.
                  <button
                    key={c.name}
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={() => setPick(c.name)}
                    title={c.name}
                    style={{ left: percent(x, MAP.width), top: percent(y, MAP.height), width: percent(size(c.count), MAP.width) }}
                    className={`absolute grid aspect-square min-w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 p-0 font-mono text-[clamp(11px,1.9cqw,15px)] font-semibold transition-[scale,background-color] duration-200 motion-reduce:transition-none ${
                      on ? 'z-[5] scale-[1.18] border-[#14132b] bg-[var(--lime)] text-[#14132b] shadow-[0_0_0_8px_rgb(200_245_40/0.45)]' : 'z-[2] border-white bg-[#4f46e5] text-white hover:scale-110'
                    }`}
                  >
                    <span className="@max-[520px]:hidden">{c.count}</span>
                  </button>
                );
              })}
              {CITY_POINTS[city.name] && (
                <span
                  aria-hidden="true"
                  style={{
                    left: percent(CITY_POINTS[city.name][0], MAP.width),
                    top: percent(CITY_POINTS[city.name][1], MAP.height),
                    marginTop: `-${(((size(city.count) / 2) * 1.18) / MAP.width * 100 + 1.6).toFixed(2)}%`,
                  }}
                  className="pointer-events-none absolute z-[6] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-[#14132b] px-3 py-1 text-sm font-bold text-white"
                >
                  {city.name}
                </span>
              )}
            </div>
            <div role="group" aria-label="City" className="flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible">
              {[...onMap, ...elsewhere].map((c) => {
                const on = c.name === city.name;
                return (
                  <button
                    key={c.name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPick(c.name)}
                    className={`min-h-11 flex-none cursor-pointer whitespace-nowrap rounded-full border-0 px-3.5 font-[inherit] text-[15px] font-semibold ${on ? 'bg-ds-inverse text-ds-inverse-text' : 'bg-ds-surface text-ds-ink'} ${FOCUS}`}
                  >
                    {c.name} <span className="ml-1 font-mono font-normal">{c.count}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <Panel key={city.name} city={city} />
        </div>
      )}
      {data && (
        <p className="m-0 mt-4 text-[15px] text-ds-muted">
          From WriteReady Reports. Students write from memory, so the words can differ a little.
        </p>
      )}
    </>
  );
}
