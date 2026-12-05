import sharp from 'sharp';

/**
 * A chart photo sent to the bot, made small enough to sit in the student's
 * bot record and in the report's link, as charts a student uploads on the
 * site are (src/pages/writing/Relax.tsx keeps those under 150 KB).
 */
const MAX_CHARS = 150_000;

export async function toChartDataUrl(photo: Buffer): Promise<string> {
  // Smaller sizes and rougher JPEG until it fits; a chart stays readable well below this.
  for (const [side, quality] of [[1600, 80], [1400, 70], [1200, 65], [1000, 55], [800, 50]]) {
    const jpeg = await sharp(photo, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(side, side, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality })
      .toBuffer();
    const url = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
    if (url.length <= MAX_CHARS) return url;
  }
  throw new Error('the picture could not be made small enough');
}
