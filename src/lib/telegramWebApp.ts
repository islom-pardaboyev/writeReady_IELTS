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
const SCRIPT_WAIT_MS = 8000;

/** What Telegram signed, straight from the address (#tgWebAppData=...), as its own script reads it. Empty after moving to another page. */
export function initDataFromAddress(): string {
  try {
    return new URLSearchParams(window.location.hash.slice(1)).get('tgWebAppData') ?? '';
  } catch {
    return '';
  }
}

interface TelegramButton {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

export interface TelegramWebApp {
  initData: string;
  /** The same data, parsed but not checked: fine for showing the student's own name and photo, never for trust. */
  initDataUnsafe?: {
    user?: { id: number; first_name?: string; last_name?: string; username?: string; photo_url?: string };
  };
  colorScheme: 'light' | 'dark';
  /** 'ios', 'android', 'android_x', 'tdesktop', 'macos', 'weba', 'webk', ... */
  platform: string;
  isVersionAtLeast(version: string): boolean;
  /** Bot API 7.7+. */
  disableVerticalSwipes?(): void;
  /** Bot API 8.0+. Older Telegram apps leave these out. */
  isFullscreen?: boolean;
  requestFullscreen?(): void;
  exitFullscreen?(): void;
  ready(): void;
  expand(): void;
  close(): void;
  openLink(url: string): void;
  /** Telegram's own message box (Bot API 6.2+). */
  showAlert?(message: string, cb?: () => void): void;
  openTelegramLink(url: string): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  /** Bot API 7.10+. */
  setBottomBarColor?(color: string): void;
  /** Bot API 6.1+. */
  HapticFeedback?: {
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    selectionChanged(): void;
  };
  /** Bot API 7.8+: opens Telegram's story editor with this picture (an https address). */
  shareToStory?(mediaUrl: string, params?: { text?: string; widget_link?: { url: string; name?: string } }): void;
  /** Bot API 8.0+: asks to put the Mini App's icon on the phone's home screen. */
  addToHomeScreen?(): void;
  /** Bot API 8.0+: 'unsupported' | 'unknown' | 'added' | 'missed'. */
  checkHomeScreenStatus?(cb?: (status: string) => void): void;
  onEvent(event: string, cb: (payload?: unknown) => void): void;
  offEvent(event: string, cb: (payload?: unknown) => void): void;
  BackButton: TelegramButton;
}

declare global {
  interface Window {
    /** The Mini App's first request, started by index.html before the site's code loaded. */
    __wrTgOpen?: { initData: string; result: Promise<{ ok: boolean; data: unknown } | null> };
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

/**
 * The answer to the request index.html started for this same initData, once:
 * null when there was none or it never reached the server, so the caller asks
 * again itself.
 */
export async function takeEarlyOpen(initData: string): Promise<{ ok: boolean; data: unknown } | null> {
  const early = window.__wrTgOpen;
  if (!early || early.initData !== initData) return null;
  window.__wrTgOpen = undefined;
  return early.result;
}

let loaded: Promise<TelegramWebApp | null> | null = null;
let scheme: 'light' | 'dark' | null = inside ? schemeFromAddress() : null;
const listeners = new Set<() => void>();

/**
 * Telegram's script, loaded once, however long it takes. Null outside
 * Telegram or when it fails. For the back button and the colours, which
 * must arrive even when telegram.org is slow.
 */
export function telegramWebAppLoaded(): Promise<TelegramWebApp | null> {
  if (!inside) return Promise.resolve(null);
  if (!loaded) {
    loaded = new Promise<TelegramWebApp | null>((resolve) => {
      if (window.Telegram?.WebApp) return resolve(window.Telegram.WebApp);
      // index.html already started it on /app; otherwise start it here.
      let script = document.getElementById('tg-web-app') as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = 'tg-web-app';
        script.src = SCRIPT_URL;
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', () => resolve(window.Telegram?.WebApp ?? null));
      script.addEventListener('error', () => resolve(null));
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
        // A tablet's Telegram keeps its bar above the page yet still reports a top inset for it:
        // obeying that leaves an empty strip, so the page takes no inset there.
        const tablet = PHONES.has(app.platform) && Math.min(window.screen.width, window.screen.height) >= 700;
        const fullscreen = () => document.documentElement.classList.toggle('tg-fullscreen', Boolean(app.isFullscreen) && !tablet);
        fullscreen();
        app.onEvent('fullscreenChanged', fullscreen);
        // Once the page is scrolled, content passes under Telegram's floating buttons: index.css paints that strip.
        const scrolled = () => document.documentElement.classList.toggle('tg-scrolled', window.scrollY > 8);
        scrolled();
        window.addEventListener('scroll', scrolled, { passive: true });
        goFullscreenOnPhone(app);
      }
      return app;
    });
  }
  return loaded;
}

/**
 * The same, but a slow or stalled telegram.org gives null after a few
 * seconds, so a page waiting on it never stays on its loader for ever.
 * Pair it with telegramWebAppLoaded() for whatever must still arrive later.
 */
export function telegramWebApp(): Promise<TelegramWebApp | null> {
  return Promise.race([
    telegramWebAppLoaded(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), SCRIPT_WAIT_MS)),
  ]);
}

const PHONES = new Set(['ios', 'android', 'android_x']);

/**
 * On a phone the Mini App opens in Telegram's sheet, under Telegram's own top
 * bar, with a page that a swipe down can close. The writing screens need the
 * whole screen, and their fullscreen button is hidden on a phone, so the app
 * asks for fullscreen as soon as it opens. Telegram Desktop and the web
 * versions stay in their window: there fullscreen would cover the monitor.
 * Telegram before Bot API 8.0 has no fullscreen and stays as it is.
 */
function goFullscreenOnPhone(app: TelegramWebApp): void {
  if (!PHONES.has(app.platform)) return;
  try {
    // A swipe down inside the answer box should scroll it, not close the app.
    if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes?.();
    if (app.isVersionAtLeast('8.0') && !app.isFullscreen) app.requestFullscreen?.();
  } catch {
    /* an older Telegram app: stays in its sheet */
  }
}

/** Telegram Desktop (Windows, Mac, Linux) and the native macOS Telegram app. */
const COMPUTERS = new Set(['tdesktop', 'macos']);

/**
 * Every writing mode (Mock, Practice, Quick Write, Relax) takes the whole
 * screen inside Telegram on a computer too: it asks for fullscreen when the
 * mode opens, and the returned function leaves fullscreen again when it closes (only if this call turned it on, so a
 * student who was already fullscreen stays so). Phones are fullscreen
 * already; the web versions would cover the browser, so they stay as they are.
 * A Telegram app that can't (older than Bot API 8.0, or one that answers
 * UNSUPPORTED) just stays in its window.
 */
export function fullscreenForWriting(): () => void {
  if (!inTelegram()) return () => {};
  let app: TelegramWebApp | null = null;
  let entered = false;
  let left = false;
  const onFailed = (e?: unknown) => console.warn('Telegram fullscreen failed:', (e as { error?: string } | undefined)?.error);
  void telegramWebApp().then((a) => {
    if (left || !a || !COMPUTERS.has(a.platform) || !a.isVersionAtLeast('8.0') || a.isFullscreen) return;
    app = a;
    try {
      a.onEvent('fullscreenFailed', onFailed);
      a.requestFullscreen?.();
      entered = true;
    } catch {
      /* stays in its window */
    }
  });
  return () => {
    left = true;
    if (!app) return;
    app.offEvent('fullscreenFailed', onFailed);
    try {
      if (entered && app.isFullscreen) app.exitFullscreen?.();
    } catch {
      /* already left */
    }
  };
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
  // The exam room's header (white or dark) in place of the page, when one is on screen.
  const rgb = getComputedStyle(document.querySelector('[data-exam-header]') ?? document.body).backgroundColor.match(/\d+/g);
  if (!rgb || rgb.length < 3) return;
  const hex = `#${rgb.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  try {
    app.setHeaderColor(hex);
    app.setBackgroundColor(hex);
  } catch { /* older Telegram versions: their own colour stays */ }
  // The Mini App's tab bar sits at the bottom: Telegram's bottom strip takes its colour.
  const mini = document.querySelector('[data-miniapp]');
  const bar = mini ? getComputedStyle(mini).getPropertyValue('--ma-tabbar').trim() : '';
  try {
    if (bar && app.isVersionAtLeast('7.10')) app.setBottomBarColor?.(bar);
  } catch { /* older Telegram versions */ }
}

/** Back to the top at once. The site's smooth scrolling would glide while the screen underneath is swapped, and stop part-way down the new one. */
export function scrollToTop(): void {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}
