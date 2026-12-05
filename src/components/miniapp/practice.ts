import type { VocabBundle } from './api';

/** The same shapes api/_lib/routes/tgApp.ts sends. */
export interface Question {
  id: string;
  title: string;
  prompt: string;
  options: { letter: string; text: string; value: number }[];
  rightLetter: string;
  explain: string;
}

export interface AppState {
  name: string;
  /** Today in Tashkent (yyyy-mm-dd). */
  day: string;
  connected: boolean;
  streak: number;
  week: { answered: number; right: number };
  days: { label: string; answered: boolean; today: boolean; future: boolean }[];
  today: { question: Question; chosen: number | null; review: boolean } | null;
  mistakes: number;
  dailyHour: number | null;
  customToken?: string | null;
  /** The Vocabulary list and the "Continue" topic, sent with the first open of a visit. Handed to Vocabulary, not kept. */
  vocab?: VocabBundle;
  /** Channels to join before the app works (api/_lib/channelGate.ts). Only 'open' sends it. */
  joinFirst?: { name: string; url: string }[];
  /** The exam countdown (api/_lib/miniAppExtras.ts). Only 'open' sends it; the page keeps it. */
  goal?: GoalView | null;
  /** How many corrected sentences from the student's own reports wait in My mistakes. Only 'open' sends it. */
  ownMistakes?: number;
}

/** The student's target band and exam date, with the days left (null: no date, or it has passed). */
export interface GoalView {
  band: '6.0' | '6.5' | '7.0+' | null;
  examDate: string | null;
  daysLeft: number | null;
}

/** A sentence from the student's own report, asked back: their version against the report's, in a fixed order. */
export interface OwnMistakeCard {
  id: string;
  options: string[];
  /** Index of the better version. */
  answer: number;
  why: string;
  kind: 'grammar' | 'word_choice' | 'structure' | 'coherence';
}

/** A question in My mistakes, with the wrong option the student picked (null for mistakes made before picks were kept). */
export type MistakeQuestion = Question & { chosen: number | null };

/** One answered question on screen: what was picked and whether it was right. */
export interface Answered { chosen: number; right: boolean }

/** The value of the right option. The question already carries its answer, so the page marks a pick without asking the server. */
export const rightValueOf = (q: Question) => q.options.find((o) => o.letter === q.rightLetter)?.value;

/** The bot's question titles start with an emoji for the chat; the page has its own label. */
export const plainTitle = (title: string) => title.replace(/^[^\p{L}]+/u, '');

/**
 * A question's prompt in the design's two parts: the instruction ("Which word
 * fills the gap?", 14px muted) and the question itself (18px/600). The bot's
 * prompts are "instruction\n\n<i>passage</i>", "data\n\nquestion?" or a single
 * line, so: the <i> passage is the question when there is one; else a line
 * that asks ("…?") is the instruction and the rest the question; a prompt of
 * one part is all question.
 */
export function splitPrompt(prompt: string): { ask: string; text: string } {
  const italic = /<i>([\s\S]*?)<\/i>/.exec(prompt);
  if (italic) {
    const ask = prompt.replace(italic[0], '').trim();
    return { ask, text: italic[1].trim() };
  }
  const parts = prompt.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return { ask: '', text: prompt.trim() };
  const askAt = parts.findIndex((p) => /\?\s*$/.test(p.replace(/<[^>]+>/g, '')));
  if (askAt < 0) return { ask: '', text: parts.join('\n') };
  return { ask: parts[askAt], text: parts.filter((_, i) => i !== askAt).join('\n') };
}

/** Telegram's light buzz when an answer is chosen: success when right, error when wrong. Nothing outside Telegram. */
export function answerHaptic(right: boolean) {
  try {
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(right ? 'success' : 'error');
  } catch {
    /* an older Telegram app without haptics */
  }
}

export function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'W';
}

type TgUser = { first_name?: string; last_name?: string };

export const fullNameOf = (tgUser: TgUser | undefined, fallback: string) =>
  [tgUser?.first_name, tgUser?.last_name].filter(Boolean).join(' ') || fallback || 'WriteReady';
