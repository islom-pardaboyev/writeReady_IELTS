import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** One thing the palette can run: an action, a page or a record. */
export interface PaletteItem {
  id: string;
  label: string;
  /** Shown on the right: the group the item belongs to. */
  hint?: string;
  /** Extra words that find the item but are not shown. */
  keywords?: string;
  run: () => void;
}

export interface PaletteSection {
  label: string;
  items: PaletteItem[];
}

const MAX_PER_SECTION = 8;

/**
 * The ⌘K / Ctrl+K palette. Type to filter, Up and Down to move, Enter to run,
 * Esc or a click outside to close. `search` adds records (users, prompts) that
 * match what was typed, so a long list never has to be built up front.
 */
export function CommandPalette({
  open,
  onClose,
  sections,
  search,
}: {
  open: boolean;
  onClose: () => void;
  sections: PaletteSection[];
  search?: (query: string) => PaletteSection[];
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const opener = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => opener?.focus?.();
  }, [open]);

  const shown = useMemo<PaletteSection[]>(() => {
    const q = query.trim().toLowerCase();
    const pick = (s: PaletteSection) => ({
      label: s.label,
      items: (q ? s.items.filter((i) => `${i.label} ${i.hint ?? ""} ${i.keywords ?? ""}`.toLowerCase().includes(q)) : s.items).slice(0, MAX_PER_SECTION),
    });
    const base = sections.map(pick);
    const extra = q && search ? search(q).map((s) => ({ label: s.label, items: s.items.slice(0, MAX_PER_SECTION) })) : [];
    return [...base, ...extra].filter((s) => s.items.length > 0);
  }, [query, sections, search]);

  const flat = useMemo(() => shown.flatMap((s) => s.items), [shown]);
  const current = Math.min(active, Math.max(0, flat.length - 1));

  useEffect(() => {
    document.getElementById(`${listId}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current, listId]);

  if (!open) return null;

  const run = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(flat.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); run(flat[current]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  let index = -1;
  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="ad-fade-in fixed inset-0 z-30 flex justify-center bg-[rgba(20,20,30,0.3)] px-3 pt-[12vh]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search the admin panel"
        onKeyDown={onKeyDown}
        className="ad-pop-in h-fit w-[540px] max-w-full overflow-hidden rounded-xl bg-[var(--bg-card)] shadow-[0_20px_50px_rgba(0,0,0,0.18)]"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--ad-divider)] px-4 py-3.5 text-[var(--text-secondary)] focus-within:border-[var(--ring)]">
          <Search size={16} strokeWidth={1.8} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            placeholder="Search pages, users, prompts…"
            aria-label="Search pages, users, prompts"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={flat.length ? `${listId}-${current}` : undefined}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
          />
        </div>
        <div id={listId} role="listbox" aria-label="Results" className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5">
          {flat.length === 0 && <p className="px-2.5 py-6 text-center text-[13.5px] text-[var(--text-secondary)]">Nothing matches “{query.trim()}”.</p>}
          {shown.map((section) => (
            <div key={section.label} role="presentation">
              <div className="px-2.5 pb-1 pt-2 text-[11px] uppercase tracking-[0.04em] text-[var(--ad-faint)]">{section.label}</div>
              {section.items.map((item) => {
                index += 1;
                const i = index;
                return (
                  <button
                    key={item.id}
                    id={`${listId}-${i}`}
                    type="button"
                    role="option"
                    aria-selected={i === current}
                    tabIndex={-1}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(item)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[13.5px] text-[var(--text-primary)]",
                      i === current && "bg-[var(--ad-row)]",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.hint && <span className="shrink-0 text-xs text-[var(--ad-faint)]">{item.hint}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
