import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Highlighter, StickyNote, Eraser, X } from "lucide-react";

/*
 * Highlight and notes on the question, as on the real computer test: select
 * words, right-click, and choose Highlight or Notes. To remove them,
 * right-click a highlight (or select highlighted words and right-click) and
 * choose Clear, or Clear all for every highlight on the question. Click a
 * note's words to read or change it.
 *
 * The browser's Custom Highlight API colours the text without touching the
 * page's HTML (React owns that HTML), so a highlight is kept as character
 * offsets into the question and drawn again whenever the question is shown.
 * Marks live for this visit, per question, so switching parts keeps them.
 * Browsers without the API simply keep their own right-click menu.
 */

interface Mark {
  id: string;
  start: number;
  end: number;
  note?: string;
}

const saved = new Map<string, Mark[]>();
const supported = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

function textNodes(root: Node): Text[] {
  const out: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text);
  return out;
}

/** Character offset of a point (a node and an offset in it) from the start of `root`. */
function offsetOf(root: Node, node: Node, offset: number): number | null {
  if (!root.contains(node)) return null;
  const r = document.createRange();
  r.setStart(root, 0);
  r.setEnd(node, offset);
  return r.toString().length;
}

function rangeOf(root: Node, start: number, end: number): Range | null {
  const range = document.createRange();
  let total = 0;
  let startSet = false;
  for (const t of textNodes(root)) {
    const next = total + t.length;
    if (!startSet && start < next) {
      range.setStart(t, start - total);
      startSet = true;
    }
    if (startSet && end <= next) {
      range.setEnd(t, end - total);
      return range;
    }
    total = next;
  }
  return null;
}

function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  if (doc.caretPositionFromPoint) {
    const p = doc.caretPositionFromPoint(x, y);
    return p ? { node: p.offsetNode, offset: p.offset } : null;
  }
  const r = document.caretRangeFromPoint?.(x, y);
  return r ? { node: r.startContainer, offset: r.startOffset } : null;
}

type Menu =
  | { kind: "selection"; x: number; y: number; start: number; end: number }
  | { kind: "mark"; x: number; y: number; id: string };

/** Marks that share at least one character with start..end. */
const overlapping = (list: Mark[], start: number, end: number) => list.filter((m) => m.start < end && m.end > start);

const menuItem =
  "flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[15px] text-black hover:bg-[#e6e6e6] focus-visible:bg-[#e6e6e6] focus-visible:outline-none";

export function Highlightable({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [marks, setMarksState] = useState<Mark[]>(() => saved.get(id) ?? []);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [noteFor, setNoteFor] = useState<{ id: string; x: number; y: number } | null>(null);
  const [draft, setDraft] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  // A new question starts with its own marks (the component stays mounted across parts).
  const [shownId, setShownId] = useState(id);
  if (shownId !== id) {
    setShownId(id);
    setMarksState(saved.get(id) ?? []);
    setMenu(null);
    setNoteFor(null);
  }

  const setMarks = useCallback(
    (update: (m: Mark[]) => Mark[]) =>
      setMarksState((prev) => {
        const next = update(prev);
        saved.set(id, next);
        return next;
      }),
    [id],
  );

  // Draw the marks, and draw them again when the question's HTML changes under them.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!supported || !root) return;
    const draw = () => {
      const plain = new Highlight();
      const noted = new Highlight();
      for (const m of marks) {
        const r = rangeOf(root, m.start, m.end);
        if (r) (m.note ? noted : plain).add(r);
      }
      CSS.highlights.set("exam-mark", plain);
      CSS.highlights.set("exam-note", noted);
    };
    draw();
    const observer = new MutationObserver(draw);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      CSS.highlights.delete("exam-mark");
      CSS.highlights.delete("exam-note");
    };
  }, [marks]);

  const markAtPoint = (x: number, y: number): Mark | undefined => {
    const root = ref.current;
    const caret = caretAt(x, y);
    if (!root || !caret || !root.contains(caret.node)) return undefined;
    const at = offsetOf(root, caret.node, caret.offset);
    if (at === null) return undefined;
    return marks.find((m) => at >= m.start && at < m.end) ?? marks.find((m) => at > m.start && at <= m.end);
  };

  const onContextMenu = (e: React.MouseEvent) => {
    const root = ref.current;
    if (!supported || !root) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (root.contains(r.startContainer) && root.contains(r.endContainer)) {
        const start = offsetOf(root, r.startContainer, r.startOffset);
        const end = offsetOf(root, r.endContainer, r.endOffset);
        if (start !== null && end !== null && end > start) {
          e.preventDefault();
          setNoteFor(null);
          setMenu({ kind: "selection", x: e.clientX, y: e.clientY, start, end });
          return;
        }
      }
    }
    const hit = markAtPoint(e.clientX, e.clientY);
    if (hit) {
      e.preventDefault();
      setNoteFor(null);
      setMenu({ kind: "mark", x: e.clientX, y: e.clientY, id: hit.id });
    }
  };

  const onClick = (e: React.MouseEvent) => {
    if (!supported) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    const hit = markAtPoint(e.clientX, e.clientY);
    if (hit?.note !== undefined) openNote(hit, e.clientX, e.clientY);
  };

  const openNote = (m: Mark, x: number, y: number) => {
    setMenu(null);
    setDraft(m.note ?? "");
    setNoteFor({ id: m.id, x, y });
  };

  const addMark = (withNote: boolean) => {
    if (menu?.kind !== "selection") return;
    const { start, end, x, y } = menu;
    const mark: Mark = { id: crypto.randomUUID(), start, end, note: withNote ? "" : undefined };
    // A new mark replaces any it overlaps, so the colours never stack.
    setMarks((list) => [...list.filter((m) => m.end <= start || m.start >= end), mark]);
    window.getSelection()?.removeAllRanges();
    setMenu(null);
    if (withNote) openNote(mark, x, y);
  };

  const clearMark = (markId: string) => {
    setMarks((list) => list.filter((m) => m.id !== markId));
    setMenu(null);
    setNoteFor(null);
  };

  /** Clear on a selection: every highlight the selected words touch. */
  const clearSelected = () => {
    if (menu?.kind !== "selection") return;
    const { start, end } = menu;
    setMarks((list) => list.filter((m) => !(m.start < end && m.end > start)));
    window.getSelection()?.removeAllRanges();
    setMenu(null);
    setNoteFor(null);
  };

  /** Clear all: every highlight and note on this question. */
  const clearAll = () => {
    setMarks(() => []);
    window.getSelection()?.removeAllRanges();
    setMenu(null);
    setNoteFor(null);
  };

  const saveNote = () => {
    if (!noteFor) return;
    const text = draft.trim();
    setMarks((list) => list.map((m) => (m.id === noteFor.id ? { ...m, note: text } : m)));
    setNoteFor(null);
  };

  // Close the menu on any click elsewhere, Escape, scroll or resize.
  useEffect(() => {
    if (!menu && !noteFor) return;
    const close = (e: Event) => {
      const t = e.target as Node | null;
      if (t && (menuRef.current?.contains(t) || noteRef.current?.parentElement?.contains(t))) return;
      setMenu(null);
      if (e.type !== "scroll") setNoteFor(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(null);
        setNoteFor(null);
      }
    };
    window.addEventListener("mousedown", close, true);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close, true);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu, noteFor]);

  useEffect(() => {
    if (menu) menuRef.current?.querySelector("button")?.focus();
  }, [menu]);
  useEffect(() => {
    if (noteFor) noteRef.current?.focus();
  }, [noteFor]);

  const place = (x: number, y: number, w: number, h: number) => ({
    left: Math.max(8, Math.min(x, window.innerWidth - w - 8)),
    top: Math.max(8, Math.min(y, window.innerHeight - h - 8)),
  });
  const noteMark = noteFor ? marks.find((m) => m.id === noteFor.id) : undefined;

  return (
    <div ref={ref} onContextMenu={onContextMenu} onClick={onClick}>
      {children}

      {menu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={menu.kind === "selection" ? "Mark the selected words" : "Highlighted words"}
          className="fixed z-[250] w-44 overflow-hidden rounded-[4px] border border-[#c1c1c1] bg-white py-1 shadow-lg"
          style={place(menu.x, menu.y, 176, 170)}
        >
          {menu.kind === "selection" ? (
            <>
              <button type="button" role="menuitem" className={menuItem} onClick={() => addMark(false)}>
                <Highlighter aria-hidden="true" className="size-4" /> Highlight
              </button>
              <button type="button" role="menuitem" className={menuItem} onClick={() => addMark(true)}>
                <StickyNote aria-hidden="true" className="size-4" /> Notes
              </button>
              {overlapping(marks, menu.start, menu.end).length > 0 && (
                <button type="button" role="menuitem" className={menuItem} onClick={clearSelected}>
                  <Eraser aria-hidden="true" className="size-4" /> Clear
                </button>
              )}
              {marks.length > 0 && (
                <button type="button" role="menuitem" className={menuItem} onClick={clearAll}>
                  <Eraser aria-hidden="true" className="size-4" /> Clear all
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                className={menuItem}
                onClick={() => {
                  const m = marks.find((x) => x.id === menu.id);
                  if (m) openNote(m, menu.x, menu.y);
                }}
              >
                <StickyNote aria-hidden="true" className="size-4" />
                {marks.find((x) => x.id === menu.id)?.note !== undefined ? "Edit note" : "Notes"}
              </button>
              <button type="button" role="menuitem" className={menuItem} onClick={() => clearMark(menu.id)}>
                <Eraser aria-hidden="true" className="size-4" /> Clear
              </button>
              {marks.length > 1 && (
                <button type="button" role="menuitem" className={menuItem} onClick={clearAll}>
                  <Eraser aria-hidden="true" className="size-4" /> Clear all
                </button>
              )}
            </>
          )}
        </div>
      )}

      {noteFor && noteMark && (
        <div
          role="dialog"
          aria-label="Note"
          className="fixed z-[250] w-72 rounded-[4px] border border-[#c1c1c1] bg-white p-3 text-black shadow-lg"
          style={place(noteFor.x, noteFor.y + 12, 288, 190)}
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-bold">Note</p>
            <button
              type="button"
              aria-label="Close note"
              onClick={() => setNoteFor(null)}
              className="rounded p-1 hover:bg-[#e6e6e6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <textarea
            ref={noteRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveNote();
            }}
            rows={3}
            aria-label="Note text"
            placeholder="Write a note…"
            className="w-full resize-none rounded-[3px] border border-[#595959] bg-white px-2 py-1.5 text-sm text-black outline-none focus-visible:ring-1 focus-visible:ring-black"
          />
          <div className="mt-2 flex justify-between gap-2">
            <button
              type="button"
              onClick={() => clearMark(noteFor.id)}
              className="rounded-[3px] px-2.5 py-1.5 text-sm text-black hover:bg-[#e6e6e6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={saveNote}
              className="rounded-[3px] bg-black px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
            >
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
