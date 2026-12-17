import { createContext } from 'react';
import type { User } from 'firebase/auth';
import type { UserProfile } from '../types';
import type { BorderId } from '@shared/avatarUnlock';

export interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  /**
   * 'confirm-email': the password was right, but the account's email was
   * never confirmed, so it was signed straight back out. The caller emails a
   * code (src/components/auth/EmailCodeSignIn.tsx) before letting them in.
   */
  signIn: (email: string, password: string) => Promise<'signed-in' | 'confirm-email'>;
  signInWithGoogle: () => Promise<void>;
  logOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  /** The chosen avatar, else the Google photo, else null (initials). */
  avatarUrl: string | null;
  /** The Google photo alone, offered in the avatar picker. */
  accountPhoto: string | null;
  /** Saves an avatar id on the profile; null goes back to the account's picture. */
  setAvatar: (id: string | null) => Promise<void>;
  /** Saves the avatar and/or the border together; the server checks the animated ones are earned. */
  setLook: (look: { avatar?: string | null; border?: BorderId | null }) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
