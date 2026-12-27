import { useEffect } from 'react';
import { Link } from 'react-router';
import Logo from '/logo.svg';
import { PenUnderline } from '@/components/landing/PenUnderline';
import { cn } from '@/lib/utils';
import type { DeskFace } from '@/lib/deskMood';
import smile from '@/assets/people/smile.svg';
import calm from '@/assets/people/calm.svg';
import eyesclosed from '@/assets/people/eyesclosed.svg';
import awe from '@/assets/people/awe.svg';
import concerned from '@/assets/people/concerned.svg';
import cute from '@/assets/people/cute.svg';
import explaining from '@/assets/people/explaining.svg';

const FACES: Record<DeskFace, string> = { smile, calm, eyesclosed, awe, concerned, cute, explaining };

interface Mood {
  face: DeskFace;
  say: string;
}

/** Every face is fetched once, so a change of mood never blinks. */
function usePreloadedFaces() {
  useEffect(() => {
    for (const src of Object.values(FACES)) new Image().src = src;
  }, []);
}

/**
 * The half beside the sign-in form, from 1024px: a student at an exam desk on
 * the indigo field, who reacts to what is being typed. One screen tall and
 * stays put, so it never makes the page scroll.
 */
export function AuthAside({ face, say, plate }: Mood & { plate: string }) {
  usePreloadedFaces();
  return (
    <aside className="hidden bg-brand-600 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden">
      <div className="px-10 pt-[clamp(1rem,3.5dvh,2.5rem)] xl:px-16">
        <Link
          to="/"
          className="flex w-fit items-center gap-2.5 rounded-lg font-display text-lg font-extrabold text-white no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-brand-600"
        >
          <span className="grid size-10 place-items-center rounded-xl bg-white">
            <img src={Logo} width={32} height={32} className="size-8" alt="" />
          </span>
          WriteReady IELTS
        </Link>
        <p className="mt-[clamp(0.75rem,3dvh,2rem)] max-w-[18ch] text-balance font-display text-[clamp(1.5rem,min(2.6vw,4.6dvh),2.5rem)] font-extrabold leading-[1.1] tracking-[-0.03em] text-white">
          Find out which sentences{' '}
          <span className="relative inline-block whitespace-nowrap">
            cost you marks.
            <PenUnderline className="stroke-amber-300" />
          </span>
        </p>
      </div>

      {/* The student: decoration, so a screen reader hears the form alone. */}
      <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col items-center justify-end gap-3 px-6 pt-4">
        <p key={say} className="desk-say relative m-0 rounded-2xl bg-white px-5 py-3 text-center font-display text-lg font-extrabold leading-tight tracking-[-0.02em] text-[#14132b] [@media(max-height:640px)]:hidden">
          {say}
          <span className="absolute -bottom-1.5 left-1/2 size-3.5 -translate-x-1/2 rotate-45 rounded-sm bg-white" />
        </p>
        <img src={FACES[face]} alt="" width={1010} height={1140} className="h-auto min-h-0 w-auto max-w-full flex-[0_1_30rem] object-contain object-bottom" />
      </div>

      <div className="shrink-0 border-t-8 border-[#14132b] bg-[#ffdf8a] px-10 py-[clamp(0.75rem,2.5dvh,1.5rem)] text-[#14132b] xl:px-16">
        <div aria-hidden="true" className="flex items-center justify-between gap-4">
          <span className="min-w-0 -rotate-2 truncate rounded-xl bg-white px-4 py-2 font-display text-lg font-extrabold tracking-[-0.02em]">{plate}</span>
          <span className="font-mono text-4xl font-semibold leading-none tabular-nums">60:00</span>
        </div>
        <p className="mb-0 mt-2.5 text-xs">Band scores are AI estimates. Not connected to the British Council, IDP or Cambridge.</p>
      </div>
    </aside>
  );
}

/** The same student, small, above the form on a tall phone or tablet. */
export function DeskStrip({ face, say, className }: Mood & { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('flex items-end gap-3 rounded-3xl bg-brand-600 px-4 pt-2', className)}>
      <img src={FACES[face]} alt="" width={1010} height={1140} className="h-24 w-auto shrink-0" />
      <p key={say} className="desk-say m-0 mb-5 min-w-0 rounded-2xl rounded-bl-sm bg-white px-4 py-2.5 font-display text-base font-extrabold leading-tight text-[#14132b]">
        {say}
      </p>
    </div>
  );
}
