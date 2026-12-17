import { ChevronRight, Coffee, FileText, Loader2, Send, Timer, Zap, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WriteMode } from './HomeScreen';

/**
 * The Write tab of the Telegram Mini App (handoff "design_handoff_mini_app",
 * screen 2): "Check an essay" in the chat, then the four writing modes. Each
 * mode opens its site page for a signed-in student; the icons are the site's
 * own (lucide), the colours the design's.
 */

export type WriteModeKey = WriteMode | 'practice';

const MODES: { mode: WriteModeKey; name: string; sub: string; meta: string; Icon: LucideIcon; tile: string }[] = [
  { mode: 'mock', name: 'Mock exam', sub: 'Both tasks, 60 min, like test day. AI feedback needs paid reports', meta: 'Free to write', Icon: Timer, tile: 'bg-[var(--ma-warn-bg)] text-[var(--ma-warn-text)]' },
  { mode: 'practice', name: 'Practice', sub: 'Both tasks, plan first, no clock', meta: 'Paid plans', Icon: FileText, tile: 'bg-[var(--ma-soft)] text-[var(--ma-lilac)]' },
  { mode: 'quick', name: 'Quick write', sub: 'One task, timer if you want it. Your free report works here', meta: 'Start here', Icon: Zap, tile: 'bg-[var(--ma-ok-bg)] text-[var(--ma-ok-text)]' },
  { mode: 'relax', name: 'Relax', sub: 'Your own question, no clock. Your free report works here', meta: 'No clock', Icon: Coffee, tile: 'bg-[var(--ma-err-bg)] text-[var(--ma-err-text)]' },
];

export function WriteScreen({
  busy,
  checking,
  error,
  onCheckEssay,
  onMode,
}: {
  busy: boolean;
  checking: boolean;
  error: string | null;
  onCheckEssay: () => void;
  onMode: (mode: WriteModeKey) => void;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-extrabold tracking-[-.02em] text-[var(--ma-text)]">Write</h1>
        <p className="text-[14px] text-[var(--ma-muted)]">Choose how you want to practise today.</p>
      </div>

      {error && (
        <p role="alert" className="rounded-[14px] bg-[var(--ma-err-bg)] px-3.5 py-3 text-[14px] leading-normal text-[var(--ma-err-text-2)]">{error}</p>
      )}

      <section aria-label="Check an essay" className="flex flex-col gap-3 rounded-[20px] bg-[#4b3cf0] p-4 text-white">
        <div className="flex flex-col gap-1">
          <h2 className="text-[17px] font-bold">Check an essay</h2>
          <p className="text-[14px] leading-normal text-[#dcd8ff]">
            Send your essay in the chat. Get the full report as a PDF in a few minutes.
          </p>
        </div>
        <button
          type="button"
          onClick={onCheckEssay}
          disabled={busy}
          className="flex h-[46px] items-center justify-center gap-2 rounded-[14px] bg-[#c8f03c] text-[15px] font-bold text-[#14142b] transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-70"
        >
          {checking ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <Send className="size-4" aria-hidden />}
          Send essay in chat
        </button>
      </section>

      <div className="flex flex-col gap-2.5">
        {MODES.map(({ mode, name, sub, meta, Icon, tile }) => (
          <button
            key={mode}
            type="button"
            onClick={() => onMode(mode)}
            disabled={busy}
            className="flex items-center gap-3.5 ma-card p-3.5 text-left text-[var(--ma-text)] transition-colors active:bg-[var(--ma-raised)] focus-ring-ma disabled:opacity-60"
          >
            <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-[13px]', tile)}>
              <Icon className="size-[18px]" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[16px] font-bold">{name}</span>
              <span className="text-[13px] leading-[1.4] text-[var(--ma-muted)]">{sub}</span>
            </span>
            <span className="mx-mono shrink-0 rounded-lg bg-[var(--ma-raised)] px-2 py-1 text-[12px] whitespace-nowrap text-[var(--ma-text-2)]">{meta}</span>
            <ChevronRight className="size-4 shrink-0 text-[var(--ma-faint)]" aria-hidden />
          </button>
        ))}
      </div>

    </div>
  );
}
