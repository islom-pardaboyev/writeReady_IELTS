import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/**
 * A QR code for `text`, drawn as one SVG path (the same library the score
 * card uses, src/lib/scoreCard.ts). Always dark on a white sheet, whatever the
 * theme: a phone camera reads dark on light, and the code must not invert.
 */
export function QrCode({ text, size = 160, label }: { text: string; size?: number; label: string }) {
  const { count, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text, /^[0-9A-Z $%*+\-./:]+$/.test(text) ? 'Alphanumeric' : 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { count: n, path: d };
  }, [text]);

  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${count} ${count}`}
      shapeRendering="crispEdges"
      className="block"
    >
      <path d={path} fill="#14132b" />
    </svg>
  );
}
