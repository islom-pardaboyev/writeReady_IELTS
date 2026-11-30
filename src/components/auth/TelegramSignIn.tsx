import { useEffect, useState } from 'react';
import { getAuth, signInWithCustomToken } from 'firebase/auth';
import { Button } from '@/components/ui/Button';

const WIDGET_URL = 'https://telegram.org/js/telegram-widget.js?22';

/** The bot id and Telegram's login script, fetched once per page load. */
let preparing: Promise<number | null> | null = null;

function prepare(): Promise<number | null> {
  if (!preparing) {
    const botId = fetch('/api/tg-app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login-config' }),
    })
      .then((r) => r.json() as Promise<{ botId?: number | null }>)
      .then((d) => d.botId ?? null, () => null);
    const script = new Promise<boolean>((resolve) => {
      if (window.Telegram?.Login) return resolve(true);
      const s = document.createElement('script');
      s.src = WIDGET_URL;
      s.async = true;
      s.onload = () => resolve(!!window.Telegram?.Login);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
    preparing = Promise.all([botId, script]).then(([id, ok]) => (ok ? id : null));
    // A failure is not kept: the next visit to the page tries again.
    void preparing.then((id) => { if (id === null) preparing = null; });
  }
  return preparing;
}

/**
 * "Continue with Telegram" on the sign-in page, for a student whose site
 * account is already connected to their Telegram (the bot's /account →
 * Connect). Telegram's own window asks them to confirm, then the server
 * checks what Telegram signed (api/_lib/routes/tgApp.ts, action 'login').
 *
 * Telegram only allows this on the domain set for the bot in BotFather
 * (/setdomain → writeready.uz), so it does not work on localhost.
 */
export function TelegramSignIn({
  className,
  disabled,
  onBusy,
  onError,
  onSignedIn,
}: {
  className?: string;
  disabled?: boolean;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
  onSignedIn: () => void;
}) {
  const [botId, setBotId] = useState<number | null>(null);

  // Ready before the click: a window opened after waiting on the network is
  // blocked as a pop-up by most browsers.
  useEffect(() => {
    let live = true;
    void prepare().then((id) => { if (live) setBotId(id); });
    return () => { live = false; };
  }, []);

  const start = () => {
    const login = window.Telegram?.Login;
    if (!login || !botId) {
      onError('Telegram sign-in is not available right now. Please use another way.');
      return;
    }
    onError('');
    login.auth({ bot_id: botId, request_access: false }, async (data) => {
      if (!data) return; // closed the Telegram window
      onBusy(true);
      try {
        const res = await fetch('/api/tg-app', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'login', widget: data }),
        });
        const body = (await res.json().catch(() => ({}))) as { customToken?: string; error?: string };
        if (!res.ok || !body.customToken) throw new Error(body.error ?? 'Telegram sign-in failed. Please try again.');
        await signInWithCustomToken(getAuth(), body.customToken);
        onSignedIn();
      } catch (e) {
        onError(e instanceof Error ? e.message : 'Telegram sign-in failed. Please try again.');
      } finally {
        onBusy(false);
      }
    });
  };

  // Not set up (no bot token on the server, or Telegram's script blocked): no button at all.
  if (!botId) return null;

  return (
    <Button type="button" variant="outline" onClick={start} disabled={disabled} className={className}>
      <TelegramIcon />
      Continue with Telegram
    </Button>
  );
}

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
      <circle cx="12" cy="12" r="12" fill="#229ED9" />
      <path
        fill="#fff"
        d="M5.4 11.8 16.9 7.3c.5-.2 1 .1.8.9l-2 9.3c-.1.6-.5.8-1 .5l-3-2.2-1.4 1.4c-.2.2-.3.3-.6.3l.2-3.1 5.6-5c.2-.2 0-.3-.4-.1l-6.9 4.3-3-.9c-.6-.2-.6-.6.2-.9Z"
      />
    </svg>
  );
}
