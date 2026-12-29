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
  /**
   * Line and bar: the lowest and highest numbers printed on the value axis
   * (57 and 64, or 0 and 80). An exam chart often starts above zero so small
   * differences show; drawn from zero they would look flat. null when unknown.
   * Optional: older reads stored in question_inbox have none.
   */
  yMin?: number | null;
  yMax?: number | null;
  /** Bar: the series sit on top of each other instead of side by side. */
  stacked?: boolean;
  /** Pie: 'inside' prints the values in the slices with a legend beside; 'outside' names each slice next to it. */
  pieLabels?: 'inside' | 'outside';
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
  const lo0 = min;
  const hi0 = max <= lo0 ? lo0 + 1 : max;
  const raw = (hi0 - lo0) / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  return { lo: Math.floor(lo0 / step + 1e-9) * step, hi: Math.ceil(hi0 / step - 1e-9) * step, step };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * The value axis. When the picture's own axis is known (yMin..yMax), the same
 * range with the roundest step that lands on both ends: 57..64 in steps of 1,
 * as the exam printed it. A value outside that range widens it.
 *
 * Without it: bars stand on zero unless they all sit in a narrow band far
 * above it (then zero would flatten them); a line follows its own values.
 */
function valueScale(p: Panel, min: number, max: number, isLine: boolean): { lo: number; hi: number; step: number } {
  let a = isNum(p.yMin) ? p.yMin : NaN;
  let b = isNum(p.yMax) ? p.yMax : NaN;
  if (a < b) {
    a = Math.min(a, min);
    b = Math.max(b, max);
    const span = b - a;
    const mag = 10 ** Math.floor(Math.log10(span / 10));
    for (const m of [1, 2, 2.5, 5, 10, 20, 25, 50, 100]) {
      const step = m * mag;
      const count = span / step;
      if (count > 10.001) continue;
      if (near(a / step, Math.round(a / step)) && near(b / step, Math.round(b / step))) return { lo: a, hi: b, step };
    }
    return niceScale(a, b);
  }
  if (min >= 0) {
    const spread = max - min;
    // Bars: zero unless the spread is under a fifth of the top value. Lines: zero only when the data come close to it.
    const keepZero = isLine ? min <= max * 0.25 : spread >= max * 0.2;
    if (keepZero) return niceScale(0, max);
    const pad = Math.max(spread * 0.15, max * 0.01);
    return niceScale(Math.max(0, min - pad), max + pad * (isLine ? 1 : 0.5));
  }
  return niceScale(Math.min(0, min), Math.max(0, max));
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

function titleBlock(title: string, top: number, w: number, centre = w / 2): { svg: string; height: number } {
  if (!title.trim()) return { svg: '', height: 0 };
  const lines = wrap(title, 24, w - 2 * PAD, true);
  const svg = lines.map((l, i) => text(centre, top + 26 + i * 32, l, 24, { anchor: 'middle', bold: true })).join('');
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

  const stacked = !isLine && p.stacked === true && p.series.length > 1;
  // A stack reaches as high as its positive parts together, and as low as its negative ones.
  const values = stacked
    ? p.categories.flatMap((_, i) => {
      const vs = p.series.map((ser) => ser.values[i]).filter(isNum);
      return [vs.filter((v) => v > 0).reduce((a, b) => a + b, 0), vs.filter((v) => v < 0).reduce((a, b) => a + b, 0)];
    })
    : p.series.flatMap((ser) => ser.values).filter(isNum);
  const { lo, hi, step } = valueScale(p, Math.min(...values, stacked ? 0 : Infinity), Math.max(...values, stacked ? 0 : -Infinity), isLine);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  const yTitle = p.yLabel || p.unit;
  const n = Math.max(p.categories.length, 1);

  // The line the bars stand on: zero, or the axis's lowest value when it starts above zero.
  const baseValue = Math.max(lo, Math.min(0, hi));
  if (p.horizontal && !isLine) return horizontalBars(p, top, w, t, lg, { lo, hi, ticks, n, baseValue, stacked });

  const plotTop = top + t.height + lg.height + 24;
  const plotH = w >= WIDTH ? 420 : 320;
  const tickW = Math.max(...ticks.map((v) => textWidth(fmt(v), 17)));
  const left = PAD + (yTitle ? 40 : 0) + tickW + 14;
  const right = w - PAD - 10;
  const plotW = right - left;
  const y = (v: number) => plotTop + plotH - ((v - lo) / (hi - lo)) * plotH;
  let svg = t.svg + lg.svg;

  for (const v of ticks) {
    const axis = near(v, baseValue);
    svg += `<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" stroke="${axis ? AXIS : GRID}" stroke-width="${axis ? 1.5 : 1}"${axis ? '' : ' stroke-dasharray="4 5"'}/>`;
    svg += text(left - 12, y(v) + 6, fmt(v), 17, { anchor: 'end', fill: INK_2 });
  }
  if (yTitle) svg += text(PAD + 14, plotTop + plotH / 2, yTitle, 18, { anchor: 'middle', fill: INK_2, rotate: -90 });

  // Category labels: every one when they fit, else every few, and tilted when long.
  const slot = plotW / n;
  const x = (i: number) => (isLine ? left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW) : left + slot * (i + 0.5));
  // Straight labels when they fit, at 17px or else 15px; tilted only when neither fits.
  const room = (isLine ? plotW / Math.max(n - 1, 1) : slot) - 8;
  const labelSize = Math.max(...p.categories.map((c) => textWidth(c, 17))) <= room ? 17 : 15;
  const longest = Math.max(...p.categories.map((c) => textWidth(c, labelSize)));
  const tilt = longest > room;
  const every = tilt ? Math.max(1, Math.ceil(28 / (room + 8))) : 1;
  let labelsH = 30;
  p.categories.forEach((c, i) => {
    if (i % every) return;
    if (tilt) {
      svg += text(x(i) + 6, plotTop + plotH + 22, c, labelSize, { anchor: 'end', fill: INK_2, rotate: -35 });
      labelsH = Math.max(labelsH, Math.min(longest, 220) * 0.6 + 34);
    } else {
      svg += text(x(i), plotTop + plotH + 28, c, labelSize, { anchor: 'middle', fill: INK_2 });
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
  } else if (stacked) {
    // One bar per category, its series piled up from the base in legend order.
    const barW = Math.min(slot * 0.56, 96);
    p.categories.forEach((_, i) => {
      let up = baseValue;
      let down = baseValue;
      p.series.forEach((ser, si) => {
        const v = ser.values[i];
        if (!isNum(v) || v === 0) return;
        const from = v > 0 ? up : down;
        const to = from + v;
        if (v > 0) up = to; else down = to;
        const y0 = Math.min(y(from), y(to));
        svg += `<rect x="${x(i) - barW / 2}" y="${y0}" width="${barW}" height="${Math.max(1, Math.abs(y(to) - y(from)))}" fill="${color(si)}" stroke="${SURFACE}" stroke-width="1"/>`;
      });
    });
  } else {
    const groups = p.series.length;
    const gap = 2;
    const inner = Math.min(slot * 0.72, groups * 64);
    const barW = Math.max(4, (inner - gap * (groups - 1)) / groups);
    const base = y(baseValue);
    p.series.forEach((s, si) => {
      s.values.forEach((v, i) => {
        if (typeof v !== 'number') return;
        const bx = x(i) - inner / 2 + si * (barW + gap);
        const top = Math.min(y(v), base);
        const h = Math.max(1, Math.abs(base - y(v)));
        const r = Math.min(4, barW / 2, h);
        // Rounded at the data end, square on the baseline.
        svg += v >= baseValue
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
  s: { lo: number; hi: number; ticks: number[]; n: number; baseValue: number; stacked: boolean },
): { svg: string; height: number } {
  const groups = s.stacked ? 1 : p.series.length;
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
    const axis = near(v, s.baseValue);
    svg += `<line x1="${x(v)}" y1="${plotTop}" x2="${x(v)}" y2="${plotTop + plotH}" stroke="${axis ? AXIS : GRID}" stroke-width="${axis ? 1.5 : 1}"${axis ? '' : ' stroke-dasharray="4 5"'}/>`;
    svg += text(x(v), plotTop + plotH + 26, fmt(v), 17, { anchor: 'middle', fill: INK_2 });
  }
  const base = x(s.baseValue);
  const barH = (rowH - 14 - 2 * (groups - 1)) / groups;
  p.categories.forEach((c, i) => {
    const rowTop = plotTop + i * rowH + 7;
    svg += text(left - 12, rowTop + (rowH - 14) / 2 + 6, c.length > 40 ? `${c.slice(0, 39)}…` : c, 17, { anchor: 'end', fill: INK_2 });
    let right = s.baseValue;
    let leftEnd = s.baseValue;
    p.series.forEach((ser, si) => {
      const v = ser.values[i];
      if (typeof v !== 'number') return;
      if (s.stacked) {
        if (v === 0) return;
        const from = v > 0 ? right : leftEnd;
        const to = from + v;
        if (v > 0) right = to; else leftEnd = to;
        svg += `<rect x="${Math.min(x(from), x(to))}" y="${rowTop}" width="${Math.max(1, Math.abs(x(to) - x(from)))}" height="${barH}" fill="${color(si)}" stroke="${SURFACE}" stroke-width="1"/>`;
        return;
      }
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

/** Colours for pie slices, by slice name, so one name has one colour in every pie of a picture. */
type ColorOf = (category: string, index: number) => string;

const pieKey = (c: string) => c.trim().toLowerCase();

function pieColors(panels: Panel[]): ColorOf {
  const order: string[] = [];
  for (const p of panels) if (p.kind === 'pie') for (const c of p.categories) if (!order.includes(pieKey(c))) order.push(pieKey(c));
  return (c, i) => color(order.includes(pieKey(c)) ? order.indexOf(pieKey(c)) : i);
}

/** Dark text on a light slice, white on a dark one. */
function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.55 ? INK : '#ffffff';
}

interface PieSlice { i: number; v: number; a0: number; a1: number; mid: number }

function pieSlices(p: Panel): { slices: PieSlice[]; values: number[] } {
  const values = (p.series[0]?.values ?? []).map((v) => (typeof v === 'number' && v > 0 ? v : 0));
  const total = values.reduce((a, b) => a + b, 0) || 1;
  // Clockwise from 12 o'clock (-90°).
  let angle = -Math.PI / 2;
  const slices: PieSlice[] = [];
  values.forEach((v, i) => {
    if (!v) return;
    const sweep = (v / total) * Math.PI * 2;
    slices.push({ i, v, a0: angle, a1: angle + sweep, mid: angle + sweep / 2 });
    angle += sweep;
  });
  return { slices, values };
}

function wedges(slices: PieSlice[], cx: number, cy: number, r: number, fillOf: (i: number) => string): string {
  return slices.map((sl) => {
    const sweep = sl.a1 - sl.a0;
    if (sweep >= Math.PI * 2 - 1e-6) return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fillOf(sl.i)}"/>`;
    const p1 = [cx + r * Math.cos(sl.a0), cy + r * Math.sin(sl.a0)];
    const p2 = [cx + r * Math.cos(sl.a1), cy + r * Math.sin(sl.a1)];
    // A 2px white edge keeps neighbouring slices apart.
    return `<path d="M${cx} ${cy}L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}A${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}Z" fill="${fillOf(sl.i)}" stroke="${SURFACE}" stroke-width="2" stroke-linejoin="round"/>`;
  }).join('');
}

const unitOf = (p: Panel) => (p.unit === '%' ? '%' : p.unit ? ` ${p.unit}` : '');

/** Space between two pie labels on one side, for 18px text. */
const PIE_LABEL_GAP = 26;

/**
 * Labels just outside the circle, each with a short line to its slice, pushed
 * apart on each side so none touch. Used for every label of an 'outside' pie
 * and for the slices too thin to hold their value in an 'inside' one.
 * Returns the SVG and the lowest point it reaches.
 */
function outsideLabels(
  items: { sl: PieSlice; label: string }[], cx: number, cy: number, r: number, lo: number, balance: boolean,
): { svg: string; bottom: number } {
  const placed = items.map((it) => ({ ...it, right: Math.cos(it.sl.mid) >= 0 }));
  if (balance) {
    // Share the labels near 12 and 6 o'clock between both sides: the one nearest
    // the middle moves across until the two sides are about even.
    for (const upper of [true, false]) {
      const zone = placed.filter((it) => (upper ? Math.sin(it.sl.mid) < -0.6 : Math.sin(it.sl.mid) > 0.6));
      const nearCentre = (it: { sl: PieSlice }) => Math.abs(Math.cos(it.sl.mid));
      for (;;) {
        const left = zone.filter((it) => !it.right);
        const right = zone.filter((it) => it.right);
        const heavy = left.length - right.length > 1 ? left : right.length - left.length > 1 ? right : null;
        if (!heavy) break;
        const move = heavy.reduce((a, b) => (nearCentre(b) < nearCentre(a) ? b : a));
        move.right = !move.right;
      }
    }
  }
  let svg = '';
  let bottom = cy + r;
  for (const right of [true, false]) {
    // Top to bottom along the circle's edge, so the lines never cross.
    const key = (m: number) => (right ? (m > Math.PI ? m - 2 * Math.PI : m) : -(m < 0 ? m + 2 * Math.PI : m));
    const side = placed.filter((it) => it.right === right).sort((a, b) => key(a.sl.mid) - key(b.sl.mid));
    let prev = -Infinity;
    const ys = side.map((it) => {
      const y = Math.max(cy + (r + 22) * Math.sin(it.sl.mid), prev + PIE_LABEL_GAP, lo);
      prev = y;
      return y;
    });
    const hi = cy + r + 44;
    for (let k = ys.length - 1; k >= 0; k--) {
      const cap = k === ys.length - 1 ? hi : ys[k + 1] - PIE_LABEL_GAP;
      if (ys[k] > cap && cap >= (k ? ys[k - 1] + PIE_LABEL_GAP : lo)) ys[k] = cap;
    }
    side.forEach((it, k) => {
      const y = ys[k];
      const dy = y - 4 - cy;
      const reach = Math.sqrt(Math.max(0, (r + 16) ** 2 - dy * dy));
      const lx = right ? cx + Math.max(reach + 10, 22) : cx - Math.max(reach + 10, 22);
      const ex = cx + (r - 4) * Math.cos(it.sl.mid);
      const ey = cy + (r - 4) * Math.sin(it.sl.mid);
      const bx = cx + (r + 10) * Math.cos(it.sl.mid);
      const by = cy + (r + 10) * Math.sin(it.sl.mid);
      svg += `<polyline points="${ex.toFixed(1)},${ey.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${(right ? lx - 5 : lx + 5).toFixed(1)},${(y - 6).toFixed(1)}" fill="none" stroke="${INK_2}" stroke-width="1.5" stroke-linejoin="round"/>`;
      svg += text(lx, y, it.label, 18, { anchor: right ? 'start' : 'end', fill: INK });
      bottom = Math.max(bottom, y + 8);
    });
  }
  return { svg, bottom };
}

/** The widest a name-and-value label can be beside a pie of the smallest size in a panel `w` wide. */
const outsideFits = (p: Panel, w: number) => {
  const { slices } = pieSlices(p);
  const widest = Math.max(0, ...slices.map((sl) => textWidth(`${p.categories[sl.i] ?? ''} ${fmt(sl.v)}${unitOf(p)}`, 18)));
  return widest <= w / 2 - 130 - 40;
};

/** Whether a pie prints its values inside with a legend: as the picture did, or whenever names beside it would not fit. */
const pieInside = (p: Panel, w: number) => p.pieLabels !== 'outside' || !outsideFits(p, w);

/** Legend keys in a column: a swatch and the slice name, wrapped to `w`. */
function legendColumn(names: { name: string; fill: string }[], x: number, top: number, w: number): { svg: string; height: number } {
  let y = top;
  let svg = '';
  for (const { name, fill } of names) {
    const lines = wrap(name, 19, w - 40);
    svg += `<rect x="${x}" y="${y + 2}" width="22" height="22" rx="4" fill="${fill}"/>`;
    lines.forEach((l, k) => { svg += text(x + 36, y + 20 + k * 26, l, 19, { fill: INK }); });
    y += lines.length * 26 + 16;
  }
  return { svg, height: y - top - 16 };
}

/**
 * One pie. 'outside': each label (name and value) sits just outside its own
 * slice with a short line, as many exam charts print it. 'inside': the value
 * sits in its slice, the names go in a legend (the panel's own, or one shared
 * by every pie of the picture, drawn by chartSvg). A slice too thin to hold
 * its value gets it just outside instead.
 */
function pieChart(p: Panel, top: number, w: number, colorOf: ColorOf, ownLegend: boolean): { svg: string; height: number } {
  let t = titleBlock(p.title, top, w);
  const { slices } = pieSlices(p);
  const unit = unitOf(p);
  const fillOf = (i: number) => colorOf(p.categories[i] ?? '', i);
  const lo = top + t.height + 16;

  if (!pieInside(p, w)) {
    const widest = Math.max(0, ...slices.map((sl) => textWidth(`${p.categories[sl.i] ?? ''} ${fmt(sl.v)}${unit}`, 18)));
    const r = Math.max(130, Math.min(w >= WIDTH ? 190 : 165, w / 2 - widest - 40));
    const cx = w / 2;
    const cy = top + t.height + 70 + r;
    const labels = outsideLabels(slices.map((sl) => ({ sl, label: `${p.categories[sl.i] ?? ''} ${fmt(sl.v)}${unit}`.trim() })), cx, cy, r, lo, true);
    return { svg: t.svg + wedges(slices, cx, cy, r, fillOf) + labels.svg, height: labels.bottom - top + 48 };
  }

  // A legend of its own goes to the right when there is room, else below.
  const names = slices.map((sl) => ({ name: p.categories[sl.i] ?? '', fill: fillOf(sl.i) }));
  const legendW = Math.min(360, Math.max(160, ...names.map((n) => textWidth(n.name, 19) + 44)));
  const legendRight = ownLegend && w - 2 * PAD - legendW >= 2 * 150 + 90;
  const pieW = ownLegend && legendRight ? w - legendW - PAD : w;
  const r = Math.max(140, Math.min(210, pieW / 2 - 70));
  const cx = ownLegend && legendRight ? PAD + (pieW - PAD) / 2 : w / 2;
  // The title sits over the pie, not over the pie and its legend.
  if (cx !== w / 2) t = titleBlock(p.title, top, w, cx);
  const cy = top + t.height + 54 + r;

  let svg = t.svg + wedges(slices, cx, cy, r, fillOf);
  const thin: { sl: PieSlice; label: string }[] = [];
  for (const sl of slices) {
    const label = `${fmt(sl.v)}${unit === '%' ? '%' : ''}`;
    const size = r >= 180 ? 24 : 21;
    const lr = r * (slices.length === 1 ? 0 : 0.64);
    // Room at that radius: the chord across the slice, and the slice's depth.
    const chord = 2 * lr * Math.sin(Math.min(Math.PI / 2, (sl.a1 - sl.a0) / 2));
    if (slices.length > 1 && chord < textWidth(label, size, true) + 14) {
      thin.push({ sl, label });
      continue;
    }
    const tx = cx + lr * Math.cos(sl.mid);
    const ty = cy + lr * Math.sin(sl.mid) + size * 0.36;
    svg += text(tx, ty, label, size, { anchor: 'middle', bold: true, fill: inkOn(fillOf(sl.i)) });
  }
  let bottom = cy + r;
  if (thin.length) {
    const out = outsideLabels(thin, cx, cy, r, lo, false);
    svg += out.svg;
    bottom = Math.max(bottom, out.bottom);
  }
  if (ownLegend) {
    if (legendRight) {
      const lg = legendColumn(names, w - PAD - legendW, 0, legendW);
      const lgTop = Math.max(lo, cy - lg.height / 2);
      svg += `<g transform="translate(0 ${lgTop})">${lg.svg}</g>`;
      bottom = Math.max(bottom, lgTop + lg.height);
    } else {
      const lg = legend(names.map((n) => ({ name: n.name, swatch: (x: number, y: number) => `<rect x="${x + 6}" y="${y - 10}" width="22" height="20" rx="4" fill="${n.fill}"/>` })), bottom + 24, w);
      svg += lg.svg;
      bottom += 24 + lg.height;
    }
  }
  return { svg, height: bottom - top + 40 };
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
function layout(panels: Panel[], perRow = 0): { cols: number; w: number } {
  const n = panels.length;
  if (n <= 1) return { cols: 1, w: WIDTH };
  if (panels.every((p) => p.kind === 'pie')) return { cols: pieCols(n, perRow), w: 680 };
  return { cols: 2, w: 800 };
}

/**
 * Pies only, with values inside: the pies sit side by side, narrower, and one
 * legend serves them all on the right, as an exam paper prints two pies of
 * the same things. Each name keeps one colour across the pies.
 */
function sharedLegendPies(panels: Panel[]): boolean {
  return panels.length > 0 && panels.every((p) => p.kind === 'pie') && panels.every((p) => pieInside(p, layout(panels).w));
}

/**
 * Charts side by side that measure the same thing (same kind, axis title and
 * unit) share one value axis, so their bars or lines can be compared by eye.
 * The picture's own axis wins when the AI read one; otherwise one range is
 * worked out from all their values.
 */
function shareAxes(panels: Panel[]): Panel[] {
  const groups = new Map<string, Panel[]>();
  for (const p of panels) {
    if (p.kind !== 'line' && p.kind !== 'bar') continue;
    const key = [p.kind, p.stacked === true, p.horizontal, p.yLabel.trim().toLowerCase(), p.unit.trim().toLowerCase()].join('|');
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const range = new Map<Panel, { lo: number; hi: number }>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const known = group.filter((p) => isNum(p.yMin) && isNum(p.yMax) && p.yMin < p.yMax);
    let lo: number;
    let hi: number;
    if (known.length) {
      lo = Math.min(...known.map((p) => p.yMin as number));
      hi = Math.max(...known.map((p) => p.yMax as number));
    } else {
      // One panel holding every value: its range is the shared one.
      const all: Panel = { ...group[0], categories: group.flatMap((p) => p.categories), series: [] };
      const isLine = group[0].kind === 'line';
      const vals = group.flatMap((p) => (p.stacked === true
        ? p.categories.flatMap((_, i) => {
          const vs = p.series.map((x) => x.values[i]).filter(isNum);
          return [vs.filter((v) => v > 0).reduce((a, b) => a + b, 0), vs.filter((v) => v < 0).reduce((a, b) => a + b, 0)];
        })
        : p.series.flatMap((x) => x.values).filter(isNum)));
      if (!vals.length) continue;
      ({ lo, hi } = valueScale(all, Math.min(...vals), Math.max(...vals), isLine));
    }
    for (const p of group) range.set(p, { lo, hi });
  }
  return panels.map((p) => (range.has(p) ? { ...p, yMin: range.get(p)!.lo, yMax: range.get(p)!.hi } : p));
}

/**
 * Pies to a row. Five or more keep the two columns of the original when it has
 * them, so pairs (members and public, for each question) stay side by side.
 */
function pieCols(n: number, perRow: number): number {
  return n === 4 || (n > 4 && perRow === 2) ? 2 : Math.min(n, 3);
}

function chartSvg(panels0: Panel[], perRow: number): string {
  const panels = shareAxes(panels0);
  const colorOf = pieColors(panels);
  const shared = sharedLegendPies(panels);
  const { cols, w } = shared
    ? { cols: pieCols(panels.length, perRow), w: panels.length === 1 ? 620 : 540 }
    : layout(panels, perRow);
  const drawPanel = (p: Panel, top: number) =>
    p.kind === 'pie' ? pieChart(p, top, w, colorOf, !shared) : p.kind === 'table' ? tableChart(p, top, w) : axisChart(p, top, w);

  let y = PAD - 8;
  let body = '';
  for (let start = 0; start < panels.length; start += cols) {
    const row = panels.slice(start, start + cols).map((p) => drawPanel(p, 0));
    if (start) y += GAP + 16;
    // A short last row sits in the middle.
    const x0 = ((cols - row.length) * (w + GAP)) / 2;
    row.forEach((part, i) => {
      body += `<g transform="translate(${x0 + i * (w + GAP)} ${y})">${part.svg}</g>`;
    });
    y += Math.max(...row.map((part) => part.height));
  }
  let width = cols * w + (cols - 1) * GAP;

  if (shared) {
    // Every slice name once, in the order they first appear.
    const seen = new Set<string>();
    const names: { name: string; fill: string }[] = [];
    for (const p of panels) {
      pieSlices(p).slices.forEach((sl) => {
        const name = p.categories[sl.i] ?? '';
        if (seen.has(pieKey(name))) return;
        seen.add(pieKey(name));
        names.push({ name, fill: colorOf(name, sl.i) });
      });
    }
    const legendW = Math.min(420, Math.max(200, ...names.map((n) => textWidth(n.name, 19) + 48)));
    const lg = legendColumn(names, width + 8, 0, legendW);
    const lgTop = Math.max(PAD, (y - lg.height) / 2);
    body += `<g transform="translate(0 ${lgTop})">${lg.svg}</g>`;
    width += 8 + legendW + PAD / 2;
    y = Math.max(y, lgTop + lg.height + 16);
  }

  const height = Math.ceil(y + PAD - 16);
  // A strip of its own under the drawing, so the name never sits on a value.
  const total = height + 34;
  const mark = `<text x="${width - 18}" y="${total - 12}" text-anchor="end" font-family="${FONT}" font-size="18" font-weight="600" fill="#8a8a85">writeready.uz</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${total}" viewBox="0 0 ${width} ${total}"><rect width="100%" height="100%" fill="${SURFACE}"/>${body}${mark}</svg>`;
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
export function drawChart(panels: Panel[], perRow = 0): { full: string; thumb: string } {
  const svg = chartSvg(panels, perRow);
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

/**
 * A chart as WebP, which is what the admin panel saves (src/lib/task1Chart.ts)
 * and what the reports site stores. Anything that is not a PNG or JPEG data
 * URL (a PDF, a WebP already), or that sharp cannot read, comes back as it was.
 */
export async function toWebpDataUrl(dataUrl: string, quality = 85): Promise<string> {
  const m = /^data:image\/(?:png|jpeg|jpg);base64,(.+)$/.exec(dataUrl);
  if (!m) return dataUrl;
  try {
    const { default: sharp } = await import('sharp');
    const out = await sharp(Buffer.from(m[1], 'base64'), { limitInputPixels: 40_000_000 }).webp({ quality }).toBuffer();
    const url = `data:image/webp;base64,${out.toString('base64')}`;
    return url.length < dataUrl.length ? url : dataUrl;
  } catch {
    return dataUrl;
  }
}
