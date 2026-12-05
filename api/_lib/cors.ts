import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Origins the site's API answers to. Anything else gets no CORS header, so a
 * browser from another origin cannot read the response (and curl/scripts get
 * no wildcard either).
 *
 * vercel.env / .env can add more with EXTRA_CORS_ORIGINS, comma-separated.
 */
const ALLOWED = [
  'https://www.writeready.uz',
  'https://reports.writeready.uz',
  'https://web.telegram.org',
];

export function allowedOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  if (ALLOWED.includes(origin)) return origin;
  const extra = (process.env.EXTRA_CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (extra.includes(origin)) return origin;
  return null;
}

/** Sets CORS headers for an allowed origin only. A foreign origin, or a
 *  request with none (curl, scripts), gets no CORS header at all: not the
 *  origin, not the allowed methods or headers. Returns false then (the caller
 *  still answers; the browser just cannot read it). */
export function setCors(req: VercelRequest, res: VercelResponse, methods: string): boolean {
  res.setHeader('Vary', 'Origin');
  const origin = allowedOrigin(req.headers.origin);
  if (!origin) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '600');
  return true;
}
