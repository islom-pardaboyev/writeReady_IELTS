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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[3]} ${MONTHS[Number(m[2]) - 1]}` : s;
};

/** One line of what the save changed, for the activity log. */
export function pilotSummary(before: Pilot | undefined, next: Pilot): string {
  const parts = [next.active ? `Pilot on, ${short(next.startedAt)} → ${short(next.endsAt)}` : "Pilot off"];
  if (next.examDate) parts.push(`exam ${short(next.examDate)}`);
  if (next.pausedUntil) parts.push(`paused until ${short(next.pausedUntil)}`);
  if (next.questionsSent !== !!before?.questionsSent) parts.push(next.questionsSent ? "questions received" : "questions not received");
  if (next.bandSent !== !!before?.bandSent) parts.push(next.bandSent ? "band received" : "band not received");
  if (next.note !== (before?.note ?? "")) parts.push("note changed");
  return parts.join(", ");
}
