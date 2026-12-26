import { useEffect, useState } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { Check, Lock, Shuffle, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { profileName } from '../../lib/profileInfo';
import { AVATAR_IDS, AVATAR_TABS, FREE_AVATAR_IDS, avatarName, avatarSrc } from '../../lib/avatars';
import { countFeedbackReports } from '../../firebase/firestore';
import { BORDER_IDS, BORDER_REPORTS, STICKER_REPORTS, unlockedFor, type BorderId } from '@shared/avatarUnlock';
import { LoadingImg } from './LoadingImg';
import WrAvatar from './WrAvatar';

const BORDER_LABEL: Record<BorderId, string> = { ring: 'Ring', glow: 'Glow', orbit: 'Orbit', stars: 'Stars', fire: 'Fire', crown: 'Crown' };

interface Props {
  onClose: () => void;
  /** Gets what was chosen before, for Undo. */
  onSaved: (previous: string | null) => void;
}

/** A picture in a circle; the account's own one falls back to initials. */
function Picture({ src, name, className, style }: { src: string | null; name: string; className: string; style?: React.CSSProperties }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src) {
    return <LoadingImg src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(src)} className={`shrink-0 rounded-full object-cover ${className}`} style={style} />;
  }
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span aria-hidden="true" style={style} className={`grid shrink-0 place-items-center rounded-full bg-ds-primary-soft font-bold text-ds-primary-text ${className}`}>
      {initials || 'W'}
    </span>
  );
}

/** The big pictures in the dialog: with the chosen border around a real picture, else the plain circle. */
function Preview({ src, name, size, border, still }: { src: string | null; name: string; size: number; border: BorderId | null; still?: boolean }) {
  if (src && border) return <WrAvatar src={src} size={size} border={border} still={still} />;
  return <Picture src={src} name={name} className="" style={{ width: size, height: size, fontSize: size * 0.31 }} />;
}

const RING = 'shadow-[0_0_0_3px_var(--ds-surface),0_0_0_6px_var(--ds-primary)]';
const OUTLINE = 'focus-visible:outline-3 focus-visible:outline-offset-[6px] focus-visible:outline-ds-primary';
const PLAIN_BUTTON = 'inline-flex h-[44px] cursor-pointer items-center justify-center gap-[8px] rounded-[10px] border border-ds-input-border bg-ds-surface px-[16px] font-[inherit] text-[14px] font-semibold text-ds-ink transition-colors hover:bg-ds-nav-hover focus-ring-ds';

function CurrentTag() {
  return (
    <span className="absolute left-1/2 top-[-8px] -translate-x-1/2 rounded-full bg-ds-inverse px-[6px] text-[11px] font-semibold leading-[16px] text-ds-inverse-text">
      Current
    </span>
  );
}

export default function AvatarPickerDialog({ onClose, onSaved }: Props) {
  const { user, profile, accountPhoto, setLook } = useAuth();
  // Null is "no avatar": the account's own photo, else initials.
  const saved = avatarSrc(profile?.avatarId) ? profile!.avatarId! : null;
  const [draft, setDraft] = useState<string | null>(saved);
  const [tab, setTab] = useState<string>(saved?.split('/')[0] ?? AVATAR_TABS[0].key);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const savedBorder = profile?.borderId ?? null;
  const [draftBorder, setDraftBorder] = useState<BorderId | null>(savedBorder);
  // How many AI reports they have had: the stickers and borders open by it (api/_lib/avatarUnlock.ts).
  // Null until counted, so nothing says "0 of 3" to someone who already has more.
  const [reports, setReports] = useState<number | null>(null);
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    countFeedbackReports(uid).then((n) => { if (alive) setReports(n); }, () => {});
    return () => { alive = false; };
  }, [uid]);
  const open = unlockedFor(reports ?? 0);

  if (!user) return null;
  const name = profileName(user, profile);
  const ownLabel = accountPhoto ? 'Your Google photo' : 'Your initials';
  const draftSrc = draft ? avatarSrc(draft) : accountPhoto;
  const draftName = draft ? avatarName(draft) : ownLabel;
  const changed = draft !== saved || (draftSrc !== null && draftBorder !== savedBorder) || (draftSrc === null && savedBorder !== null);

  const surprise = () => {
    const others = (open.stickers ? AVATAR_IDS : FREE_AVATAR_IDS).filter((id) => id !== draft);
    const next = others[Math.floor(Math.random() * others.length)];
    setDraft(next);
    setTab(next.split('/')[0]);
  };

  const save = async () => {
    setSaving(true);
    setFailed(null);
    try {
      // A border needs a picture to go around, so initials drop it.
      const wanted = draftSrc ? draftBorder : null;
      await setLook({
        ...(draft !== saved ? { avatar: draft } : {}),
        ...(wanted !== savedBorder ? { border: wanted } : {}),
      });
      onSaved(saved);
    } catch (e) {
      console.error('Saving the avatar failed:', e);
      setFailed(e instanceof Error ? e.message : 'Could not save your avatar. Please try again.');
      setSaving(false);
    }
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-[rgba(15,23,42,0.5)] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        {/* Covers the screen: a sheet at the bottom on a phone, a dialog near the top otherwise. */}
        <DialogPrimitive.Content
          className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto overscroll-contain focus:outline-none sm:items-start sm:px-[16px] sm:py-[min(120px,8vh)]"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <div className="flex w-full flex-col bg-ds-surface text-ds-ink sheet-spring-sm animate-in duration-200 motion-reduce:animate-none max-sm:max-h-[94dvh] max-sm:overflow-y-auto max-sm:rounded-t-[32px] max-sm:pb-[max(24px,env(safe-area-inset-bottom))] max-sm:pt-[12px] sm:max-w-[760px] sm:overflow-hidden sm:rounded-[22px] sm:fade-in-0 sm:zoom-in-95">
            <span aria-hidden="true" className="mb-[20px] h-[4px] w-[40px] shrink-0 self-center rounded-full bg-ds-input-border sm:hidden" />

            <div className="flex items-center gap-[12px] px-[20px] pb-[20px] sm:items-start sm:justify-between sm:gap-[16px] sm:px-[24px] sm:pb-[16px] sm:pt-[24px]">
              <span className="sm:hidden"><Preview src={draftSrc} name={name} size={72} border={draftBorder} /></span>
              <div className="min-w-0 flex-1">
                <DialogPrimitive.Title className="m-0 font-display text-[20px] font-extrabold sm:text-[28px]">Choose your avatar</DialogPrimitive.Title>
                <DialogPrimitive.Description className="m-0 mt-[4px] text-[14px] text-ds-subtle max-sm:sr-only">
                  Shown on your profile and in the sidebar.
                </DialogPrimitive.Description>
                <p aria-hidden="true" className="m-0 text-[14px] text-ds-subtle sm:hidden">{draftName}</p>
              </div>
              <DialogPrimitive.Close aria-label="Close" className="grid size-[44px] shrink-0 cursor-pointer place-items-center rounded-[10px] border-0 bg-ds-chip text-ds-subtle focus-ring-ds">
                <X className="size-[20px]" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>

            <div className="flex flex-wrap gap-[24px] px-[20px] sm:px-[24px] sm:pb-[24px]">
              <div className="flex flex-[1_1_220px] flex-col items-center justify-center gap-[12px] rounded-[18px] bg-ds-primary-soft p-[24px] max-sm:hidden">
                <Preview src={draftSrc} name={name} size={144} border={draftBorder} />
                <div className="text-center font-display text-[20px] font-extrabold text-ds-primary-text">{draftName}</div>
                <div className="flex max-w-full items-center gap-[12px] rounded-full bg-ds-surface py-[8px] pl-[8px] pr-[16px]">
                  <Preview src={draftSrc} name={name} size={32} border={draftBorder} still />
                  <span className="truncate text-[14px] font-bold">{name}</span>
                </div>
              </div>

              <div className="flex min-w-0 flex-[999_1_380px] flex-col gap-[20px] sm:py-[4px]">
                <div role="group" aria-label="Avatar sets" className="flex justify-center gap-[4px]">
                  {AVATAR_TABS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      aria-pressed={tab === t.key}
                      onClick={() => setTab(t.key)}
                      className={`h-[36px] cursor-pointer rounded-full border-0 px-[14px] font-[inherit] text-[13px] font-semibold transition-colors focus-ring-ds ${
                        tab === t.key ? 'bg-ds-primary-soft text-ds-primary-text' : 'bg-transparent text-ds-subtle hover:bg-ds-nav-hover'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 justify-items-center gap-x-[12px] gap-y-[16px] py-[6px]">
                  {AVATAR_IDS.filter((id) => id.startsWith(`${tab}/`)).map((id) => {
                    // The one already on their profile was earned, so it never looks locked.
                    const locked = id.startsWith('animated/') && !open.stickers && id !== saved;
                    return (
                    <button
                      key={id}
                      type="button"
                      aria-label={locked ? `${avatarName(id)} (locked)` : avatarName(id)}
                      aria-pressed={draft === id}
                      aria-disabled={locked || undefined}
                      onClick={() => { if (!locked) setDraft(id); }}
                      className={`relative size-[64px] cursor-pointer rounded-full border-0 bg-transparent p-0 sm:size-[72px] ${OUTLINE} ${draft === id ? RING : 'shadow-[0_0_0_1px_var(--ds-border)]'}`}
                    >
                      <LoadingImg src={avatarSrc(id)!} alt="" width={72} height={72} loading="lazy" decoding="async" className={`block size-full rounded-full ${locked ? 'opacity-40 grayscale' : ''}`} />
                      {locked && (
                        <span className="absolute inset-0 grid place-items-center">
                          <Lock className="size-[20px] text-ds-ink" aria-hidden="true" />
                        </span>
                      )}
                      {draft === id && (
                        <span className="absolute bottom-[-4px] right-[-4px] grid size-[24px] place-items-center rounded-full border-2 border-ds-surface bg-ds-primary text-white">
                          <Check className="size-[14px]" aria-hidden="true" />
                        </span>
                      )}
                      {saved === id && <CurrentTag />}
                    </button>
                    );
                  })}
                </div>
                {tab === 'animated' && reports !== null && !open.stickers && (
                  <p className="m-0 text-center text-[13px] text-ds-subtle">
                    Unlocks after {STICKER_REPORTS} AI reports ({Math.min(reports, STICKER_REPORTS)} of {STICKER_REPORTS} so far).
                  </p>
                )}

                <div role="group" aria-label="Border" className="flex flex-col gap-[8px]">
                  <div className="text-[13px] font-semibold text-ds-subtle">Animated border</div>
                  <div className="flex flex-wrap justify-center gap-[8px]">
                    {[null, ...BORDER_IDS].map((b) => {
                      const locked = b !== null && !open.borders && b !== savedBorder;
                      const none = !draftSrc && b !== null;
                      return (
                        <button
                          key={b ?? 'none'}
                          type="button"
                          aria-label={locked ? `${b ? BORDER_LABEL[b] : 'None'} (locked)` : undefined}
                          aria-pressed={draftBorder === b}
                          aria-disabled={locked || none || undefined}
                          onClick={() => { if (!locked && !none) setDraftBorder(b); }}
                          className={`inline-flex h-[36px] cursor-pointer items-center gap-[6px] rounded-full border px-[14px] font-[inherit] text-[13px] font-semibold transition-colors focus-ring-ds ${
                            draftBorder === b ? 'border-ds-primary bg-ds-primary-soft text-ds-primary-text' : 'border-ds-border bg-transparent text-ds-subtle hover:bg-ds-nav-hover'
                          } ${locked || none ? 'opacity-50' : ''}`}
                        >
                          {locked && <Lock className="size-[13px]" aria-hidden="true" />}
                          {b ? BORDER_LABEL[b] : 'None'}
                        </button>
                      );
                    })}
                  </div>
                  {reports !== null && !open.borders && (
                    <p className="m-0 text-center text-[13px] text-ds-subtle">
                      Borders unlock after {BORDER_REPORTS} AI reports ({Math.min(reports, BORDER_REPORTS)} of {BORDER_REPORTS} so far).
                    </p>
                  )}
                  {open.borders && !draftSrc && <p className="m-0 text-center text-[13px] text-ds-subtle">A border needs a picture: pick an avatar first.</p>}
                </div>

                <button
                  type="button"
                  aria-pressed={draft === null}
                  onClick={() => setDraft(null)}
                  className={`relative flex min-h-[56px] cursor-pointer items-center gap-[12px] rounded-[14px] border bg-transparent px-[12px] py-[8px] text-left font-[inherit] transition-colors hover:bg-ds-nav-hover focus-ring-ds ${
                    draft === null ? 'border-ds-primary ring-2 ring-ds-primary' : 'border-ds-border'
                  }`}
                >
                  <Picture src={accountPhoto} name={name} className="size-[40px] text-[14px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-ds-ink">{ownLabel}</span>
                    <span className="block text-[12px] text-ds-subtle">{accountPhoto ? 'The picture on your Google account' : 'No avatar, just your initials'}</span>
                  </span>
                  {draft === null && <Check className="size-[18px] text-ds-primary-text" aria-hidden="true" />}
                  {saved === null && <CurrentTag />}
                </button>
              </div>
            </div>

            {failed && <p role="alert" className="m-0 px-[20px] pt-[12px] text-[13px] font-semibold text-ds-danger-text sm:px-[24px] sm:pb-[12px] sm:pt-0">{failed}</p>}

            <div className="flex flex-wrap items-center justify-between gap-[12px] px-[20px] pt-[20px] sm:border-t sm:border-ds-border sm:px-[24px] sm:py-[16px]">
              <button type="button" onClick={surprise} className={`${PLAIN_BUTTON} max-sm:hidden`}>
                <Shuffle className="size-[18px]" aria-hidden="true" />
                Surprise me
              </button>
              <div className="flex gap-[8px] max-sm:w-full">
                <button type="button" onClick={onClose} className={`${PLAIN_BUTTON} max-sm:hidden`}>Cancel</button>
                <button
                  type="button"
                  onClick={save}
                  disabled={!changed || saving}
                  className="h-[44px] cursor-pointer rounded-[10px] border-0 bg-ds-primary px-[20px] font-[inherit] text-[14px] font-semibold text-white transition-colors hover:bg-ds-primary-hover disabled:cursor-default disabled:opacity-45 disabled:hover:bg-ds-primary focus-ring-ds focus-visible:ring-offset-2 max-sm:h-[52px] max-sm:w-full max-sm:text-[16px]"
                >
                  {saving ? 'Saving…' : 'Save avatar'}
                </button>
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
