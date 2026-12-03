import { adminAuth } from '@/firebase/adminConfig';

/**
 * Calls to /api/staff-setup (api/_lib/routes/staffSetup.ts): setup links that
 * let teachers and learning centers choose their own password.
 */

export type StaffKind = 'center' | 'teacher';
export type LinkState = 'ok' | 'unknown' | 'used' | 'stopped' | 'expired';

/** Same shape as AccessState in api/_lib/staffSetup.ts. */
export interface AccessState {
  state: 'none' | 'sent' | 'expired' | 'set';
  passwordSetAt: number | null;
  linkExpiresAt: number | null;
}

export interface AccessStates {
  centers: Record<string, AccessState>;
  teachers: Record<string, AccessState>;
}

type Failure = { ok: false; error: string; code: string; status: number; state?: LinkState };
type Result<T> = ({ ok: true } & T) | Failure;

async function post<T>(body: Record<string, unknown>, idToken?: string): Promise<Result<T>> {
  try {
    const res = await fetch('/api/staff-setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: typeof data.error === 'string' ? data.error : 'Something went wrong. Try again.',
        code: typeof data.code === 'string' ? data.code : 'server',
        ...(typeof data.state === 'string' ? { state: data.state as LinkState } : {}),
      };
    }
    return data as Result<T>;
  } catch {
    return { ok: false, status: 0, code: 'network', error: 'Could not reach the server. Check your connection and try again.' };
  }
}

async function asAdmin<T>(body: Record<string, unknown>): Promise<Result<T>> {
  const idToken = await adminAuth.currentUser?.getIdToken().catch(() => undefined);
  if (!idToken) return { ok: false, status: 401, code: 'auth', error: 'Your session has expired. Sign in again.' };
  return post<T>(body, idToken);
}

/** Whether a link still works, and who it is for. */
export const peekSetupLink = (token: string) =>
  post<{ state: LinkState; kind?: StaffKind; name?: string; login?: string }>({ action: 'peek', token });

/** Sets the password; the link is used up. */
export const setStaffPassword = (token: string, password: string) =>
  post<{ kind: StaffKind; login: string; portal: string }>({ action: 'set', token, password });

/** Admin: a new link for a teacher or center. Their previous link stops. */
export const makeSetupLink = (kind: StaffKind, targetId: string) =>
  asAdmin<{ url: string; expiresAt: number }>({ action: 'create', kind, targetId });

/** Admin: the access state of every teacher and center. */
export const getAccessStates = () => asAdmin<AccessStates>({ action: 'status' });
