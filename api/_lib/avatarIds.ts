// The avatars in src/assets/avatars, listed here as well because the server
// cannot read that folder through Vite. A new picture goes in both.

export const AVATAR_IDS = [
  'animals/bear', 'animals/cat', 'animals/fox', 'animals/frog', 'animals/koala', 'animals/owl', 'animals/panda', 'animals/rabbit',
  'scenery/desert', 'scenery/forest', 'scenery/lake', 'scenery/mountains', 'scenery/night', 'scenery/samarkand', 'scenery/spring', 'scenery/sunset',
  'shapes/arch', 'shapes/blob', 'shapes/circle', 'shapes/cloud', 'shapes/diamond', 'shapes/flower', 'shapes/square', 'shapes/triangle',
  'tools/book', 'tools/coffee', 'tools/eraser', 'tools/essay', 'tools/ink', 'tools/lamp', 'tools/pencil', 'tools/plane',
] as const;

/** The one a new account starts with, so no profile is empty. */
export function randomAvatarId(): string {
  return AVATAR_IDS[Math.floor(Math.random() * AVATAR_IDS.length)];
}
