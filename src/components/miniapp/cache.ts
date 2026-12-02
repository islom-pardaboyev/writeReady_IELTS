/**
 * The last topic list and the topics the student opened, kept on the phone so
 * the Vocabulary screens show at once the next time and refresh in the
 * background (the server's answer always replaces what is kept). Kept per
 * Telegram account, so two accounts on one phone never see each other's progress.
 */

import type { VocabBundle } from './api';

const PREFIX = 'wr-vx1:';

function who(initData: string): string {
  try {
    const user = new URLSearchParams(initData).get('user');
    const id = user ? (JSON.parse(user) as { id?: number }).id : null;
    return id ? String(id) : '';
  } catch {
    return '';
  }
}

export function readCache<T>(initData: string, key: string): T | null {
  const id = who(initData);
  if (!id) return null;
  try {
    const raw = localStorage.getItem(`${PREFIX}${id}:${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeCache(initData: string, key: string, value: unknown): void {
  const id = who(initData);
  if (!id) return;
  try {
    localStorage.setItem(`${PREFIX}${id}:${key}`, JSON.stringify(value));
  } catch {
    /* private mode or a full phone: the screens just load as before */
  }
}

// ── What 'open' already brought ──────────────────────────────────────────

/** A bundle is used for a minute at most: later the screen asks again, so it never shows old progress. */
const SEED_MS = 60_000;
let seed: { at: number; initData: string; bundle: VocabBundle } | null = null;

/** Keeps the Vocabulary data that came with the home screen, for the Vocabulary screen to start from. */
export function seedVocab(initData: string, bundle: VocabBundle): void {
  seed = { at: Date.now(), initData, bundle };
  writeCache(initData, 'topics', { topics: bundle.topics, continueId: bundle.continueId });
  if (bundle.topic) writeCache(initData, `topic:${bundle.topic.id}`, bundle.topic);
}

/** The kept bundle, once: null when there is none or it is too old. */
export function takeSeed(initData: string): VocabBundle | null {
  const s = seed;
  seed = null;
  return s && s.initData === initData && Date.now() - s.at < SEED_MS ? s.bundle : null;
}
