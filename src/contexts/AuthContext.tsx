import { useEffect, useState, type ReactNode } from 'react';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  type User,
} from 'firebase/auth';
import { mustConfirmEmail } from '@shared/emailGate';
import { auth, googlePopup } from '../firebase/config';
import { createUserProfile, getUserProfile, saveAvatarId } from '../firebase/firestore';
import { avatarSrc } from '../lib/avatars';
import { randomAvatarId } from '../../api/_lib/avatarIds.js';
import type { BorderId } from '@shared/avatarUnlock';
import { saveReward } from '../lib/avatarApi';
import { markSeen, watchSeen } from '../lib/seen';
import type { UserProfile } from '../types';
import { AuthContext } from './authContextDef';
import { clearAllDrafts } from '../hooks/useDraft';
import { forgetProgressCache } from '../lib/progressCache';
import { clearAssistantHistory } from '../lib/assistantHistory';
import { clearWritingTraces } from '../lib/writingTrace';

/**
 * A password account whose email nobody confirmed (made before sign-up asked
 * for a code, or straight through Firebase) does not get in. The server
 * refuses it too (api/_lib/shared.ts).
 */
/**
 * Asks the server for the welcome email after a new profile is made. The
 * server sends it once, only to a new account's own confirmed address
 * (api/_lib/routes/emailCode.ts, action 'welcome'). A failure is not shown:
 * the student is signed in either way.
 */
async function requestWelcomeEmail(u: User): Promise<void> {
  try {
    const token = await u.getIdToken();
    await fetch('/api/email-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'welcome' }),
    });
  } catch {
    /* no welcome email this time; nothing else depends on it */
  }
}

/** The Google photo. The provider's own copy comes first: it follows a photo changed on the Google account. */
function accountPhotoOf(u: User | null): string | null {
  return u?.providerData?.find((p) => p.providerId === 'google.com')?.photoURL ?? u?.photoURL ?? null;
}

async function mustConfirm(u: User): Promise<boolean> {
  // Most accounts never need the token read below.
  if (u.emailVerified || !u.providerData.some((p) => p.providerId === 'password')) return false;
  // How they signed in this time. Offline with an expired token, assume the password.
  const provider = await u.getIdTokenResult().then((t) => t.signInProvider, () => 'password');
  return mustConfirmEmail(provider, u.email, u.emailVerified);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  // The picture in the header and sidebar: the chosen avatar, else the Google
  // photo, else initials.
  const accountPhoto = accountPhotoOf(user);
  const avatarUrl = avatarSrc(profile?.avatarId) ?? accountPhoto;

  const loadProfile = async (u: User) => {
    let p = await getUserProfile(u.uid);
    if (!p) {
      await createUserProfile(u.uid, u.email ?? '');
      p = await getUserProfile(u.uid);
      if (u.email) void requestWelcomeEmail(u);
    }
    // An account that never had an avatar, new or old, gets a random one,
    // unless it has a Google photo. If the save fails the sign-in goes on.
    if (p && p.avatarId === undefined && !accountPhotoOf(u)) {
      const id = randomAvatarId();
      if (await saveAvatarId(u.uid, id).then(() => true, (e) => { console.error('first avatar failed:', e); return false; })) p = { ...p, avatarId: id };
    }
    setProfile(p);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u && (await mustConfirm(u))) {
        // Signing out calls back here with no user, which ends the loading.
        await signOut(auth);
        return;
      }
      // Signed out, or in as someone else, while that was being checked.
      if (u !== auth.currentUser) return;
      setUser(u);
      if (u) {
        // A profile that will not load is no reason to skip the stamp, or to
        // leave the whole app sitting on its loading screen.
        try {
          await loadProfile(u);
        } catch (e) {
          console.error('loadProfile failed:', e);
        }
        // After the profile exists, so a brand new account is never stamped
        // before it is written. Not awaited: nothing on screen waits for it.
        void markSeen();
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    // Catches the visits this callback never hears about: a tab left open for
    // days, or a phone waking up with the site still on screen.
    const unwatch = watchSeen();
    return () => {
      unsub();
      unwatch();
    };
  }, []);

  // There is no sign-up here on purpose: a password account is only made once
  // the emailed code proves the address (api/_lib/emailCode.ts).
  const signIn = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    if (!(await mustConfirm(cred.user))) return 'signed-in' as const;
    await signOut(auth);
    return 'confirm-email' as const;
  };

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider, googlePopup);
  };

  const logOut = async () => {
    await signOut(auth);
    // Essays being written stay in this browser (src/hooks/useDraft.ts); the
    // next person to sign in on this computer must not find them.
    clearAllDrafts();
    clearWritingTraces();
    forgetProgressCache();
    clearAssistantHistory();
  };

  const refreshProfile = async () => {
    if (user) await loadProfile(user);
  };

  const updateDisplayName = async (name: string) => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await updateProfile(auth.currentUser, { displayName: name });
    setUser({ ...auth.currentUser });
  };

  const setLook = async (look: { avatar?: string | null; border?: BorderId | null }) => {
    if (!user) throw new Error('Not signed in.');
    const { avatar, border } = look;
    // The animated stickers and the borders are earned, so the server saves
    // them (and says no to a student who has not earned one), in one request.
    // The plain avatars go straight through, at the same time.
    const sticker = typeof avatar === 'string' && avatar.startsWith('animated/');
    const earned = { ...(sticker ? { avatarId: avatar } : {}), ...(border !== undefined ? { borderId: border } : {}) };
    // Shown at once, everywhere the avatar is drawn; the saves follow. The two saves can end differently
    // (the plain picture accepted while the server says no to a border), so a failure puts back only
    // what it was saving, and only if nothing has changed that field since.
    const was = { avatarId: profile?.avatarId, borderId: profile?.borderId };
    setProfile((p) => {
      if (!p) return p;
      const next = { ...p };
      if (avatar !== undefined) next.avatarId = avatar ?? '';
      if (border !== undefined) next.borderId = border ?? undefined;
      return next;
    });
    const putBack = (avatarToo: boolean, borderToo: boolean) =>
      setProfile((p) => {
        if (!p) return p;
        const next = { ...p };
        if (avatarToo && avatar !== undefined && next.avatarId === (avatar ?? '')) next.avatarId = was.avatarId;
        if (borderToo && border !== undefined && next.borderId === (border ?? undefined)) next.borderId = was.borderId;
        return next;
      });
    const [plain, reward] = await Promise.allSettled([
      avatar !== undefined && !sticker ? saveAvatarId(user.uid, avatar) : null,
      Object.keys(earned).length ? saveReward(user, earned) : null,
    ]);
    if (plain.status === 'rejected') putBack(true, false);
    if (reward.status === 'rejected') putBack(sticker, border !== undefined);
    const failure = plain.status === 'rejected' ? plain : reward.status === 'rejected' ? reward : null;
    if (failure) throw failure.reason;
  };
  const setAvatar = (id: string | null) => setLook({ avatar: id });

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!auth.currentUser || !auth.currentUser.email) throw new Error('Not signed in.');
    const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
    await reauthenticateWithCredential(auth.currentUser, credential);
    await updatePassword(auth.currentUser, newPassword);
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signInWithGoogle, logOut, refreshProfile, updateDisplayName, changePassword, avatarUrl, accountPhoto, setAvatar, setLook }}>
      {children}
    </AuthContext.Provider>
  );
}
