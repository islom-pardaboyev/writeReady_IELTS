/**
 * One daily-practice question (api/_lib/dailyPractice.ts). options[0] is
 * always the right answer; the bot shuffles the order it shows them in.
 * Text may use **bold**; everything else is shown as written.
 */
export interface PracticeItem {
  prompt: string;
  options: [string, string, string];
  /** One or two sentences: why the right answer is right. Shown after any answer. */
  explain: string;
}
