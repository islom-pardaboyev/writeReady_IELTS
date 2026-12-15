/** A word's CEFR level, beside its part of speech. */
export function CefrBadge({ level }: { level: string }) {
  return (
    <span className="mx-mono shrink-0 rounded-md bg-[var(--ma-soft)] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[var(--ma-lilac)]">
      {level}
    </span>
  );
}
