import type { Article } from '@shared/vocab/article';

/** Calls to /api/tg-app (api/_lib/routes/tgApp.ts) from the Telegram Mini App. */

export type { Article };

export class ApiError extends Error {}

const TIMEOUT_MS = 25_000;

/** A channel the student has to join before the app works. */
export interface JoinChannel { name: string; url: string }

let joinRequired: ((channels: JoinChannel[]) => void) | null = null;

/** Hears when the server refuses an action because a channel is not joined; returns the way to stop listening. */
export function onJoinRequired(listener: (channels: JoinChannel[]) => void) {
  joinRequired = listener;
  return () => { joinRequired = null; };
}

export async function call<T>(body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/tg-app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      // A request that never answers would leave a spinner up for ever; this way the student gets "Try again".
      // (Older phones' web views lack AbortSignal.timeout; they just wait.)
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(TIMEOUT_MS) : undefined,
    });
  } catch (e) {
    throw new ApiError(
      e instanceof DOMException && e.name === 'TimeoutError'
        ? 'WriteReady is taking too long to answer. Please try again.'
        : 'No connection. Check your internet and try again.',
    );
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; joinFirst?: JoinChannel[] };
  if (!res.ok && data.joinFirst?.length) joinRequired?.(data.joinFirst);
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Please try again.');
  return data;
}

export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');

/** The shapes api/_lib/vocab/store.ts sends. */
export interface TopicSummary {
  id: string;
  name: string;
  description?: string;
  level?: string;
  tint: string;
  image?: string;
  words: number;
  learned: number;
  wordList: string[];
}

export interface VocabWord {
  word: string;
  pos: string;
  meaning: string;
  /** The Uzbek translation, when the topic has one; the server sends it only with the field in the admin data. */
  uz?: string;
  synonyms?: string[];
  antonyms?: string[];
  family?: string[];
  collocations?: string[];
  example: string;
  pattern?: string;
  cefr?: string;
  warning?: string;
}

export interface TopicView {
  id: string;
  name: string;
  description?: string;
  level?: string;
  tint: string;
  image?: string;
  words: VocabWord[];
  abc: { sentence: string; options: string[]; answer: number; explain: string }[];
  stories: { title: string; text: string; blanks: { options: string[]; answer: number }[] }[];
  exam: { id: string; task: 1 | 2; text: string; practice: boolean; hint?: string; opened: boolean }[];
  /** Absent for a topic without an article: the Article tab is then not shown. */
  article?: Article;
  learned: string[];
}

export const wordKey = (word: string) => word.trim().toLowerCase();

/** The topic list with the "Continue" topic, as 'open' sends it (api/_lib/vocab/store.ts vocabBundle). */
export interface VocabBundle {
  topics: TopicSummary[];
  continueId: string | null;
  topic: TopicView | null;
}
