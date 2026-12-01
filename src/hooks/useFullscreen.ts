import { useState, useEffect, useCallback } from 'react';
import { inTelegram, telegramWebApp, telegramWebAppLoaded, type TelegramWebApp } from '@/lib/telegramWebApp';

// Browser Fullscreen API wrapper. Pressing Esc exits fullscreen natively and
// fires `fullscreenchange`, so the state stays in sync without extra handling.
//
// Inside the Telegram Mini App the browser's fullscreen does nothing, so
// Telegram's own is used instead (requestFullscreen, Bot API 8.0+). An older
// Telegram app without it just stays as it is.
export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tg, setTg] = useState<TelegramWebApp | null>(null);

  useEffect(() => {
    if (inTelegram()) {
      let live = true;
      let app: TelegramWebApp | null = null;
      const onChange = () => { if (app) setIsFullscreen(Boolean(app.isFullscreen)); };
      telegramWebAppLoaded().then((a) => {
        if (!live || !a) return;
        app = a;
        setTg(a);
        onChange();
        a.onEvent('fullscreenChanged', onChange);
      });
      return () => {
        live = false;
        app?.offEvent('fullscreenChanged', onChange);
      };
    }
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggle = useCallback(async () => {
    if (inTelegram()) {
      const app = tg ?? (await telegramWebApp());
      try {
        if (app?.isFullscreen) app.exitFullscreen?.();
        else app?.requestFullscreen?.();
      } catch {
        /* an older Telegram app: stays as it is */
      }
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      /* some browsers block fullscreen without a user gesture or by policy */
    }
  }, [tg]);

  return { isFullscreen, toggle };
}
