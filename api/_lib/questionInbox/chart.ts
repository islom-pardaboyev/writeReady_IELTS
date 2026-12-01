import { fileURLToPath } from 'url';
import { Resvg } from '@resvg/resvg-js';

/**
 * Draws a Task 1 chart from the numbers the AI read off a forwarded post
 * (./read.ts), so the bank holds WriteReady's own picture instead of another
 * channel's image with its name and watermark on it.
 *
 * A chart is one or more panels: a line graph, a bar chart, a pie chart or a
 * table (a "pie and a table" question is two panels). Several panels sit side
 * by side in rows (three pies to a row, two of anything else), as an exam
 * paper prints them, so a student need not scroll through a tall picture.
 * Diagrams, maps and processes are not drawn here: the AI says it cannot
 * redraw them and the admin sends a picture instead (./inbox.ts).
 *
 * Built as SVG and turned into a PNG with resvg, because the marking AI, the
 * PDF report and the site all take the chart as a PNG or JPEG data URL, the
 * same as a chart the admin uploads in Admin → Prompts.
 */

export type PanelKind = 'line' | 'bar' | 'pie' | 'table';

export interface Series {
  name: string;
  values: (number | null)[];
}

export interface Panel {
  kind: PanelKind;
  title: string;
  xLabel: string;
  yLabel: string;
  /** Shown after pie values and in the y-axis label when it has none: "%", "million tonnes". */
  unit: string;
  /** Bars run sideways: for long category names. */
  horizontal: boolean;
  /** x-axis labels (line, bar) or slice names (pie). */
  categories: string[];
  /** One per line or bar colour; a pie has one. */
  series: Series[];
  /** A table: its header row and its body rows. */
  columns: string[];
  rows: string[][];
}

// ── Look ─────────────────────────────────────────────────────────────────────

/** A picture with one panel; panels side by side are narrower (layout()). */
const WIDTH = 1200;
const PAD = 48;
const FONT = 'Inter';
const INK = '#0b0b0b';
const INK_2 = '#52514e';
const GRID = '#e4e3df';
const AXIS = '#9a9893';
const SURFACE = '#ffffff';
/** Categorical slots, always in this order (the dataviz reference palette). */
const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
/** A slice or series past the eighth: greys, never a made-up hue. */
const EXTRA = ['#8d8b85', '#b5b3ad', '#6f6d68', '#cfcdc7'];
const color = (i: number) => (i < SERIES.length ? SERIES[i] : EXTRA[(i - SERIES.length) % EXTRA.length]);
/** Lines also differ by dash and marker, so a printed grey copy still reads. */
const DASHES = ['', '14 7', '4 6', '18 6 4 6', '8 8', '2 5', '22 8', '10 4 2 4'];
const MARKERS = ['circle', 'square', 'triangle', 'diamond'] as const;

// ── Small helpers ────────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** About how wide Inter sets a string. Good enough to place and wrap labels. */
const textWidth = (s: string, size: number, bold = false) => s.length * size * (bold ? 0.6 : 0.56);

function text(x: number, y: number, s: string, size: number, opts: { anchor?: 'start' | 'middle' | 'end'; bold?: boolean; fill?: string; rotate?: number } = {}): string {
  const rotate = opts.rotate ? ` transform="rotate(${opts.rotate} ${x} ${y})"` : '';
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}"${opts.bold ? ' font-weight="600"' : ''} fill="${opts.fill ?? INK}" text-anchor="${opts.anchor ?? 'start'}"${rotate}>${esc(s)}</text>`;
}

function wrap(s: string, size: number, max: number, bold = false): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, bold) > max) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** "12.50" -> "12.5", 1500000 -> "1,500,000". */
function fmt(n: number): string {
  const rounded = Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 100) / 100;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** Round axis steps (1, 2, 2.5, 5 × 10^n) covering min..max with about five gridlines. */
function niceScale(min: number, max: number): { lo: number; hi: number; step: number } {
  const lo0 = Math.min(0, min);
  const hi0 = max <= lo0 ? lo0 + 1 : max;
  const raw = (hi0 - lo0) / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  return { lo: Math.floor(lo0 / step) * step, hi: Math.ceil(hi0 / step) * step, step };
}

function marker(kind: (typeof MARKERS)[number], x: number, y: number, fill: string): string {
  const r = 6;
  const ring = `stroke="${SURFACE}" stroke-width="2"`;
  if (kind === 'circle') return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${ring}/>`;
  if (kind === 'square') return `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="${fill}" ${ring}/>`;
  if (kind === 'triangle') return `<path d="M${x} ${y - r - 1}L${x + r + 1} ${y + r}L${x - r - 1} ${y + r}Z" fill="${fill}" ${ring}/>`;
  return `<path d="M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z" fill="${fill}" ${ring}/>`;
}

/** A row of legend keys, wrapped to the width. Returns the SVG and its height. */
function legend(items: { name: string; swatch: (x: number, y: number) => string }[], top: number, w: number): { svg: string; height: number } {
  if (items.length < 2) return { svg: '', height: 0 };
  const size = 18;
  let x = PAD;
  let y = top + 14;
  let svg = '';
  for (const item of items) {
    const itemW = 44 + textWidth(item.name, size) + 28;
    if (x + itemW > w - PAD && x > PAD) {
      x = PAD;
      y += 32;
    }
    svg += item.swatch(x, y - 6) + text(x + 44, y, item.name, size, { fill: INK_2 });
    x += itemW;
  }
  return { svg, height: y - top + 22 };
}

function titleBlock(title: string, top: number, w: number): { svg: string; height: number } {
  if (!title.trim()) return { svg: '', height: 0 };
  const lines = wrap(title, 24, w - 2 * PAD, true);
  const svg = lines.map((l, i) => text(w / 2, top + 26 + i * 32, l, 24, { anchor: 'middle', bold: true })).join('');
  return { svg, height: lines.length * 32 + 12 };
}

// ── Line and bar ─────────────────────────────────────────────────────────────

function axisChart(p: Panel, top: number, w: number): { svg: string; height: number } {
  const t = titleBlock(p.title, top, w);
  const isLine = p.kind === 'line';
  const lg = legend(p.series.map((s, i) => ({
    name: s.name,
    swatch: isLine
      ? (x, y) => `<line x1="${x}" y1="${y}" x2="${x + 34}" y2="${y}" stroke="${color(i)}" stroke-width="3"${DASHES[i % DASHES.length] ? ` stroke-dasharray="${DASHES[i % DASHES.length]}"` : ''}/>` + marker(MARKERS[i % MARKERS.length], x + 17, y, color(i))
      : (x, y) => `<rect x="${x + 6}" y="${y - 10}" width="22" height="20" rx="4" fill="${color(i)}"/>`,
  })), top + t.height, w);

  const values = p.series.flatMap((s) => s.values).filter((v): v is number => typeof v === 'number');
  const { lo, hi, step } = niceScale(Math.min(0, ...values), Math.max(0, ...values));
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  const yTitle = p.yLabel || p.unit;
  const n = Math.max(p.categories.length, 1);

  if (p.horizontal && !isLine) return horizontalBars(p, top, w, t, lg, { lo, hi, ticks, n });

  const plotTop = top + t.height + lg.height + 24;
  const plotH = w >= WIDTH ? 420 : 320;
  const tickW = Math.max(...ticks.map((v) => textWidth(fmt(v), 17)));
  const left = PAD + (yTitle ? 40 : 0) + tickW + 14;
  const right = w - PAD - 10;
  const plotW = right - left;
  const y = (v: number) => plotTop + plotH - ((v - lo) / (hi - lo)) * plotH;
  let svg = t.svg + lg.svg;

  for (const v of ticks) {
    svg += `<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" stroke="${v === 0 ? AXIS : GRID}" stroke-width="${v === 0 ? 1.5 : 1}"${v === 0 ? '' : ' stroke-dasharray="4 5"'}/>`;
    svg += text(left - 12, y(v) + 6, fmt(v), 17, { anchor: 'end', fill: INK_2 });
  }
  if (yTitle) svg += text(PAD + 14, plotTop + plotH / 2, yTitle, 18, { anchor: 'middle', fill: INK_2, rotate: -90 });

  // Category labels: every one when they fit, else every few, and tilted when long.
  const slot = plotW / n;
  const x = (i: number) => (isLine ? left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW) : left + slot * (i + 0.5));
  const longest = Math.max(...p.categories.map((c) => textWidth(c, 17)));
  const tilt = longest > (isLine ? plotW / Math.max(n - 1, 1) : slot) - 8;
  const every = tilt ? Math.max(1, Math.ceil(28 / (isLine ? plotW / Math.max(n - 1, 1) : slot))) : 1;
  let labelsH = 30;
  p.categories.forEach((c, i) => {
    if (i % every) return;
    if (tilt) {
      svg += text(x(i) + 6, plotTop + plotH + 22, c, 17, { anchor: 'end', fill: INK_2, rotate: -35 });
      labelsH = Math.max(labelsH, Math.min(longest, 220) * 0.6 + 34);
    } else {
      svg += text(x(i), plotTop + plotH + 28, c, 17, { anchor: 'middle', fill: INK_2 });
    }
  });
  if (isLine) {
    svg += `<line x1="${left}" y1="${plotTop}" x2="${left}" y2="${plotTop + plotH}" stroke="${AXIS}" stroke-width="1.5"/>`;
  }

  if (isLine) {
    p.series.forEach((s, si) => {
      const pts = s.values.map((v, i) => (typeof v === 'number' ? [x(i), y(v)] : null));
      // A gap in the data is a gap in the line.
      let d = '';
      let pen = false;
      for (const pt of pts) {
        if (!pt) { pen = false; continue; }
        d += `${pen ? 'L' : 'M'}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`;
        pen = true;
      }
      const dash = DASHES[si % DASHES.length];
      svg += `<path d="${d}" fill="none" stroke="${color(si)}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
      for (const pt of pts) if (pt) svg += marker(MARKERS[si % MARKERS.length], pt[0], pt[1], color(si));
    });
  } else {
    const groups = p.series.length;
    const gap = 2;
    const inner = Math.min(slot * 0.72, groups * 64);
    const barW = Math.max(4, (inner - gap * (groups - 1)) / groups);
    const base = y(Math.max(lo, Math.min(0, hi)));
    p.series.forEach((s, si) => {
      s.values.forEach((v, i) => {
        if (typeof v !== 'number') return;
        const bx = x(i) - inner / 2 + si * (barW + gap);
        const top = Math.min(y(v), base);
        const h = Math.max(1, Math.abs(base - y(v)));
        const r = Math.min(4, barW / 2, h);
        // Rounded at the data end, square on the baseline.
        svg += v >= 0
          ? `<path d="M${bx} ${base}V${top + r}Q${bx} ${top} ${bx + r} ${top}H${bx + barW - r}Q${bx + barW} ${top} ${bx + barW} ${top + r}V${base}Z" fill="${color(si)}"/>`
          : `<path d="M${bx} ${base}V${top + h - r}Q${bx} ${top + h} ${bx + r} ${top + h}H${bx + barW - r}Q${bx + barW} ${top + h} ${bx + barW} ${top + h - r}V${base}Z" fill="${color(si)}"/>`;
      });
    });
  }

  let height = plotTop - top + plotH + labelsH;
  if (p.xLabel) {
    svg += text(left + plotW / 2, top + height + 24, p.xLabel, 18, { anchor: 'middle', fill: INK_2 });
    height += 36;
  }
  return { svg, height: height + 8 };
}

function horizontalBars(
  p: Panel, top: number, w: number, t: { svg: string; height: number }, lg: { svg: string; height: number },
  s: { lo: number; hi: number; ticks: number[]; n: number },
): { svg: string; height: number } {
  const groups = p.series.length;
  const rowH = Math.max(40, groups * 26 + 14);
  const plotTop = top + t.height + lg.height + 20;
  const plotH = rowH * s.n;
  const labelW = Math.min(w * 0.3, Math.max(...p.categories.map((c) => textWidth(c, 17))) + 16);
  const left = PAD + labelW;
  const right = w - PAD - 20;
  const plotW = right - left;
  const x = (v: number) => left + ((v - s.lo) / (s.hi - s.lo)) * plotW;
  let svg = t.svg + lg.svg;
  for (const v of s.ticks) {
    svg += `<line x1="${x(v)}" y1="${plotTop}" x2="${x(v)}" y2="${plotTop + plotH}" stroke="${v === 0 ? AXIS : GRID}" stroke-width="${v === 0 ? 1.5 : 1}"${v === 0 ? '' : ' stroke-dasharray="4 5"'}/>`;
    svg += text(x(v), plotTop + plotH + 26, fmt(v), 17, { anchor: 'middle', fill: INK_2 });
  }
  const base = x(Math.max(s.lo, Math.min(0, s.hi)));
  const barH = (rowH - 14 - 2 * (groups - 1)) / groups;
  p.categories.forEach((c, i) => {
    const rowTop = plotTop + i * rowH + 7;
    svg += text(left - 12, rowTop + (rowH - 14) / 2 + 6, c.length > 40 ? `${c.slice(0, 39)}…` : c, 17, { anchor: 'end', fill: INK_2 });
    p.series.forEach((ser, si) => {
      const v = ser.values[i];
      if (typeof v !== 'number') return;
      const by = rowTop + si * (barH + 2);
      const x0 = Math.min(base, x(v));
      svg += `<rect x="${x0}" y="${by}" width="${Math.max(1, Math.abs(x(v) - base))}" height="${barH}" rx="3" fill="${color(si)}"/>`;
    });
  });
  let height = plotTop - top + plotH + 36;
  const xTitle = p.yLabel || p.unit;
  if (xTitle) {
    svg += text(left + plotW / 2, top + height + 22, xTitle, 18, { anchor: 'middle', fill: INK_2 });
    height += 34;
  }
  return { svg, height: height + 8 };
}

// ── Pie ──────────────────────────────────────────────────────────────────────

/** Space between two pie labels on one side, for 18px text. */
const PIE_LABEL_GAP = 26;

/**
 * A pie labelled the way exam charts are: each label sits just outside its
 * own slice with a short line to it. Thin slices side by side (Wind 0.3%,
 * Hydro 0.2%) would print on top of each other, so the ones near the top
 * are shared out between the left and right, and labels on one side are
 * pushed apart until none touch.
 */
function pieChart(p: Panel, top: number, w: number): { svg: string; height: number } {
  const t = titleBlock(p.title, top, w);
  const values = (p.series[0]?.values ?? []).map((v) => (typeof v === 'number' && v > 0 ? v : 0));
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const unit = p.unit === '%' ? '%' : p.unit ? ` ${p.unit}` : '';
  const labelOf = (i: number) => `${p.categories[i] ?? ''} ${fmt(values[i])}${unit}`.trim();
  const SIZE = 18;
  // The pie shrinks a little when a long label would not fit beside it.
  const widest = Math.max(0, ...values.map((v, i) => (v ? textWidth(labelOf(i), SIZE) : 0)));
  const r = Math.max(120, Math.min(w >= WIDTH ? 190 : 165, w / 2 - widest - 40));
  const cx = w / 2;
  const cy = top + t.height + 70 + r;

  let svg = t.svg;
  // Angles run clockwise from 12 o'clock (-90°) to 270°.
  let angle = -Math.PI / 2;
  const slices: { i: number; mid: number; right: boolean }[] = [];
  values.forEach((v, i) => {
    if (!v) return;
    const sweep = (v / total) * Math.PI * 2;
    const a2 = angle + sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const p1 = [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    const p2 = [cx + r * Math.cos(a2), cy + r * Math.sin(a2)];
    svg += sweep >= Math.PI * 2 - 1e-6
      ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color(i)}"/>`
      // A 2px white edge keeps neighbouring slices apart.
      : `<path d="M${cx} ${cy}L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}A${r} ${r} 0 ${large} 1 ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}Z" fill="${color(i)}" stroke="${SURFACE}" stroke-width="2" stroke-linejoin="round"/>`;
    const mid = angle + sweep / 2;
    slices.push({ i, mid, right: Math.cos(mid) >= 0 });
    angle = a2;
  });

  // Share the labels in the top part between both sides: the one nearest
  // 12 o'clock moves across until the two sides are about even. Same for the bottom.
  for (const upper of [true, false]) {
    const zone = slices.filter((sl) => (upper ? Math.sin(sl.mid) < -0.6 : Math.sin(sl.mid) > 0.6));
    const nearCentre = (sl: { mid: number }) => Math.abs(Math.cos(sl.mid));
    for (;;) {
      const left = zone.filter((sl) => !sl.right);
      const right = zone.filter((sl) => sl.right);
      const heavy = left.length - right.length > 1 ? left : right.length - left.length > 1 ? right : null;
      if (!heavy) break;
      const move = heavy.reduce((a, b) => (nearCentre(b) < nearCentre(a) ? b : a));
      move.right = !move.right;
    }
  }

  const lo = top + t.height + 16;
  let bottom = cy + r;
  for (const right of [true, false]) {
    // Top to bottom along the circle's edge, so the lines never cross:
    // clockwise on the right, anticlockwise on the left.
    const key = (m: number) => (right ? (m > Math.PI ? m - 2 * Math.PI : m) : -(m < 0 ? m + 2 * Math.PI : m));
    const side = slices.filter((sl) => sl.right === right).sort((a, b) => key(a.mid) - key(b.mid));
    let prev = -Infinity;
    const ys = side.map((sl) => {
      const y = Math.max(cy + (r + 22) * Math.sin(sl.mid), prev + PIE_LABEL_GAP, lo);
      prev = y;
      return y;
    });
    // Pushed too far down at the bottom: move the column back up where there is room.
    const hi = cy + r + 44;
    for (let k = ys.length - 1; k >= 0; k--) {
      const cap = k === ys.length - 1 ? hi : ys[k + 1] - PIE_LABEL_GAP;
      if (ys[k] > cap && cap >= (k ? ys[k - 1] + PIE_LABEL_GAP : lo)) ys[k] = cap;
    }
    side.forEach((sl, k) => {
      const y = ys[k];
      // Just clear of the circle at this height.
      const dy = y - 4 - cy;
      const reach = Math.sqrt(Math.max(0, (r + 16) ** 2 - dy * dy));
      const lx = right ? cx + Math.max(reach + 10, 22) : cx - Math.max(reach + 10, 22);
      const ex = cx + (r - 4) * Math.cos(sl.mid);
      const ey = cy + (r - 4) * Math.sin(sl.mid);
      const bx = cx + (r + 10) * Math.cos(sl.mid);
      const by = cy + (r + 10) * Math.sin(sl.mid);
      svg += `<polyline points="${ex.toFixed(1)},${ey.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${(right ? lx - 5 : lx + 5).toFixed(1)},${(y - 6).toFixed(1)}" fill="none" stroke="${INK_2}" stroke-width="1.5" stroke-linejoin="round"/>`;
      svg += text(lx, y, labelOf(sl.i), SIZE, { anchor: right ? 'start' : 'end', fill: INK });
      bottom = Math.max(bottom, y + 8);
    });
  }
  return { svg, height: bottom - top + 48 };
}

// ── Table ────────────────────────────────────────────────────────────────────

function tableChart(p: Panel, top: number, w: number): { svg: string; height: number } {
  const t = titleBlock(p.title, top, w);
  const cols = Math.max(p.columns.length, ...p.rows.map((r) => r.length), 1);
  const head = Array.from({ length: cols }, (_, i) => p.columns[i] ?? '');
  const tableW = w - 2 * PAD;
  // The first column holds names, so it gets more room when it needs it.
  const firstW = Math.min(tableW * 0.4, Math.max(tableW / cols, ...[head[0], ...p.rows.map((r) => r[0] ?? '')].map((c) => textWidth(c, 18) + 32)));
  const restW = cols > 1 ? (tableW - firstW) / (cols - 1) : 0;
  const colX = (i: number) => PAD + (i === 0 ? 0 : firstW + (i - 1) * restW);
  const colW = (i: number) => (i === 0 ? (cols === 1 ? tableW : firstW) : restW);
  const cellLines = (s: string, i: number, bold: boolean) => wrap(s, 18, colW(i) - 24, bold);
  const rowHeight = (cells: string[], bold: boolean) => Math.max(1, ...cells.map((c, i) => cellLines(c, i, bold).length)) * 24 + 22;

  let y = top + t.height + 16;
  let svg = t.svg;
  const draw = (cells: string[], bold: boolean, fill: string) => {
    const h = rowHeight(cells, bold);
    svg += `<rect x="${PAD}" y="${y}" width="${tableW}" height="${h}" fill="${fill}"/>`;
    cells.forEach((c, i) => {
      const lines = cellLines(c, i, bold);
      const anchor = i === 0 ? 'start' : 'middle';
      const tx = i === 0 ? colX(0) + 14 : colX(i) + colW(i) / 2;
      lines.forEach((l, li) => { svg += text(tx, y + 32 + li * 24, l, 18, { anchor, bold }); });
    });
    svg += `<line x1="${PAD}" y1="${y + h}" x2="${PAD + tableW}" y2="${y + h}" stroke="${GRID}" stroke-width="1.5"/>`;
    y += h;
  };
  const start = y;
  if (head.some(Boolean)) draw(head, true, '#f1f0ec');
  p.rows.forEach((r) => draw(Array.from({ length: cols }, (_, i) => r[i] ?? ''), false, SURFACE));
  // Outer frame and column rules.
  svg += `<rect x="${PAD}" y="${start}" width="${tableW}" height="${y - start}" fill="none" stroke="${AXIS}" stroke-width="1.5"/>`;
  for (let i = 1; i < cols; i++) svg += `<line x1="${colX(i)}" y1="${start}" x2="${colX(i)}" y2="${y}" stroke="${GRID}" stroke-width="1.5"/>`;
  return { svg, height: y - top + 20 };
}

// ── The whole picture ────────────────────────────────────────────────────────

/** Room between panels side by side and between rows. */
const GAP = 24;

/** How many panels go in a row, and how wide each is drawn. */
function layout(panels: Panel[]): { cols: number; w: number } {
  const n = panels.length;
  if (n <= 1) return { cols: 1, w: WIDTH };
  if (panels.every((p) => p.kind === 'pie')) return { cols: n === 4 ? 2 : Math.min(n, 3), w: 680 };
  return { cols: 2, w: 800 };
}

const drawPanel = (p: Panel, top: number, w: number) =>
  p.kind === 'pie' ? pieChart(p, top, w) : p.kind === 'table' ? tableChart(p, top, w) : axisChart(p, top, w);

function chartSvg(panels: Panel[]): string {
  const { cols, w } = layout(panels);
  const width = cols * w + (cols - 1) * GAP;
  let y = PAD - 8;
  let body = '';
  for (let start = 0; start < panels.length; start += cols) {
    const row = panels.slice(start, start + cols).map((p) => drawPanel(p, 0, w));
    if (start) y += GAP + 16;
    // A short last row sits in the middle.
    const x0 = ((cols - row.length) * (w + GAP)) / 2;
    row.forEach((part, i) => {
      body += `<g transform="translate(${x0 + i * (w + GAP)} ${y})">${part.svg}</g>`;
    });
    y += Math.max(...row.map((part) => part.height));
  }
  const height = Math.ceil(y + PAD - 16);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${SURFACE}"/>${body}</svg>`;
}

/**
 * The two Inter files, as paths: resvg reads them itself. new URL(…, import.meta.url)
 * is how Vercel's file tracing finds them (vercel.json includes them as well).
 */
const FONT_FILES = ['Inter_400Regular.ttf', 'Inter_600SemiBold.ttf'].map((f) => fileURLToPath(new URL(`./fonts/${f}`, import.meta.url)));

/** `width` in pixels, or `zoom` times the SVG's own size. */
function svgToPng(svg: string, size: { width: number } | { zoom: number }): Buffer {
  const r = new Resvg(svg, {
    fitTo: 'width' in size ? { mode: 'width', value: size.width } : { mode: 'zoom', value: size.zoom },
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: FONT },
    background: SURFACE,
  });
  return Buffer.from(r.render().asPng());
}

/**
 * The full chart (1400px for each 1200 of SVG width, sharp in a PDF) and the
 * 96px list thumbnail, as data URLs.
 */
export function drawChart(panels: Panel[]): { full: string; thumb: string } {
  const svg = chartSvg(panels);
  return {
    full: `data:image/png;base64,${svgToPng(svg, { zoom: 1400 / WIDTH }).toString('base64')}`,
    thumb: `data:image/png;base64,${svgToPng(svg, { width: 96 }).toString('base64')}`,
  };
}

/**
 * A picture the admin sent instead, as the same pair. The full one is kept as
 * Telegram sent it (a JPEG under 1280px); the thumbnail is drawn from it.
 */
export function pictureToChart(jpeg: Buffer, mime: string): { full: string; thumb: string } {
  const full = `data:${mime};base64,${jpeg.toString('base64')}`;
  const r = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="800"><image href="${full}" width="1200" height="800" preserveAspectRatio="xMidYMid meet"/></svg>`, {
    fitTo: { mode: 'width', value: 96 },
    background: SURFACE,
  });
  return { full, thumb: `data:image/png;base64,${Buffer.from(r.render().asPng()).toString('base64')}` };
}
