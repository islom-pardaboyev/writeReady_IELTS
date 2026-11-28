/**
 * CSV files for Excel and Google Sheets. Pure apart from `downloadCsv`.
 *
 * Two traps are handled here: Excel reads a file without a byte-order mark as
 * the local code page, which garbles Uzbek and Russian names, and a cell that
 * starts with = + - @ is run as a formula (an email or a name chosen by a
 * user could do that). Such cells get a leading apostrophe, which Excel hides.
 */

export type CsvCell = string | number | boolean | null | undefined | Date;

function cellText(v: CsvCell): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString();
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  if (typeof v === "boolean") return v ? "yes" : "no";
  // Numbers are never formulas, so only text is guarded.
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

function quote(s: string): string {
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  return [header, ...rows].map((r) => r.map((c) => quote(cellText(c))).join(",")).join("\r\n");
}

/** Saves the text as a .csv file in the browser's downloads. */
export function downloadCsv(fileName: string, csv: string): void {
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName.endsWith(".csv") ? fileName : `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "writeready-users-2026-11-28". */
export function csvName(what: string, now = new Date()): string {
  return `writeready-${what}-${now.toISOString().slice(0, 10)}`;
}
