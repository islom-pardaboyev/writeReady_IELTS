// The Mock Exam's clock and the time a student gave each part. Kept apart from
// the screen (src/pages/writing/Mock.tsx) so it can be checked offline:
// scripts/test-mock-exam.ts.

export const EXAM_SECONDS = 3600;

/** Minutes the exam paper suggests for Part 1; Part 2 gets the rest. */
const PART_1_MINUTES = 20;
/** How far over Part 1 may run before the result says so. */
const PART_1_GRACE_MINUTES = 5;
/** Below this much writing time the split says nothing useful. */
const MIN_SECONDS_FOR_ADVICE = 10 * 60;

/** Seconds spent with each part on screen. */
export type PartSeconds = Record<1 | 2, number>;

export type TimerAlert = "none" | "ten" | "five" | "up";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"} left`;

/**
 * The clock as the real test shows it: whole minutes, rounded up, so a student
 * is never told they have less time than they do. Only the last minute counts
 * seconds.
 */
export function timerText(timeLeft: number): string {
  if (timeLeft <= 0) return "Time is up";
  if (timeLeft < 60) return plural(Math.ceil(timeLeft), "second");
  return plural(Math.ceil(timeLeft / 60), "minute");
}

/** The real test warns at 10 minutes and again at 5. */
export function timerAlert(timeLeft: number): TimerAlert {
  if (timeLeft <= 0) return "up";
  if (timeLeft <= 300) return "five";
  if (timeLeft <= 600) return "ten";
  return "none";
}

/** Minutes on Part 1 and on Part 2. */
export function splitMinutes(spent: PartSeconds): [number, number] {
  return [Math.round(spent[1] / 60), Math.round(spent[2] / 60)];
}

/** One sentence when the time split cost the student, or null when it was fine. */
export function splitAdvice(spent: PartSeconds): string | null {
  if (spent[1] + spent[2] < MIN_SECONDS_FOR_ADVICE) return null;
  const [part1, part2] = splitMinutes(spent);
  if (part2 === 0) {
    return "You spent no time on Part 2. It is worth twice as much as Part 1, so leave about 40 minutes for it.";
  }
  const over = part1 - PART_1_MINUTES;
  if (over > PART_1_GRACE_MINUTES) {
    return `Part 1 took ${over} minutes longer than the ${PART_1_MINUTES} it should. Part 2 is worth twice as much, so give it the extra time.`;
  }
  return null;
}

/** Time spent as a saved draft holds it. Storage can hold anything, so every field is checked. */
export function readSpent(raw: unknown): PartSeconds {
  const from = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const seconds = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(EXAM_SECONDS, Math.floor(v))) : 0;
  return { 1: seconds(from[1]), 2: seconds(from[2]) };
}
