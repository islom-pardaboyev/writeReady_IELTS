import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ThemeContext, type Theme, type ThemeOrigin } from './themeContextDef';
import { subscribeTelegramScheme, telegramScheme } from '@/lib/telegramWebApp';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      return (localStorage.getItem('theme') as Theme) ?? 'system';
    } catch {
      return 'system';
    }
  });

  const [systemDark, setSystemDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Inside Telegram (the Mini App), "System" means Telegram's own light or
  // dark mode (src/lib/telegramWebApp.ts). Light or Dark picked in the menu
  // still wins there, as it does in a browser.
  const tgScheme = useSyncExternalStore(subscribeTelegramScheme, telegramScheme, () => null);

  const resolve = (t: Theme): 'light' | 'dark' =>
    t === 'system' ? (tgScheme ?? (systemDark ? 'dark' : 'light')) : t;
  const [examTheme, setExamTheme] = useState<'light' | 'dark' | null>(null);
  const resolvedTheme = examTheme ?? resolve(theme);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  const setTheme = (t: Theme, opts?: { from?: ThemeOrigin }) => {
    try {
      localStorage.setItem('theme', t);
    } catch {}

    const next = resolve(t);
    const from = opts?.from;
    const canSpread =
      from !== undefined &&
      next !== resolvedTheme &&
      typeof document.startViewTransition === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canSpread) {
      setThemeState(t);
      return;
    }

    // The new theme grows out of `from` as a circle over the old one. The
    // browser takes a picture of the page before and after; the "after" one is
    // revealed through a growing clip (src/index.css, .theme-spread).
    const { x, y } = from === 'center' ? { x: window.innerWidth / 2, y: window.innerHeight / 2 } : from;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const root = document.documentElement;
    root.classList.add('theme-spread');
    const transition = document.startViewTransition(() => {
      flushSync(() => setThemeState(t));
      root.classList.toggle('dark', next === 'dark');
    });
    transition.ready
      .then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 550, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
        );
      })
      .catch(() => {});
    transition.finished.finally(() => root.classList.remove('theme-spread'));
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme, examTheme, setExamTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
