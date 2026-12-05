/**
 * The student's goal: the band they need and their exam date. Asked on the
 * site after sign-up (/welcome) or in the Telegram Mini App, and kept as
 * `goal` on users/{uid} (or on bot_users/{telegramId} for a Telegram account
 * with no site account yet). No imports, so the site (through @shared), the
 * bot and the Mini App read it the same way.
 */

export const TARGET_BANDS = ['6.0', '6.5', '7.0+'] as const;
export type TargetBand = (typeof TARGET_BANDS)[number];

export interface StudyGoal {
  /** Null: skipped. */
  band: TargetBand | null;
  /** YYYY-MM-DD, or null when not booked yet or skipped. */
  examDate: string | null;
  /** When it was answered (ms). */
  at: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The goal from a stored field, or undefined when there is none or it is malformed. */
export function readGoal(raw: unknown): StudyGoal | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const g = raw as Record<string, unknown>;
  const band = TARGET_BANDS.includes(g.band as TargetBand) ? (g.band as TargetBand) : null;
  const examDate = typeof g.examDate === 'string' && DATE.test(g.examDate) ? g.examDate : null;
  return { band, examDate, at: typeof g.at === 'number' ? g.at : 0 };
}

/** The target as a number for charts (7.0+ counts as 7.0). */
export function targetBandValue(band: TargetBand): number {
  return band === '6.0' ? 6 : band === '6.5' ? 6.5 : 7;
}

/** Whole days from `today` (YYYY-MM-DD) to the exam; null when unknown or already past. */
export function daysBetween(today: string, examDate: string | null): number | null {
  if (!examDate || !DATE.test(examDate) || !DATE.test(today)) return null;
  const days = Math.round((Date.parse(`${examDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return days >= 0 ? days : null;
}

/** The line above the bot's daily question (Telegram HTML); null when there is no exam date to count down to. */
export function countdownLine(goal: StudyGoal | undefined, today: string): string | null {
  const days = daysBetween(today, goal?.examDate ?? null);
  if (days === null) return null;
  const target = goal?.band ? ` · target <b>${goal.band}</b>` : '';
  if (days === 0) return '🍀 <b>Your exam is today.</b> Read your notes, not new questions. Good luck!';
  if (days === 1) return `⏳ <b>Your exam is tomorrow</b>${target}. One short question today, then rest.`;
  return `⏳ <b>${days} days</b> to your exam${target}.`;
}
