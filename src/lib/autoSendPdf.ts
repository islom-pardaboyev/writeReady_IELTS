/**
 * The report PDF a paid student gets in their bot chat without asking, when
 * the report is made inside the Telegram Mini App (src/pages/FeedbackPage.tsx).
 *
 * Each report is sent once: the ones that arrived are remembered on this
 * device, so asking for the same report again does not send a second copy.
 * One that did not arrive is not remembered, and the report page's PDF button
 * sends it by hand.
 */
const KEY = 'wr_pdf_auto_sent';
const KEEP = 100;

/** Reports being sent or waiting their turn. */
const waiting = new Set<string>();
/** One at a time: a PDF freezes the page while it is built. */
let queue: Promise<void> = Promise.resolve();

function sent(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? (list as string[]) : [];
  } catch {
    return [];
  }
}

function remember(reportKey: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...sent(), reportKey].slice(-KEEP)));
  } catch {
    /* storage blocked: at worst the same report is sent again another time */
  }
}

/** What became of one report: it arrived, it did not (the page says so), or it was sent before. */
export type AutoSendResult = 'sent' | 'failed' | 'skipped';

/** `send` builds the PDF and answers whether it reached the student. Resolves when this report's turn is over. */
export function autoSendPdf(reportKey: string, send: () => Promise<boolean>): Promise<AutoSendResult> {
  if (waiting.has(reportKey) || sent().includes(reportKey)) return Promise.resolve('skipped');
  waiting.add(reportKey);
  const turn = queue.then(async (): Promise<AutoSendResult> => {
    try {
      // The report gets on screen before the build holds the page.
      await new Promise((resolve) => setTimeout(resolve, 600));
      if (await send()) {
        remember(reportKey);
        return 'sent';
      }
      return 'failed';
    } catch (e) {
      console.error('auto PDF: could not send the report:', e);
      return 'failed';
    } finally {
      waiting.delete(reportKey);
    }
  });
  queue = turn.then(() => undefined);
  return turn;
}
