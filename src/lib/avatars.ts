// The pictures a student can pick instead of a photo (src/assets/avatars).
// Only the id ("animals/owl") is stored on their profile; a new file also goes in
// api/_lib/avatarIds.ts, and a new folder here and in firestore.rules.

// no-inline: 32 data URIs would otherwise sit in the main download.
const files = import.meta.glob('../assets/avatars/*/*.svg', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
}) as Record<string, string>;

export const AVATAR_TABS = [
  { key: 'animals', label: 'Animals' },
  { key: 'scenery', label: 'Scenery' },
  { key: 'shapes', label: 'Shapes' },
  { key: 'tools', label: 'Tools' },
  // Earned: the server lets them through (api/_lib/avatarUnlock.ts).
  { key: 'animated', label: 'Animated' },
] as const;

const AVATARS = new Map(
  Object.entries(files)
    .map(([path, url]) => [path.replace(/^.*\/avatars\//, '').replace(/\.svg$/, ''), url] as const)
    .sort(([a], [b]) => a.localeCompare(b)),
);

export const AVATAR_IDS = [...AVATARS.keys()];

/** The ones anyone can pick; the animated ones are earned. */
export const FREE_AVATAR_IDS = AVATAR_IDS.filter((id) => !id.startsWith('animated/'));

/** The picture for a stored id, or null when there is none (or it is gone). */
export function avatarSrc(id: string | null | undefined): string | null {
  return (id && AVATARS.get(id)) || null;
}

/** "animals/owl" → "Owl". */
export function avatarName(id: string): string {
  const file = id.split('/')[1] ?? id;
  return file.charAt(0).toUpperCase() + file.slice(1);
}
