// Reads the question out of a picture of a Task 1 report (question on top,
// chart below). Free and private: the OCR (Tesseract.js) runs in the browser,
// and its code and English data are fetched only when a student first uses it.

const KEYWORDS =
  /\b(charts?|graphs?|tables?|diagrams?|maps?|process(es)?|plans?|below|above|illustrates?|shows?|summari[sz]e|compar\w*|report|information|features|words|figures?|percentages?)\b/i;

/** Strips the stray marks OCR makes out of borders, icons and handles ("|", "()", "@name"). */
function cleanLine(line: string): string {
  return line
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w) && !w.startsWith("@"))
    .join(" ");
}

/** A line of real sentence text, as opposed to a chart label, table row or legend. */
function isProseLine(line: string): boolean {
  const words = line.split(" ").filter(Boolean);
  if (words.length < 4) return false;
  // Mostly real words. A sentence can hold a few figures ("in 2005 and 2010"); a label row is mostly figures.
  const wordy = words.filter((w) => /^[A-Za-z][A-Za-z'’,.;:()-]*$/.test(w)).length;
  if (wordy / words.length < 0.6) return false;
  // A table row ends in its figures; a sentence ends in a word or a full stop.
  return !/^\d+([.,]\d+)?%?$/.test(words[words.length - 1]);
}

/**
 * Picks the question out of everything OCR read from a report image. OCR does
 * not separate the question from the chart or table under it (they often come
 * back as one block), so this goes line by line: runs of sentence lines are
 * kept, table rows, labels and the "You should spend about 20 minutes"
 * boilerplate are dropped, and it stops after "Write at least 150 words.".
 */
function extractQuestion(ocrText: string): string {
  const runs: string[][] = [[]];
  for (const raw of ocrText.replace(/\r/g, "").replace(/-\n(?=[a-z])/g, "").split("\n")) {
    const line = cleanLine(raw.trim());
    if (!line) continue; // a blank line is a gap in the layout, not the end of the question
    if (isProseLine(line)) runs[runs.length - 1].push(line);
    else if (runs[runs.length - 1].length) runs.push([]);
  }

  let question = runs
    .map((r) => r.join(" ").replace(/\s+/g, " "))
    .filter((text) => text.split(" ").length >= 8 && KEYWORDS.test(text))
    .join(" ")
    .replace(/\bWRITING TASK\s*\d\b/gi, "")
    .replace(/You should spend about \d+ minutes on this task\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  // The question starts at "The …" (the chart, bar chart, process, maps: whatever it is about).
  const start = /\bThe\b/i.exec(question);
  if (start) question = question.slice(start.index);
  // No "The" and it begins mid-sentence: a first line OCR missed, so a half question is worse than none.
  else if (/^[a-z]/.test(question)) return "";
  // Only that one sentence: not "Summarise the information…" or "Write at least 150 words.".
  const sentence = /^.*?[.?!](?=\s+[A-Z]|\s*$)/s.exec(question);
  if (sentence) question = sentence[0].trim();
  return question;
}

/**
 * Small or compressed images read badly (a first line inside a bordered box
 * can vanish), so anything under about 1800px wide is enlarged first.
 */
async function enlarge(file: File | Blob): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(3, 1800 / bitmap.width);
    if (scale <= 1.1) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/png"));
  } catch {
    return file;
  }
}

/** Runs the OCR on an image file and returns just the question ("" if none was found). */
export async function detectQuestion(file: File | Blob): Promise<string> {
  // Tesseract downloads its worker, engine and English data from
  // cdn.jsdelivr.net. The Content-Security-Policy in vercel.json allows only
  // those folders, by version (tesseract.js@v7.0.0, tesseract.js-core@v7.0.0):
  // after updating tesseract.js, change the versions there too, or this stops.
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng");
  try {
    // Tesseract.js defaults to "one block of text", which loses a line that sits in a bordered box.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    const { data } = await worker.recognize(await enlarge(file));
    return extractQuestion(data.text);
  } finally {
    await worker.terminate();
  }
}
