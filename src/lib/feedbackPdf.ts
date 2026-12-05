import jsPDF from "jspdf";
import Logo from "/logo.png";
import { deliverPdf } from "@/lib/pdfDeliver";
import { isPdfSrc, loadImageForPdf } from "@/lib/loadImageForPdf";
import { looseText } from "@/lib/feedbackResult";
import { countWords, MIN_WORDS, pdfSafe, todayLong } from "@/lib/pdfShared";
import { bandLabel } from "@shared/bandScore";
import {
  buildSentences,
  CRITERION_KEYS,
  criterionName,
  essayParagraphs,
  findSentence,
  shortBand,
  splitVocabEnglish,
  targetBand,
  type CriterionKey,
  type IssueKind,
  type ReportSentence,
} from "@/components/report/model";
import type { EnhancedFeedbackResult } from "@/types";

// The AI feedback report a student downloads, built to the PDF design in
// design_handoff_feedback_report_pdf: the same look as the feedback page,
// with every section the old PDF had. Page 1 is the score and what is inside;
// then what to fix, the next band, readability, each criterion, the essay
// (new page) with numbered sentences, sentence by sentence fixes, vocabulary,
// grammar and the model answer (new page).
//
// Everything is laid out in CSS pixels (jsPDF "px" with the px_scaling fix),
// so sizes match the design file one for one. The site's own fonts are
// embedded from public/fonts; if they cannot load (offline) the PDF is still
// made, in Helvetica.

export interface FeedbackPdfOptions {
  feedback: EnhancedFeedbackResult;
  taskNum: 1 | 2;
  question?: string | null;
  imageSrc?: string | null;
  essay: string;
  fileName: string;
  /** Where the closing "Practise your mistakes online" box links to. */
  reportUrl?: string | null;
}

// ── Colours (design tokens of the handoff) ───────────────────────────────────

const INK = "#14142b";
const INK2 = "#2e2e48";
const MUTED = "#5b5b76";
const MUTED2 = "#6b6b85";
const FAINT = "#8a8aa3";
const BORDER = "#e8e8ef";
const BORDER2 = "#cfcfe0";
const PANEL = "#f8f8fb";
const PANEL2 = "#f2f2f7";
const TRACK = "#ededf3";
const P = "#4b3cf0";
const P_SOFT = "#eeedfe";
const P_TINT = "#f4f3ff";
const P_MID = "#b4acfa";
const P_TEXT = "#3424c9";
const LIME = "#c8f03c";
const S = "#0e9f6e";
const S_TEXT = "#0b7a55";
const S_BG = "#e3f7ee";
const W_ = "#e0a100";
const W_TEXT = "#8a5a00";
const W_BG = "#fbf1d9";
const D = "#e5484d";
const D_TEXT = "#c0392b";
const D_BG = "#fdecec";
const R_TEXT = "#8a2bd6";
const R_BG = "#f5e8ff";
const CTA_SUB = "#b9b9cf";

const barColor = (b: number) => (b >= 7 ? S : b >= 6 ? P : W_);
const bandText = (b: number) => (b >= 7 ? S_TEXT : b >= 6 ? P : W_TEXT);

/** Tag colours of the sentence kinds, as in the design's table. */
const TAG: Record<IssueKind, { label: string; bg: string; fg: string; line: string }> = {
  grammar: { label: "Grammar", bg: D_BG, fg: D_TEXT, line: D },
  word: { label: "Word choice", bg: P_SOFT, fg: P_TEXT, line: P },
  flow: { label: "Coherence", bg: W_BG, fg: W_TEXT, line: P },
  read: { label: "Hard to read", bg: R_BG, fg: R_TEXT, line: R_TEXT },
  good: { label: "Strength", bg: S_BG, fg: S_TEXT, line: S },
};

const CRITERION_ABOUT: Record<CriterionKey, string> = {
  taskAchievement: "How fully and directly you answer the question",
  coherenceCohesion: "How clearly your ideas are organised and linked",
  lexicalResource: "The range and accuracy of your vocabulary",
  grammaticalRangeAccuracy: "The range and accuracy of your grammar and punctuation",
};

// ── Fonts ────────────────────────────────────────────────────────────────────

type FK = "body" | "bodyI" | "semi" | "bold" | "disp7" | "disp8" | "mono5" | "mono6";

const FONT_FILES: Record<FK, string> = {
  body: "inter-400",
  bodyI: "inter-400-italic",
  semi: "inter-600",
  bold: "inter-700",
  disp7: "wix-madefor-display-700",
  disp8: "wix-madefor-display-800",
  mono5: "ibm-plex-mono-500",
  mono6: "ibm-plex-mono-600",
};

const FALLBACK: Record<FK, [string, string]> = {
  body: ["helvetica", "normal"],
  bodyI: ["helvetica", "italic"],
  semi: ["helvetica", "bold"],
  bold: ["helvetica", "bold"],
  disp7: ["helvetica", "bold"],
  disp8: ["helvetica", "bold"],
  mono5: ["courier", "normal"],
  mono6: ["courier", "bold"],
};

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

// With the real fonts most characters print as typed; only invisible ones
// and emoji go. Helvetica needs the full Latin-1 clean-up.
function liteSafe(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .replace(/[\u{200B}-\u{200D}\u{2060}\u{FEFF}\u{AD}]/gu, "")
    .replace(/\p{Variation_Selector}/gu, "")
    .replace(/ *\p{Extended_Pictographic}/gu, "")
    .replace(/[\p{Emoji_Modifier}\p{Regional_Indicator}]/gu, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, "");
}

// ── Text runs ────────────────────────────────────────────────────────────────

/** A piece of text with one look. Runs with no space between them never wrap apart. */
interface Run {
  t: string;
  f?: FK;
  c?: string;
  size?: number;
  strike?: string;
  under?: string;
  sup?: boolean;
  /** Extra room after the run, in px. */
  padR?: number;
}
interface TextStyle {
  size: number;
  lh: number;
  f: FK;
  c: string;
  paraGap?: number;
}
interface Part {
  t: string;
  run: Run;
  x: number;
  w: number;
}
interface RLine {
  parts: Part[];
  w: number;
  gapBefore: number;
}
/** Something of known height, drawn with its top at `top`. `lines` lets a tall one break across pages. */
interface Block {
  h: number;
  draw: (top: number) => void;
  lines?: Block[];
}

const gap = (h: number): Block => ({ h, draw: () => {} });

const nonEmpty = (s: unknown): s is string => typeof s === "string" && s.trim() !== "";
const two = (n: number) => String(n).padStart(2, "0");

/** Word-level ops between two sentences: kept, dropped (only in a) or added (only in b). */
type Op = { t: string; op: "same" | "del" | "add"; from?: string };

function wordOps(a: string, b: string): Op[] {
  const A = a.trim().split(/\s+/).filter(Boolean);
  const B = b.trim().split(/\s+/).filter(Boolean);
  const n = A.length;
  const m = B.length;
  if (!n || !m || n * m > 40000) return [];
  // "2001" and "2001," are the same word: only the comma moved.
  const key = (t: string) => t.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const a2 = A.map(key);
  const b2 = B.map(key);
  const eq = (i: number, j: number) => a2[i] === b2[j];
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) L[i][j] = eq(i, j) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && eq(i, j)) {
      out.push({ t: B[j], op: "same", from: A[i] });
      i++;
      j++;
      continue;
    }
    const dels: string[] = [];
    const adds: string[] = [];
    while ((i < n || j < m) && !(i < n && j < m && eq(i, j))) {
      if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) dels.push(A[i++]);
      else adds.push(B[j++]);
    }
    dels.forEach((t) => out.push({ t, op: "del" }));
    adds.forEach((t) => out.push({ t, op: "add" }));
  }
  return out;
}

/** True when the fix changes few enough words that marking each one helps (the design's light touch). */
function lightChange(ops: Op[]): boolean {
  const a = ops.filter((o) => o.op !== "add").length;
  const b = ops.filter((o) => o.op !== "del").length;
  const del = ops.filter((o) => o.op === "del").length;
  const add = ops.filter((o) => o.op === "add").length;
  return a > 0 && b > 0 && del / a <= 0.35 && add / b <= 0.35;
}

/** Groups ops into runs, one space between groups, using `look` for each kept op kind. */
function opRuns(ops: Op[], look: Partial<Record<Op["op"], Omit<Run, "t"> | null>>, side: "a" | "b"): Run[] {
  const kept = ops.filter((o) => look[o.op] !== null && look[o.op] !== undefined);
  const runs: Run[] = [];
  let k = 0;
  while (k < kept.length) {
    const op = kept[k].op;
    const words: string[] = [];
    while (k < kept.length && kept[k].op === op) {
      const o = kept[k++];
      words.push(side === "a" && o.from ? o.from : o.t);
    }
    if (runs.length) runs.push({ t: " " });
    runs.push({ ...look[op]!, t: words.join(" ") });
  }
  return runs;
}

/** `"reasons of" → "reasons for"` reads as the wrong words struck and the right ones in bold. */
function markedRuns(text: string): Run[] {
  const re = /["“]([^"”]{1,60})["”]\s*(?:→|->|should be|becomes)\s*["“]([^"”]{1,60})["”]/g;
  const runs: Run[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) runs.push({ t: text.slice(last, at) });
    runs.push({ t: "“" }, { t: m[1], strike: INK }, { t: "” → “" }, { t: m[2], f: "bold" }, { t: "”" });
    last = at + m[0].length;
  }
  if (last < text.length) runs.push({ t: text.slice(last) });
  return runs;
}

/** Bolds each phrase where it appears in text (case ignored, whole words, longest first). */
function boldPhrases(text: string, phrases: string[], extra: Omit<Run, "t"> = { f: "bold" }): Run[] {
  const list = [...new Set(phrases.map((p) => p.trim()).filter((p) => p.length >= 3))].sort((a, b) => b.length - a.length);
  const hits: [number, number][] = [];
  const lower = text.toLowerCase();
  for (const p of list) {
    const needle = p.toLowerCase();
    let from = 0;
    for (;;) {
      const at = lower.indexOf(needle, from);
      if (at < 0) break;
      from = at + needle.length;
      const before = at === 0 ? "" : lower[at - 1];
      const after = lower[at + needle.length] ?? "";
      if (/[\p{L}\p{N}]/u.test(before) || /[\p{L}\p{N}]/u.test(after)) continue;
      if (hits.some(([a, b]) => at < b && at + needle.length > a)) continue;
      hits.push([at, at + needle.length]);
    }
  }
  hits.sort((a, b) => a[0] - b[0]);
  const runs: Run[] = [];
  let last = 0;
  for (const [a, b] of hits) {
    if (a > last) runs.push({ t: text.slice(last, a) });
    runs.push({ ...extra, t: text.slice(a, b) });
    last = b;
  }
  if (last < text.length) runs.push({ t: text.slice(last) });
  return runs;
}

// ── The PDF ──────────────────────────────────────────────────────────────────

export async function downloadFeedbackPdf({
  feedback,
  taskNum,
  question,
  imageSrc,
  essay,
  fileName,
  reportUrl,
}: FeedbackPdfOptions): Promise<boolean> {
  const [fonts, logo] = await Promise.all([loadFonts(), loadImageForPdf(Logo, "png")]);
  const doc = new jsPDF({ unit: "px", format: "a4", hotfixes: ["px_scaling"] });
  if (fonts) {
    for (const k of Object.keys(FONT_FILES) as FK[]) {
      doc.addFileToVFS(`${FONT_FILES[k]}.ttf`, fonts[k]);
      doc.addFont(`${FONT_FILES[k]}.ttf`, k, "normal");
    }
  }
  const clean = fonts ? liteSafe : pdfSafe;

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 57.6; // 0.6in
  const X = M;
  const W = pageW - M * 2;
  const TOP = M;
  const BOTTOM = pageH - M; // the footer sits in the bottom margin
  let y = TOP;

  doc.setProperties({
    title: `AI Feedback Report, Task ${taskNum}, WriteReady IELTS`,
    subject: "IELTS Writing feedback",
    creator: "WriteReady IELTS",
  });

  // ── Drawing primitives ──────────────────────────────────────────────────
  const setF = (f: FK, size: number, color?: string) => {
    if (fonts) doc.setFont(f, "normal");
    else doc.setFont(...FALLBACK[f]);
    doc.setFontSize(size * 0.75);
    if (color) doc.setTextColor(color);
  };
  const widthOf = (t: string, f: FK, size: number) => {
    setF(f, size);
    return doc.getTextWidth(clean(t));
  };
  /** Baseline of a line box of `lh` px holding text of `size` px. */
  const baseline = (top: number, size: number, lh: number) => top + lh / 2 + size * 0.35;
  const say = (t: string, x: number, bl: number, f: FK, size: number, color: string, opts: { align?: "left" | "right" | "center"; charSpace?: number } = {}) => {
    setF(f, size, color);
    doc.text(clean(t), x, bl, { align: opts.align, charSpace: opts.charSpace });
  };
  const label = (t: string, x: number, bl: number, color: string, f: FK = "semi", size = 11) =>
    say(t.toUpperCase(), x, bl, f, size, color, { charSpace: 0.06 * size * 0.75 });
  const fill = (x: number, top: number, w: number, h: number, color: string, r = 0) => {
    doc.setFillColor(color);
    if (r > 0) doc.roundedRect(x, top, w, h, Math.min(r, h / 2, w / 2), Math.min(r, h / 2, w / 2), "F");
    else doc.rect(x, top, w, h, "F");
  };
  const stroke = (x: number, top: number, w: number, h: number, color: string, r = 0, lw = 1) => {
    doc.setDrawColor(color);
    doc.setLineWidth(lw);
    if (r > 0) doc.roundedRect(x + lw / 2, top + lw / 2, w - lw, h - lw, r, r, "S");
    else doc.rect(x, top, w, h, "S");
  };
  const hline = (x: number, at: number, w: number, color = BORDER, lw = 1) => {
    doc.setDrawColor(color);
    doc.setLineWidth(lw);
    doc.line(x, at, x + w, at);
  };
  /** A rounded label; returns its width. */
  const chip = (t: string, x: number, top: number, o: { bg: string; fg: string; f?: FK; size?: number; padX?: number; h?: number; r?: number; align?: "right" }) => {
    const size = o.size ?? 12;
    const padX = o.padX ?? 8;
    const h = o.h ?? size + 9;
    const w = widthOf(t, o.f ?? "body", size) + padX * 2;
    const left = o.align === "right" ? x - w : x;
    fill(left, top, w, h, o.bg, o.r ?? 6);
    say(t, left + padX, baseline(top, size, h), o.f ?? "body", size, o.fg);
    return w;
  };

  // ── Rich text ───────────────────────────────────────────────────────────
  const fontOf = (r: Run, st: TextStyle) => r.f ?? st.f;
  const sizeOf = (r: Run, st: TextStyle) => r.size ?? st.size;

  function wrapRuns(runs: Run[], width: number, st: TextStyle): RLine[] {
    type Item = { kind: "br" } | { kind: "space"; run: Run } | { kind: "word"; parts: { t: string; run: Run }[] };
    const items: Item[] = [];
    let word: { t: string; run: Run }[] | null = null;
    for (const run of runs) {
      for (const tok of clean(run.t).split(/(\n|[ \t]+)/)) {
        if (!tok) continue;
        if (tok === "\n") {
          word = null;
          items.push({ kind: "br" });
        } else if (/^[ \t]+$/.test(tok)) {
          word = null;
          items.push({ kind: "space", run });
        } else {
          if (!word) {
            word = [];
            items.push({ kind: "word", parts: word });
          }
          word.push({ t: tok, run });
        }
      }
    }
    const pw = (t: string, run: Run) => {
      setF(fontOf(run, st), sizeOf(run, st));
      return doc.getTextWidth(t) + (run.padR ?? 0);
    };
    const lines: RLine[] = [];
    let cur: RLine = { parts: [], w: 0, gapBefore: 0 };
    let space: Run | null = null;
    const push = (next: number) => {
      lines.push(cur);
      cur = { parts: [], w: 0, gapBefore: next };
      space = null;
    };
    const maxW = width * 0.995;
    for (const it of items) {
      if (it.kind === "br") {
        if (cur.parts.length) push(st.paraGap ?? 0);
        continue;
      }
      if (it.kind === "space") {
        if (cur.parts.length) space = it.run;
        continue;
      }
      const parts = it.parts.map((p) => ({ ...p }));
      let widths = parts.map((p) => pw(p.t, p.run));
      const ww = widths.reduce((a, b) => a + b, 0);
      const sw = space ? pw(" ", space) : 0;
      if (cur.parts.length && cur.w + sw + ww > maxW) push(0);
      if (space && cur.parts.length) {
        cur.parts.push({ t: " ", run: space, x: cur.w, w: sw });
        cur.w += sw;
      }
      space = null;
      // A word wider than the line ("aaaaaaaa…", a long link) is cut where it stops fitting.
      if (!cur.parts.length && ww > maxW && parts.length === 1) {
        const run = parts[0].run;
        let chunk = "";
        for (const ch of parts[0].t) {
          if (chunk && pw(chunk + ch, run) > maxW) {
            cur.parts.push({ t: chunk, run, x: 0, w: pw(chunk, run) });
            cur.w = pw(chunk, run);
            push(0);
            chunk = ch;
          } else chunk += ch;
        }
        parts[0].t = chunk;
        widths = [pw(chunk, run)];
      }
      parts.forEach((p, k) => {
        cur.parts.push({ t: p.t, run: p.run, x: cur.w, w: widths[k] });
        cur.w += widths[k];
      });
    }
    if (cur.parts.length) lines.push(cur);
    return lines;
  }

  function drawLine(line: RLine, x: number, top: number, st: TextStyle) {
    const lh = st.size * st.lh;
    const bl = baseline(top, st.size, lh);
    for (const p of line.parts) {
      const size = sizeOf(p.run, st);
      const w = p.w - (p.run.padR ?? 0);
      if (p.t.trim()) {
        setF(fontOf(p.run, st), size, p.run.c ?? st.c);
        doc.text(p.t, x + p.x, p.run.sup ? bl - st.size * 0.38 : bl);
      }
      if (p.run.strike) hline(x + p.x, bl - size * 0.3, w, p.run.strike, 1);
      if (p.run.under) hline(x + p.x, bl + 4.5, w, p.run.under, 2);
    }
  }

  /** Text that wraps to `width` at `x`. Breaks across pages line by line. */
  function rich(runs: Run[], x: number, width: number, st: TextStyle): Block {
    const lines = wrapRuns(runs, width, st).map(
      (l): Block => ({ h: l.gapBefore + st.size * st.lh, draw: (top) => drawLine(l, x, top + l.gapBefore, st) }),
    );
    return stack(lines);
  }
  const plain = (t: string, x: number, width: number, st: TextStyle) => rich([{ t }], x, width, st);

  /** Blocks one under another with `space` between them. */
  function stack(blocks: Block[], space = 0): Block {
    const list = blocks.filter((b) => b.h > 0);
    const h = list.reduce((s, b) => s + b.h, 0) + space * Math.max(0, list.length - 1);
    const lines: Block[] = [];
    list.forEach((b, k) => {
      if (k > 0 && space) lines.push(gap(space));
      lines.push(...(b.lines ?? [b]));
    });
    return {
      h,
      lines,
      draw: (top) => {
        let t = top;
        list.forEach((b, k) => {
          if (k > 0) t += space;
          b.draw(t);
          t += b.h;
        });
      },
    };
  }

  /** A framed box around `inner` (which is already laid out at its inner x and width). */
  function box(inner: Block, o: { x?: number; w?: number; padT: number; padB?: number; fill?: string; border?: string; r?: number }): Block {
    const bx = o.x ?? X;
    const bw = o.w ?? W;
    const padB = o.padB ?? o.padT;
    const h = o.padT + inner.h + padB;
    return {
      h,
      // Too tall for a page: the frame goes and the content flows.
      lines: [gap(o.padT), ...(inner.lines ?? [inner]), gap(padB)],
      draw: (top) => {
        if (o.fill) fill(bx, top, bw, h, o.fill, o.r ?? 0);
        if (o.border) stroke(bx, top, bw, h, o.border, o.r ?? 0);
        inner.draw(top + o.padT);
      },
    };
  }

  /** Two blocks side by side, tops aligned. */
  const row = (a: Block, b: Block): Block => ({
    h: Math.max(a.h, b.h),
    draw: (top) => {
      a.draw(top);
      b.draw(top);
    },
  });

  /** A small uppercase label as a block (11px, 0.06em). */
  const labelBlock = (t: string, x: number, color: string, f: FK = "semi"): Block => ({
    h: 13.5,
    draw: (top) => label(t, x, baseline(top, 11, 13.5), color, f),
  });

  // ── Pages ───────────────────────────────────────────────────────────────
  const newPage = () => {
    doc.addPage();
    y = TOP;
  };
  const ensure = (h: number) => {
    if (y + h > BOTTOM && y > TOP + 0.5) newPage();
  };
  const place = (b: Block, after = 0) => {
    if (b.h > BOTTOM - TOP && b.lines && b.lines.length > 1) b.lines.forEach((l) => place(l));
    else {
      ensure(b.h);
      b.draw(y);
      y += b.h;
    }
    y += after;
  };

  // ── Data ────────────────────────────────────────────────────────────────
  const task1 = taskNum === 1;
  const scores = feedback.scores ?? ({} as EnhancedFeedbackResult["scores"]);
  const num = (s: unknown) => (typeof s === "number" && Number.isFinite(s) ? s : null);
  const overall = num(scores.overall);
  const target = overall === null ? 7 : targetBand(overall);
  const words = essay.trim() ? countWords(essay) : (feedback.wordCount ?? 0);
  const min = MIN_WORDS[taskNum];
  const fixes = (feedback.priorityFixes ?? []).filter(nonEmpty);
  const gapText = nonEmpty(feedback.bandGapAnalysis) ? feedback.bandGapAnalysis.trim() : "";
  const tips = (feedback.readability?.tips ?? []).filter((t) => nonEmpty(t?.problem) && nonEmpty(t?.clearer));
  const ownVoice = (feedback.ownVoice ?? []).filter((t) => nonEmpty(t?.signal) && nonEmpty(t?.makeItYours));
  const criteria = CRITERION_KEYS.map((k) => {
    const fb = feedback.feedback?.[k];
    return {
      k,
      name: criterionName(k, task1),
      band: num(scores[k]),
      good: (fb?.strengths ?? []).filter(nonEmpty),
      fix: (fb?.issues ?? []).filter(nonEmpty),
    };
  });
  const criteriaShown = criteria.filter((c) => c.good.length || c.fix.length);
  const analysis = (feedback.sentenceAnalysis ?? []).filter((s) => nonEmpty(s?.sentence));
  const sentences: ReportSentence[] = analysis.length ? buildSentences(analysis, tips, essay) : [];
  const vocab = (feedback.vocabulary ?? []).filter((v) => nonEmpty(v?.word));
  const topicColl = (feedback.topicCollocations ?? []).filter((c) => nonEmpty(c?.collocation));
  const grammar = (feedback.grammar ?? []).filter((g) => nonEmpty(g?.point));
  const mistakes = grammar.filter((g) => g.kind !== "add");
  const structures = grammar.filter((g) => g.kind === "add");
  const sample = nonEmpty(feedback.sampleResponse) ? feedback.sampleResponse.trim() : "";
  const topic = nonEmpty(feedback.topic) ? feedback.topic.trim() : "";

  // "Reaching the next band": the gap analysis, sentence by sentence, under
  // the criterion each sentence is about. What fits none is the overall row.
  const AREA: { k: CriterionKey; test: RegExp }[] = [
    { k: "grammaticalRangeAccuracy", test: /grammar|tense|article|agreement|\bverbs?\b|plural|punctuat|comma|run-on|preposition|clause|complex sentence|error/i },
    { k: "lexicalResource", test: /vocabular|\bwords?\b|collocation|phrase|lexical|synonym|repeat|repetit|spelling/i },
    { k: "coherenceCohesion", test: /coheren|cohesi|linking|linker|transition|connect|referenc|paragraph|organi[sz]/i },
    { k: "taskAchievement", test: /position|opinion|idea|example|argument|overview|conclusion|question|develop|support|key feature|trend|data|task/i },
  ];
  const gapRows: { name: string; from: number | null; to: number; text: string }[] = [];
  if (gapText) {
    const parts = gapText.split(/(?<=[.!?])\s+(?=[A-Z"“])/).filter(nonEmpty);
    const byKey = new Map<CriterionKey | "overall", string[]>();
    for (const s of parts) {
      const k = AREA.find((a) => a.test.test(s))?.k ?? "overall";
      byKey.set(k, [...(byKey.get(k) ?? []), s]);
    }
    const general = byKey.get("overall");
    if (general) gapRows.push({ name: "Overall", from: overall, to: target, text: general.join(" ") });
    for (const c of criteria) {
      const list = byKey.get(c.k);
      if (!list) continue;
      const to = c.band === null ? target : Math.max(target, Math.min(9, c.band + 0.5));
      gapRows.push({ name: c.name, from: c.band, to, text: list.join(" ") });
    }
  }

  // Sentences whose full text and fix are already in "Improve readability".
  const looseSentences = sentences.map((s) => looseText(s.text));
  const inReadability = new Set(tips.map((t) => findSentence(looseSentences, t.original ?? "")).filter((i) => i >= 0));

  type SectionId = "fix" | "next" | "read" | "voice" | "criteria" | "essay" | "sentences" | "vocab" | "topic" | "grammar" | "model";
  const TITLES: Record<SectionId, string> = {
    fix: "What to fix first",
    next: "Reaching the next band",
    read: "Improve readability",
    voice: "Make it sound like you",
    criteria: "Feedback by criterion",
    essay: "Your essay",
    sentences: "Sentence by sentence",
    vocab: "Vocabulary to learn",
    topic: "Topic collocations",
    grammar: "Grammar to practise",
    model: "Model answer",
  };
  const plan: SectionId[] = (
    [
      ["fix", fixes.length > 0],
      ["next", gapRows.length > 0],
      ["read", tips.length > 0],
      ["voice", ownVoice.length > 0],
      ["criteria", criteriaShown.length > 0],
      ["essay", true],
      ["sentences", sentences.length > 0],
      ["vocab", vocab.length > 0],
      ["topic", topicColl.length > 0],
      ["grammar", grammar.length > 0],
      ["model", !!sample],
    ] as [SectionId, boolean][]
  )
    .filter(([, on]) => on)
    .map(([id]) => id);
  const numberOf = (id: SectionId) => two(plan.indexOf(id) + 1);
  const pageOf: Partial<Record<SectionId, number>> = {};

  /** Section heading: "01 Title", optional right meta, subtitle. Kept with the start of what follows. */
  const section = (id: SectionId, sub: string, meta: string | null, first: number, o: { pageBreak?: boolean; chip?: string } = {}) => {
    const subB = plain(sub, X, W, { size: 14, lh: 1.45, f: "body", c: MUTED });
    const headH = 27.5 + 6 + subB.h + 16;
    const before = y > TOP + 0.5 ? 36 : 0;
    if (o.pageBreak && y > TOP + 0.5) newPage();
    else if (y + before + headH + Math.min(first, 160) > BOTTOM) newPage();
    else y += before;
    pageOf[id] = doc.getNumberOfPages();
    const bl = baseline(y, 22, 27.5);
    const n = numberOf(id);
    say(n, X, bl, "mono5", 14, P);
    const nx = X + widthOf(n, "mono5", 14) + 12;
    say(TITLES[id], nx, bl, "disp7", 22, INK);
    if (o.chip) chip(o.chip, X + W, y + 3, { bg: LIME, fg: INK, f: "semi", size: 12, padX: 10, h: 22, r: 11, align: "right" });
    else if (meta) say(meta, X + W, bl, "body", 13, MUTED2, { align: "right" });
    y += 27.5 + 6;
    subB.draw(y);
    y += subB.h + 16;
  };

  // ── Page 1: brand, title, score card, contents ──────────────────────────
  {
    if (logo) doc.addImage(logo.data, "PNG", X, y, 20, 20, "brand-logo", "FAST");
    say("WriteReady", X + (logo ? 28 : 0), baseline(y, 16, 20), "disp8", 16, INK);
    say(todayLong(), X + W, baseline(y, 12, 20), "body", 12, MUTED2, { align: "right" });
    y += 20 + 28;

    const status =
      words === 0
        ? "No essay text"
        : words >= min
          ? `${words} words · meets the ${min} minimum`
          : `${words} words · ${min - words} below the ${min} minimum`;
    let cx = X;
    cx += chip(`Task ${taskNum}`, cx, y, { bg: P_SOFT, fg: P, f: "semi" }) + 8;
    cx += chip(status, cx, y, { bg: PANEL2, fg: words >= min ? MUTED : W_TEXT }) + 8;
    if (topic) {
      const room = X + W - cx;
      let t = topic;
      while (t.length > 4 && widthOf(t, "body", 12) + 16 > room) t = `${t.slice(0, -2).trimEnd()}…`;
      if (widthOf(t, "body", 12) + 16 <= room) chip(t, cx, y, { bg: PANEL2, fg: MUTED });
    }
    y += 21 + 10;

    setF("disp8", 32, INK);
    doc.text("Your feedback report", X, baseline(y, 32, 36.8), { charSpace: -0.64 * 0.75 });
    y += 36.8 + 24;

    // Score card.
    const PAD = 22;
    const IX = X + PAD;
    const IW = W - PAD * 2;
    const colX = IX + 104 + 20;
    const colW = IW - 124;
    const low = overall === null ? null : Math.max(0, overall - 0.5);
    const high = overall === null ? null : Math.min(9, overall + 0.5);
    const range = rich(
      overall === null
        ? [{ t: "AI estimate of your band." }]
        : [{ t: "AI estimate. Your real band is likely between " }, { t: `${low!.toFixed(1)} and ${high!.toFixed(1)}`, f: "bold", c: INK }, { t: "." }],
      colX,
      colW,
      { size: 14, lh: 1.5, f: "body", c: MUTED },
    );
    const colH = 24 + 8 + range.h + 8 + 22;
    const row1 = Math.max(104, colH);
    const gridGap = 8;
    const rowH = 17;
    const gridH = rowH * 4 + gridGap * 3 + gridGap + 12;
    const cardH = PAD + row1 + 18 + 14 + 12 + gridH + 12 + 14 + PAD;
    const top = y;
    stroke(X, top, W, cardH, BORDER, 16);

    // Overall tile.
    const tileTop = top + PAD + (row1 - 104) / 2;
    fill(IX, tileTop, 104, 104, P, 18);
    const midX = IX + 52;
    say("Overall band", midX, tileTop + 13 + 10, "body", 11, "#ffffff", { align: "center" });
    setF("disp8", 46, "#ffffff");
    doc.text(overall === null ? "–" : overall.toFixed(1), midX, tileTop + 13 + 13.2 + 3 + 46 * 0.82, { align: "center", charSpace: -1.38 * 0.75 });
    say("±0.5", midX, tileTop + 104 - 13 - 3, "mono5", 11, "#ffffff", { align: "center" });

    // Name, range, target chips.
    let ty = top + PAD + (row1 - colH) / 2;
    say(overall === null ? "Your band" : bandLabel(overall), colX, baseline(ty, 20, 24), "disp7", 20, INK);
    ty += 24 + 8;
    range.draw(ty);
    ty += range.h + 8;
    if (overall !== null) {
      const tw = chip(`Target ${target.toFixed(1)}`, colX, ty, { bg: INK, fg: "#ffffff", f: "semi", padX: 10, h: 22, r: 11 });
      const toGo = target - overall;
      chip(toGo > 0 ? `+${toGo.toFixed(1)} to go` : "Top band", colX + tw + 6, ty, { bg: LIME, fg: INK, f: "semi", padX: 10, h: 22, r: 11 });
    }

    // By criterion.
    let gy = top + PAD + row1 + 18;
    label("By criterion", IX, baseline(gy, 11, 14), FAINT);
    const markLabel = `Band ${shortBand(target)} target`;
    say(markLabel, IX + IW, baseline(gy, 11, 14), "body", 11, FAINT, { align: "right" });
    fill(IX + IW - widthOf(markLabel, "body", 11) - 8, gy + 1.5, 2, 11, INK);
    gy += 14 + 12;
    const barX = IX + 200 + 14;
    const barW = IW - 200 - 14 - 14 - 40;
    const markX = barX + (barW * (target - 4)) / 5;
    criteria.forEach((c) => {
      const bl = baseline(gy, 14, rowH);
      say(c.name, IX, bl, "body", 14, INK);
      const barTop = gy + (rowH - 8) / 2;
      fill(barX, barTop, barW, 8, TRACK, 4);
      if (c.band !== null) fill(barX, barTop, Math.max(8, (barW * Math.min(5, Math.max(0, c.band - 4))) / 5), 8, barColor(c.band), 4);
      fill(markX - 1, barTop - 3, 2, 14, INK);
      say(c.band === null ? "–" : c.band.toFixed(1), IX + IW, bl, "mono6", 14, INK, { align: "right" });
      gy += rowH + gridGap;
    });
    for (let k = 0; k <= 5; k++) {
      const at = barX + (barW * k) / 5;
      say(String(4 + k), at, baseline(gy, 10, 12), "mono5", 10, FAINT, { align: k === 0 ? "left" : k === 5 ? "right" : "center" });
    }
    gy += 12 + 12;
    let lx = IX;
    (
      [
        [S, "7.0+ strong"],
        [P, "6.0–6.5 on track"],
        [W_, "Below 6.0 needs work"],
      ] as [string, string][]
    ).forEach(([color, text]) => {
      fill(lx, gy + 2, 10, 10, color, 3);
      say(text, lx + 16, baseline(gy, 12, 14), "body", 12, MUTED);
      lx += 16 + widthOf(text, "body", 12) + 16;
    });
    y = top + cardH + 28;
  }

  // "In this report": the box is drawn now, the pages once they are known.
  const tocTop = y;
  const tocRows = Math.ceil(plan.length / 2);
  const tocH = 18 + 13.5 + 10 + tocRows * 28 + 18 - 7;
  fill(X, tocTop, W, tocH, PANEL, 14);
  y = tocTop + tocH;

  // ── 01 What to fix first ─────────────────────────────────────────────────
  if (plan.includes("fix")) {
    const LEVEL = [
      { label: "High priority", fg: P_TEXT, bg: P_TINT, border: P_MID, sq: P, sqText: "#ffffff" },
      { label: "Medium priority", fg: W_TEXT, bg: "", border: BORDER, sq: TRACK, sqText: INK },
      { label: "Also consider", fg: MUTED2, bg: "", border: BORDER, sq: TRACK, sqText: INK },
    ];
    const tagOf = (text: string) => {
      const k = AREA.find((a) => a.test.test(text))?.k;
      return k ? criterionName(k, task1) : "";
    };
    const cards = fixes.map((fix, i) => {
      const lv = LEVEL[Math.min(i, 2)];
      const tx = X + 16 + 28 + 14;
      const tw = X + W - 16 - tx;
      const tag = tagOf(fix);
      const body = stack([labelBlock(tag ? `${lv.label} · ${tag}` : lv.label, tx, lv.fg, "bold"), rich(markedRuns(fix), tx, tw, { size: 15, lh: 1.55, f: "body", c: INK })], 4);
      const inner: Block = {
        h: Math.max(28, body.h),
        draw: (top) => {
          fill(X + 16, top, 28, 28, lv.sq, 8);
          say(String(i + 1), X + 30, baseline(top, 14, 28), "mono6", 14, lv.sqText, { align: "center" });
          body.draw(top);
        },
      };
      return box(inner, { padT: 16, fill: lv.bg || undefined, border: lv.border, r: 12 });
    });
    section("fix", "The changes that will raise your band the most, in order. Start with number 1.", null, cards[0]?.h ?? 0);
    cards.forEach((c, k) => place(c, k < cards.length - 1 ? 10 : 0));
  }

  // ── 02 Reaching the next band ────────────────────────────────────────────
  if (plan.includes("next")) {
    const rows = gapRows.map((r, k): Block => {
      const left = stack(
        [
          plain(r.name, X, 170, { size: 14, lh: 1.35, f: "semi", c: INK }),
          plain(`${r.from === null ? "–" : r.from.toFixed(1)} → ${r.to.toFixed(1)}`, X, 170, {
            size: 13,
            lh: 1.35,
            f: "mono5",
            c: r.from !== null && r.from >= 7 ? S_TEXT : P_TEXT,
          }),
        ],
        4,
      );
      const right = rich(markedRuns(r.text), X + 186, W - 186, { size: 15, lh: 1.6, f: "body", c: INK });
      const inner = row(left, right);
      const last = k === gapRows.length - 1;
      return {
        h: inner.h + 28,
        draw: (top) => {
          hline(X, top, W);
          inner.draw(top + 14);
          if (last) hline(X, top + inner.h + 28, W);
        },
      };
    });
    section(
      "next",
      overall !== null && overall < 9
        ? `What stands between your ${overall.toFixed(1)} and a higher band, criterion by criterion.`
        : "What the examiner would look for at a higher band, criterion by criterion.",
      null,
      rows[0]?.h ?? 0,
    );
    rows.forEach((r, k) => place(r, k < rows.length - 1 ? 10 : 0));
  }

  // A card with a title, "YOU WROTE", an optional note and a green box (readability, own voice).
  const tipCard = (title: string, wrote: string, note: string, greenLabel: string, green: string) => {
    const ix = X + 18;
    const iw = W - 36;
    const parts: Block[] = [plain(title, ix, iw, { size: 15, lh: 1.4, f: "semi", c: INK })];
    if (nonEmpty(wrote)) {
      parts.push(
        stack(
          [
            labelBlock(`You wrote · ${countWords(wrote)} words`, ix, FAINT),
            plain(`“${wrote.trim()}”`, ix, iw, { size: 14, lh: 1.6, f: "body", c: MUTED }),
          ],
          6,
        ),
      );
    }
    if (nonEmpty(note)) parts.push(plain(note, ix, iw, { size: 14, lh: 1.55, f: "body", c: INK2 }));
    const g = stack([labelBlock(greenLabel, ix + 14, S_TEXT), plain(green, ix + 14, iw - 28, { size: 15, lh: 1.6, f: "body", c: INK })], 6);
    parts.push(box(g, { x: ix, w: iw, padT: 12, fill: S_BG, r: 10 }));
    return box(stack(parts, 12), { padT: 18, border: BORDER, r: 14 });
  };

  // ── 03 Improve readability ───────────────────────────────────────────────
  if (plan.includes("read")) {
    const cards = tips.map((t) => tipCard(t.problem, t.original ?? "", "", "Easier to read", t.clearer));
    section(
      "read",
      nonEmpty(feedback.readability?.summary) ? feedback.readability!.summary : "Places where an examiner has to slow down, and how to make them easier to follow.",
      null,
      cards[0]?.h ?? 0,
    );
    cards.forEach((c, k) => place(c, k < cards.length - 1 ? 14 : 0));
  }

  // ── Make it sound like you ───────────────────────────────────────────────
  if (plan.includes("voice")) {
    const cards = ownVoice.map((t) => tipCard(t.signal, t.quote ?? "", t.why ?? "", "More personal", t.makeItYours));
    section(
      "voice",
      "Examiners reward ideas that are specific and personal. These passages could open any essay, so they earn less than they could.",
      null,
      cards[0]?.h ?? 0,
    );
    cards.forEach((c, k) => place(c, k < cards.length - 1 ? 14 : 0));
  }

  // ── 04 Feedback by criterion ─────────────────────────────────────────────
  if (plan.includes("criteria")) {
    const cards = criteriaShown.map((c): Block => {
      const headName = plain(c.name, X + 18, W - 110, { size: 16, lh: 1.3, f: "bold", c: INK });
      const headAbout = plain(CRITERION_ABOUT[c.k], X + 18, W - 110, { size: 13, lh: 1.4, f: "body", c: MUTED2 });
      const headH = 14 + headName.h + headAbout.h + 14;
      const both = c.good.length > 0 && c.fix.length > 0;
      const colW = both ? (W - 36 - 20) / 2 : W - 36;
      const col = (title: string, color: string, items: string[], x: number) =>
        stack([labelBlock(title, x, color, "bold"), ...items.map((t) => rich(markedRuns(t), x, colW, { size: 14, lh: 1.55, f: "body", c: INK }))], 8);
      const cols: Block[] = [];
      if (c.good.length) cols.push(col("What worked", S_TEXT, c.good, X + 18));
      if (c.fix.length) cols.push(col("To improve", P_TEXT, c.fix, X + 18 + (both ? colW + 20 : 0)));
      const body = cols.length === 2 ? row(cols[0], cols[1]) : cols[0];
      const h = headH + 16 + body.h + 16;
      return {
        h,
        draw: (top) => {
          fill(X, top, W, headH + 14, PANEL, 14);
          fill(X, top + headH, W, 14, "#ffffff");
          stroke(X, top, W, h, BORDER, 14);
          hline(X, top + headH, W, BORDER);
          headName.draw(top + 14);
          headAbout.draw(top + 14 + headName.h);
          if (c.band !== null) say(c.band.toFixed(1), X + W - 18, baseline(top, 22, headH), "mono6", 22, bandText(c.band), { align: "right" });
          body.draw(top + headH + 16);
        },
      };
    });
    section("criteria", "Examiners mark four criteria, each worth a quarter of your band.", null, cards[0]?.h ?? 0);
    cards.forEach((c, k) => place(c, k < cards.length - 1 ? 14 : 0));
  }

  // ── 05 Your essay (new page) ─────────────────────────────────────────────
  {
    section(
      "essay",
      sentences.length
        ? "The question and your answer as submitted. Numbers match section " + (plan.includes("sentences") ? numberOf("sentences") : "") + "; underlined sentences need work."
        : "The question and your answer, exactly as you submitted them.",
      words ? `${words} words` : null,
      120,
      { pageBreak: true },
    );
    if (nonEmpty(question)) {
      // The instruction line ("Summarise the information…", "Write at least…") is set in italics.
      const INSTR = /^(summari[sz]e|write at least|give reasons|discuss both|to what extent|do you agree|what is your opinion)/i;
      const paras = question.split(/\n+/).map((p) => p.trim()).filter(Boolean);
      const runs: Run[] = [];
      paras.forEach((p, k) => {
        if (k) runs.push({ t: "\n" });
        const parts = p.split(/(?<=[.?!])\s+/);
        parts.forEach((s, j) => runs.push({ t: (j ? " " : "") + s, f: INSTR.test(s) ? "bodyI" : undefined }));
      });
      const q = stack([labelBlock("Question", X + 18, FAINT), rich(runs, X + 18, W - 36, { size: 14, lh: 1.6, f: "body", c: INK, paraGap: 8 })], 6);
      place(box(q, { padT: 16, fill: PANEL, r: 12 }), 18);
    }
    if (task1 && imageSrc) {
      const img = await loadImageForPdf(imageSrc);
      if (img) {
        let w = W;
        let h = (W * img.h) / img.w;
        if (h > 380) {
          h = 380;
          w = (h * img.w) / img.h;
        }
        const ix = X + (W - w) / 2;
        place(
          {
            h,
            draw: (top) => {
              doc.addImage(img.data, "JPEG", ix, top, w, h);
              stroke(ix, top, w, h, BORDER, 0, 0.75);
            },
          },
          18,
        );
      } else {
        place(
          plain(
            isPdfSrc(imageSrc) ? "The Task 1 chart is a PDF file, so it isn't shown in this report." : "The Task 1 chart couldn't be loaded, so it isn't shown in this report.",
            X,
            W,
            { size: 13, lh: 1.5, f: "bodyI", c: MUTED2 },
          ),
          18,
        );
      }
    }
    if (essay.trim()) {
      const byIndex = new Map(sentences.map((s) => [s.i, s]));
      const numColor = (k: IssueKind) => (k === "grammar" ? D_TEXT : k === "read" ? R_TEXT : k === "good" ? S_TEXT : P_TEXT);
      const runs: Run[] = [];
      const paras: { text: string; sentence?: number }[][] = sentences.length
        ? essayParagraphs(essay, sentences)
        : essay.split(/\n+/).filter((p) => p.trim()).map((p) => [{ text: p.trim() }]);
      paras.forEach((pieces, k) => {
        if (k) runs.push({ t: "\n" });
        pieces.forEach((pc) => {
          const s = pc.sentence === undefined ? undefined : byIndex.get(pc.sentence);
          if (!s) {
            runs.push({ t: pc.text });
            return;
          }
          const kind = s.kinds[0];
          runs.push({ t: String(s.i + 1), f: "mono5", size: 10, c: numColor(kind), sup: true, padR: 2 });
          runs.push({ t: pc.text, under: s.isIssue ? TAG[kind].line : undefined });
        });
      });
      place(rich(runs, X, W, { size: 15.5, lh: 1.85, f: "body", c: INK, paraGap: 14 }), 14);
      if (sentences.length) {
        const kinds = new Set(sentences.map((s) => s.kinds[0]));
        const items: [string, string, boolean][] = [];
        if (kinds.has("grammar")) items.push([D, "Grammar", false]);
        if (kinds.has("word") || kinds.has("flow")) items.push([P, "Word choice / content", false]);
        if (kinds.has("read")) items.push([R_TEXT, "Hard to read", false]);
        items.push([S, "Good sentence", true]);
        place({
          h: 15,
          draw: (top) => {
            let lx = X;
            items.forEach(([color, text, dot]) => {
              if (dot) fill(lx, top + 4.5, 6, 6, color, 3);
              else fill(lx, top + 6, 14, 3, color);
              const tx = lx + (dot ? 6 : 14) + 6;
              say(text, tx, baseline(top, 12, 15), "body", 12, MUTED);
              lx = tx + widthOf(text, "body", 12) + 16;
            });
          },
        });
      }
    } else {
      place(plain("No essay text was saved with this report.", X, W, { size: 14, lh: 1.5, f: "bodyI", c: MUTED2 }));
    }
  }

  // ── 06 Sentence by sentence ──────────────────────────────────────────────
  if (plan.includes("sentences")) {
    const issues = sentences.filter((s) => s.isIssue);
    const goods = sentences.filter((s) => !s.isIssue);
    const ix = X + 18;
    const iw = W - 36;
    const cards = issues.map((s): Block => {
      const tagsRow: Block = {
        h: 20,
        draw: (top) => {
          say(`S${s.i + 1}`, ix, baseline(top, 12, 20), "mono5", 12, FAINT);
          let tx = ix + widthOf(`S${s.i + 1}`, "mono5", 12) + 8;
          s.kinds.forEach((k) => {
            tx += chip(TAG[k].label, tx, top + 1, { bg: TAG[k].bg, fg: TAG[k].fg, f: "semi", size: 11, h: 18 }) + 6;
          });
        },
      };
      const ops = s.fix ? wordOps(s.text, s.fix) : [];
      const shortCard = inReadability.has(s.i) && plan.includes("read");
      const parts: Block[] = [tagsRow];
      if (!shortCard) {
        const orig = lightChange(ops) ? opRuns(ops, { same: {}, del: { strike: MUTED } }, "a") : [{ t: s.text }];
        parts.push(rich(orig, ix, iw, { size: 14, lh: 1.6, f: "body", c: MUTED }));
      }
      const note = [s.why.trim(), shortCard ? `Full text and fix in section ${numberOf("read")}.` : ""].filter(Boolean).join(" ");
      if (note) parts.push(rich([{ t: "Note: ", f: "bold" }, { t: note }], ix, iw, { size: 14, lh: 1.55, f: "body", c: INK }));
      if (s.fix && looseText(s.fix) !== looseText(s.text)) {
        const better = lightChange(ops) ? opRuns(ops, { same: {}, add: { f: "bold" } }, "b") : [{ t: s.fix }];
        parts.push(box(rich(better, ix + 14, iw - 28, { size: 15, lh: 1.6, f: "body", c: INK }), { x: ix, w: iw, padT: 10, fill: S_BG, r: 10 }));
      }
      return box(stack(parts, 10), { padT: 16, border: BORDER, r: 14 });
    });
    let goodBlock: Block | null = null;
    if (goods.length) {
      const rowsB = goods.map(
        (s): Block => row(plain(`S${s.i + 1}`, ix, 36, { size: 14, lh: 1.5, f: "mono5", c: S_TEXT }), plain(s.why.trim() || "A clear, accurate sentence.", ix + 46, iw - 46, { size: 14, lh: 1.5, f: "body", c: INK })),
      );
      goodBlock = box(stack([labelBlock("Strong sentences · keep doing this", ix, S_TEXT, "bold"), gap(2), stack(rowsB, 8)], 8), { padT: 16, fill: S_BG, r: 14 });
    }
    section(
      "sentences",
      issues.length
        ? "Sentences to improve first, each with the examiner's note and a stronger version." + (goods.length ? " Your strong sentences follow." : "")
        : "Every sentence is on track. Here is what works in each.",
      issues.length ? `${issues.length} of ${sentences.length} to improve` : "All sentences good",
      (cards[0] ?? goodBlock)?.h ?? 0,
    );
    cards.forEach((c, k) => place(c, k < cards.length - 1 ? 12 : 0));
    if (goodBlock) {
      if (cards.length) y += 20;
      place(goodBlock);
    }
  }

  // ── 07 Vocabulary to learn / Topic collocations (tables) ────────────────
  const table = (id: SectionId, sub: string, meta: string, heads: [string, string, string], rows: { a: string; b: string; muted: Run[][]; example: Run[] }[]) => {
    const c1 = X;
    const c1w = W * 0.24 - 10;
    const c2 = X + W * 0.24 + 10;
    const c2w = W * 0.22 - 20;
    const c3 = X + W * 0.46 + 10;
    const c3w = W * 0.54 - 10;
    const headH = 8 + 13.5 + 8;
    const head: Block = {
      h: headH,
      draw: (top) => {
        label(heads[0], c1, baseline(top + 8, 11, 13.5), FAINT);
        label(heads[1], c2, baseline(top + 8, 11, 13.5), FAINT);
        label(heads[2], c3, baseline(top + 8, 11, 13.5), FAINT);
        hline(X, top + headH, W, BORDER2);
      },
    };
    const blocks = rows.map((r): Block => {
      const st: TextStyle = { size: 14, lh: 1.5, f: "body", c: INK };
      const a = plain(r.a, c1, c1w, { ...st, f: "bold" });
      const b = plain(r.b, c2, c2w, { ...st, f: "semi", c: P_TEXT });
      const cParts = [...r.muted.map((m) => rich(m, c3, c3w, { ...st, c: MUTED2 }))];
      if (r.example.length) cParts.push(rich(r.example, c3, c3w, st));
      const c = stack(cParts);
      const inner = row(row(a, b), c);
      return {
        h: inner.h + 24,
        draw: (top) => {
          inner.draw(top + 12);
          hline(X, top + inner.h + 24, W);
        },
      };
    });
    section(id, sub, meta, headH + (blocks[0]?.h ?? 0));
    place(head);
    blocks.forEach((b) => {
      // The header repeats at the top of each new page.
      if (y + b.h > BOTTOM) {
        newPage();
        place(head);
      }
      place(b);
    });
  };
  const exampleRuns = (example: string, word: string): Run[] => (nonEmpty(example) ? boldPhrases(`“${example.trim()}”`, [word]) : []);

  if (plan.includes("vocab")) {
    table(
      "vocab",
      "Band 7+ words for this topic, with the Uzbek meaning and an example to copy.",
      `${vocab.length} ${vocab.length === 1 ? "word" : "words"}`,
      ["Word", "Uzbek", "Use it instead of · example"],
      vocab.map((v) => {
        const { meaning, insteadOf } = splitVocabEnglish(v.english ?? "");
        const muted: Run[][] = [];
        if (meaning) muted.push([{ t: meaning }]);
        if (insteadOf) muted.push([{ t: "instead of " }, { t: insteadOf, strike: MUTED2 }]);
        return { a: v.word, b: v.uzbek ?? "", muted, example: exampleRuns(v.exampleFromEssay, v.word) };
      }),
    );
  }
  if (plan.includes("topic")) {
    table(
      "topic",
      "High-level collocations for this topic. Examiners reward them as precise, natural vocabulary.",
      `${topicColl.length} ${topicColl.length === 1 ? "phrase" : "phrases"}`,
      ["Collocation", "Uzbek", "Meaning · example"],
      topicColl.map((c) => ({
        a: c.collocation,
        b: c.uzbek ?? "",
        muted: nonEmpty(c.english) ? [[{ t: c.english }]] : [],
        example: exampleRuns(c.example, c.collocation),
      })),
    );
  }

  // ── 08 Grammar to practise ───────────────────────────────────────────────
  if (plan.includes("grammar")) {
    let n = 0;
    const tx = X + 28 + 12;
    const tw = W - 40;
    const mistakeRows = mistakes.map((g, k): Block => {
      const i = ++n;
      const lines: Block[] = [plain(g.point, tx, tw, { size: 15, lh: 1.4, f: "semi", c: INK })];
      if (nonEmpty(g.explanation)) lines.push(rich(markedRuns(g.explanation), tx, tw, { size: 14, lh: 1.55, f: "body", c: INK2 }));
      if (nonEmpty(g.yours) && nonEmpty(g.example) && looseText(g.yours) !== looseText(g.example)) {
        const ops = wordOps(g.yours, g.example);
        if (ops.length)
          lines.push(rich([{ t: "“" }, ...opRuns(ops, { same: {}, del: { strike: D_TEXT, c: D_TEXT }, add: { f: "bold", c: S_TEXT } }, "b"), { t: "”" }], tx, tw, { size: 14, lh: 1.55, f: "body", c: INK2 }));
      } else if (nonEmpty(g.example)) {
        lines.push(plain(`e.g. “${g.example.trim()}”`, tx, tw, { size: 14, lh: 1.55, f: "bodyI", c: INK2 }));
      }
      const body = stack(lines, 4);
      const last = k === mistakes.length - 1;
      return {
        h: body.h + 28,
        draw: (top) => {
          hline(X, top, W);
          say(String(i), X, baseline(top + 14, 15, 21), "mono6", 15, D_TEXT);
          body.draw(top + 14);
          if (last) hline(X, top + body.h + 28, W);
        },
      };
    });
    const structureCards = structures.map((g): Block => {
      const i = ++n;
      const ix = X + 18;
      const iw = W - 36;
      const parts: Block[] = [rich([{ t: String(i), f: "mono6", c: P_TEXT, padR: 10 }, { t: g.point }], ix, iw, { size: 15, lh: 1.4, f: "semi", c: INK })];
      if (nonEmpty(g.explanation)) parts.push(plain(g.explanation, ix, iw, { size: 14, lh: 1.55, f: "body", c: MUTED }));
      if (nonEmpty(g.example)) {
        const ops = nonEmpty(g.yours) ? wordOps(g.yours, g.example) : [];
        const ex = lightChange(ops) ? opRuns(ops, { same: {}, add: { f: "bold" } }, "b") : [{ t: g.example }];
        parts.push(box(rich(ex, ix + 14, iw - 28, { size: 15, lh: 1.6, f: "body", c: INK }), { x: ix, w: iw, padT: 10, fill: P_TINT, r: 10 }));
      }
      return box(stack(parts, 8), { padT: 16, border: BORDER, r: 14 });
    });
    const first = (mistakeRows[0] ?? structureCards[0])?.h ?? 0;
    section(
      "grammar",
      mistakes.length && structures.length ? "Your mistakes first, then structures that would lift your score." : mistakes.length ? "The grammar mistakes in your essay, each with the rule behind it." : "Structures that would lift your score.",
      null,
      first + 22,
    );
    if (mistakeRows.length) {
      place(labelBlock("Fix these mistakes", X, D_TEXT, "bold"), 8);
      mistakeRows.forEach((r) => place(r));
    }
    if (structureCards.length) {
      if (mistakeRows.length) y += 22;
      ensure(22 + structureCards[0].h);
      place(labelBlock("Structures to add", X, P_TEXT, "bold"), 8);
      structureCards.forEach((c, k) => place(c, k < structureCards.length - 1 ? 12 : 0));
    }
  }

  // ── 09 Model answer (new page) ───────────────────────────────────────────
  if (plan.includes("model")) {
    section(
      "model",
      "A high-band answer to the same question. Compare how it organises ideas and the language it uses. Key phrases are in bold.",
      null,
      120,
      { pageBreak: true, chip: "Band 8–9 level" },
    );
    const phrases = [...vocab.map((v) => v.word), ...topicColl.map((c) => c.collocation)];
    const runs: Run[] = [];
    sample
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach((p, k) => {
        if (k) runs.push({ t: "\n" });
        runs.push(...boldPhrases(p, phrases));
      });
    const text = rich(runs, X + 21, W - 21, { size: 15.5, lh: 1.85, f: "body", c: INK, paraGap: 14 });
    const ruled = (b: Block): Block => ({
      h: b.h,
      lines: b.lines?.map(ruled),
      draw: (top) => {
        fill(X, top, 3, b.h, P);
        b.draw(top);
      },
    });
    place(ruled(text), 32);
  } else {
    y += 36;
  }

  // Free reports carry the scores and the fixes only.
  if (feedback.limited) {
    const note = stack(
      [
        plain("This is a free report", X + 20, W - 40, { size: 15, lh: 1.4, f: "semi", c: INK }),
        plain(
          "Full reports also include feedback on every criterion, sentence by sentence corrections, vocabulary, grammar points and a model answer.",
          X + 20,
          W - 40,
          { size: 14, lh: 1.55, f: "body", c: MUTED },
        ),
      ],
      4,
    );
    const noteBox = box(note, { padT: 16, fill: PANEL, r: 14 });
    ensure(noteBox.h + 16 + 80); // kept on one page with the closing box
    place(noteBox, 16);
  }

  // Closing call to practise.
  {
    // A free report has no practice to open: the box points to the plans, as the page does.
    const locked = !!feedback.limited;
    const title = plain(locked ? "Get the full report" : "Practise your mistakes online", X + 20, W - 200, { size: 17, lh: 1.3, f: "disp7", c: "#ffffff" });
    const sub = plain(
      locked ? "Write another essay, or see the plans at writeready.uz." : "Interactive quiz and vocabulary practice for this essay.",
      X + 20,
      W - 200,
      { size: 13, lh: 1.4, f: "body", c: CTA_SUB },
    );
    const inner = stack([title, sub], 4);
    const h = inner.h + 36;
    const home = nonEmpty(reportUrl) ? new URL(reportUrl).origin : "https://writeready.uz";
    const url = locked ? `${home}/pricing` : nonEmpty(reportUrl) ? reportUrl : home;
    place({
      h,
      draw: (top) => {
        fill(X, top, W, h, INK, 14);
        inner.draw(top + 18);
        const pw = widthOf("writeready.uz", "bold", 14) + 28;
        const px = X + W - 20 - pw;
        const py = top + (h - 34) / 2;
        fill(px, py, pw, 34, LIME, 10);
        say("writeready.uz", px + 14, baseline(py, 14, 34), "bold", 14, INK);
        doc.link(X, top, W, h, { url });
      },
    });
  }

  // ── Contents with pages, and the footer on every page ───────────────────
  doc.setPage(1);
  label("In this report", X + 20, baseline(tocTop + 18, 11, 13.5), FAINT);
  const colW = (W - 40 - 28) / 2;
  plan.forEach((id, i) => {
    const col = i < tocRows ? 0 : 1;
    const r = i % tocRows;
    const cx = X + 20 + col * (colW + 28);
    const top = tocTop + 18 + 13.5 + 10 + r * 28 - 7;
    const bl = baseline(top, 14, 28);
    const n = two(i + 1);
    say(n, cx, bl, "mono5", 14, P);
    say(TITLES[id], cx + widthOf(n, "mono5", 14) + 8, bl, "body", 14, INK);
    const page = pageOf[id];
    if (page) {
      say(String(page), cx + colW, bl, "mono5", 12, FAINT, { align: "right" });
      doc.link(cx, top, colW, 28, { pageNumber: page });
    }
  });

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    const top = BOTTOM + 10;
    hline(X, top, W, BORDER);
    say(`WriteReady IELTS · AI Feedback Report · Task ${taskNum}`, X, top + 20, "body", 11, FAINT);
    say(`writeready.uz · Page ${p} of ${total}`, X + W, top + 20, "body", 11, FAINT, { align: "right" });
  }

  return deliverPdf(doc, fileName);
}
