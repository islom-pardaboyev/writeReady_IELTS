import { useSyncExternalStore } from 'react';
import { auth } from '../firebase/config';
import { decodeReport, encodeReport } from './reportEncoding';

/**
 * The student's newest AI report, one only, so the sidebar's "Latest report",
 * the dashboard's "See why" and the chart's "Open it" open it in one click.
 * A report's address carries the whole essay (src/lib/reportEncoding.ts), so
 * the link is all that needs keeping. It is kept on this device and, as a
 * single document that each new report overwrites (api/_lib/routes/
 * latestReport.ts), on the server, so it follows the student to another
 * device. Opening a report the student already has costs nothing
 * (FeedbackPage reopens the saved one).
 */

type LatestTask = 'task1' | 'task2';

interface LatestReport {
  /** The encoded report, the part after /feedback/. */
  id: string;
  task: LatestTask;
  topic: string;
  /** The overall band the report showed. */
  band: number | null;
  /** When it was finished, in milliseconds. */
  at: number;
}

const KEY = 'writeready.latestReport.v2';
const SYNCED = 'writeready.latestReport.synced';
const EVENT = 'writeready:latest-reports';

function read(uid: string): LatestReport | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { uid?: string; report?: LatestReport } | null;
    return saved && saved.uid === uid && saved.report ? saved.report : null;
  } catch {
    return null;
  }
}

function write(uid: string, report: LatestReport): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ uid, report }));
  } catch {
    /* storage full or blocked: the link just is not kept on this device */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** An uploaded chart image is the one big part of a link; the shortcut does without it. */
function slim(id: string): string {
  try {
    const data = decodeReport(id);
    if (data.task1?.image) return encodeReport({ ...data, task1: { ...data.task1, image: undefined } });
  } catch {
    /* keep the link as it is */
  }
  return id;
}

async function call(method: 'GET' | 'POST', body?: LatestReport): Promise<{ report: LatestReport | null } | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/latest-report', {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout?.(10_000),
    });
    return res.ok ? ((await res.json()) as { report: LatestReport | null }) : null;
  } catch {
    return null;
  }
}

/** Remember a report the student has just finished as their latest, here and on the server. */
export function rememberLatestReport(uid: string, report: LatestReport): void {
  const kept = { ...report, id: slim(report.id) };
  write(uid, kept);
  void call('POST', kept);
}

/** Whether this device already knows a latest report. */
export function hasLatestReport(uid: string): boolean {
  return read(uid) !== null;
}

/**
 * Fetches the server's copy once per browser session, so a report made on
 * another device shows up here. One small read, never a poll.
 */
export async function syncLatestReport(uid: string): Promise<void> {
  try {
    if (sessionStorage.getItem(SYNCED) === uid) return;
  } catch {
    /* no session storage: fetch anyway */
  }
  const remote = await call('GET');
  // Marked done only once the server answered, so a failed read (offline, a
  // server error) is tried again on the next page instead of never this session.
  if (remote === null) return;
  try {
    sessionStorage.setItem(SYNCED, uid);
  } catch {
    /* nothing to remember it in */
  }
  if (!remote.report) return;
  const local = read(uid);
  if (!local || remote.report.at > local.at) write(uid, remote.report);
}

/** Forget the saved link, for sign-out on a shared device. */
export function forgetLatestReports(): void {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(SYNCED);
  } catch {
    /* nothing to forget */
  }
  window.dispatchEvent(new Event(EVENT));
}

// useSyncExternalStore needs the same object back until the data changes.
let cache: { raw: string | null; uid: string; value: LatestReport | null } | null = null;
function snapshot(uid: string): LatestReport | null {
  const raw = localStorage.getItem(KEY);
  if (!cache || cache.raw !== raw || cache.uid !== uid) cache = { raw, uid, value: read(uid) };
  return cache.value;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** The latest report on this device, live across tabs. */
export function useLatestReport(uid: string | null | undefined): LatestReport | null {
  return useSyncExternalStore(
    subscribe,
    () => (uid ? snapshot(uid) : null),
    () => null,
  );
}
