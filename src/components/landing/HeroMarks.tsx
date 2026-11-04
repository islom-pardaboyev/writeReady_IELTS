import { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// The home page hero's background: marks from a marked essay (band numbers,
// red wavy underlines, amber highlights, corrections, better words, ticks)
// drift slowly on three depths and shift with the cursor, the deeper ones
// further. It lives in the side gutters and beside the headline, never behind
// the paragraph or the buttons, and only from 1280px up, where the gutters
// are wide enough. Reduced motion: the marks just stand. Touch: no cursor
// shift, only the slow drift. Off screen: everything pauses.

const WAVE = (
  <svg width="140" height="16" viewBox="0 0 150 16" fill="none" aria-hidden="true">
    <path d="M2 8 q8 -8 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" stroke="#ff7b86" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
const TICK = (size: number) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 12l5 5L20 6" stroke="#7ff0b8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const band = (n: string) => <span className="font-mono text-6xl font-semibold tracking-[-0.04em] text-white">{n}</span>;
const chip = (t: string) => <span className="rounded-full bg-white/15 px-3.5 py-2 text-sm font-semibold text-white">{t}</span>;
const hl = (w: number, h: number) => <span className="block rounded-md bg-[#ffdf8a]" style={{ width: w, height: h }} />;
const fix = (from: string, to: string) => (
  <span className="text-[0.9375rem] font-semibold text-white">
    <s className="text-[#ffb3b8]">{from}</s> → <b className="font-semibold text-[#7ff0b8]">{to}</b>
  </span>
);

/** [content, left %, top %, depth 0 to 1, opacity] */
const MARKS: [React.ReactNode, number, number, number, number][] = [
  [band('6.5'), 3, 7, 0.9, 0.2],
  [TICK(32), 15, 14, 0.95, 0.65],
  [chip('Uzbek: tubdan'), 2, 24, 0.65, 0.5],
  [WAVE, 6, 38, 0.5, 0.7],
  [hl(110, 24), 2, 49, 0.4, 0.7],
  [band('6.0'), 4, 63, 0.6, 0.2],
  [fix('have became', 'have become'), 1, 80, 0.75, 0.55],
  [band('7.0'), 87, 6, 0.7, 0.2],
  [chip('Better word: profoundly'), 78, 20, 0.85, 0.55],
  [TICK(28), 84, 33, 0.45, 0.6],
  [WAVE, 88, 43, 0.8, 0.65],
  [hl(84, 22), 93, 53, 0.55, 0.7],
  [band('8.5'), 88, 66, 1, 0.16],
  [fix('Technology have', 'Technology has'), 78, 82, 0.5, 0.5],
];

export function HeroMarks() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const marks = gsap.utils.toArray<HTMLElement>('[data-mark]');
        gsap.from(marks, { opacity: 0, duration: 1.4, stagger: 0.07, delay: 0.3, ease: 'power2.out' });

        // The slow drift of each mark, deeper marks travel further.
        const drifts = marks.map((el, i) => {
          const d = Number(el.dataset.d);
          return gsap.to(el, {
            x: (10 + d * 14) * (i % 3 ? 1 : -1),
            y: (14 + d * 18) * (i % 2 ? 1 : -1),
            rotation: (i % 2 ? 1 : -1) * (2 + d * 3),
            duration: 5 + i * 0.4,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
          });
        });

        // The cursor shifts the marks the other way, deeper ones further. Not on touch screens.
        let active = true;
        const fine = window.matchMedia('(pointer: fine)').matches;
        const movers = marks.map((el) => ({
          x: gsap.quickTo(el, 'xPercent', { duration: 1.1, ease: 'power3' }),
          y: gsap.quickTo(el, 'yPercent', { duration: 1.1, ease: 'power3' }),
          d: Number(el.dataset.d),
        }));
        const onMove = (e: PointerEvent) => {
          if (!active) return;
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          movers.forEach((m) => {
            m.x(-nx * m.d * 70);
            m.y(-ny * m.d * 70);
          });
        };
        if (fine) window.addEventListener('pointermove', onMove, { passive: true });

        // Nothing runs while the hero is off screen.
        const trigger = ScrollTrigger.create({
          trigger: root.current,
          start: 'top bottom',
          end: 'bottom top',
          onToggle: (self) => {
            active = self.isActive;
            drifts.forEach((t) => (self.isActive ? t.resume() : t.pause()));
          },
        });

        return () => {
          window.removeEventListener('pointermove', onMove);
          trigger.kill();
        };
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <div ref={root} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden xl:block">
      {MARKS.map(([content, x, y, d, o], i) => (
        <div
          key={i}
          data-mark
          data-d={d}
          className={`absolute whitespace-nowrap will-change-transform${d < 0.55 ? ' blur-[1.5px]' : ''}`}
          style={{ left: `${x}%`, top: `${y}%`, opacity: o * (0.55 + 0.45 * d) }}
        >
          {content}
        </div>
      ))}
    </div>
  );
}
