import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { inTelegram, matchTelegramColours, telegramWebAppLoaded, type TelegramWebApp } from '@/lib/telegramWebApp';
import { useTheme } from '@/hooks/useTheme';

/**
 * The site's pages inside the Telegram Mini App: Telegram's own back button
 * (top left) returns towards the app's home screen (/app), and Telegram's top
 * bar takes the page's colour. Renders nothing, and does nothing at all in an
 * ordinary browser.
 */
export function TelegramChrome() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const [app, setApp] = useState<TelegramWebApp | null>(null);

  useEffect(() => {
    if (!inTelegram()) return;
    let live = true;
    telegramWebAppLoaded().then((tg) => { if (live) setApp(tg); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    // The home screen (/app) paints the bar itself: blue to match its top band.
    if (app && pathname !== '/app') requestAnimationFrame(() => matchTelegramColours(app));
  }, [app, resolvedTheme, pathname]);

  useEffect(() => {
    if (!app || pathname === '/app') return;
    // A page opened from the home screen goes back the way it came; one with
    // nothing behind it in this app (a reload) goes to the home screen.
    const back = () => {
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
      if (idx > 0) navigate(-1);
      else navigate('/app', { replace: true });
    };
    app.BackButton.show();
    app.BackButton.onClick(back);
    return () => {
      app.BackButton.offClick(back);
      app.BackButton.hide();
    };
  }, [app, pathname, navigate]);

  return null;
}
