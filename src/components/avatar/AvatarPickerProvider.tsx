import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { AvatarPickerContext } from '../../contexts/avatarPickerContext';
import { useAuth } from '../../hooks/useAuth';

const AvatarPickerDialog = lazy(() => import('./AvatarPickerDialog'));

const TOAST_MS = 6000;

interface Toast {
  /** Changes with every save, so its timer starts over. */
  at: number;
  /** What Undo puts back: an avatar id, or null for the account's own picture. */
  previous: string | null;
  /** Undoing failed. */
  failed?: boolean;
  /** The save is still on its way, so Undo waits: two saves must not cross. */
  saving?: boolean;
  /** The save failed and the old avatar is back: why, in words for the student. */
  error?: string;
}

/** The server's own sentence (why a sticker or border is not unlocked yet) is kept; a network or database error is not. */
function reasonOf(e: unknown): string {
  return e instanceof Error && e.name === 'Error' && e.message
    ? e.message
    : 'Could not save your avatar. Check your connection and try again.';
}

export function AvatarPickerProvider({ children }: { children: ReactNode }) {
  const { user, setAvatar } = useAuth();
  // Who it was opened for, so it closes by itself on sign-out.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [toast, setToast] = useState<(Toast & { uid: string }) | null>(null);
  const uid = user?.uid ?? null;

  const open = useCallback(() => {
    setToast(null);
    setOpenFor(uid);
  }, [uid]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast]);

  const undo = async () => {
    if (!toast) return;
    const { previous } = toast;
    setToast(null);
    try {
      await setAvatar(previous);
    } catch (e) {
      console.error('Undoing the avatar failed:', e);
      setToast({ ...toast, at: Date.now(), failed: true });
    }
  };

  return (
    <AvatarPickerContext.Provider value={open}>
      {children}
      {uid && openFor === uid && (
        <Suspense fallback={null}>
          <AvatarPickerDialog
            onClose={() => setOpenFor(null)}
            onSaved={(previous, saving) => {
              setOpenFor(null);
              const at = Date.now();
              setToast({ at, previous, uid, saving: true });
              saving.then(
                () => setToast((t) => (t && t.at === at ? { ...t, saving: false } : t)),
                (e) => {
                  console.error('Saving the avatar failed:', e);
                  // Said even if another toast has come since: the old avatar is back, and they should know.
                  setToast({ at: Date.now(), previous, uid, error: reasonOf(e) });
                },
              );
            }}
          />
        </Suspense>
      )}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(24px,env(safe-area-inset-top))] z-[80] flex justify-center px-[16px]">
        {toast && toast.uid === uid && (
          <div className="pointer-events-auto flex items-center gap-[16px] rounded-full bg-ds-inverse py-[4px] pl-[20px] pr-[12px] text-[14px] text-ds-inverse-text shadow-[var(--ds-shadow-panel)]">
            <span className={`font-semibold ${toast.error ? 'max-w-[min(70vw,340px)] py-[8px]' : 'whitespace-nowrap'}`}>
              {toast.error ?? (toast.failed ? 'Could not undo' : 'Avatar updated')}
            </span>
            {toast.failed || toast.error ? (
              <span className="h-[44px]" />
            ) : (
              <button type="button" onClick={undo} disabled={toast.saving} className="h-[44px] cursor-pointer border-0 bg-transparent px-[8px] font-[inherit] text-[14px] font-bold text-inherit underline disabled:cursor-default disabled:opacity-45">
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </AvatarPickerContext.Provider>
  );
}
