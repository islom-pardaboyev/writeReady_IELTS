import { useEffect, useState } from 'react';

const GLYPHS = 'abcdefghijklmnopqrstuvwxyz';
const STEP_MS = 45;

/**
 * Text decode: the letters scramble, then settle from left to right. Each
 * letter keeps the real one's width, so nothing reflows, and words do not
 * break. Screen readers get only the real text; with reduced motion it is
 * simply there. `start` is how many letters come before this piece, so two
 * pieces of one headline resolve in order.
 */
export function DecodeText({ text, start = 0 }: { text: string; start?: number }) {
  const [tick, setTick] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? Infinity : 0));
  // Letter i settles on tick 6 + i.
  const last = 6 + start + text.length;
  const done = tick >= last;
  useEffect(() => {
    if (done) return;
    const id = window.setInterval(() => setTick((t) => t + 1), STEP_MS);
    return () => window.clearInterval(id);
  }, [done]);

  if (done) return <>{text}</>;
  let i = start;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.split(' ').map((word, w) => (
          <span key={w}>
            {w > 0 && ' '}
            <span className="inline-block whitespace-nowrap">
              {word.split('').map((letter, n) => {
                const at = i++;
                const settled = tick >= 6 + at || !/[a-z]/i.test(letter);
                return (
                  <span key={n} className="relative inline-block">
                    <span className={settled ? undefined : 'invisible'}>{letter}</span>
                    {!settled && <span className="absolute inset-0 text-center opacity-70">{GLYPHS[(at * 7 + tick * 3) % GLYPHS.length]}</span>}
                  </span>
                );
              })}
            </span>
          </span>
        ))}
      </span>
    </>
  );
}
