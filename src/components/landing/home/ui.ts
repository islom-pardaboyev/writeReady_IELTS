/* The home page's shared sizes, so its sections line up with each other. */

export const WRAP = 'mx-auto w-full max-w-[1240px] px-[clamp(20px,5vw,64px)]';
export const SECTION = `${WRAP} scroll-mt-24 pt-16 lg:pt-[88px]`;
export const H2 =
  'm-0 font-display text-[clamp(36px,4.6vw,64px)] font-extrabold leading-[1.02] tracking-[-0.04em] text-balance text-ds-ink';
export const H2_SMALL =
  'm-0 font-display text-[clamp(32px,3.6vw,50px)] font-extrabold leading-[1.05] tracking-[-0.035em] text-balance text-ds-ink';
export const H3 = 'm-0 font-display text-[28px] font-extrabold leading-tight tracking-[-0.02em]';
export const FOCUS = 'focus-ring-ds focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg';
export const LIFT =
  'transition-[transform,background-color,color] duration-200 hover:-translate-y-0.5 active:scale-[.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0';
/** The indigo button on a light page. */
export const BTN =
  `inline-flex min-h-[52px] items-center justify-center rounded-[14px] bg-[#4f46e5] px-6 font-semibold text-white no-underline hover:bg-[#4338ca] hover:text-white hover:no-underline ${LIFT} ${FOCUS}`;
/** The lime button, for indigo and dark fields. */
export const LIME_BTN =
  `inline-flex min-h-[56px] items-center justify-center rounded-[14px] bg-[var(--lime)] px-7 text-lg font-bold text-[#14132b] no-underline hover:bg-[var(--lime-hover)] hover:text-[#14132b] hover:no-underline ${LIFT} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#4f46e5]`;
export const external = { target: '_blank', rel: 'noopener noreferrer' } as const;
