import { InlineState, STATE_ACTION } from '@/components/ui/InlineState';
import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import type { useConfirm } from '@/hooks/useConfirm';

interface Connected { id: string; name: string; username: string; locked: boolean }

/**
 * The Telegram accounts connected to this account, on Account → Profile, with
 * a way to disconnect them. A connected Telegram can sign in here, so the
 * student can see which ones do and remove one that is not theirs.
 * Shows nothing when none is connected.
 */
export function TelegramCard({ user, confirm, onDisconnected }: {
  user: User;
  confirm: ReturnType<typeof useConfirm>['confirm'];
  onDisconnected: () => Promise<void>;
}) {
  const [accounts, setAccounts] = useState<Connected[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(async <T,>(body: Record<string, unknown>): Promise<T> => {
    const res = await fetch('/api/bot-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.');
    return data;
  }, [user]);

  const [listFailed, setListFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    call<{ accounts?: Connected[] }>({ action: 'list' })
      .then((d) => { if (live) setAccounts(d.accounts ?? []); })
      // Without the list there is nothing to act on; the rest of the page still works.
      .catch((e) => {
        console.error('account: could not read the Telegram connection:', e);
        if (live) setListFailed(true);
      });
    return () => { live = false; };
  }, [call, attempt]);

  if (listFailed) {
    return (
      <section aria-label="Telegram">
        <InlineState tone="failed" title="Your Telegram connection did not load" action={<button type="button" onClick={() => { setListFailed(false); setAttempt((n) => n + 1); }} className={STATE_ACTION}>Try again</button>} />
      </section>
    );
  }

  if (!accounts.length) return null;

  const disconnect = async (t: Connected) => {
    const who = t.username ? `@${t.username}` : t.name || 'this Telegram';
    const ok = await confirm(
      `${who} will no longer be able to sign in to your account.\nYou will be signed out on all your devices, this one too, and need to sign in again.`,
      { title: 'Disconnect Telegram?', confirmLabel: 'Disconnect', destructive: true },
    );
    if (!ok) return;
    setError(null);
    setBusy(t.id);
    try {
      const done = await call<{ othersSignedOut: boolean }>({ action: 'disconnect', telegramId: t.id });
      if (!done.othersSignedOut) {
        setAccounts((all) => all.filter((a) => a.id !== t.id));
        setError('Disconnected, but we could not sign out your other devices. Please write to support.');
        return;
      }
      await onDisconnected();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not disconnect. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-label="Telegram" className="flex flex-col gap-[14px] rounded-[16px] border border-ds-border bg-ds-surface p-[24px] max-sm:p-[18px]">
      <div>
        <h2 className="m-0 text-[18px] font-extrabold">Telegram</h2>
        <p className="m-0 mt-[4px] text-[13px] text-ds-subtle">
          A connected Telegram can sign in to this account and see your essays. If one is not yours, disconnect it.
        </p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-[10px] p-0">
        {accounts.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-[10px]">
            <div className="min-w-0 text-[14px] [overflow-wrap:anywhere]">
              <span className="font-semibold">{t.name || 'Telegram account'}</span>
              {t.username && <span className="text-ds-muted"> @{t.username}</span>}
            </div>
            {t.locked ? (
              <span className="text-[13px] text-ds-muted">Your sign-in</span>
            ) : (
              <button
                type="button"
                onClick={() => disconnect(t)}
                disabled={busy !== null}
                className="h-[44px] cursor-pointer rounded-[10px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-semibold text-ds-danger-text transition-colors hover:border-ds-danger disabled:cursor-default disabled:opacity-60 focus-ring-ds"
              >
                {busy === t.id ? 'Disconnecting…' : 'Disconnect'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="m-0 text-[13px] text-ds-danger-text">{error}</p>}
    </section>
  );
}
