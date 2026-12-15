// Animated stickers and animated borders: what they are and who may use them.
// No imports from the server, so the browser reads the same numbers for the
// lock labels (src/components/avatar). The server is the only place that lets
// a save through: api/_lib/routes/avatar.ts.

/** Animated stickers; the files are in src/assets/avatars/animated. A new one goes here and there. */
export const STICKER_IDS = [
  'animated/book', 'animated/cat', 'animated/fox', 'animated/owl',
  'animated/pencil', 'animated/rocket', 'animated/star', 'animated/trophy',
] as const;

/** Animated borders around the picture (src/components/avatar/borders.css). */
export const BORDER_IDS = ['ring', 'glow', 'orbit', 'stars', 'fire', 'crown'] as const;
export type BorderId = (typeof BORDER_IDS)[number];

/** AI reports a student has had written: stickers open at the first number, borders at the second. */
export const STICKER_REPORTS = 3;
export const BORDER_REPORTS = 6;

export interface Unlocked {
  stickers: boolean;
  borders: boolean;
}

/** Everyone earns them the same way, whatever their plan: by the number of AI reports they have had. */
export function unlockedFor(reports: number): Unlocked {
  return { stickers: reports >= STICKER_REPORTS, borders: reports >= BORDER_REPORTS };
}

export function isStickerId(id: unknown): id is (typeof STICKER_IDS)[number] {
  return typeof id === 'string' && (STICKER_IDS as readonly string[]).includes(id);
}

export function isBorderId(id: unknown): id is BorderId {
  return typeof id === 'string' && (BORDER_IDS as readonly string[]).includes(id);
}
