/**
 * The address of a smaller WebP of a picture uploaded through api/blog-image,
 * for a box `cssWidth` px wide on a screen up to 2x. The server makes it once
 * and the CDN keeps it (api/_lib/routes/blogImage.ts, WIDTHS). Any other
 * address (an https:// picture from elsewhere) comes back as it is.
 */
export function sizedImage(url: string, cssWidth: number): string {
  if (!/^\/api\/blog-image\?id=[A-Za-z0-9]{10,40}$/.test(url)) return url;
  const want = cssWidth * 2;
  const width = want <= 160 ? 160 : want <= 480 ? 480 : 960;
  return `${url}&w=${width}`;
}
