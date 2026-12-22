import { useEffect, useRef, type DragEvent } from 'react';

/**
 * Drag lift, over the browser's own drag and drop. The dragged row is carried
 * as a lifted copy with a growing shadow, and the rows around it part to show
 * where it will land. Rows need `data-drag-id` and must be the same height.
 *
 * The landing spot comes from where the rows were when the drag began, not
 * from the row under the pointer, so rows moving out of the way cannot make
 * it flicker.
 */
export function useDragLift() {
  const state = useRef<{
    rows: HTMLElement[];
    tops: number[];
    height: number;
    from: number;
    to: number;
    grab: number;
    ghost: HTMLElement;
    follow: (e: globalThis.DragEvent) => void;
  } | null>(null);

  const clear = () => {
    const s = state.current;
    if (!s) return;
    state.current = null;
    document.removeEventListener('dragover', s.follow);
    s.ghost.remove();
    // Put back at once: the list is about to be drawn in its new order.
    s.rows.forEach((r) => { r.classList.remove('drag-row'); r.style.translate = ''; r.style.visibility = ''; });
  };
  useEffect(() => clear, []);

  const start = (e: DragEvent<HTMLElement>, container: HTMLElement) => {
    clear();
    const row = e.currentTarget;
    const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-drag-id]'));
    const from = rows.indexOf(row);
    if (from < 0) return;
    const box = row.getBoundingClientRect();
    const tops = rows.map((r) => r.getBoundingClientRect().top + window.scrollY);

    // The browser's own drag picture cannot be animated: hide it and carry a copy.
    const blank = document.createElement('canvas');
    blank.width = blank.height = 1;
    e.dataTransfer.setDragImage?.(blank, 0, 0);
    const ghost = row.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('data-drag-id');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.classList.add('drag-ghost');
    Object.assign(ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px` });
    container.appendChild(ghost);

    const grab = e.clientY - box.top;
    const follow = (ev: globalThis.DragEvent) => {
      const s = state.current;
      if (!s) return;
      s.ghost.style.top = `${ev.clientY - s.grab}px`;
      const middle = ev.clientY - s.grab + s.height / 2 + window.scrollY;
      let to = 0;
      s.tops.forEach((top, i) => { if (middle > top) to = i; });
      s.to = to;
      s.rows.forEach((r, i) => {
        const shift = i === s.from ? s.tops[to] - s.tops[s.from]
          : i > s.from && i <= to ? -s.height
          : i < s.from && i >= to ? s.height
          : 0;
        r.style.translate = shift ? `0 ${shift}px` : '';
      });
    };
    document.addEventListener('dragover', follow);
    state.current = { rows, tops, height: box.height, from, to: from, grab, ghost, follow };
    // After the browser has taken the drag, or hiding the source would cancel it.
    requestAnimationFrame(() => {
      if (state.current?.ghost !== ghost) return;
      rows.forEach((r) => r.classList.add('drag-row'));
      row.style.visibility = 'hidden';
    });
  };

  /** Ends the drag and says which row's place was taken (null: none). */
  const finish = (): string | null => {
    const s = state.current;
    const id = s && s.to !== s.from ? s.rows[s.to].dataset.dragId ?? null : null;
    clear();
    return id;
  };

  return { start, finish, cancel: clear };
}
