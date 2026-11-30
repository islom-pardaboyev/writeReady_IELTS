/**
 * The site opened inside Telegram as a Mini App (the bot's "Open WriteReady"
 * button, src/pages/TelegramAppPage.tsx).
 *
 * Telegram opens writeready.uz/app with what it signed in the address
 * (#tgWebAppData=...). Telegram's own script (telegram-web-app.js) reads it
 * and gives the page the back button, the colours and closing. That script
 * is loaded only when the site really is inside Telegram, so the site in an
 * ordinary browser loads nothing more than before.
 *
 * Moving to another page of the site drops the address's #..., so the first
 * page remembers for this tab that it is inside Telegram (sessionStorage,
 * which a Telegram tab keeps until the Mini App is closed).
 */

const SCRIPT_URL = 'https://telegram.org/js/telegram-web-app.js';
const FLAG = 'wr-telegram-app';

interface TelegramButton {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

export interface TelegramWebApp {
  initData: string;
  colorScheme: 'light' | 'dark';
  /** Bot API 8.0+. Older Telegram apps leave these out. */
  isFullscreen?: boolean;
  requestFullscreen?(): void;
  exitFullscreen?(): void;
  ready(): void;
  expand(): void;
  close(): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  onEvent(event: string, cb: () => void): void;
  offEvent(event: string, cb: () => void): void;
  BackButton: TelegramButton;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
      /** telegram-widget.js, on the sign-in page (src/components/auth/TelegramSignIn.tsx). */
      Login?: { auth(options: { bot_id: number; request_access?: boolean }, cb: (data: Record<string, unknown> | false) => void): void };
    };
  }
}

function readFlag(): boolean {
  try {
    return sessionStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

/** Decided once, when the site starts: the address says Telegram, or an earlier page in this tab did. */
const inside: boolean = (() => {
  if (typeof window === 'undefined') return false;
  if (/[#&]tgWebAppData=/.test(window.location.hash)) {
    try {
      sessionStorage.setItem(FLAG, '1');
    } catch { /* a page that cannot remember only loses the back button after moving on */ }
    return true;
  }
  return readFlag();
})();

export function inTelegram(): boolean {
  return inside;
}

/** Telegram's colours from the address, before its script has loaded, so the first paint is right. */
function schemeFromAddress(): 'light' | 'dark' | null {
  const m = /[#&]tgWebAppThemeParams=([^&]*)/.exec(window.location.hash);
  if (!m) return null;
  try {
    const bg = (JSON.parse(decodeURIComponent(m[1])) as { bg_color?: string }).bg_color ?? '';
    const hex = /^#([0-9a-f]{6})$/i.exec(bg)?.[1];
    if (!hex) return null;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b < 128 ? 'dark' : 'light';
  } catch {
    return null;
  }
}

let loading: Promise<TelegramWebApp | null> | null = null;
let scheme: 'light' | 'dark' | null = inside ? schemeFromAddress() : null;
const listeners = new Set<() => void>();

/** Telegram's script, loaded once. Null outside Telegram or when it will not load. */
export function telegramWebApp(): Promise<TelegramWebApp | null> {
  if (!inside) return Promise.resolve(null);
  if (!loading) {
    loading = new Promise<TelegramWebApp | null>((resolve) => {
      if (window.Telegram?.WebApp) return resolve(window.Telegram.WebApp);
      const script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => resolve(window.Telegram?.WebApp ?? null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    }).then((app) => {
      if (app) {
        app.ready();
        app.expand();
        const follow = () => {
          scheme = app.colorScheme === 'dark' ? 'dark' : 'light';
          listeners.forEach((l) => l());
        };
        follow();
        app.onEvent('themeChanged', follow);
        // In fullscreen Telegram's own buttons float over the top of the page;
        // index.css moves the page down below them while this class is on.
        const fullscreen = () => document.documentElement.classList.toggle('tg-fullscreen', Boolean(app.isFullscreen));
        fullscreen();
        app.onEvent('fullscreenChanged', fullscreen);
      }
      return app;
    });
  }
  return loading as Promise<TelegramWebApp | null>;
}

/** Telegram's light or dark mode, or null outside Telegram (the site's own setting applies). */
export function telegramScheme(): 'light' | 'dark' | null {
  return scheme;
}

export function subscribeTelegramScheme(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Paints Telegram's own top bar and background in the page's colour, so the app looks like one piece. */
export function matchTelegramColours(app: TelegramWebApp): void {
  const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+/g);
  if (!rgb || rgb.length < 3) return;
  const hex = `#${rgb.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  try {
    app.setHeaderColor(hex);
    app.setBackgroundColor(hex);
  } catch { /* older Telegram versions: their own colour stays */ }
}
