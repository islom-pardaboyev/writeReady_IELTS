// Kept apart from src/lib/pdfShared.ts, so counting words never loads jsPDF.

export const MIN_WORDS = { 1: 150, 2: 250 } as const;

// One rule for the editor, the report, the PDF and the server (api/_lib/wordCount.ts).
export { countWords } from "../../api/_lib/wordCount.js";
