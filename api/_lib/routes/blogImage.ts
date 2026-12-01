import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { initFirebase, readStaffToken, isAdminToken } from '../shared.js';

/**
 * Blog cover pictures (src/lib/blogImage.ts, the cover field in the admin panel's
 * blog section).
 *
 *   GET  ?id=<id>[&w=<width>]    the picture (or a smaller WebP of it), for anyone. A picture never changes
 *                                 under its id, so it is cached for a year and the
 *                                 database is read once per cache, not per reader.
 *   POST { image }  (admin)       keeps a picture the browser already shrank and made
 *                                 a WebP of; answers { id, url }
 *   POST { remove } (admin)       deletes one
 *
 * Pictures live in blog_images/{id}, like profile photos and Task 1 charts, as a
 * data URL, apart from the post so the post list everyone downloads stays small.
 * The collection has no rules for the web client (closed): only this route, with
 * the Admin SDK, reads or writes it. The file is checked here: a real JPEG, PNG
 * or WebP, and small.
 */

const MAX_BYTES = 450_000;
const ID = /^[A-Za-z0-9]{10,40}$/;

/**
 * GET ?id=<id>&w=<width>: a smaller WebP of the picture, for places that show it
 * small (the Mini App's topic cards). Only these widths, so the CDN keeps a few
 * copies per picture and nobody can make the server resize to every size.
 * src/lib/sizedImage.ts picks one.
 */
const WIDTHS = new Set([160, 480, 960]);

/** The picture at most `width` px wide, as WebP; null when sharp cannot read it. */
async function resized(bytes: Buffer, width: number): Promise<Buffer | null> {
  try {
    const { default: sharp } = await import('sharp');
    return await sharp(bytes).resize({ width, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  } catch (e) {
    console.error('blog-image: resize failed:', e);
    return null;
  }
}

const TYPES: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};

/** The picture as it may be stored, or null when it is not a small real image. */
export function readImage(raw: unknown): { type: string; bytes: Buffer } | null {
  if (typeof raw !== 'string' || raw.length > MAX_BYTES * 1.4) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(raw);
  if (!m) return null;
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length === 0 || bytes.length > MAX_BYTES || !TYPES[m[1]](bytes)) return null;
  return { type: m[1], bytes };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try { initFirebase(); } catch (e) {
    console.error('blog-image: Firebase init failed:', e);
    return res.status(500).json({ error: 'Pictures cannot be saved right now. Please try again shortly.' });
  }
  const db = getFirestore();

  if (req.method === 'GET') {
    const id = typeof req.query.id === 'string' ? req.query.id : '';
    if (!ID.test(id)) return res.status(404).end();
    try {
      const snap = await db.collection('blog_images').doc(id).get();
      const image = snap.exists ? readImage(snap.data()?.image) : null;
      if (!image) return res.status(404).end();
      const width = Number(req.query.w);
      // A width not on the list, or a resize that fails, gets the stored picture.
      const small = WIDTHS.has(width) ? await resized(image.bytes, width) : null;
      const out = small ? { type: 'image/webp', bytes: small } : image;
      res.setHeader('Content-Type', out.type);
      res.setHeader('Content-Length', String(out.bytes.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).send(out.bytes);
    } catch (e) {
      console.error('blog-image: read failed:', e);
      return res.status(500).end();
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const staff = await readStaffToken(req);
  if (staff === null) return res.status(401).json({ error: 'Please sign in to the admin panel again.' });
  if (!isAdminToken(staff)) return res.status(403).json({ error: 'Admin only.' });

  const { image, remove } = (req.body ?? {}) as { image?: unknown; remove?: unknown };
  try {
    if (typeof remove === 'string') {
      if (ID.test(remove)) await db.collection('blog_images').doc(remove).delete();
      return res.status(200).json({ ok: true });
    }
    const valid = readImage(image);
    if (!valid) return res.status(400).json({ error: 'That picture could not be used. Choose a JPG, PNG or WebP image.' });
    const ref = db.collection('blog_images').doc();
    await ref.set({ image, bytes: valid.bytes.length, createdAt: FieldValue.serverTimestamp() });
    return res.status(200).json({ id: ref.id, url: `/api/blog-image?id=${ref.id}` });
  } catch (e) {
    console.error('blog-image: save failed:', e);
    return res.status(500).json({ error: 'The picture could not be saved. Try again.' });
  }
}
