import { ArrowDown, Play } from 'lucide-react';

/**
 * The hero's link to the demo videos, at its top right. Its colour moves
 * through the site's three colour fields, and a ring pulses out of it, so the
 * eye finds it first. Under reduced motion it holds still on amber.
 */
export function HowItWorksBadge() {
  return (
    <div className="absolute right-4 top-4 z-10 sm:right-8 sm:top-7">
      <a
        href="#videos"
        className="how-badge group relative inline-flex items-center gap-2.5 rounded-full bg-[#ffdf8a] py-2 pl-2 pr-5 font-display text-[0.9375rem] font-extrabold text-[#14132b] no-underline shadow-[0_14px_28px_-12px_rgb(0_0_0/0.5)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
      >
        <span aria-hidden="true" className="how-badge-ring pointer-events-none absolute inset-0 rounded-full" />
        <span aria-hidden="true" className="relative grid size-9 place-items-center rounded-full bg-[#14132b] text-white">
          <Play className="size-4 fill-current" />
        </span>
        <span className="relative">See how it works</span>
        <ArrowDown aria-hidden="true" className="relative size-4 transition-transform duration-150 group-hover:translate-y-0.5 motion-reduce:transition-none" />
      </a>
    </div>
  );
}
