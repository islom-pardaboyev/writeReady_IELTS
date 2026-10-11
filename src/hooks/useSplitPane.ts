import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

const MIN = 0.28;
const MAX = 0.72;
const KEY_STEP = 0.02;
const clamp = (ratio: number) => Math.min(MAX, Math.max(MIN, ratio));

/**
 * The draggable divider between the question and the answer in every writing
 * mode. Put `containerRef` and `containerStyle` on the row that holds both
 * panels (the question panel reads its width from `--split`), and spread
 * `handleProps` on the divider. Drag it, or focus it and use the arrow keys.
 */
export function useSplitPane(initial = 0.46) {
  const [ratio, setRatio] = useState(initial);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const handleProps = {
    role: 'separator',
    'aria-orientation': 'vertical',
    'aria-label': 'Resize question and answer panels',
    'aria-valuenow': Math.round(ratio * 100),
    'aria-valuemin': MIN * 100,
    'aria-valuemax': MAX * 100,
    tabIndex: 0,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      dragging.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (!dragging.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setRatio(clamp((e.clientX - rect.left) / rect.width));
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      dragging.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    },
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      setRatio((r) => clamp(r + (e.key === 'ArrowLeft' ? -KEY_STEP : KEY_STEP)));
    },
  } as const;

  return { ratio, containerRef, containerStyle: { '--split': ratio } as CSSProperties, handleProps };
}
