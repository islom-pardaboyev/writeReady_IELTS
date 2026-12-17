import { useCallback, useEffect, useState } from 'react';
import { auth } from '@/firebase/config';
import type { TopicSummary, TopicView, VocabWord } from '@/components/miniapp/api';

/**
 * The website's side of /api/vocab (api/_lib/routes/vocab.ts). The shapes are the Mini App's
 * (src/components/miniapp/api.ts): the topic reading code is shared on the server, so both
 * places get the same topic.
 */

export type { TopicSummary, TopicView, VocabWord };
export { wordKey } from '@/components/miniapp/api';

export class VocabApiError extends Error {}

export const errorMessage = (e: unknown) => (e instanceof VocabApiError ? e.message : 'Something went wrong. Please try again.');

export async function vocabCall<T>(body: Record<string, unknown>): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new VocabApiError('Please sign in again.');
  let res: Response;
  try {
    const token = await user.getIdToken();
    res = await fetch('/api/vocab', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout?.(20_000),
    });
  } catch {
    throw new VocabApiError('No connection. Check your internet and try again.');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new VocabApiError(data.error ?? 'Something went wrong. Please try again.');
  return data;
}

export interface Home {
  topics: TopicSummary[];
  continueId: string | null;
  next: { topicId: string; word: string; cefr?: string } | null;
  goal: { daily: number; today: number };
  week: { day: string; count: number }[];
  streak: number;
  learnedTotal: number;
  topicsDone: number;
  due: number;
}

export interface DueWord {
  topicId: string;
  topicName: string;
  due: string;
  word: VocabWord;
}

export interface ReviewState {
  items: DueWord[];
  dueTotal: number;
  upcoming: { today: number; tomorrow: number; soon: number; week: number };
  nextDue: string | null;
  learnedTotal: number;
}

export type Rating = 'forgot' | 'almost' | 'knew';

/**
 * A page's data, kept for the visit: going back to a page shows what it had at once and
 * refreshes it in the background, so the list and a topic never start from empty twice.
 */
const memory = new Map<string, unknown>();

/**
 * The copy also goes to this tab's sessionStorage, under the student's id, so a refresh shows the last
 * copy at once instead of an empty page. The review queue is never stored: a stale queue would be wrong.
 */
const stored = (key: string) => key !== 'review';
const slot = (key: string) => `vocab:${auth.currentUser?.uid ?? 'none'}:${key}`;
const kept = {
  get(key: string): unknown {
    const id = slot(key);
    if (memory.has(id)) return memory.get(id);
    if (!stored(key)) return undefined;
    try {
      const raw = sessionStorage.getItem(id);
      if (raw) {
        const v: unknown = JSON.parse(raw);
        memory.set(id, v);
        return v;
      }
    } catch { /* private mode or a broken copy: start from the server */ }
    return undefined;
  },
  set(key: string, value: unknown) {
    memory.set(slot(key), value);
    if (!stored(key)) return;
    try { sessionStorage.setItem(slot(key), JSON.stringify(value)); } catch { /* storage full: the memory copy is enough */ }
  },
  clear() {
    memory.clear();
    try {
      for (const k of Object.keys(sessionStorage)) if (k.startsWith('vocab:')) sessionStorage.removeItem(k);
    } catch { /* ignore */ }
  },
};

export interface Remote<T> {
  data: T | null;
  error: string | null;
  /** Reads it again. */
  reload: () => void;
  /** Changes the kept copy, for an answer the page already knows. */
  set: (change: (old: T) => T) => void;
}

export function useRemote<T>(key: string, load: () => Promise<T>): Remote<T> {
  const [data, setData] = useState<T | null>(() => (kept.get(key) as T | undefined) ?? null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Another page's data under the same hook: show its own copy, or nothing.
    setData((kept.get(key) as T | undefined) ?? null);
    setError(null);
    load().then(
      (d) => {
        if (cancelled) return;
        kept.set(key, d);
        setData(d);
      },
      (e) => {
        if (!cancelled) setError(errorMessage(e));
      },
    );
    return () => { cancelled = true; };
    // `load` is a new function every render; the key says when the request changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  const set = useCallback((change: (old: T) => T) => {
    setData((old) => {
      if (old === null) return old;
      const next = change(old);
      kept.set(key, next);
      return next;
    });
  }, [key]);
  return { data, error, reload, set };
}

/** The kept copies are the student's own: drop them when someone else signs in. */
export function forgetVocab() {
  kept.clear();
}

export const useHome = () => useRemote<Home>('home', () => vocabCall<Home>({ action: 'home' }));
export const useTopic = (id: string) => useRemote<TopicView>(`topic:${id}`, () => vocabCall<{ topic: TopicView }>({ action: 'topic', topic: id }).then((r) => r.topic));
export const useReview = () => useRemote<ReviewState>('review', () => vocabCall<ReviewState>({ action: 'review-list' }));

/** A change to the kept home after a word is marked: the counts the list and the goal card show. */
/** `todayChange` is +1 when a word was newly learned today, -1 when that is taken back, 0 otherwise. */
export function patchHomeAfterLearn(home: Home, topicId: string, learned: number, todayChange: number): Home {
  return {
    ...home,
    topics: home.topics.map((t) => (t.id === topicId ? { ...t, learned } : t)),
    learnedTotal: home.topics.reduce((n, t) => n + (t.id === topicId ? learned : t.learned), 0),
    goal: todayChange ? { ...home.goal, today: Math.max(0, home.goal.today + todayChange) } : home.goal,
  };
}

/** The part of a sentence the example marks in [brackets], split out so the page can set it apart. */
export function splitExample(text: string): { before: string; hit: string; after: string } | null {
  const m = /^(.*?)\[(.+?)\](.*)$/s.exec(text);
  return m ? { before: m[1], hit: m[2], after: m[3] } : null;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The home data this visit already has, for the counts on the section tabs. Never starts a request. */
export const peekHome = () => (kept.get('home') as Home | undefined) ?? null;

/** Changes the kept home after something the page just did (a word marked), so the list shows it when the student goes back. */
export function updateKeptHome(change: (home: Home) => Home) {
  const home = kept.get('home') as Home | undefined;
  if (home) kept.set('home', change(home));
}

/** The exercise formats a topic has data for (phase 1: choose the word, and the story). A format with no data is not shown. */
export type Format = 'choose' | 'story';

export function exerciseFormats(topic: TopicView): Format[] {
  return [...(topic.abc.length ? (['choose'] as const) : []), ...(topic.stories.length ? (['story'] as const) : [])];
}
