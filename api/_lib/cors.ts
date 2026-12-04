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

/** Sets CORS headers for an allowed origin, or no wildcard. Returns false when
 *  the origin is not allowed (caller should still answer, but without CORS). */
export function setCors(req: VercelRequest, res: VercelResponse, methods: string): boolean {
  const origin = allowedOrigin(req.headers.origin);
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  return origin !== null;
}
