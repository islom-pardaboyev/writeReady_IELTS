import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { initFirebase, readStaffToken, isAdminToken } from './_lib/shared.js';

// Site-wide maintenance flag, stored on the same `config/featureFlags` doc
// the client already reads for other flags. Reads go through this endpoint
// (via the Admin SDK) rather than the Firestore client SDK, so an anonymous
// visitor can check maintenance status without needing a Firestore rule that
// opens that doc to public reads. Writes require a Firebase ID token for the
// admin, minted in api/staff-login.ts (isAdminToken checks the admin role the
// server wrote into that custom token).

const UNITS = ['hours', 'days', 'months'] as const;
type Unit = (typeof UNITS)[number];
const MAX_DURATION_MS = 366 * 86_400_000;

interface StoredFlags {
  maintenanceMode?: boolean;
  maintenanceStartedAt?: Timestamp | null;
  maintenanceEndsAt?: Timestamp | null;
  /** Admin -> Telegram bot: whether the site shows the student bot to visitors. */
  showTelegramBot?: boolean;
  /** Admin -> Settings -> Season decoration: falling leaves, falling snow, or nothing. */
  seasonVibe?: string;
}

const SEASON_VIBES = ['off', 'autumn', 'winter'] as const;

// The site asks for this once when it opens, so the other switches visitors
// need ride along: whether to show the Telegram bot, and the season
// decoration. Same document, no extra read.
function toStatus(data: StoredFlags | undefined) {
  return {
    enabled: data?.maintenanceMode === true,
    startedAt: data?.maintenanceStartedAt?.toMillis() ?? null,
    endsAt: data?.maintenanceEndsAt?.toMillis() ?? null,
    showTelegramBot: data?.showTelegramBot === true,
    // One field, so at most one season is ever on. Anything unknown reads as off.
    seasonVibe: SEASON_VIBES.find((v) => v === data?.seasonVibe) ?? 'off',
  };
}

function addDuration(from: Date, amount: number, unit: Unit): Date {
  if (unit === 'hours') return new Date(from.getTime() + amount * 3_600_000);
  if (unit === 'days') return new Date(from.getTime() + amount * 86_400_000);
  // Calendar months, clamped so Jan 31 + 1 month lands on the last day of Feb, not Mar 3.
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + amount);
  const daysInMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, daysInMonth));
  return d;
}

// Turns a request body plus the currently stored flags into the fields to
// write. Changing the duration while maintenance is already on keeps the
// original start time and only moves the planned end.
export function planMaintenanceUpdate(
  body: unknown,
  current: StoredFlags | undefined,
  now: Date,
): { error: string } | { fields: Required<Omit<StoredFlags, 'showTelegramBot' | 'seasonVibe'>> } {
  const { enabled, amount, unit } = (body ?? {}) as Record<string, unknown>;
  if (typeof enabled !== 'boolean') return { error: 'enabled must be a boolean.' };
  if (!enabled) {
    return { fields: { maintenanceMode: false, maintenanceStartedAt: null, maintenanceEndsAt: null } };
  }
  if (!UNITS.includes(unit as Unit)) return { error: 'unit must be hours, days, or months.' };
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1) {
    return { error: 'amount must be a whole number, 1 or more.' };
  }
  const endsAt = addDuration(now, amount, unit as Unit);
  if (!(endsAt.getTime() - now.getTime() <= MAX_DURATION_MS)) {
    return { error: 'The longest maintenance you can set is 12 months.' };
  }
  const keptStart = current?.maintenanceMode === true ? current.maintenanceStartedAt : null;
  return {
    fields: {
      maintenanceMode: true,
      maintenanceStartedAt: keptStart ?? Timestamp.fromDate(now),
      maintenanceEndsAt: Timestamp.fromDate(endsAt),
    },
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try { initFirebase(); } catch (e: unknown) {
    console.error('maintenance: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }
  const flagRef = getFirestore().collection('config').doc('featureFlags');

  if (req.method === 'GET') {
    const snap = await flagRef.get();
    // Every visitor checks this once when the site opens, so let the CDN
    // answer repeats: the function (and its Firestore read) runs at most
    // ~once per 5s per region, not once per visitor.
    res.setHeader('Cache-Control', 'public, s-maxage=5, stale-while-revalidate=10');
    return res.status(200).json(toStatus(snap.data() as StoredFlags | undefined));
  }

  if (req.method === 'POST') {
    const staff = await readStaffToken(req);
    if (!staff) return res.status(401).json({ error: 'Missing or expired token.' });
    if (!isAdminToken(staff)) return res.status(403).json({ error: 'Admin only.' });

    const current = (await flagRef.get()).data() as StoredFlags | undefined;
    const plan = planMaintenanceUpdate(req.body, current, new Date());
    if ('error' in plan) return res.status(400).json({ error: plan.error });

    await flagRef.set(plan.fields, { merge: true });
    return res.status(200).json(toStatus({ ...current, ...plan.fields }));
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
