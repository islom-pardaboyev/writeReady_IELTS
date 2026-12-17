import jsPDF from "jspdf";
import Logo from "/logo.png";
import { deliverPdf } from "@/lib/pdfDeliver";
import { loadImageForPdf } from "@/lib/loadImageForPdf";
import { todayLong } from "@/lib/pdfShared";
import { grammarSentence, isForm, pieces, plainFormula, type Article } from "@shared/vocab/article";

/**
 * The vocabulary article PDF, drawn from the design handoff "Article PDF"
 * (A4, three pages: the article, grammar and collocations explained, every
 * topic word explained). Each page is painted on a canvas with the design's
 * own fonts (public/fonts, variable files taken from the design) and put into
 * the PDF as a picture, so it looks the same on every phone. The text is not
 * selectable; the file stays about a megabyte.
 *
 * If the article is longer than page 1 holds, the sections that do not fit go
 * to page 2 before "Grammar explained"; anything longer than that adds pages.
 */

export interface ArticlePdfWord { word: string; pos: string; meaning: string; example: string; cefr?: string }

export interface ArticlePdfInput {
  topicName: string;
  /** The topic's cover picture, same-origin or a data URL. */
  imageSrc?: string | null;
  /** Fallback colour behind the cover when there is no picture. */
  tint?: string;
  article: Article;
  words: ArticlePdfWord[];
  fileName: string;
}

// ── Page and design tokens ───────────────────────────────────────────────

const S = 2; // canvas pixels per CSS pixel
const W = 794; // A4 at 96 dpi
const H = 1123;
const MM = 96 / 25.4;
const BOTTOM = 11 * MM;

const C = {
  ink: "#1b1c2a", body: "#24253a", text2: "#3d3f52", muted: "#5d6072", faint: "#7a7d90", index: "#a3a6b8",
  hair: "#e6e6ee", rowLine: "#ececf2", brand: "#4338ca", tw: "#3b32c4", twBg: "#ecebfd",
  coll: "#1f9d74", collStat: "#15805f", gram: "#fdefb2", gBadge: "#d97706", gLabel: "#b45309",
  gCardBg: "#fffbef", gCardBorder: "#efe3c4", gDash: "#e8dab4",
};

type Fam = "sans" | "serif" | "mono";
interface F { fam: Fam; size: number; w: number; i?: boolean; track?: number }
const CSS_FAM: Record<Fam, string> = {
  sans: '"WRA Sans", "Plus Jakarta Sans", system-ui, sans-serif',
  serif: '"WRA Serif", "Source Serif 4", Georgia, serif',
  mono: '"WRA Mono", "JetBrains Mono", ui-monospace, monospace',
};
const FACES: { family: string; url: string; weight: string; style?: string }[] = [
  { family: "WRA Sans", url: "/fonts/plus-jakarta-sans.woff2", weight: "200 800" },
  { family: "WRA Serif", url: "/fonts/source-serif-4.woff2", weight: "200 900" },
  { family: "WRA Serif", url: "/fonts/source-serif-4-italic.woff2", weight: "200 900", style: "italic" },
  { family: "WRA Mono", url: "/fonts/jetbrains-mono.woff2", weight: "100 800" },
];

async function loadFonts(): Promise<void> {
  // A font that cannot load (offline) falls back to the system font: the PDF is still made.
  await Promise.all(FACES.map(async (f) => {
    try {
      const face = new FontFace(f.family, `url(${f.url})`, { weight: f.weight, style: f.style ?? "normal" });
      await face.load();
      document.fonts.add(face);
    } catch { /* system font */ }
  }));
}

// ── Canvas helpers ───────────────────────────────────────────────────────

type Ctx = CanvasRenderingContext2D;
const hasTracking = (ctx: Ctx) => "letterSpacing" in ctx;

function setF(ctx: Ctx, f: F) {
  ctx.font = `${f.i ? "italic " : ""}${f.w} ${f.size}px ${CSS_FAM[f.fam]}`;
  if (hasTracking(ctx)) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(f.track ?? 0) * f.size}px`;
}

function widthOf(ctx: Ctx, text: string, f: F): number {
  setF(ctx, f);
  if (!f.track || hasTracking(ctx)) return ctx.measureText(text).width;
  return ctx.measureText(text).width + f.track * f.size * text.length;
}

const metricCache = new Map<string, { a: number; d: number }>();
/** The font's ascent and descent, which CSS uses for the content area and for "line-height: normal". */
function metrics(ctx: Ctx, f: F): { a: number; d: number } {
  const key = `${f.fam}${f.w}${f.i ? "i" : ""}${f.size}`;
  const hit = metricCache.get(key);
  if (hit) return hit;
  setF(ctx, f);
  const m = ctx.measureText("Hg");
  const r = { a: m.fontBoundingBoxAscent || f.size * 0.95, d: m.fontBoundingBoxDescent || f.size * 0.25 };
  metricCache.set(key, r);
  return r;
}
const normalLine = (ctx: Ctx, f: F) => {
  const m = metrics(ctx, f);
  return m.a + m.d;
};

/** Baseline of a line box that starts at `top` and is `lh` tall (CSS puts the font's content area in the middle). */
const baselineIn = (ctx: Ctx, f: F, top: number, lh: number) => {
  const m = metrics(ctx, f);
  return top + (lh - (m.a + m.d)) / 2 + m.a;
};

function text(ctx: Ctx, str: string, x: number, base: number, f: F, color: string, align: "left" | "right" | "center" = "left") {
  setF(ctx, f);
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";
  const w = widthOf(ctx, str, f);
  const left = align === "left" ? x : align === "right" ? x - w : x - w / 2;
  if (f.track && !hasTracking(ctx)) {
    let cx = left;
    ctx.textAlign = "left";
    for (const ch of str) {
      ctx.fillText(ch, cx, base);
      cx += ctx.measureText(ch).width + f.track * f.size;
    }
    return;
  }
  ctx.textAlign = "left";
  ctx.fillText(str, left, base);
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill?: string, stroke?: string) {
  rr(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    // A CSS border sits inside the box.
    rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, r - 0.5));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function hline(ctx: Ctx, x: number, y: number, w: number, color: string, dash?: boolean) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  if (dash) ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x, Math.round(y) + 0.5);
  ctx.lineTo(x + w, Math.round(y) + 0.5);
  ctx.stroke();
  ctx.restore();
}

/** Plain text wrapped to a width: the lines. */
function wrapLines(ctx: Ctx, str: string, f: F, maxW: number): string[] {
  const words = str.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && widthOf(ctx, next, f) > maxW) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// ── Rich text: the article's own marks ───────────────────────────────────

type Kind = "text" | "word" | "colloc" | "grammar";
interface Atom { text: string; kind: Kind; n: number; mark: number; spaceBefore: boolean; first: boolean; last: boolean }

/** Words and spaces of a marked paragraph: a mark that holds several words becomes several atoms of one mark. */
function atomsOf(source: string): Atom[] {
  const atoms: Atom[] = [];
  let pending = false;
  let mark = 0;
  for (const p of pieces(source)) {
    const id = p.kind === "text" ? -1 : mark++;
    const parts = p.text.split(/(\s+)/).filter((x) => x !== "");
    const chunks = parts.filter((x) => !/^\s+$/.test(x));
    let k = 0;
    for (const part of parts) {
      if (/^\s+$/.test(part)) {
        pending = true;
        continue;
      }
      atoms.push({
        text: part,
        kind: p.kind,
        n: p.kind === "grammar" ? p.n : 0,
        mark: id,
        spaceBefore: pending,
        first: k === 0,
        last: k === chunks.length - 1,
      });
      pending = false;
      k++;
    }
  }
  return atoms;
}

const bodyFont = (size: number, kind: Kind): F => ({ fam: "serif", size, w: kind === "word" ? 600 : 400 });

interface Placed { a: Atom; x: number; w: number }

function placeLines(ctx: Ctx, atoms: Atom[], size: number, maxW: number): Placed[][] {
  const lines: Placed[][] = [];
  let line: Placed[] = [];
  let x = 0;
  for (const a of atoms) {
    const f = bodyFont(size, a.kind);
    const w = widthOf(ctx, a.text, f);
    const padL = a.kind === "word" && a.first ? 3 : 0;
    const padR = a.kind === "word" && a.last ? 3 : 0;
    const badge = a.kind === "grammar" && a.last ? 15 : 0;
    const prev = line[line.length - 1];
    let sp = a.spaceBefore && prev ? widthOf(ctx, " ", bodyFont(size, prev.a.mark === a.mark ? a.kind : "text")) : 0;
    if (prev && x + sp + padL + w + padR + badge > maxW) {
      lines.push(line);
      line = [];
      x = 0;
      sp = 0;
    }
    x += sp + padL;
    line.push({ a, x, w });
    x += w + padR + badge;
  }
  if (line.length) lines.push(line);
  return lines;
}

/** A marked paragraph at x, top: topic words chipped, collocations underlined, grammar highlighted with its number. Returns the height. */
function richParagraph(ctx: Ctx, source: string, x0: number, top: number, maxW: number, size: number, lh: number, color: string, draw = true): number {
  const lines = placeLines(ctx, atomsOf(source), size, maxW);
  if (!draw) return lines.length * lh;
  const base = bodyFont(size, "text");
  lines.forEach((line, li) => {
    const lineTop = top + li * lh;
    const baseline = baselineIn(ctx, base, lineTop, lh);
    const m = metrics(ctx, base);
    // Boxes and underlines first, so the text sits on top.
    const groups = new Map<number, Placed[]>();
    for (const p of line) if (p.a.mark >= 0) groups.set(p.a.mark, [...(groups.get(p.a.mark) ?? []), p]);
    for (const g of groups.values()) {
      const first = g[0];
      const last = g[g.length - 1];
      const kind = first.a.kind;
      const left = x0 + first.x - (kind === "word" && first.a.first ? 3 : 0);
      const right = x0 + last.x + last.w + (kind === "word" && last.a.last ? 3 : 0);
      if (kind === "word") {
        const wm = metrics(ctx, bodyFont(size, "word"));
        box(ctx, left, baseline - wm.a, right - left, wm.a + wm.d, 3, C.twBg);
      } else if (kind === "grammar") {
        ctx.fillStyle = C.gram;
        ctx.fillRect(left, baseline - m.a - 1, right - left, m.a + m.d + 2);
      } else if (kind === "colloc") {
        ctx.fillStyle = C.coll;
        ctx.fillRect(left, baseline + 2.6, right - left, 1.5);
      }
    }
    for (const p of line) {
      const f = bodyFont(size, p.a.kind);
      text(ctx, p.a.text, x0 + p.x, baseline, f, p.a.kind === "word" ? C.tw : color);
    }
    for (const g of groups.values()) {
      const last = g[g.length - 1];
      if (last.a.kind === "grammar" && last.a.last) {
        const cx = x0 + last.x + last.w + 2 + 6.5;
        const cy = baseline - 8;
        ctx.fillStyle = C.gBadge;
        ctx.beginPath();
        ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        text(ctx, String(last.a.n), cx, cy + 2.8, { fam: "sans", size: 8, w: 700 }, "#fff", "center");
      }
    }
  });
  return lines.length * lh;
}

// ── The pages ────────────────────────────────────────────────────────────

class Pages {
  canvases: HTMLCanvasElement[] = [];
  ctx!: Ctx;
  y = 0;
  /** Where page content must stop: above the footer. */
  limit = H - BOTTOM - 36;
  /** Where content starts on the current page below its running header (-1 on page 1). */
  startY = -1;
  runningTitle: string;
  logo: HTMLImageElement | null;
  constructor(runningTitle: string, logo: HTMLImageElement | null) {
    this.runningTitle = runningTitle;
    this.logo = logo;
  }

  add(first = false): Ctx {
    const canvas = document.createElement("canvas");
    canvas.width = W * S;
    canvas.height = H * S;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(S, S);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    this.canvases.push(canvas);
    this.ctx = ctx;
    this.startY = -1;
    if (!first) {
      this.runningHeader();
      this.startY = this.y;
    }
    return ctx;
  }

  get x() { return 16 * MM; }
  get w() { return W - 32 * MM; }

  /** Starts a new page unless `h` more pixels fit on this one. */
  need(h: number): boolean {
    if (this.y + h <= this.limit) return false;
    this.add();
    return true;
  }

  private runningHeader() {
    const ctx = this.ctx;
    const f: F = { fam: "sans", size: 9, w: 600 };
    const top = 13 * MM;
    logoTile(ctx, this.logo, this.x, top, 14, 4, 8);
    text(ctx, this.runningTitle, this.x + 21, baselineIn(ctx, f, top, 14), f, C.faint);
    text(ctx, "Vocabulary article", this.x + this.w, baselineIn(ctx, f, top, 14), f, C.faint, "right");
    hline(ctx, this.x, top + 14 + 9, this.w, C.hair);
    this.y = top + 14 + 9 + 1;
  }

  /** A section heading row: title, then a quiet note on the same baseline. */
  sectionHead(title: string, note: string, size: number, track: number, margin: number) {
    const ctx = this.ctx;
    const f: F = { fam: "sans", size, w: 800, track };
    const nf: F = { fam: "sans", size: 10, w: 400 };
    const lh = normalLine(ctx, f);
    const top = this.y + margin;
    const base = baselineIn(ctx, f, top, lh);
    text(ctx, title, this.x, base, f, C.ink);
    text(ctx, note, this.x + widthOf(ctx, title, f) + 10, base, nf, C.muted);
    this.y = top + lh;
  }
}

function logoTile(ctx: Ctx, logo: HTMLImageElement | null, x: number, y: number, size: number, r: number, letter: number) {
  if (logo) {
    ctx.save();
    rr(ctx, x, y, size, size, r);
    ctx.clip();
    ctx.drawImage(logo, x, y, size, size);
    ctx.restore();
    return;
  }
  box(ctx, x, y, size, size, r, C.brand);
  text(ctx, "W", x + size / 2, y + size / 2 + letter * 0.36, { fam: "sans", size: letter, w: 800 }, "#fff", "center");
}

function brandRow(ctx: Ctx, logo: HTMLImageElement | null, x: number, y: number, w: number, date: string): number {
  logoTile(ctx, logo, x, y, 26, 7, 14);
  const f: F = { fam: "sans", size: 14, w: 700, track: -0.01 };
  const base = baselineIn(ctx, f, y, 26);
  text(ctx, "WriteReady ", x + 35, base, f, C.ink);
  text(ctx, "IELTS", x + 35 + widthOf(ctx, "WriteReady ", f), base, f, C.brand);
  const df: F = { fam: "sans", size: 10, w: 500 };
  text(ctx, date, x + w, baselineIn(ctx, df, y, 26), df, C.muted, "right");
  return y + 26;
}

function drawCover(ctx: Ctx, img: HTMLImageElement | null, tint: string, name: string, x: number, y: number, w: number, h: number) {
  ctx.save();
  rr(ctx, x, y, w, h, 12);
  ctx.clip();
  if (img) {
    // object-fit: cover inside the 1px border.
    const iw = w - 2;
    const ih = h - 2;
    const k = Math.max(iw / img.naturalWidth, ih / img.naturalHeight);
    const sw = iw / k;
    const sh = ih / k;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x + 1, y + 1, iw, ih);
  } else {
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, w, h);
    text(ctx, name.charAt(0).toUpperCase(), x + w / 2, y + h / 2 + 52, { fam: "sans", size: 150, w: 800 }, "rgba(255,255,255,.55)", "center");
  }
  ctx.restore();
  box(ctx, x, y, w, h, 12, undefined, C.hair);
}

function keyRow(ctx: Ctx, x: number, y: number, pageOfGrammar: number, pageOfWords: number) {
  const f: F = { fam: "sans", size: 9.5, w: 500 };
  const lh = 14;
  const base = baselineIn(ctx, f, y, lh);
  let cx = x;
  const kf: F = { fam: "sans", size: 8.5, w: 700, track: 0.1 };
  text(ctx, "KEY", cx, baselineIn(ctx, kf, y, lh), kf, C.ink);
  cx += widthOf(ctx, "KEY", kf) + 16;
  // topic word
  const wf: F = { fam: "sans", size: 9.5, w: 700 };
  const ww = widthOf(ctx, "word", wf);
  box(ctx, cx, base - metrics(ctx, wf).a - 1, ww + 10, normalLine(ctx, wf) + 2, 3, C.twBg);
  text(ctx, "word", cx + 5, base, wf, C.tw);
  cx += ww + 10 + 6;
  const l1 = `topic word · p.${pageOfWords}`;
  text(ctx, l1, cx, base, f, C.muted);
  cx += widthOf(ctx, l1, f) + 16;
  // collocation
  const pf: F = { fam: "sans", size: 9.5, w: 500 };
  const pw = widthOf(ctx, "phrase", pf);
  text(ctx, "phrase", cx, base, pf, C.ink);
  ctx.fillStyle = C.coll;
  ctx.fillRect(cx, base + 2.6, pw, 1.5);
  cx += pw + 6;
  const l2 = `collocation · p.${pageOfGrammar}`;
  text(ctx, l2, cx, base, f, C.muted);
  cx += widthOf(ctx, l2, f) + 16;
  // grammar
  const sw = widthOf(ctx, "structure", pf);
  ctx.fillStyle = C.gram;
  ctx.fillRect(cx, base - metrics(ctx, pf).a - 1, sw + 8, normalLine(ctx, pf) + 2);
  text(ctx, "structure", cx + 4, base, pf, C.ink);
  const bx = cx + sw + 8 - 4 + 6;
  ctx.fillStyle = C.gBadge;
  ctx.beginPath();
  ctx.arc(bx, base - 3.2, 6, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, "1", bx, base - 0.5, { fam: "sans", size: 7.5, w: 700 }, "#fff", "center");
  cx = bx + 6 + 6;
  text(ctx, `grammar · p.${pageOfGrammar}`, cx, base, f, C.muted);
}

function stats(ctx: Ctx, right: number, bottom: number, items: { n: number; label: string; color: string }[]) {
  const nf: F = { fam: "sans", size: 18, w: 800 };
  const lf: F = { fam: "sans", size: 8.5, w: 600 };
  const cells = items.map((it) => ({ ...it, w: Math.max(widthOf(ctx, String(it.n), nf), widthOf(ctx, it.label, lf)) + 28 }));
  const h = 16 + 18 + 4 + normalLine(ctx, lf);
  const total = cells.reduce((a, c) => a + c.w, 0) + 2;
  const x0 = right - total;
  const y0 = bottom - h - 2;
  box(ctx, x0, y0, total, h + 2, 10, "#fff", C.hair);
  let cx = x0 + 1;
  cells.forEach((c, i) => {
    if (i > 0) {
      ctx.fillStyle = C.hair;
      ctx.fillRect(cx, y0 + 1, 1, h);
    }
    text(ctx, String(c.n), cx + c.w / 2, baselineIn(ctx, nf, y0 + 1 + 8, 18), nf, c.color, "center");
    text(ctx, c.label, cx + c.w / 2, baselineIn(ctx, lf, y0 + 1 + 8 + 18 + 4, normalLine(ctx, lf)), lf, C.muted, "center");
    cx += c.w;
  });
  return total + 2;
}

function footers(pages: Pages, total: number) {
  pages.canvases.forEach((canvas, i) => {
    const ctx = canvas.getContext("2d")!;
    const f: F = { fam: "sans", size: 9, w: 500 };
    const lh = normalLine(ctx, f);
    const top = H - BOTTOM - lh - 10;
    hline(ctx, pages.x, top, pages.w, C.hair);
    const base = baselineIn(ctx, f, top + 1 + 10, lh);
    text(ctx, "writeready.uz", pages.x, base, f, C.faint);
    if (i === 0 && total > 1) text(ctx, "continued on the next page →", pages.x + pages.w / 2, base, { fam: "serif", size: 10, w: 400, i: true }, C.faint, "center");
    text(ctx, `${i + 1} / ${total}`, pages.x + pages.w, base, f, C.faint, "right");
  });
}

const stripBrackets = (s: string) => s.replace(/\[(.+?)\]/g, "$1");
const shortPos = (p: string) => (p === "adverb" ? "adv" : p.split("·")[0].trim() || p);

/** The topic's words in the order the article uses them; any it does not use keep their place at the end. */
function inArticleOrder(article: Article, words: ArticlePdfWord[]): ArticlePdfWord[] {
  const marks = article.sections.flatMap((s) => pieces(s.text)).filter((p) => p.kind === "word").map((p) => p.text);
  const at = (w: ArticlePdfWord) => {
    const i = marks.findIndex((m) => isForm(m, w.word));
    return i < 0 ? 1e6 : i;
  };
  return words.map((w, i) => ({ w, i, k: at(w) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.w);
}

async function loadImage(src: string | null | undefined, as: "jpeg" | "png"): Promise<HTMLImageElement | null> {
  if (!src) return null;
  const r = await loadImageForPdf(src, as);
  if (!r) return null;
  const img = new Image();
  img.src = r.data;
  try {
    await img.decode();
  } catch {
    return null;
  }
  return img;
}

// ── The document ─────────────────────────────────────────────────────────

export async function downloadArticlePdf(input: ArticlePdfInput): Promise<void> {
  const { topicName, article, fileName } = input;
  const [, cover, logo] = await Promise.all([loadFonts(), loadImage(input.imageSrc, "jpeg"), loadImage(Logo, "png")]);
  const words = inArticleOrder(article, input.words);
  const pages = new Pages(`WriteReady IELTS · ${topicName}`, logo);
  let ctx = pages.add(true);
  const { x, w } = pages;
  const date = todayLong();

  // ── Page 1: brand row, title, stats, cover, key, article
  const brandBottom = brandRow(ctx, logo, x, 15 * MM, w, date);
  const titleTop = brandBottom + 26;
  const ef: F = { fam: "sans", size: 9.5, w: 700, track: 0.14 };
  const sf: F = { fam: "serif", size: 14, w: 400, i: true };
  const statsItems = [
    { n: words.length, label: "topic words", color: C.tw },
    { n: article.collocations.length, label: "collocations", color: C.collStat },
    { n: article.grammar.length, label: "grammar points", color: C.gLabel },
  ];
  const statsW = (() => {
    const nf: F = { fam: "sans", size: 18, w: 800 };
    const lf: F = { fam: "sans", size: 8.5, w: 600 };
    return statsItems.reduce((a, it) => a + Math.max(widthOf(ctx, String(it.n), nf), widthOf(ctx, it.label, lf)) + 28, 2) + 2;
  })();
  // A long topic name shrinks until it fits beside the stats.
  let ts = 46;
  const room = w - statsW - 20;
  while (ts > 26 && widthOf(ctx, topicName, { fam: "sans", size: ts, w: 800, track: -0.035 }) > room) ts -= 1;
  const tf: F = { fam: "sans", size: ts, w: 800, track: -0.035 };
  const eLine = normalLine(ctx, ef);
  const sLine = normalLine(ctx, sf);
  const leftH = eLine + 6 + ts + 8 + sLine;
  text(ctx, "IELTS VOCABULARY ARTICLE", x, baselineIn(ctx, ef, titleTop, eLine), ef, C.brand);
  text(ctx, topicName, x, baselineIn(ctx, tf, titleTop + eLine + 6, ts), tf, C.ink);
  text(ctx, article.title, x, baselineIn(ctx, sf, titleTop + eLine + 6 + ts + 8, sLine), sf, C.muted);
  stats(ctx, x + w, titleTop + leftH, statsItems);

  const coverTop = titleTop + leftH + 18;
  drawCover(ctx, cover, input.tint ?? "#E3E5EC", topicName, x, coverTop, w, 200);
  const keyTop = coverTop + 200 + 12;
  const rule = keyTop + 14 + 14;
  hline(ctx, x, rule, w, C.hair);
  pages.y = rule + 1 + 16;

  // ── Article: the first paragraph leads; whatever does not fit page 1 goes on page 2
  const sections = article.sections;
  const bodyPx = (i: number) => (i === 0 ? { size: 14, lh: 14 * 1.65, color: C.ink } : { size: 12.5, lh: 12.5 * 1.72, color: C.body });
  const hf: F = { fam: "sans", size: 14, w: 700, track: -0.01 };
  const hLine = normalLine(ctx, hf);
  sections.forEach((s, i) => {
    const b = bodyPx(i);
    const headH = s.heading ? (i === 0 ? 0 : 18) + hLine + 4 : 0;
    const bodyH = richParagraph(ctx, s.text, x, 0, w, b.size, b.lh, b.color, false);
    if (pages.canvases.length === 1 && i > 0 && pages.y + headH + bodyH > pages.limit) pages.add();
    else if (pages.canvases.length > 1 && pages.y + headH + bodyH > pages.limit) pages.add();
    ctx = pages.ctx;
    if (s.heading) {
      const top = pages.y + (i === 0 || pages.y === pages.startY ? (i === 0 ? 0 : 20) : 18);
      text(ctx, s.heading, x, baselineIn(ctx, hf, top, hLine), hf, C.ink);
      pages.y = top + hLine + 4;
    } else if (i > 0 && pages.canvases.length > 1 && pages.y === pages.startY) {
      pages.y += 20;
    }
    pages.y += richParagraph(ctx, s.text, x, pages.y, w, b.size, b.lh, b.color);
  });

  // ── Grammar explained (page 2, or wherever the article ended)
  if (pages.canvases.length === 1) pages.add();
  ctx = pages.ctx;
  const grammarPage = pages.canvases.length;
  if (article.grammar.length) {
    pages.sectionHead("Grammar explained", `${article.grammar.length} Band 7+ structure${article.grammar.length === 1 ? "" : "s"} from the article`, 18, -0.02, 24);
    pages.y += 10;
    const colW = (w - 10) / 2;
    const innerW = colW - 26 - 2;
    const nameF: F = { fam: "sans", size: 12, w: 700 };
    const formulaF: F = { fam: "mono", size: 9.5, w: 400 };
    const meanF: F = { fam: "sans", size: 10.5, w: 400 };
    const exF: F = { fam: "serif", size: 11, w: 400, i: true };
    const labF: F = { fam: "sans", size: 7.5, w: 700, track: 0.1 };
    const labW = Math.max(widthOf(ctx, "ARTICLE", labF), widthOf(ctx, "ANOTHER", labF));
    const exLH = 11 * 1.45;
    const cardsData = article.grammar.map((g, i) => ({
      i: i + 1,
      g,
      inArticle: grammarSentence(article, i + 1) ?? "",
    }));
    const measure = (c: (typeof cardsData)[number]) => {
      const meanLines = wrapLines(ctx, c.g.explanation, meanF, innerW);
      const aLines = c.inArticle ? wrapLines(ctx, c.inArticle, exF, innerW - labW - 8) : [];
      const bLines = c.g.example ? wrapLines(ctx, c.g.example, exF, innerW - labW - 8) : [];
      const labH = 10.9 + 2;
      const rowA = aLines.length ? Math.max(labH, aLines.length * exLH) : 0;
      const rowB = bLines.length ? Math.max(labH, bLines.length * exLH) : 0;
      const exBlock = rowA + rowB ? 7 + 1 + rowA + (rowA && rowB ? 4 : 0) + rowB : 0;
      const fLines = wrapLines(ctx, plainFormula(c.g.formula), formulaF, innerW - 16 - 2);
      const chipH = normalLine(ctx, formulaF) * Math.max(1, fLines.length) + 6 + 2;
      const h = 12 + 1 + 18 + 6 + chipH + 6 + meanLines.length * (10.5 * 1.5) + (exBlock ? 6 + exBlock : 0) + 12 + 1;
      return { meanLines, fLines, aLines, bLines, rowA, rowB, chipH, h };
    };
    for (let r = 0; r < cardsData.length; r += 2) {
      const row = cardsData.slice(r, r + 2).map((c) => ({ c, m: measure(c) }));
      const rowH = Math.max(...row.map((x) => x.m.h));
      if (pages.need(rowH)) ctx = pages.ctx;
      ctx = pages.ctx;
      row.forEach(({ c, m }, k) => {
        const cx = x + k * (colW + 10);
        let cy = pages.y;
        box(ctx, cx, cy, colW, rowH, 10, C.gCardBg, C.gCardBorder);
        cy += 13;
        const ix = cx + 14;
        ctx.fillStyle = C.gBadge;
        ctx.beginPath();
        ctx.arc(ix + 9, cy + 9, 9, 0, Math.PI * 2);
        ctx.fill();
        text(ctx, String(c.i), ix + 9, baselineIn(ctx, { fam: "sans", size: 10, w: 700 }, cy, 18), { fam: "sans", size: 10, w: 700 }, "#fff", "center");
        text(ctx, c.g.name, ix + 26, baselineIn(ctx, nameF, cy, 18), nameF, C.ink);
        cy += 18 + 6;
        const fl = normalLine(ctx, formulaF);
        const cw = Math.max(...m.fLines.map((l) => widthOf(ctx, l, formulaF)), 0) + 14 + 2;
        box(ctx, ix, cy, Math.min(cw, innerW), m.chipH, 5, "#fff", C.hair);
        m.fLines.forEach((l, li) => text(ctx, l, ix + 8, baselineIn(ctx, formulaF, cy + 4 + li * fl, fl), formulaF, C.tw));
        cy += m.chipH + 6;
        m.meanLines.forEach((l, li) => text(ctx, l, ix, baselineIn(ctx, meanF, cy + li * 15.75, 15.75), meanF, C.text2));
        cy += m.meanLines.length * 15.75;
        if (m.aLines.length || m.bLines.length) {
          cy += 6;
          hline(ctx, ix, cy, innerW, C.gDash, true);
          cy += 1 + 7;
          const drawRow = (label: string, color: string, lines: string[], rowH2: number) => {
            text(ctx, label, ix, baselineIn(ctx, labF, cy + 2, 10.9), labF, color);
            lines.forEach((l, li) => text(ctx, l, ix + labW + 8, baselineIn(ctx, exF, cy + li * exLH, exLH), exF, C.ink));
            cy += rowH2;
          };
          if (m.aLines.length) drawRow("ARTICLE", C.gLabel, m.aLines, m.rowA + 4);
          if (m.bLines.length) drawRow("ANOTHER", C.faint, m.bLines, m.rowB);
        }
      });
      pages.y += rowH + 10;
    }
    pages.y -= 10;
  }

  // ── Collocations explained
  if (article.collocations.length) {
    if (pages.need(60 + 40)) ctx = pages.ctx;
    ctx = pages.ctx;
    pages.sectionHead("Collocations explained", `${article.collocations.length} natural word partner${article.collocations.length === 1 ? "" : "s"}`, 18, -0.02, 24);
    pages.y += 8;
    const colW = (w - 28) / 2;
    const pf: F = { fam: "sans", size: 11.5, w: 700 };
    const mf: F = { fam: "sans", size: 11.5, w: 400 };
    const ef2: F = { fam: "serif", size: 11, w: 400, i: true };
    const lineH = normalLine(ctx, mf);
    const exH = normalLine(ctx, ef2);
    const items = article.collocations.map((c) => {
      const lead = `${c.phrase}`;
      const tail = `${c.cefr ? `${c.cefr} ` : ""}— ${c.meaning}`;
      const first = widthOf(ctx, lead, pf);
      const rest = wrapLines(ctx, tail.trim(), mf, colW - first - widthOf(ctx, " ", mf));
      // A meaning that does not fit beside the phrase continues on a second line.
      const lines = rest.length ? rest : [];
      const exLines = c.example ? wrapLines(ctx, c.example, ef2, colW) : [];
      return { c, lead, first, lines, exLines, h: 9 + lineH * Math.max(1, lines.length > 1 ? lines.length : 1) + (exLines.length ? 3 + exLines.length * exH : 0) + 9 + 1 };
    });
    for (let r = 0; r < items.length; r += 2) {
      const row = items.slice(r, r + 2);
      const rowH = Math.max(...row.map((i) => i.h));
      if (pages.need(rowH)) ctx = pages.ctx;
      ctx = pages.ctx;
      const lastRow = r + 2 >= items.length;
      row.forEach((it, k) => {
        const cx = x + k * (colW + 28);
        let cy = pages.y + 9;
        const base = baselineIn(ctx, pf, cy, lineH);
        text(ctx, it.lead, cx, base, pf, C.ink);
        ctx.fillStyle = C.coll;
        ctx.fillRect(cx, base + 2.6, it.first, 1.5);
        const sp = widthOf(ctx, " ", mf);
        it.lines.forEach((l, li) => {
          if (li === 0) text(ctx, l, cx + it.first + sp, base, mf, C.muted);
          else text(ctx, l, cx, baselineIn(ctx, mf, cy + li * lineH, lineH), mf, C.muted);
        });
        cy += lineH * Math.max(1, it.lines.length);
        it.exLines.forEach((l, li) => text(ctx, l, cx, baselineIn(ctx, ef2, cy + 3 + li * exH, exH), ef2, C.text2));
      });
      if (!lastRow) hline(ctx, x, pages.y + rowH - 1, colW, C.rowLine);
      if (!lastRow) hline(ctx, x + colW + 28, pages.y + rowH - 1, colW, C.rowLine);
      pages.y += rowH;
    }
  }

  // ── Words explained: always its own page
  const wordsPage = pages.canvases.length + 1;
  pages.add();
  ctx = pages.ctx;
  pages.sectionHead("Words explained", `${words.length} topic words, in the order they appear`, 22, -0.025, 20);
  pages.y += 12;
  {
    const colW = (w - 28) / 2;
    const wf: F = { fam: "sans", size: 15, w: 700, track: -0.01 };
    const posF: F = { fam: "sans", size: 8.5, w: 600 };
    const idxF: F = { fam: "mono", size: 9, w: 400 };
    const defF: F = { fam: "sans", size: 11, w: 400 };
    const exF: F = { fam: "serif", size: 11.5, w: 400, i: true };
    const textW = colW - 22;
    const items = words.map((it, i) => {
      const def = wrapLines(ctx, it.meaning, defF, textW);
      const ex = wrapLines(ctx, stripBrackets(it.example), exF, textW);
      const head = Math.max(normalLine(ctx, wf), normalLine(ctx, posF) + 2);
      const h = 12 + 1 + head + 3 + def.length * 11 * 1.45 + (ex.length ? 4 + ex.length * 11.5 * 1.45 : 0) + 12;
      return { it, i, def, ex, head, h };
    });
    for (let r = 0; r < items.length; r += 2) {
      const row = items.slice(r, r + 2);
      const rowH = Math.max(...row.map((i) => i.h));
      if (pages.need(rowH)) ctx = pages.ctx;
      ctx = pages.ctx;
      row.forEach((it, k) => {
        const cx = x + k * (colW + 28);
        hline(ctx, cx, pages.y, colW, C.rowLine);
        let cy = pages.y + 1 + 12;
        text(ctx, String(it.i + 1).padStart(2, "0"), cx, baselineIn(ctx, idxF, cy + 4, normalLine(ctx, idxF)), idxF, C.index);
        const tx = cx + 22;
        const base = baselineIn(ctx, wf, cy, it.head);
        text(ctx, it.it.word, tx, base, wf, C.tw);
        const ww = widthOf(ctx, it.it.word, wf);
        const pos = [shortPos(it.it.pos), it.it.cefr].filter(Boolean).join(" · ");
        const pw = widthOf(ctx, pos, posF) + 8 + 2;
        const ph = normalLine(ctx, posF) + 2;
        box(ctx, tx + ww + 7, base - metrics(ctx, posF).a - 1, pw, ph, 3, undefined, C.hair);
        text(ctx, pos, tx + ww + 7 + 5, base, posF, C.faint);
        cy += it.head + 3;
        it.def.forEach((l, li) => text(ctx, l, tx, baselineIn(ctx, defF, cy + li * 15.95, 15.95), defF, C.text2));
        cy += it.def.length * 15.95 + 4;
        it.ex.forEach((l, li) => text(ctx, l, tx, baselineIn(ctx, exF, cy + li * 16.675, 16.675), exF, C.body));
      });
      pages.y += rowH;
    }
  }

  // The key on page 1 names the pages the explanations ended up on.
  keyRow(pages.canvases[0].getContext("2d")!, x, keyTop, grammarPage, wordsPage);
  footers(pages, pages.canvases.length);

  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: `${topicName}: ${article.title}, WriteReady IELTS`, subject: "IELTS vocabulary article", creator: "WriteReady IELTS" });
  pages.canvases.forEach((canvas, i) => {
    if (i > 0) doc.addPage();
    // JPEG goes into the PDF as it is. A PNG would be decoded and packed again by jsPDF, which takes seconds on a phone.
    doc.addImage(canvas.toDataURL("image/jpeg", 0.8), "JPEG", 0, 0, 210, 297, undefined, "FAST");
    canvas.width = 0;
  });
  await deliverPdf(doc, fileName);
}
