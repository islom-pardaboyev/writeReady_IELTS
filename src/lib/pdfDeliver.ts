import type jsPDF from "jspdf";
import { inTelegram, telegramWebApp } from "@/lib/telegramWebApp";

/** Past this a PDF counts as not sent, and the student is told to try again. */
const SEND_TIMEOUT_MS = 30_000;

/**
 * Hands a finished PDF to the student.
 *
 * In a browser it downloads as before. Inside the Telegram Mini App the page
 * cannot save a file (Telegram's window ignores the download), so the bot
 * sends it to the student's chat instead (api/_lib/routes/tgApp.ts, action
 * "pdf"), and Telegram's own message box says where it went. This never
 * throws inside Telegram: a PDF that could not be sent is said in that box,
 * and the screen that made it carries on.
 */
export async function deliverPdf(doc: jsPDF, fileName: string): Promise<void> {
  if (!inTelegram()) {
    doc.save(fileName);
    return;
  }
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
    say("Could not send the PDF. Please open WriteReady from the Telegram bot and try again.");
    return;
  }
  // A slow or stalled network must not hold the screen that made the PDF (Mock
  // shows its feedback step only after this returns).
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const data = doc.output("datauristring").split(",")[1] ?? "";
    const res = await fetch("/api/tg-app", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "pdf", initData: app.initData, fileName, data }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      say(body.error ?? "Could not send the PDF. Please try again.");
      return;
    }
    say("Your PDF is in your chat with the bot.");
  } catch {
    say("The PDF was not sent: the connection is slow or down. Please try again.");
  } finally {
    window.clearTimeout(timer);
  }
}
