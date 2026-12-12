import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { db } from '@/firebase/firebase';
import { DRAFT_PAGES, deleteDraft, listLocalDrafts, listUnfinishedDrafts, type UnfinishedDraft } from '@/hooks/useDraft';
import { DiscardToast, DraftModal } from './DraftModal';

const SEEN_KEY = 'writeready.unfinishedSeen';

/**
 * Shown on the dashboard when the student left a writing mode without handing
 * it in (computer off, browser closed): the newest draft, with its details,
 * to carry on or discard. Drafts live for 24 hours (src/hooks/useDraft.ts).
 * "Not now" hides it for this browser session; Exit in a mode deletes the
 * draft, so it never shows.
 */
export function UnfinishedWorkModal({ uid, blocked }: { uid: string; blocked?: boolean }) {
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState<UnfinishedDraft[]>([]);
  const [discarded, setDiscarded] = useState(false);
  const clearToast = useCallback(() => setDiscarded(false), []);
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(SEEN_KEY) === uid;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (hidden) return;
    let active = true;
    setDrafts(listLocalDrafts(uid));
    listUnfinishedDrafts(db, uid).then((found) => active && setDrafts(found), () => {});
    return () => {
      active = false;
    };
  }, [uid, hidden]);

  const close = () => {
    try {
      sessionStorage.setItem(SEEN_KEY, uid);
    } catch {
      /* the window just comes back next visit */
    }
    setHidden(true);
  };

  const remove = async (page: string) => {
    setDrafts((list) => list.filter((d) => d.page !== page));
    await deleteDraft(db, uid, page);
  };

  const newest = drafts[0];
  const open = !hidden && !blocked && newest !== undefined;

  return (
    <>
      {open && (
        <DraftModal
          page={newest.page}
          value={newest.value}
          savedAt={newest.savedAt}
          onContinue={() => navigate(DRAFT_PAGES[newest.page].to)}
          onClose={close}
          onDiscard={() => {
            void remove(newest.page);
            setDiscarded(true);
          }}
        />
      )}
      <DiscardToast show={discarded} onDone={clearToast} />
    </>
  );
}
