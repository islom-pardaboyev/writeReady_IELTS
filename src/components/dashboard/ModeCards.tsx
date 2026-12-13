import { Link } from 'react-router';
import { Coffee, Lock, PenLine, Timer, Zap } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { practiceLocked } from '@/lib/modeAccess';
import { announceOpening } from '../layout/OpeningToast';
import { compactShortcut, useShortcutBindings, useShortcutHints, type ShortcutId } from '../../lib/shortcuts';
import { DS_H3, Kbd } from './ds';

// "Start writing": the four modes, each in its own colour. Hover sets the
// border to the mode colour. A mode the student cannot open is drawn disabled:
// dashed, grey, a lock for its icon, and not clickable.

const MODES: { id: string; shortcut: ShortcutId; Icon: typeof Timer; tile: string; hover: string; title: string; desc: string }[] = [
  { id: 'mock', shortcut: 'openMock', Icon: Timer, tile: 'bg-[#4B3CF0] text-white', hover: 'hover:border-ds-primary hover:shadow-[0_4px_14px_rgba(75,60,240,0.08)]', title: 'Mock exam', desc: 'Both tasks · 60 min, like test day' },
  { id: 'practice', shortcut: 'openPractice', Icon: PenLine, tile: 'bg-ds-mode-practice-bg text-ds-mode-practice-fg', hover: 'hover:border-ds-success hover:shadow-[0_4px_14px_rgba(14,159,110,0.08)]', title: 'Practice', desc: 'Both tasks · plan first, no clock' },
  { id: 'quick', shortcut: 'openQuick', Icon: Zap, tile: 'bg-ds-mode-quick-bg text-ds-mode-quick-fg', hover: 'hover:border-ds-warning-icon hover:shadow-[0_4px_14px_rgba(224,161,0,0.1)]', title: 'Quick write', desc: 'One task · timer if you want it' },
  { id: 'relax', shortcut: 'openRelax', Icon: Coffee, tile: 'bg-ds-mode-relax-bg text-ds-mode-relax-fg', hover: 'hover:border-ds-relax hover:shadow-[0_4px_14px_rgba(124,92,230,0.08)]', title: 'Relax', desc: 'Your own question · no clock' },
];

export function ModeCards() {
  const bindings = useShortcutBindings();
  const showHints = useShortcutHints();
  const { profile } = useAuth();

  return (
    <section data-tour="modes" aria-labelledby="modes-title" className="flex flex-col gap-[12px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="modes-title" className={DS_H3}>Start writing</h2>
        <span className="text-[13px] text-ds-subtle">
          Not sure? <Link to="/level-test" className="font-medium text-ds-primary-text no-underline hover:underline">Take the level test</Link>
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-[12px]">
        {MODES.map((m) => {
          const key = bindings[m.shortcut];
          const locked = !!profile && m.id === 'practice' && practiceLocked(profile);
          const card = 'gs-db-mode-card flex items-center gap-[12px] rounded-[14px] border p-[16px] text-left';

          if (locked) {
            return (
              <div key={m.id} role="link" aria-disabled="true" className={`${card} cursor-not-allowed select-none border-dashed border-ds-border-hover bg-transparent`}>
                <span className="grid size-[40px] shrink-0 place-items-center rounded-[10px] bg-ds-chip text-ds-faint" aria-hidden="true">
                  <Lock className="size-[20px]" strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] text-[15px] font-bold text-ds-faint">
                    {m.title}
                    <span className="rounded-full border border-ds-border-hover px-[7px] py-[1px] text-[11px] font-semibold text-ds-muted">
                      Paid plans
                    </span>
                  </span>
                  <span className="mt-[2px] block text-[13px] text-ds-faint">{m.desc}</span>
                </span>
              </div>
            );
          }

          return (
            <Link
              key={m.id}
              to={`/writing/${m.id}`}
              onClick={() => announceOpening(`/writing/${m.id}`)}
              className={`${card} border-ds-border bg-ds-surface text-ds-ink no-underline transition-[border-color,box-shadow] duration-150 hover:no-underline focus-ring-ds ${m.hover}`}
            >
              <span className={`grid size-[40px] shrink-0 place-items-center rounded-[10px] ${m.tile}`} aria-hidden="true">
                <m.Icon className="size-[22px]" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] text-[15px] font-bold text-ds-ink">
                  {m.title}
                  {m.id === 'quick' && (
                    <span className="rounded-full bg-ds-lime px-[7px] py-[1px] text-[11px] font-extrabold text-[#14142B]">Start here</span>
                  )}
                </span>
                <span className="mt-[2px] block text-[13px] text-ds-subtle">{m.desc}</span>
              </span>
              {key && showHints && (
                <span aria-hidden="true" className="hidden sm:inline-flex">
                  <Kbd>{compactShortcut(key)}</Kbd>
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
