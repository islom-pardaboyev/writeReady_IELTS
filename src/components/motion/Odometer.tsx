import { cn } from '@/lib/utils';

const DIGITS = '0123456789'.split('');

/**
 * A number whose digits roll into place when it changes (.odo in index.css).
 * Nothing rolls on first render. Screen readers get the plain value.
 */
export function Odometer({ value, className }: { value: string; className?: string }) {
  const chars = value.split('');
  return (
    <span className={cn('inline-block tabular-nums', className)}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="inline-flex align-bottom leading-none">
        {chars.map((c, i) => {
          // Counted from the right, so the units digit stays the units digit when a number gets longer.
          const key = chars.length - i;
          if (!DIGITS.includes(c)) return <span key={key} className="block h-[1em]">{c}</span>;
          return (
            <span key={key} className="block h-[1em] overflow-hidden">
              <span className="odo block" style={{ translate: `0 -${c}em` }}>
                {DIGITS.map((d) => <span key={d} className="block h-[1em]">{d}</span>)}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
