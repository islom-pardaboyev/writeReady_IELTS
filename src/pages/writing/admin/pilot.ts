/**
 * A pilot contract: a student who agreed to use WriteReady for a set period and
 * is checked on by hand. Stored as the `pilot` map on the user's document.
 */
export interface Pilot {
  active: boolean;
  /** yyyy-mm-dd */
  startedAt: string;
  /** yyyy-mm-dd */
  endsAt: string;
  /** yyyy-mm-dd, or "" when not set. */
  examDate: string;
  /** yyyy-mm-dd, or "" when not paused. */
  pausedUntil: string;
  note: string;
  questionsSent: boolean;
  bandSent: boolean;
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** Reads the `pilot` map off a user document; undefined when there is none. */
export function pilotOf(data: Record<string, unknown>): Pilot | undefined {
  const p = data.pilot;
  if (!p || typeof p !== "object" || Array.isArray(p)) return undefined;
  const m = p as Record<string, unknown>;
  return {
    active: m.active === true,
    startedAt: text(m.startedAt),
    endsAt: text(m.endsAt),
    examDate: text(m.examDate),
    pausedUntil: text(m.pausedUntil),
    note: text(m.note),
    questionsSent: m.questionsSent === true,
    bandSent: m.bandSent === true,
  };
}
