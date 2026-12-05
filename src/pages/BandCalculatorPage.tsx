import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, Minus, Plus, RotateCcw } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
// A plain address (a file in public/), like the Support page's.
const Logo = '/logo.svg';

/*
 * IELTS band score calculator, from design_handoff_band_calculator: a page of
 * its own (no site header or footer), opened from the sidebar's Learn group.
 * Four scores in, the overall band out, rounded the way IELTS does it, set
 * against a target. Everything updates live; the last scores are kept in this
 * browser so the page opens where the student left it.
 *
 * Light mode uses the handoff's exact colours; dark mode swaps them for the
 * site's --ds-* tokens. The result panel is the site footer's dark panel.
 */

type Skill = 'L' | 'R' | 'W' | 'S';
type Mode = 'band' | 'raw';
type Test = 'Academic' | 'General';

interface CalcState {
  mode: Mode;
  test: Test;
  band: Record<Skill, number>;
  raw: { L: number; R: number };
  target: number;
}

const DEFAULT_BAND: Record<Skill, number> = { L: 7.5, R: 8, W: 6.5, S: 7 };
const DEFAULT_RAW = { L: 32, R: 33 };
const DEFAULT_TARGET = 7;
const DEFAULTS: CalcState = { mode: 'band', test: 'Academic', band: DEFAULT_BAND, raw: DEFAULT_RAW, target: DEFAULT_TARGET };

const STORE_KEY = 'wr-band-calculator';

const SKILLS: Skill[] = ['L', 'R', 'W', 'S'];
const NAMES: Record<Skill, string> = { L: 'Listening', R: 'Reading', W: 'Writing', S: 'Speaking' };

// Raw score (out of 40) to band: the first row where raw >= min.
const LISTENING: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1], [0, 0]];
const READING_ACADEMIC: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1], [0, 0]];
const READING_GENERAL: [number, number][] = [[40, 9], [39, 8.5], [37, 8], [36, 7.5], [34, 7], [32, 6.5], [30, 6], [27, 5.5], [23, 5], [19, 4.5], [15, 4], [12, 3.5], [9, 3], [6, 2.5], [3, 2], [1, 1], [0, 0]];

const toBand = (table: [number, number][], raw: number) => (table.find(([min]) => raw >= min) ?? [0, 0])[1];
const f1 = (n: number) => n.toFixed(1);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// The rounding table in the explainer: what each quarter and eighth of 6 rounds to.
const ROUNDING: [number, number][] = [[0, 0], [0.125, 0], [0.25, 0.5], [0.375, 0.5], [0.5, 0.5], [0.625, 0.5], [0.75, 1], [0.875, 1]];

const isNum = (v: unknown, lo: number, hi: number, step: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi && Number.isInteger(v / step);

/** The last scores from this browser, checked field by field; anything odd falls back to the default. */
function loadState(): CalcState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Partial<CalcState> | null;
    if (!saved || typeof saved !== 'object') return DEFAULTS;
    const band = { ...DEFAULT_BAND };
    for (const k of SKILLS) if (isNum(saved.band?.[k], 0, 9, 0.5)) band[k] = saved.band![k];
    const raw = { ...DEFAULT_RAW };
    for (const k of ['L', 'R'] as const) if (isNum(saved.raw?.[k], 0, 40, 1)) raw[k] = saved.raw![k];
    return {
      mode: saved.mode === 'raw' ? 'raw' : 'band',
      test: saved.test === 'General' ? 'General' : 'Academic',
      band,
      raw,
      target: isNum(saved.target, 4, 9, 0.5) ? saved.target : DEFAULT_TARGET,
    };
  } catch {
    return DEFAULTS;
  }
}

// Shared looks. Light values are the handoff's; dark: the site tokens.
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2 dark:focus-visible:ring-ds-primary dark:focus-visible:ring-offset-ds-bg';
const CARD = 'rounded-[22px] bg-white p-8 shadow-[0_1px_3px_rgba(15,23,42,0.08)] max-sm:p-6 dark:border dark:border-ds-border dark:bg-ds-surface dark:shadow-none';
const TEXT_2 = 'text-[#475569] dark:text-ds-muted';
const STEP_BTN =
  'grid size-10 shrink-0 place-items-center rounded-[10px] border bg-white transition-colors disabled:cursor-not-allowed disabled:opacity-40 dark:bg-ds-surface';

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-0.5 rounded-[10px] bg-[#f1f5f9] p-[3px] dark:bg-ds-chip">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'cursor-pointer rounded-lg border-0 px-3.5 py-2 text-[13px] font-semibold transition-colors',
              FOCUS,
              on
                ? 'bg-white text-[#0f172a] shadow-[0_1px_3px_rgba(15,23,42,0.08)] dark:bg-ds-seg-on dark:text-ds-ink dark:shadow-[var(--ds-shadow-seg)]'
                : 'bg-transparent text-[#475569] hover:text-[#0f172a] dark:text-ds-muted dark:hover:text-ds-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Stepper({ label, value, onMinus, onPlus, canMinus, canPlus, accent = false }: {
  label: string;
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  canMinus: boolean;
  canPlus: boolean;
  /** The target row: indigo borders, icons and number. */
  accent?: boolean;
}) {
  const btn = cn(
    STEP_BTN,
    FOCUS,
    accent
      ? 'border-[#c7d2fe] text-[#4f46e5] enabled:hover:border-[#4f46e5] dark:border-ds-primary-mid dark:text-ds-primary-text dark:enabled:hover:border-ds-primary-text'
      : 'border-[#cbd5e1] text-[#0f172a] enabled:hover:border-[#4f46e5] enabled:hover:text-[#4f46e5] dark:border-ds-border-hover dark:text-ds-ink dark:enabled:hover:border-ds-primary-text dark:enabled:hover:text-ds-primary-text',
  );
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button type="button" aria-label={`Lower ${label}`} onClick={onMinus} disabled={!canMinus} className={btn}>
        <Minus aria-hidden="true" className="size-4" />
      </button>
      <output
        aria-label={label}
        className={cn(
          'w-[72px] text-center font-mono text-[22px] font-semibold tabular-nums max-[380px]:w-14',
          accent ? 'text-[#4f46e5] dark:text-ds-primary-text' : 'text-[#0f172a] dark:text-ds-ink',
        )}
      >
        {value}
      </output>
      <button type="button" aria-label={`Raise ${label}`} onClick={onPlus} disabled={!canPlus} className={btn}>
        <Plus aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

/** Two rings: the design's target mark. */
function TargetIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
    </svg>
  );
}

export function BandCalculatorPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [s, setS] = useState<CalcState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(s));
    } catch { /* private mode: the page still works, it just forgets */ }
  }, [s]);

  const back = () => {
    if (location.key !== 'default') navigate(-1);
    else navigate(user ? '/dashboard' : '/', { replace: true });
  };

  const raw = s.mode === 'raw';
  const bands: Record<Skill, number> = {
    L: raw ? toBand(LISTENING, s.raw.L) : s.band.L,
    R: raw ? toBand(s.test === 'Academic' ? READING_ACADEMIC : READING_GENERAL, s.raw.R) : s.band.R,
    W: s.band.W,
    S: s.band.S,
  };
  const avg = (bands.L + bands.R + bands.W + bands.S) / 4;
  // .25 rounds up to .5, .75 up to the next whole band, .125 down.
  const overall = Math.round(avg * 2) / 2;
  const frac = +(avg - Math.floor(avg)).toFixed(3);
  const target = s.target;

  const below = SKILLS.filter((k) => bands[k] < target);
  // Ties go to Writing first, then Speaking, Reading, Listening.
  const lowest = (['W', 'S', 'R', 'L'] as Skill[]).reduce((a, k) => (bands[k] < bands[a] ? k : a), 'W' as Skill);
  const overallGap = target - overall;
  const onTarget = overallGap <= 0;

  const statusTitle = !onTarget
    ? `${f1(overallGap)} below your target of ${f1(target)}`
    : below.length
      ? `Overall on target, ${below.length} skill${below.length > 1 ? 's' : ''} below`
      : `You meet ${f1(target)} in every skill`;
  const statusText = !onTarget
    ? `${NAMES[lowest]} pulls your average down most. Raising it by ${f1(Math.max(0.5, target - bands[lowest]))} moves you closest to ${f1(target)}.`
    : below.length
      ? `Many universities set a minimum per skill too. Check ${below.map((k) => NAMES[k]).join(' and ')}.`
      : 'Keep practising to hold this level on test day.';

  const avgText = avg.toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0');
  const roundNote = overall === avg ? 'no rounding needed' : `${overall > avg ? 'rounded up' : 'rounded down'} to the nearest half band`;

  const setBand = (k: Skill, d: number) => setS((st) => ({ ...st, band: { ...st.band, [k]: clamp(st.band[k] + d, 0, 9) } }));
  const setRaw = (k: 'L' | 'R', d: number) => setS((st) => ({ ...st, raw: { ...st.raw, [k]: clamp(st.raw[k] + d, 0, 40) } }));
  const setTarget = (d: number) => setS((st) => ({ ...st, target: clamp(st.target + d, 4, 9) }));
  // Reset puts the scores and target back; the mode and test stay as picked.
  const reset = () => setS((st) => ({ ...st, band: DEFAULT_BAND, raw: DEFAULT_RAW, target: DEFAULT_TARGET }));

  return (
    <div className="min-h-dvh bg-[#f8f9fa] font-sans text-[#0f172a] antialiased dark:bg-ds-bg dark:text-ds-ink">
      <main id="main-content" className="mx-auto flex max-w-[1040px] flex-col gap-7 px-5 pb-[72px] pt-6">
        <header className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={back}
            className={cn('-ml-2 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors hover:text-[#0f172a] dark:hover:text-ds-ink', TEXT_2, FOCUS)}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to practice
          </button>
          <Link to="/" className={cn('flex items-center gap-2.5 rounded-lg no-underline hover:no-underline', FOCUS)}>
            <img src={Logo} alt="" width={28} height={28} className="size-7" />
            <span className="whitespace-nowrap font-display text-base font-extrabold tracking-[-0.02em] text-[#0f172a] dark:text-ds-ink">
              WriteReady <span className="text-[#4f46e5] dark:text-ds-primary-text">IELTS</span>
            </span>
          </Link>
        </header>

        <div className="flex max-w-[640px] flex-col gap-2.5">
          <h1 className="m-0 font-display text-[clamp(30px,4vw,40px)] font-extrabold leading-[1.08] tracking-[-0.03em] text-balance">
            IELTS band score calculator
          </h1>
          <p className={cn('m-0 text-base leading-[1.6] text-pretty', TEXT_2)}>
            Enter your four scores and see your overall band, rounded the same way IELTS does it.
          </p>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,400px),1fr))] items-stretch gap-6">
          {/* ── Inputs ── */}
          <section aria-label="Your scores" className={cn(CARD, 'flex flex-col gap-6')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmented
                label="Enter scores"
                value={s.mode}
                onChange={(mode) => setS((st) => ({ ...st, mode }))}
                options={[{ value: 'band', label: 'By band' }, { value: 'raw', label: 'By raw score' }]}
              />
              <Segmented
                label="Test"
                value={s.test}
                onChange={(test) => setS((st) => ({ ...st, test }))}
                options={[{ value: 'Academic', label: 'Academic' }, { value: 'General', label: 'General' }]}
              />
            </div>
            <p className={cn('-mt-2 mb-0 text-[13px] leading-[1.5]', TEXT_2)}>
              {raw
                ? 'Enter correct answers out of 40 for Listening and Reading. Writing and Speaking stay as bands.'
                : 'Use the bands from your test report or a mock exam. Steps of 0.5.'}
            </p>

            <div className="flex flex-col gap-0.5">
              {SKILLS.map((k) => {
                const isRaw = raw && (k === 'L' || k === 'R');
                const name = NAMES[k] + (k === 'R' && raw ? ` (${s.test})` : '');
                const value = isRaw ? s.raw[k as 'L' | 'R'] : s.band[k];
                const [lo, hi] = isRaw ? [0, 40] : [0, 9];
                return (
                  <div key={k} className="flex items-center justify-between gap-4 border-b border-[#e2e8f0] py-3.5 dark:border-ds-border">
                    <div className="flex min-w-0 flex-col gap-[3px]">
                      <span className="text-[15px] font-semibold">{name}</span>
                      <span className={cn('text-xs', isRaw ? 'text-[#4f46e5] dark:text-ds-primary-text' : TEXT_2)}>
                        {isRaw ? `out of 40, band ${f1(bands[k])}` : raw ? 'band score' : 'band score, 0 to 9'}
                      </span>
                    </div>
                    <Stepper
                      label={isRaw ? `${NAMES[k]} correct answers` : `${NAMES[k]} band`}
                      value={isRaw ? String(value) : f1(value)}
                      canMinus={value > lo}
                      canPlus={value < hi}
                      onMinus={() => (isRaw ? setRaw(k as 'L' | 'R', -1) : setBand(k, -0.5))}
                      onPlus={() => (isRaw ? setRaw(k as 'L' | 'R', 1) : setBand(k, 0.5))}
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-4 rounded-[14px] bg-[#eef2ff] p-4 dark:bg-ds-primary-soft">
              <div className="flex flex-col gap-[3px]">
                <span className="text-[15px] font-semibold">Your target</span>
                <span className={cn('text-xs', TEXT_2)}>The band your university or visa needs</span>
              </div>
              <Stepper
                accent
                label="target band"
                value={f1(target)}
                canMinus={target > 4}
                canPlus={target < 9}
                onMinus={() => setTarget(-0.5)}
                onPlus={() => setTarget(0.5)}
              />
            </div>

            <button
              type="button"
              onClick={reset}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-1.5 self-start rounded-lg border border-[#cbd5e1] bg-white px-3 text-[13px] font-semibold transition-colors hover:border-[#4f46e5] hover:text-[#4f46e5] dark:border-ds-border-hover dark:bg-ds-surface dark:hover:border-ds-primary-text dark:hover:text-ds-primary-text',
                TEXT_2,
                FOCUS,
              )}
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Reset
            </button>
          </section>

          {/* ── Result: the site footer's dark panel ── */}
          <section
            aria-label="Your overall band"
            className="flex flex-col gap-6 rounded-[22px] bg-[#14132b] p-8 text-white max-sm:p-6 dark:border dark:border-ds-border dark:bg-[#0b0b14]"
          >
            <span className="text-[13px] font-bold uppercase tracking-[0.08em] text-[#d4f53c]">Overall band</span>
            <div className="flex flex-wrap items-end gap-4" aria-live="polite" aria-atomic="true">
              <span className="font-mono text-[clamp(88px,12vw,124px)] font-semibold leading-[0.9] tracking-[-0.03em] text-[#d4f53c] tabular-nums">
                {f1(overall)}
              </span>
              <div className="flex flex-col gap-1 pb-2">
                <span className="font-mono text-sm font-medium text-[#c9c8dc]">avg {avgText}</span>
                <span className="text-[13px] text-[#a9a8c2]">{roundNote}</span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 max-[420px]:grid-cols-2">
              {SKILLS.map((k) => {
                const gap = target - bands[k];
                const short = gap > 0;
                return (
                  <div
                    key={k}
                    className={cn(
                      'flex min-w-0 flex-col gap-2 rounded-[14px] border bg-[#1e1d3a] p-3',
                      k === lowest && short ? 'border-[#d4f53c]' : 'border-[#2c2b4d]',
                    )}
                  >
                    <span className="truncate text-xs text-[#a9a8c2]">{NAMES[k]}</span>
                    <span className="font-mono text-xl font-semibold text-white tabular-nums">{f1(bands[k])}</span>
                    <div className="h-1 overflow-hidden rounded-full bg-[#2c2b4d]" aria-hidden="true">
                      <div
                        className={cn('h-full rounded-full transition-[width] duration-200', short ? 'bg-[#a9a8c2]' : 'bg-[#d4f53c]')}
                        style={{ width: `${(bands[k] / 9) * 100}%` }}
                      />
                    </div>
                    <span className={cn('font-mono text-[11px] font-medium', short ? 'text-white' : 'text-[#d4f53c]')}>
                      {short ? `+${f1(gap)} needed` : 'on target'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-start gap-3 rounded-[14px] border border-[#2c2b4d] bg-[#1e1d3a] p-4">
              <span
                aria-hidden="true"
                className={cn('grid size-8 shrink-0 place-items-center rounded-[10px] text-[#14132b]', onTarget ? 'bg-[#d4f53c]' : 'bg-[#a9a8c2]')}
              >
                <TargetIcon />
              </span>
              <div className="flex flex-col gap-[3px]">
                <span className="text-[15px] font-semibold text-white">{statusTitle}</span>
                <span className="text-[13px] leading-[1.5] text-[#a9a8c2]">{statusText}</span>
              </div>
            </div>

            <div className="mt-auto flex flex-wrap gap-2">
              <Link
                to="/writing/practice"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#d4f53c] px-[18px] text-sm font-semibold text-[#14132b] no-underline transition-colors hover:bg-[#c6e92a] hover:text-[#14132b] hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4f53c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#14132b]"
              >
                Practise writing
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                to="/writing/mock"
                className="inline-flex h-11 items-center rounded-[10px] border border-[#2c2b4d] px-[18px] text-sm font-semibold text-white no-underline transition-colors hover:border-[#4a4970] hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4f53c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#14132b]"
              >
                Take a mock exam
              </Link>
            </div>
          </section>
        </div>

        {/* ── How rounding works ── */}
        <section aria-labelledby="bc-rounding" className={cn(CARD, 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-8')}>
          <div className="flex flex-col gap-3.5">
            <h2 id="bc-rounding" className="m-0 font-display text-2xl font-extrabold tracking-[-0.02em]">
              How IELTS rounds your band
            </h2>
            <p className={cn('m-0 text-[15px] leading-[1.65] text-pretty', TEXT_2)}>
              IELTS adds your four scores and divides by four. The average is then rounded to the nearest half band. If it lands exactly on a quarter, it rounds up.
            </p>
            <p className={cn('m-0 text-[15px] leading-[1.65] text-pretty', TEXT_2)}>
              So 6.25 becomes 6.5, and 6.75 becomes 7.0. But 6.125 drops to 6.0. Your current average is highlighted in the table.
            </p>
            <span className={cn('text-xs leading-[1.5]', TEXT_2)}>
              Raw score tables are approximate. The official conversion can shift by one mark between test versions.
            </span>
          </div>
          <div className="self-start overflow-hidden rounded-[14px] border border-[#e2e8f0] dark:border-ds-border">
          <table className="w-full border-collapse">
            <thead>
              <tr className={cn('bg-[#f1f5f9] text-left text-xs font-semibold dark:bg-ds-thead', TEXT_2)}>
                <th scope="col" className="w-1/3 px-4 py-2.5 font-semibold">Average ends in</th>
                <th scope="col" className="w-1/3 px-4 py-2.5 font-semibold">Example</th>
                <th scope="col" className="w-1/3 px-4 py-2.5 font-semibold">Rounds to</th>
              </tr>
            </thead>
            <tbody>
              {ROUNDING.map(([end, to]) => {
                const on = Math.abs(end - frac) < 0.01;
                const cell = 'border-t border-[#e2e8f0] px-4 py-2.5 dark:border-ds-border';
                return (
                  <tr
                    key={end}
                    aria-current={on ? 'true' : undefined}
                    className={cn(
                      'font-mono text-sm font-medium',
                      on ? 'bg-[#eef2ff] text-[#4f46e5] dark:bg-ds-primary-soft dark:text-ds-primary-text' : 'bg-white text-[#0f172a] dark:bg-ds-surface dark:text-ds-ink',
                    )}
                  >
                    <td className={cell}>{end === 0 ? '.0' : `.${String(end).split('.')[1]}`}</td>
                    <td className={cell}>{end === 0 ? '6.0' : String(6 + end)}</td>
                    <td className={cn(cell, 'font-semibold')}>{f1(6 + to)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </section>
      </main>
    </div>
  );
}
