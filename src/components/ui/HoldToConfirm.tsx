import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { useConfirm } from '@/hooks/useConfirm';
import { cn } from '@/lib/utils';

const DONE_SHOWN_MS = 350;

/**
 * A button for an action that cannot be undone: it has to be held down, not
 * clicked. A red fill grows across it while it is held; letting go early
 * empties it and nothing happens. Works with the mouse, a finger, and Space
 * or Enter held down on the keyboard.
 *
 * Replaces "Are you sure?" dialogs, which people click through without reading.
 *
 * A screen reader's "click" (or any click that did not come from a pointer
 * or from holding a key) cannot be held, so it opens an ordinary confirm
 * dialog instead, worded by `fallback`.
 */
export function HoldToConfirm({
  children,
  onConfirm,
  onHoldChange,
  holdMs = 1200,
  label,
  fallback,
  className,
}: {
  children: ReactNode;
  onConfirm: () => void;
  /** Told when holding starts and stops, e.g. to pause a notice closing by itself. */
  onHoldChange?: (holding: boolean) => void;
  holdMs?: number;
  /** What a screen reader hears, e.g. "Start over: hold to delete this essay". */
  label: string;
  /** The confirm dialog for a click that cannot be a hold (see above). */
  fallback: { title: string; message: string; confirmLabel: string };
  className?: string;
}) {
  const { confirm, dialog } = useConfirm();
  const lastKeyUp = useRef(0);
  const [state, setState] = useState<'idle' | 'holding' | 'done'>('idle');
  const timer = useRef<number | undefined>(undefined);
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;
  const onHoldChangeRef = useRef(onHoldChange);
  onHoldChangeRef.current = onHoldChange;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const start = () => {
    if (state !== 'idle') return;
    setState('holding');
    onHoldChangeRef.current?.(true);
    timer.current = window.setTimeout(() => {
      setState('done');
      timer.current = window.setTimeout(() => {
        onConfirmRef.current();
        // Ready again, in case the button is still on screen afterwards.
        setState('idle');
        onHoldChangeRef.current?.(false);
      }, DONE_SHOWN_MS);
    }, holdMs);
  };

  const cancel = () => {
    if (state !== 'holding') return;
    window.clearTimeout(timer.current);
    setState('idle');
    onHoldChangeRef.current?.(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) start();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    lastKeyUp.current = performance.now();
    cancel();
  };

  // detail 0: not a mouse or finger. Skip the click a browser may still send
  // right after a held key is let go; anything else is a screen reader.
  const onClick = async (e: MouseEvent) => {
    if (e.detail !== 0 || state !== 'idle' || performance.now() - lastKeyUp.current < 100) return;
    onHoldChangeRef.current?.(true);
    const ok = await confirm(fallback.message, { title: fallback.title, confirmLabel: fallback.confirmLabel, destructive: true });
    onHoldChangeRef.current?.(false);
    if (ok) onConfirmRef.current();
  };

  return (
    <>
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={cancel}
      // A long press on a phone would otherwise open the copy menu.
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        'relative inline-flex h-8 cursor-pointer touch-none select-none items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-md border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)] focus-visible:ring-offset-2 [-webkit-touch-callout:none]',
        state === 'done'
          ? 'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-500'
          : 'border-red-300 bg-[var(--bg-card)] text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40',
        className,
      )}
    >
      {/* The fill: grows over holdMs while held, empties fast on letting go. */}
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 bg-red-600/15 dark:bg-red-500/25"
        style={{
          width: state === 'idle' ? '0%' : '100%',
          transition: state === 'holding' ? `width ${holdMs}ms linear` : 'width 200ms ease-out',
        }}
      />
      <span className="relative inline-flex items-center gap-1.5">
        {state === 'done' ? (
          <><Check className="tick-pop size-3.5" strokeWidth={3} aria-hidden="true" />Deleted</>
        ) : state === 'holding' ? (
          'Keep holding…'
        ) : (
          children
        )}
      </span>
    </button>
    {dialog}
    </>
  );
}
