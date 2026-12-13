import { createContext } from 'react';

export type Theme = 'light' | 'dark' | 'system';

/**
 * Where the new theme spreads out from, as a growing circle: a point on the
 * screen (the toggle that was pressed), or the middle of the screen for a
 * shortcut. Leave it out to switch at once.
 */
export type ThemeOrigin = { x: number; y: number } | 'center';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme, opts?: { from?: ThemeOrigin }) => void;
  resolvedTheme: 'light' | 'dark';
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: 'system',
  setTheme: () => {},
  resolvedTheme: 'light',
});

/** The middle of an element on screen, for `setTheme(t, { from })`. */
export function centerOf(el: Element): ThemeOrigin {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
