import { useEffect, useState } from 'react';
import { Odometer } from '@/components/motion/Odometer';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LISTENING, READING_ACADEMIC, READING_GENERAL, overallBand, toBand } from '@/lib/bandCalc';
import { ToolHeader } from './ToolHeader';

/**
 * The band calculator as a Mini App screen: four scores in, the overall band
 * out (rounded as IELTS does it), set against the student's target. Scores can
 * be bands or, for Listening and Reading, raw marks out of 40. The last
 * entries stay on this phone. The tables and rounding are the site's
 * (src/lib/bandCalc.ts).
 */

type Skill = 'L' | 'R' | 'W' | 'S';
interface CalcState {
  raw: boolean;
  test: 'Academic' | 'General';
  band: Record<Skill, number>;
  rawMarks: { L: number; R: number };
  target: number;
}

const NAMES: Record<Skill, string> = { L: 'Listening', R: 'Reading', W: 'Writing', S: 'Speaking' };
const SKILLS: Skill[] = ['L', 'R', 'W', 'S'];
const DEFAULTS: CalcState = { raw: false, test: 'Academic', band: { L: 7.5, R: 8, W: 6.5, S: 7 }, rawMarks: { L: 32, R: 33 }, target: 7 };
const KEY = 'wr-ma-band-calc';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const f1 = (n: number) => n.toFixed(1);
const okNum = (v: unknown, lo: number, hi: number, step: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi && Number.isInteger(v / step);

function load(): CalcState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<CalcState> | null;
    if (!s || typeof s !== 'object') return DEFAULTS;
    const band = { ...DEFAULTS.band };
    for (const k of SKILLS) if (okNum(s.band?.[k], 0, 9, 0.5)) band[k] = s.band![k];
    const rawMarks = { ...DEFAULTS.rawMarks };
    for (const k of ['L', 'R'] as const) if (okNum(s.rawMarks?.[k], 0, 40, 1)) rawMarks[k] = s.rawMarks![k];
    return { raw: s.raw === true, test: s.test === 'General' ? 'General' : 'Academic', band, rawMarks, target: okNum(s.target, 4, 9, 0.5) ? s.target : DEFAULTS.target };
  } catch {
    return DEFAULTS;
  }
}

function Stepper({ label, value, onMinus, onPlus, canMinus, canPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void; canMinus: boolean; canPlus: boolean }) {
  const btn = 'flex size-10 items-center justify-center rounded-xl border border-[var(--ma-line)] bg-[var(--ma-surface)] text-[var(--ma-text)] transition-colors active:bg-[var(--ma-raised)] disabled:opacity-35 focus-ring-ma';
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label={`Lower ${label}`} disabled={!canMinus} onClick={onMinus} className={btn}>
        <Minus className="size-4" aria-hidden />
      </button>
      <output aria-label={label} className="mx-mono w-14 text-center text-[22px] font-semibold tabular-nums text-[var(--ma-text)]">{value}</output>
      <button type="button" aria-label={`Raise ${label}`} disabled={!canPlus} onClick={onPlus} className={btn}>
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-flow-col auto-cols-fr gap-1 rounded-[14px] bg-[var(--ma-raised)] p-1">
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
              'h-9 rounded-[10px] text-[14px] transition-colors focus-ring-ma',
              on ? 'bg-[var(--ma-surface)] font-bold text-[var(--ma-text)] shadow-[0_1px_2px_rgba(0,0,0,.08)]' : 'font-semibold text-[var(--ma-muted)]',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function BandCalcScreen({ onBack }: { onBack: () => void }) {
  const [s, setS] = useState<CalcState>(load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: it just forgets */ }
  }, [s]);

  const bands: Record<Skill, number> = {
    L: s.raw ? toBand(LISTENING, s.rawMarks.L) : s.band.L,
    R: s.raw ? toBand(s.test === 'Academic' ? READING_ACADEMIC : READING_GENERAL, s.rawMarks.R) : s.band.R,
    W: s.band.W,
    S: s.band.S,
  };
  const avg = (bands.L + bands.R + bands.W + bands.S) / 4;
  const overall = overallBand(avg);
  const target = s.target;
  const below = SKILLS.filter((k) => bands[k] < target);
  // Ties go to Writing first, then Speaking, Reading, Listening.
  const lowest = (['W', 'S', 'R', 'L'] as Skill[]).reduce((a, k) => (bands[k] < bands[a] ? k : a), 'W' as Skill);
  const gap = target - overall;
  const onTarget = gap <= 0;
  const title = !onTarget
    ? `${f1(gap)} below your target of ${f1(target)}`
    : below.length
      ? `Overall on target, ${below.length} skill${below.length > 1 ? 's' : ''} below`
      : `You meet ${f1(target)} in every skill`;
  const text = !onTarget
    ? `${NAMES[lowest]} pulls your average down most. Raising it by ${f1(Math.max(0.5, target - bands[lowest]))} moves you closest to ${f1(target)}.`
    : below.length
      ? `Many universities set a minimum per skill too. Check ${below.map((k) => NAMES[k]).join(' and ')}.`
      : 'Keep practising to hold this level on test day.';
  const avgText = avg.toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0');

  const setBand = (k: Skill, d: number) => setS((st) => ({ ...st, band: { ...st.band, [k]: clamp(st.band[k] + d, 0, 9) } }));
  const setRaw = (k: 'L' | 'R', d: number) => setS((st) => ({ ...st, rawMarks: { ...st.rawMarks, [k]: clamp(st.rawMarks[k] + d, 0, 40) } }));

  return (
    <div className="mx-stagger flex flex-col gap-4">
      <ToolHeader title="Band calculator" onBack={onBack} />

      <Choice label="Enter scores as" value={s.raw ? 'raw' : 'band'} options={[{ value: 'band', label: 'By band' }, { value: 'raw', label: 'By raw score' }]} onChange={(v) => setS((st) => ({ ...st, raw: v === 'raw' }))} />
      {s.raw && (
        <Choice label="Test" value={s.test} options={[{ value: 'Academic', label: 'Academic' }, { value: 'General', label: 'General' }]} onChange={(v) => setS((st) => ({ ...st, test: v }))} />
      )}

      <div className="overflow-hidden ma-card">
        {SKILLS.map((k, i) => {
          const rawRow = s.raw && (k === 'L' || k === 'R');
          return (
            <div key={k} className={cn('flex items-center gap-3 px-4 py-3', i > 0 && 'border-t border-[var(--ma-divide)]')}>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-[var(--ma-text)]">{NAMES[k]}</div>
                <div className="text-[12px] text-[var(--ma-muted)]">{rawRow ? `out of 40 · band ${f1(bands[k])}` : 'band, 0 to 9'}</div>
              </div>
              {rawRow ? (
                <Stepper label={`${NAMES[k]} raw score`} value={String(s.rawMarks[k as 'L' | 'R'])} onMinus={() => setRaw(k as 'L' | 'R', -1)} onPlus={() => setRaw(k as 'L' | 'R', 1)} canMinus={s.rawMarks[k as 'L' | 'R'] > 0} canPlus={s.rawMarks[k as 'L' | 'R'] < 40} />
              ) : (
                <Stepper label={`${NAMES[k]} band`} value={f1(s.band[k])} onMinus={() => setBand(k, -0.5)} onPlus={() => setBand(k, 0.5)} canMinus={s.band[k] > 0} canPlus={s.band[k] < 9} />
              )}
            </div>
          );
        })}
        <div className="flex items-center gap-3 border-t border-[var(--ma-divide)] bg-[var(--ma-soft)] px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold text-[var(--ma-text)]">Your target</div>
            <div className="text-[12px] text-[var(--ma-muted)]">The band you are aiming for</div>
          </div>
          <Stepper label="target band" value={f1(target)} onMinus={() => setS((st) => ({ ...st, target: clamp(st.target - 0.5, 4, 9) }))} onPlus={() => setS((st) => ({ ...st, target: clamp(st.target + 0.5, 4, 9) }))} canMinus={target > 4} canPlus={target < 9} />
        </div>
      </div>

      <section aria-live="polite" className="flex flex-col gap-2 rounded-[20px] bg-[var(--ma-btn)] p-5 text-white">
        <div className="text-[12px] font-bold uppercase tracking-[.06em] text-white/70">Overall band</div>
        <div className="mx-mono text-[56px] font-semibold leading-none"><Odometer value={f1(overall)} /></div>
        <div className="text-[13px] text-white/75">
          Average {avgText}{overall === avg ? ', no rounding needed' : overall > avg ? ', rounded up to the nearest half band' : ', rounded down to the nearest half band'}
        </div>
        <div className="mt-2 border-t border-white/20 pt-3">
          <div className="text-[15px] font-bold">{title}</div>
          <p className="mt-1 text-[13px] leading-normal text-white/80">{text}</p>
        </div>
      </section>

      <button
        type="button"
        onClick={() => setS((st) => ({ ...st, band: DEFAULTS.band, rawMarks: DEFAULTS.rawMarks, target: DEFAULTS.target }))}
        className="flex items-center justify-center gap-2 self-center rounded-xl px-3 py-2 text-[14px] font-semibold text-[var(--ma-muted)] transition-colors active:bg-[var(--ma-raised)] focus-ring-ma"
      >
        <RotateCcw className="size-4" aria-hidden /> Reset
      </button>
    </div>
  );
}
