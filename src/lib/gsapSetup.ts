import * as GsapModule from 'gsap';
import * as ScrollTriggerModule from 'gsap/ScrollTrigger';
import * as GsapReact from '@gsap/react';

// GSAP's files are CommonJS. The browser build (Vite) hands over their named exports, but Node
// (the build that writes the sample-answer pages to static HTML) hands over one `default` object,
// so both shapes are read here, once, for every file that animates with GSAP.
type Mod = Record<string, unknown> & { default?: Record<string, unknown> };
const pick = <R>(mod: unknown, name: string): R => {
  const m = mod as Mod;
  return (m[name] ?? m.default?.[name] ?? m.default) as R;
};

export const gsap = pick<typeof import('gsap').gsap>(GsapModule, 'gsap');
export const ScrollTrigger = pick<typeof import('gsap/ScrollTrigger').ScrollTrigger>(ScrollTriggerModule, 'ScrollTrigger');
export const useGSAP = pick<typeof import('@gsap/react').useGSAP>(GsapReact, 'useGSAP');
gsap.registerPlugin(useGSAP, ScrollTrigger);
