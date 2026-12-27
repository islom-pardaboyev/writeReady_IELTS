import { Link } from 'react-router';
import { Coffee, Lock, PenLine, Timer, Zap } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { practiceLocked } from '@/lib/modeAccess';
import { announceOpening } from '../layout/OpeningToast';
import { compactShortcut, useShortcutBindings, useShortcutHints, type ShortcutId } from '../../lib/shortcuts';
import { DS_H3, Kbd } from './ds';

// "Start writing": the four modes, each on its own colour field. A mode the student cannot open is drawn disabled:
// dashed, grey, a lock for its icon, and not clickable.

// Each card stands on its own colour field, with the icon in a white well.
const MODES: { id: string; shortcut: ShortcutId; Icon: typeof Timer; field: string; ink: string; soft: string; icon: string; title: string; desc: string }[] = [
  { id: 'mock', shortcut: 'openMock', Icon: Timer, field: 'bg-brand-600', ink: 'text-white', soft: 'text-white/85', icon: 'text-brand-600', title: 'Mock exam', desc: 'Both tasks · 60 min, like test day' },
  { id: 'practice', shortcut: 'openPractice', Icon: PenLine, field: 'bg-field-mint', ink: 'text-field-ink', soft: 'text-field-ink/75', icon: 'text-[#0b7a55]', title: 'Practice', desc: 'Both tasks · plan first, no clock' },
  { id: 'quick', shortcut: 'openQuick', Icon: Zap, field: 'bg-field-amber', ink: 'text-field-ink', soft: 'text-field-ink/75', icon: 'text-[#8a5a00]', title: 'Quick write', desc: 'One task · timer if you want it' },
  { id: 'relax', shortcut: 'openRelax', Icon: Coffee, field: 'bg-field-lilac', ink: 'text-field-ink', soft: 'text-field-ink/75', icon: 'text-[#5a3fd1]', title: 'Relax', desc: 'Your own question · no clock' },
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
          const card = 'gs-db-mode-card flex items-center gap-[12px] rounded-[22px] border p-[16px] text-left';

          if (locked) {
            return (
              <div key={m.id} role="link" aria-disabled="true" className={`${card} cursor-not-allowed select-none border-dashed border-ds-border-hover bg-transparent`}>
                <span className="grid size-[40px] shrink-0 place-items-center rounded-[14px] bg-ds-chip text-ds-faint" aria-hidden="true">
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
              className={`${card} border-transparent ${m.field} ${m.ink} no-underline transition-transform duration-150 hover:-translate-y-0.5 hover:no-underline focus-ring-ds focus-visible:ring-offset-2 motion-reduce:transform-none ${m.id === 'mock' ? 'hover:text-white' : 'hover:text-field-ink'}`}
            >
              <span className={`grid size-[44px] shrink-0 place-items-center rounded-[14px] bg-white ${m.icon}`} aria-hidden="true">
                <m.Icon className="size-[22px]" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] font-display text-[16px] font-extrabold">
                  {m.title}
                  {m.id === 'quick' && (
                    <span className="rounded-full bg-[#14132b] px-[8px] py-[2px] font-sans text-[11px] font-bold text-white">Start here</span>
                  )}
                </span>
                <span className={`mt-[2px] block text-[13px] ${m.soft}`}>{m.desc}</span>
              </span>
              {key && showHints && (
                <span aria-hidden="true" className="hidden rounded-[8px] bg-ds-surface sm:inline-flex">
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
