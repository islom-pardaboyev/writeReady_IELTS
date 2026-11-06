import { ALT_LABEL, IS_MAC, keyLabel } from "@/lib/shortcuts";

const KEY_CLASS =
  "inline-flex items-center justify-center min-w-[1.75rem] h-7 px-1.5 rounded-md border border-[var(--border-color)] border-b-2 bg-[var(--bg-subtle)] font-mono text-xs font-semibold text-[var(--text-primary)]";

/**
 * A key or key combination drawn as keycaps: pass a code for Alt + that key.
 * `compact` writes the Mac's Option key as ⌥, for tight spots like a card corner.
 */
export function ShortcutKeys({ code, keys, compact }: { code?: string; keys?: string[]; compact?: boolean }) {
  const alt = compact && IS_MAC ? "⌥" : ALT_LABEL;
  const caps = keys ?? (code ? [alt, keyLabel(code)] : []);
  return (
    <span className="inline-flex items-center gap-1">
      {caps.map((k, i) => (
        <kbd key={i} className={KEY_CLASS}>
          {k}
        </kbd>
      ))}
    </span>
  );
}
