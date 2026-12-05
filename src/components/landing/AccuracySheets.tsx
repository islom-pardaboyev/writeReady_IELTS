/**
 * The accuracy test on the home page, drawn as the essays themselves: one small
 * sheet for each of the 18 essays that already had a real IELTS band, grouped
 * by how close WriteReady's band came. Only the three counts are known (not
 * which way each essay was off), so the groups say "same", "half a band" and
 * "further", never higher or lower.
 *
 * The sheets drop in one by one from LandingPage's GSAP setup ([data-sheet]);
 * with reduced motion they simply stand.
 */

const GROUPS = [
  { count: 10, label: 'got exactly the same band as the real one', sheet: 'bg-ds-primary', lines: 'bg-white/55', number: 'text-ds-primary-text' },
  { count: 7, label: 'were half a band away', sheet: 'bg-ds-primary-mid', lines: 'bg-[#14132b]/25 dark:bg-white/30', number: 'text-ds-ink' },
  { count: 1, label: 'was further off', sheet: 'shadow-[inset_0_0_0_2px_var(--ds-faint-2)]', lines: 'bg-ds-faint-2/60', number: 'text-ds-muted' },
] as const;

const TOTAL = GROUPS.reduce((n, g) => n + g.count, 0);
const WITHIN = GROUPS[0].count + GROUPS[1].count;
const PERCENT = Math.round((WITHIN / TOTAL) * 100);

function Sheet({ sheet, lines }: { sheet: string; lines: string }) {
  return (
    <span data-sheet className={`relative block h-[46px] w-9 rounded-[5px] ${sheet}`}>
      <span className={`absolute left-1.5 right-1.5 top-[11px] h-[2.5px] rounded-sm ${lines}`} />
      <span className={`absolute left-1.5 right-3 top-[19px] h-[2.5px] rounded-sm ${lines}`} />
    </span>
  );
}

export function AccuracySheets() {
  return (
    <div className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] items-end gap-x-12 gap-y-8 rounded-[22px] border border-ds-border bg-ds-surface p-[clamp(22px,3.5vw,44px)]">
      <figure className="m-0 min-w-0 lg:col-span-2">
        <figcaption className="mb-14 text-sm font-semibold text-ds-muted max-sm:mb-12">
          <span className="text-ds-ink">We tested {TOTAL} essays</span> that already had a real IELTS band. Here is how close WriteReady
          came.
        </figcaption>
        <div data-sheets className="relative grid grid-cols-[220px_220px_auto] gap-x-14 gap-y-8 max-md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
          {/* The bracket over the first two groups: within half a band. */}
          <p className="absolute -top-10 left-0 m-0 h-5 w-[496px] rounded-t-[10px] border-2 border-b-0 border-ds-primary max-md:hidden">
            <span className="absolute -top-[11px] left-1/2 -translate-x-1/2 whitespace-nowrap bg-ds-surface px-3 text-[13.5px] font-bold text-ds-primary-text">
              <span className="text-[15px] font-extrabold">
                {WITHIN} of {TOTAL}
              </span>{' '}
              within half a band · {PERCENT}%
            </span>
          </p>
          <p className="m-0 -mt-6 mb-1 text-[13.5px] font-bold text-ds-primary-text md:hidden">
            {WITHIN} of {TOTAL} within half a band · {PERCENT}%
          </p>
          {GROUPS.map((g) => (
            <div key={g.label} className="flex min-w-0 flex-col gap-4">
              <div aria-hidden="true" className="flex h-[102px] w-[220px] max-w-full flex-wrap-reverse content-start gap-2.5 max-sm:h-auto">
                {Array.from({ length: g.count }, (_, i) => (
                  <Sheet key={i} sheet={g.sheet} lines={g.lines} />
                ))}
              </div>
              <p className="m-0 flex flex-col gap-2">
                <span className={`font-mono text-[40px] font-bold leading-none ${g.number}`}>{g.count}</span>
                <span className="max-w-[200px] text-sm leading-[1.45] text-ds-muted">{g.label}</span>
              </p>
            </div>
          ))}
        </div>
      </figure>
      <p className="m-0 text-[15px] leading-[1.6] text-pretty text-ds-ink-2">
        {TOTAL} essays is a small test, so treat it as a guide: the score is an estimate, not an official result. Know where you stand
        early, and spend your weeks on the one thing that moves your score.
      </p>
    </div>
  );
}
