
export type BorderId = "ring" | "glow" | "orbit" | "stars" | "fire" | "crown";

const A = (n: number) => Array.from({ length: n }, (_, i) => (360 / n) * i);

const Crown = () => (
  <svg className="wr-crown" viewBox="0 0 40 30" aria-hidden="true">
    <path d="M4 26L2 8l10 8 8-12 8 12 10-8-2 18Z" fill="#fbbf24" stroke="#b45309" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="20" cy="4" r="2.4" fill="#e11d48" /><circle cx="2" cy="8" r="2" fill="#e11d48" /><circle cx="38" cy="8" r="2" fill="#e11d48" />
    <rect x="4" y="22" width="32" height="4" fill="#f59e0b" />
  </svg>
);

export default function WrAvatar({
  src, size = 96, border, still = false, alt = "",
}: { src: string; size?: number; border?: BorderId; still?: boolean; alt?: string }) {
  return (
    <span className="wr-av" data-border={border} data-still={still || undefined} style={{ ["--s" as string]: `${size}px` }}>
      {border && <span className="wr-ring" />}
      {border === "orbit" && <span className="wr-fx"><i /><i /></span>}
      {border === "stars" && <span className="wr-fx">{A(5).map((a, i) => <i key={a} style={{ ["--a" as string]: `${a + 20}deg`, ["--d" as string]: `${-i * 0.32}s` }} />)}</span>}
      {border === "fire" && <span className="wr-fx">{A(7).map((a, i) => <i key={a} style={{ ["--a" as string]: `${a + 8}deg`, ["--d" as string]: `${-i * 0.17}s` }} />)}</span>}
      {border === "crown" && <Crown />}
      <img className="wr-img" src={src} alt={alt} width={size} height={size} decoding="async" referrerPolicy="no-referrer" />
    </span>
  );
}
