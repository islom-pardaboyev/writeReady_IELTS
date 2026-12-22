import { useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';

const COMMIT = 96;

/**
 * Swipe actions, for a finger: the row slides left and the action stretches in
 * behind it. Past the threshold, letting go does it; before that the row
 * springs back. A mouse and a keyboard are left alone, so whatever the swipe
 * does must also be reachable without it.
 */
export function SwipeRow({ label, onSwipe, disabled, children }: { label: string; onSwipe: () => void; disabled?: boolean; children: ReactNode }) {
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const from = useRef<{ x: number; y: number; id: number; sideways: boolean } | null>(null);
  const swiped = useRef(false);

  const down = (e: PointerEvent) => {
    swiped.current = false;
    if (disabled || e.pointerType === 'mouse') return;
    from.current = { x: e.clientX, y: e.clientY, id: e.pointerId, sideways: false };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = from.current;
    if (!f || f.id !== e.pointerId) return;
    const dx = f.x - e.clientX;
    if (!f.sideways) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - f.y)) return;
      f.sideways = true;
      swiped.current = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // Stiffer past the threshold, so it feels like it has arrived.
    setPull(Math.max(0, dx > COMMIT ? COMMIT + (dx - COMMIT) * 0.35 : dx));
  };
  const end = (commit: boolean) => {
    if (!from.current) return;
    from.current = null;
    setDragging(false);
    if (commit && pull >= COMMIT) onSwipe();
    setPull(0);
  };
  // The click that follows a swipe must not open the row.
  const click = (e: MouseEvent) => {
    if (!swiped.current) return;
    swiped.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  const spring = dragging ? '' : 'transition-[translate,width] duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] motion-reduce:transition-none';
  return (
    <div className="relative touch-pan-y overflow-hidden rounded-[10px] has-[:focus-visible]:overflow-visible" onPointerDown={down} onPointerMove={move} onPointerUp={() => end(true)} onPointerCancel={() => end(false)} onClickCapture={click}>
      <span aria-hidden="true" className={`absolute inset-y-0 right-0 grid place-items-center overflow-hidden whitespace-nowrap bg-ds-primary text-[13px] font-semibold text-white ${spring}`} style={{ width: pull }}>
        <span className={pull >= COMMIT ? 'scale-110 transition-transform' : 'transition-transform'}>{label}</span>
      </span>
      <div className={spring} style={pull ? { translate: `${-pull}px 0` } : undefined}>{children}</div>
    </div>
  );
}
