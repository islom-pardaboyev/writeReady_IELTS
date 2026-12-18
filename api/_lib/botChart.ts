import sharp from 'sharp';

/**
 * A chart photo sent to the bot, made small enough to sit in the student's
 * bot record and in the report's link, as charts a student uploads on the
 * site are (src/pages/writing/Relax.tsx keeps those under 150 KB).
 */
const MAX_CHARS = 150_000;

/**
 * Only the picture types a chart really comes as. A student can send any file
 * "as a picture", and sharp would otherwise open SVG, HEIF, TIFF and more,
 * each with its own decoder to attack.
 */
function isPhoto(b: Buffer): boolean {
  const head = b.subarray(0, 12).toString('latin1');
  return head.startsWith('\xFF\xD8\xFF') || head.startsWith('\x89PNG\r\n') || head.startsWith('GIF8')
    || (head.startsWith('RIFF') && head.slice(8) === 'WEBP');
}

export async function toChartDataUrl(photo: Buffer): Promise<string> {
  if (!isPhoto(photo)) throw new Error('not a JPEG, PNG, WebP or GIF picture');
  // Smaller sizes and rougher WebP until it fits; a chart stays readable well below this.
  for (const [side, quality] of [[1600, 80], [1400, 70], [1200, 65], [1000, 55], [800, 50]]) {
    const webp = await sharp(photo, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(side, side, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .webp({ quality })
      .toBuffer();
    const url = `data:image/webp;base64,${webp.toString('base64')}`;
    if (url.length <= MAX_CHARS) return url;
  }
  throw new Error('the picture could not be made small enough');
}
