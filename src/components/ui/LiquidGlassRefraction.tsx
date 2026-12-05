import { useEffect, useId, useRef, type RefObject } from "react";

/**
 * Refraction for a liquid-glass pane (.liquid-glass in index.css): near its
 * edges what is behind the glass bends inward, the way it does at the rim of
 * a lens. An SVG displacement filter used as a backdrop-filter.
 *
 * Only Chrome-based browsers (Chrome, Edge, Android, Telegram on Android) can
 * use an SVG filter in backdrop-filter; Safari and Firefox would drop the blur
 * as well, so there the pane keeps its plain glass and this filter is not
 * switched on (no data-refract on the pane).
 *
 * The displacement map is two gradients: red moves the picture sideways, green
 * up and down, 50% grey leaves it in place. At each edge the map points inward,
 * so the glass never samples from outside its own box (that would show as a
 * dark seam). The ramps are steep at the edge and flatten towards the middle,
 * like the curve of a lens. The map is stretched to the pane's size, which a
 * ResizeObserver keeps in step as the header narrows on scroll.
 */

// How far, in px, the picture moves at the very edge: half of this.
const STRENGTH = 36;

// The ramp from an edge to the flat middle, as [offset %, channel 0–255] pairs.
// Shared by both axes; the horizontal one covers less of the width (a wide pill).
const RAMP: [number, number][] = [
  [0, 255],
  [18, 214],
  [38, 178],
  [62, 150],
  [100, 128],
];

function gradient(axis: "x" | "y", edge: number) {
  const channel = (v: number) => (axis === "x" ? `rgb(${v},0,0)` : `rgb(0,${v},0)`);
  const start = RAMP.map(([o, v]) => `<stop offset="${(o * edge) / 100}%" stop-color="${channel(v)}"/>`);
  const end = [...RAMP].reverse().map(([o, v]) => `<stop offset="${100 - (o * edge) / 100}%" stop-color="${channel(255 - v)}"/>`);
  const [x2, y2] = axis === "x" ? [1, 0] : [0, 1];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">` +
    `<linearGradient id="g" x1="0" y1="0" x2="${x2}" y2="${y2}">${start.join("")}${end.join("")}</linearGradient>` +
    `<rect width="100" height="100" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// Edge zones: 9% of the width at each end, 42% of the height at top and bottom.
const MAP_X = gradient("x", 9);
const MAP_Y = gradient("y", 42);

function isChromium() {
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  if (brands?.some((b) => b.brand === "Chromium")) return true;
  // Android WebViews without userAgentData; Safari, iOS browsers and Firefox carry no "Chrome/".
  return /\bChrome\/\d+/.test(navigator.userAgent) && !/\b(CriOS|FxiOS|Firefox)\//.test(navigator.userAgent);
}

export function LiquidGlassRefraction({ target }: { target: RefObject<HTMLElement | null> }) {
  const id = `lg-refract-${useId().replace(/[^\w-]/g, "")}`;
  const mapX = useRef<SVGFEImageElement>(null);
  const mapY = useRef<SVGFEImageElement>(null);

  useEffect(() => {
    const el = target.current;
    if (!el || !isChromium() || window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;

    const fit = () => {
      const w = String(el.offsetWidth);
      const h = String(el.offsetHeight);
      for (const img of [mapX.current, mapY.current]) {
        img?.setAttribute("width", w);
        img?.setAttribute("height", h);
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    el.style.setProperty("--lg-refract", `url(#${id})`);
    el.dataset.refract = "";
    return () => {
      ro.disconnect();
      el.style.removeProperty("--lg-refract");
      delete el.dataset.refract;
    };
  }, [target, id]);

  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" className="pointer-events-none absolute">
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage ref={mapX} href={MAP_X} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="mx" />
        <feImage ref={mapY} href={MAP_Y} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="my" />
        {/* Red from one map, green from the other, blue 0: one map for both directions. */}
        <feComposite in="mx" in2="my" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale={STRENGTH} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
