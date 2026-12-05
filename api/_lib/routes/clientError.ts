import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash } from 'crypto';
import { setCors, allowedOrigin } from '../cors.js';
import { recordError } from '../errorTracking.js';

/**
 * POST /api/client-error { message, stack?, page?, app? }: an error the site or
 * the Mini App hit in someone's browser (src/lib/errorTracking.ts).
 *
 * No sign-in: an error can be the very thing that broke it. So it is only
 * taken from the site's own pages, a few per address, and rings the admin
 * under a cap of its own (../errorTracking.ts). The answer never says which
 * of these refused it.
 */
const PER_ADDRESS = 10;
const WINDOW_MS = 10 * 60 * 1000;
const hits = new Map<string, { since: number; count: number }>();

function allowed(ip: string, now = Date.now()): boolean {
  const key = createHash('sha256').update(ip || 'unknown').digest('hex').slice(0, 24);
  const entry = hits.get(key);
  if (!entry || now - entry.since >= WINDOW_MS) {
    hits.delete(key);
    hits.set(key, { since: now, count: 1 });
    if (hits.size > 2000) hits.delete(hits.keys().next().value as string);
    return true;
  }
  entry.count++;
  return entry.count <= PER_ADDRESS;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res, 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const ip = String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  if (allowedOrigin(req.headers.origin) === null || !allowed(ip)) return res.status(204).end();

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const message = text(body.message, 500).trim();
  if (!message) return res.status(204).end();
  const page = text(body.page, 200).split(/[?#]/)[0];
  const device = text(req.headers['user-agent'], 160);
  await recordError({
    source: body.app === 'miniapp' ? 'miniapp' : 'web',
    where: page.startsWith('/') ? page : 'unknown page',
    message,
    detail: [text(body.stack, 800), device].filter(Boolean).join('\n'),
  });
  return res.status(204).end();
}
