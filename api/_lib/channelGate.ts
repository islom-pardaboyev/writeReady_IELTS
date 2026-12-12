import { tg } from './telegramApi.js';

/**
 * The channels a student must join before the bot and the Mini App work
 * (the "subscribe first" step). Add one by its @name; the student bot must be
 * an admin of each one, or Telegram won't say who is in it.
 */
export const REQUIRED_CHANNELS = ['@writeready_ielts'];

export const channelUrl = (channel: string) => `https://t.me/${channel.replace(/^@/, '')}`;

/**
 * Whether this Telegram user is in the channel: true or false, or null when
 * Telegram won't say (the bot is not an admin there, or it timed out).
 */
async function isMember(channel: string, telegramId: string): Promise<boolean | null> {
  try {
    const m = await Promise.race([
      tg<{ status: string; is_member?: boolean }>('getChatMember', { chat_id: channel, user_id: Number(telegramId) }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), 3000)),
    ]);
    if (m.status === 'restricted') return m.is_member === true;
    return ['creator', 'administrator', 'member'].includes(m.status);
  } catch (e) {
    console.warn(`channel gate: could not check ${channel}:`, e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Where this user stands with each required channel: the ones Telegram says
 * they have not joined, and the ones it won't answer about (the bot is not an
 * admin there yet, or Telegram was slow).
 */
export async function channelStatus(telegramId: string): Promise<{ missing: string[]; unknown: string[] }> {
  const results = await Promise.all(REQUIRED_CHANNELS.map((c) => isMember(c, telegramId)));
  return {
    missing: REQUIRED_CHANNELS.filter((_, i) => results[i] === false),
    unknown: REQUIRED_CHANNELS.filter((_, i) => results[i] === null),
  };
}

/**
 * The required channels this user has not joined. A channel Telegram won't
 * answer about is left out, so a setup mistake never locks every student out.
 */
export async function missingChannels(telegramId: string): Promise<string[]> {
  return (await channelStatus(telegramId)).missing;
}

/** How long a "yes, joined" is trusted between taps inside the Mini App. */
const JOINED_TRUST_MS = 5 * 60 * 1000;
const joined = new Map<string, number>();

/**
 * missingChannels for every tap inside the Mini App: a "yes" is kept for a few
 * minutes on a warm server, so an answer does not wait on Telegram each time.
 * A "no" is never kept, so someone who has just joined is let in at once.
 * `fresh` asks Telegram again (opening the app).
 */
export async function missingForApp(telegramId: string, fresh = false): Promise<string[]> {
  if (!fresh && Date.now() - (joined.get(telegramId) ?? 0) < JOINED_TRUST_MS) return [];
  const missing = await missingChannels(telegramId);
  // "Telegram can't say" lets them in like a "yes", and is kept like one, so
  // taps do not each wait on a check that is failing.
  if (missing.length) joined.delete(telegramId);
  else joined.set(telegramId, Date.now());
  if (joined.size > 2000) joined.delete(joined.keys().next().value as string);
  return missing;
}
