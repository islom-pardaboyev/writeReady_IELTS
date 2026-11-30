// The clocks in Practice and Quick Write. Neither ends anything: Practice
// shows time against the exam's suggestion, and Quick Write can count down a
// single task but lets the student keep writing past zero.

/** Minutes the exam suggests for each task. */
export const TARGET_MINUTES = { 1: 20, 2: 40 } as const;

/** "12:40". Minutes keep counting past an hour. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A countdown from `limit` seconds: the time left, or once it is gone, how far over. */
export function countdown(elapsed: number, limit: number): { text: string; over: boolean } {
  const left = limit - elapsed;
  return left > 0 ? { text: clockText(left), over: false } : { text: clockText(-left), over: true };
}
