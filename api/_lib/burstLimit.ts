import type { VercelRequest } from '@vercel/node';

/**
 * A backstop against one address hammering the API. The limits that protect
 * money and accounts are in the database (per account, per IP, site-wide);
 * this one is only kept in memory, per server instance, and costs no reads.
 *
 * It is generous on purpose: a whole class in a learning center shares one
 * address.
 */
const PER_MINUTE = 600;
const WINDOW_MS = 60_000;
const hits = new Map<string, { since: number; count: number }>();

export function overBurstLimit(req: VercelRequest, now = Date.now()): boolean {
  const ip = String(req.headers?.['x-real-ip'] ?? req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim();
  if (!ip) return false;
  const entry = hits.get(ip);
  if (!entry || now - entry.since >= WINDOW_MS) {
    hits.delete(ip);
    hits.set(ip, { since: now, count: 1 });
    if (hits.size > 5000) hits.delete(hits.keys().next().value as string);
    return false;
  }
  entry.count++;
  return entry.count > PER_MINUTE;
}
