import type { User } from 'firebase/auth';

/** Saves an animated sticker or border through the server, which checks it is earned (api/_lib/routes/avatar.ts). */
export async function saveReward(user: User, body: { avatarId?: string; borderId?: string | null }): Promise<void> {
  const res = await fetch('/api/avatar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify(body),
  });
  if (res.ok) return;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  throw new Error(data.error ?? 'Could not save it. Please try again.');
}
