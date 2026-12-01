import { LogoLoader } from "@/components/ui/LogoLoader";
import { inTelegram } from "@/lib/telegramWebApp";

/**
 * The PDF at the end of every writing mode (Mock, Practice, Quick Write,
 * Relax), the same way in each. Inside Telegram the PDF travels to the bot
 * chat over the network (src/lib/pdfDeliver.ts), which can take several
 * seconds, so the screen says so instead of looking stuck.
 */

/** Over the whole screen between the finish button and the result. */
export function PdfSendingOverlay({ show }: { show: boolean }) {
  if (!show) return null;
  const telegram = inTelegram();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50/90 px-6 backdrop-blur-sm dark:bg-neutral-950/90">
      <div className="flex max-w-xs flex-col items-center gap-4 text-center">
        <LogoLoader label={telegram ? "Sending your PDF" : "Saving your PDF"} />
        <p className="text-base font-semibold text-slate-900 dark:text-neutral-100">
          {telegram ? "Sending your PDF to the bot chat…" : "Saving your answers as a PDF…"}
        </p>
        <p className="text-sm leading-6 text-slate-500 dark:text-neutral-400">
          {telegram ? "This takes a few seconds. Your result opens here when it is sent." : "Your result opens here in a moment."}
        </p>
      </div>
    </div>
  );
}

/** One sentence for the result card: where the PDF went. */
export const pdfSentText = () =>
  inTelegram() ? "Your PDF is in your chat with the bot." : "Your answers are saved as a PDF.";

/** Under that sentence: for when the PDF did not reach the student. */
export function PdfAgainButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="mx-auto mt-2 block rounded text-sm font-medium text-brand-blue-600 underline underline-offset-2 hover:no-underline disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500 dark:text-brand-blue-400"
    >
      {busy ? "Sending…" : inTelegram() ? "Send the PDF again" : "Download the PDF again"}
    </button>
  );
}
