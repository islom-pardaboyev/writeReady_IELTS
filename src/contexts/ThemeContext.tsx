import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ThemeContext, type Theme } from './themeContextDef';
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

  const resolvedTheme: 'light' | 'dark' =
    theme === 'system' ? (tgScheme ?? (systemDark ? 'dark' : 'light')) : theme;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  const setTheme = (t: Theme) => {
    setThemeState(t);
    try {
      localStorage.setItem('theme', t);
    } catch {}
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
