import { BookOpen, Link2, SpellCheck2, Target, type LucideIcon } from 'lucide-react';

// Each criterion keeps one icon and one field colour wherever the report shows
// it (the result sheet, the By criterion tab). Fields group; they never say
// good or bad: the meter and the number do that.
export const CRITERION_LOOK: Record<string, { icon: LucideIcon; well: string }> = {
  taskAchievement: { icon: Target, well: 'bg-[var(--accent)] text-[var(--accent-foreground)]' },
  coherenceCohesion: { icon: Link2, well: 'bg-field-amber text-field-ink' },
  lexicalResource: { icon: BookOpen, well: 'bg-field-mint text-field-ink' },
  grammaticalRangeAccuracy: { icon: SpellCheck2, well: 'bg-field-lilac text-field-ink' },
};

// The report's own band colours (DESIGN.md: gold marks the high bands here).
// Shared by the result sheet and the loader that stands in for it.
export function bandBar(band: number) {
  return band >= 7 ? 'bg-amber-400' : band >= 6 ? 'bg-[var(--ink-blue)]' : 'bg-rose-500';
}
