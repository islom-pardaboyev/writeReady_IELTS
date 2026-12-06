import type { Pilot } from "./pilot";

/** The part of a feedback report the pilot contract looks at. */
export interface PilotReport {
  createdAt: Date | null;
  taskType: string;
  topic: string;
  mode?: string;
  words?: number;
}

export type SignalKind = "first-report" | "silent" | "week" | "questions-due" | "band-due" | "ended" | "paused";

export interface Signal {
  kind: SignalKind;
  tone: "bad" | "warn" | "info";
  text: string;
}

export interface PilotStatus {
  /** Days until endsAt, never below 0. */
  daysLeft: number;
  /** Distinct counted topics in the current 7-day window. */
  weekCounted: number;
  daysSinceCounted: number | null;
  /** Relax reports in the current window (shown, not counted). */
  relaxThisWeek: number;
  /** Most important first. */
  signals: Signal[];
}

const COUNTED_MODES = ["mock", "practice", "quickwrite"];
const WINDOW_DAYS = 7;
const FIRST_REPORT_DAYS = 2;
const SILENT_DAYS = 7;
const WEEK_TARGET = 2;

/** Mock, Practice and Quick only; Task 2 at least 250 words, Task 1 at least 150. */
export function isCounted(r: PilotReport): boolean {
  if (!r.mode || !COUNTED_MODES.includes(r.mode)) return false;
  if (typeof r.words !== "number" || !Number.isFinite(r.words)) return false;
  const type = r.taskType || "";
  if (/2/.test(type)) return r.words >= 250;
  if (/1/.test(type)) return r.words >= 150;
  return false;
}

/** Local calendar day as a whole number (DST-safe); null when not a valid date. */
function dayOfDate(d: Date | null | undefined): number | null {
  if (!d || Number.isNaN(d.getTime())) return null;
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

/** yyyy-mm-dd read as a local calendar day; null for "" or anything malformed. */
function dayOfKey(key: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dayOfDate(dt);
}

export function pilotStatus(pilot: Pilot, reports: PilotReport[], now: Date): PilotStatus {
  const today = dayOfDate(now);
  const start = dayOfKey(pilot.startedAt);
  const end = dayOfKey(pilot.endsAt);
  const exam = dayOfKey(pilot.examDate);
  const pausedUntil = dayOfKey(pilot.pausedUntil);

  const status: PilotStatus = {
    daysLeft: today !== null && end !== null ? Math.max(0, end - today) : 0,
    weekCounted: 0,
    daysSinceCounted: null,
    relaxThisWeek: 0,
    signals: [],
  };
  if (today === null) return status;

  const dated = (reports || [])
    .map((r) => ({ r, day: dayOfDate(r.createdAt) }))
    .filter((x): x is { r: PilotReport; day: number } => x.day !== null);
  const counted = dated.filter((x) => isCounted(x.r));

  const last = counted.reduce<number | null>((a, x) => (a === null || x.day > a ? x.day : a), null);
  if (last !== null) status.daysSinceCounted = Math.max(0, today - last);

  // The 7-day window that contains today, counted from the start date.
  let winStart: number | null = null;
  if (start !== null) {
    winStart = start + Math.max(0, Math.floor((today - start) / WINDOW_DAYS)) * WINDOW_DAYS;
    const winEnd = winStart + WINDOW_DAYS;
    const inWin = dated.filter((x) => x.day >= winStart! && x.day < winEnd);
    status.weekCounted = new Set(
      inWin.filter((x) => isCounted(x.r)).map((x) => (x.r.topic || "").trim().toLowerCase()),
    ).size;
    status.relaxThisWeek = inWin.filter((x) => x.r.mode === "relax").length;
  }

  if (end !== null && today > end) {
    status.signals.push({ kind: "ended", tone: "info", text: "Pilot ended" });
    return status;
  }

  const paused = pausedUntil !== null && pausedUntil >= today;
  if (paused) {
    status.signals.push({ kind: "paused", tone: "info", text: `Paused until ${pilot.pausedUntil}` });
  } else if (start !== null && winStart !== null) {
    if (counted.length === 0 && today - start > FIRST_REPORT_DAYS) {
      status.signals.push({
        kind: "first-report",
        tone: "bad",
        text: `No counted report ${today - start} days after the start`,
      });
    }
    if (status.daysSinceCounted !== null && status.daysSinceCounted >= SILENT_DAYS) {
      status.signals.push({
        kind: "silent",
        tone: "bad",
        text: `Silent for ${status.daysSinceCounted} days`,
      });
    }
  }

  if (exam !== null) {
    if (!pilot.questionsSent && today >= exam + 2) {
      status.signals.push({ kind: "questions-due", tone: "warn", text: "Exam passed, questions not sent" });
    }
    if (!pilot.bandSent && today >= exam + 3) {
      status.signals.push({ kind: "band-due", tone: "warn", text: "Exam passed, Writing band not sent" });
    }
  }

  if (!paused && winStart !== null && status.weekCounted < WEEK_TARGET) {
    const daysAfterToday = winStart + WINDOW_DAYS - 1 - today;
    if (daysAfterToday < 2) {
      const relax = status.relaxThisWeek > 0 ? ` (${status.relaxThisWeek} in Relax, not counted)` : "";
      status.signals.push({
        kind: "week",
        tone: "warn",
        text: `This week ${status.weekCounted} of ${WEEK_TARGET}${relax}`,
      });
    }
  }

  return status;
}
