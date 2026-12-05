import Logo from "/logo.png";
import { buildFeedbackPdf, FONT_FILES, type FeedbackPdfOptions, type FK } from "@/lib/feedbackPdfDoc";
import { deliverPdf } from "@/lib/pdfDeliver";
import { loadImageForPdf } from "@/lib/loadImageForPdf";
import { todayLong } from "@/lib/pdfShared";

// The feedback report PDF in the browser: loads the fonts and pictures, has
// ./feedbackPdfDoc.ts draw it, and hands it to the student.

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Fetched once per visit; a second download reuses them.
let fontFiles: Promise<Record<FK, string> | null> | null = null;
function loadFonts(): Promise<Record<FK, string> | null> {
  fontFiles ??= Promise.all(
    (Object.keys(FONT_FILES) as FK[]).map(async (k) => {
      const res = await fetch(`/fonts/${FONT_FILES[k]}.ttf`);
      if (!res.ok) throw new Error(`font ${k}`);
      return [k, toBase64(await res.arrayBuffer())] as const;
    }),
  )
    .then((pairs) => Object.fromEntries(pairs) as Record<FK, string>)
    .catch(() => {
      fontFiles = null; // try again next time
      return null;
    });
  return fontFiles;
}

/** Answers false when the Mini App could not send it to the bot chat (./pdfDeliver.ts). */
export async function downloadFeedbackPdf(options: FeedbackPdfOptions): Promise<boolean> {
  const [fonts, logo] = await Promise.all([loadFonts(), loadImageForPdf(Logo, "png")]);
  const doc = await buildFeedbackPdf(options, { fonts, logo, loadImage: (src) => loadImageForPdf(src), date: todayLong() });
  return deliverPdf(doc, options.fileName);
}
