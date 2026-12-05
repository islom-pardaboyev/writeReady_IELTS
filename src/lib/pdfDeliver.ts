import type jsPDF from "jspdf";
import { inTelegram, telegramWebApp } from "@/lib/telegramWebApp";

/** Past this a file counts as not sent, and the student is told to try again. */
const SEND_TIMEOUT_MS = 30_000;

/**
 * Hands a finished PDF to the student.
 *
 * In a browser it downloads as before. Inside the Telegram Mini App the page
 * cannot save a file (Telegram's window ignores the download), so the bot
 * sends it to the student's chat instead (api/_lib/routes/tgApp.ts, action
 * "pdf"), and Telegram's own message box says where it went. This never
 * throws inside Telegram: a PDF that could not be sent is said in that box,
 * and the screen that made it carries on. Answers false then, true otherwise.
 */
export async function deliverPdf(doc: jsPDF, fileName: string): Promise<boolean> {
  if (!inTelegram()) {
    doc.save(fileName);
    return true;
  }
  return sendToBotChat(() => doc.output("datauristring"), fileName, "PDF");
}

/**
 * The Mini App's way of saving a file: the bot sends it to the student's chat,
 * as a document, so a picture arrives at full quality. `dataUri` makes the
 * file as a data: address. Answers whether it was sent.
 */
export async function sendToBotChat(
  dataUri: () => string | Promise<string>,
  fileName: string,
  what: "PDF" | "image",
): Promise<boolean> {
  const app = await telegramWebApp();
  const say = (message: string) => {
    try {
      if (app?.showAlert) app.showAlert(message);
      else window.alert(message);
    } catch {
      window.alert(message);
    }
  };
  if (!app?.initData) {
    say(`Could not send the ${what}. Please open WriteReady from the Telegram bot and try again.`);
    return false;
  }
  // A slow or stalled network must not hold the screen that made the PDF (Mock
  // shows its feedback step only after this returns).
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const data = (await dataUri()).split(",")[1] ?? "";
    const res = await fetch("/api/tg-app", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "pdf", initData: app.initData, fileName, data }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      say(body.error ?? `Could not send the ${what}. Please try again.`);
      return false;
    }
    say(`Your ${what} is in your chat with the bot.`);
    return true;
  } catch {
    say(`The ${what} was not sent: the connection is slow or down. Please try again.`);
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}
