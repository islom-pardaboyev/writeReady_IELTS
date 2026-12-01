import { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { formatTestDate, type StudentResult } from '@/lib/studentResults';

/**
 * One student's result: the certificate as a small picture (tap to see it full
 * size), the name, the test and the band in a mint tile. Used on the home page
 * and on /results.
 */
export function ResultCard({ result }: { result: StudentResult }) {
  const [open, setOpen] = useState(false);
  const date = formatTestDate(result.testDate);
  const certAlt = `${result.name}'s IELTS certificate`;

  return (
    <article className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-4 rounded-[20px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4 shadow-[0_16px_40px_-24px_rgba(20,19,43,0.35)] sm:grid-cols-[110px_minmax(0,1fr)_auto] sm:gap-7 sm:py-5 sm:pl-5 sm:pr-7">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block overflow-hidden rounded-lg border border-[var(--border-color)] bg-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] motion-reduce:transition-none"
      >
        <img src={result.imageUrl} alt={certAlt} loading="lazy" decoding="async" className="block h-auto w-full" />
        <span className="sr-only">See the certificate full size</span>
      </button>

      <div className="min-w-0">
        {result.badge && (
          <span className="inline-block rounded-full bg-field-amber px-2.5 py-1 text-xs font-extrabold text-field-ink">{result.badge}</span>
        )}
        <h3 className={`font-display text-[1.1875rem] font-extrabold leading-tight tracking-[-0.02em] text-[var(--text-primary)] sm:text-2xl ${result.badge ? 'mt-2.5' : ''}`}>
          {result.name}
        </h3>
        <p className="mt-1 text-[0.9375rem] text-[var(--text-secondary)]">
          {result.test}{date ? ` · ${date}` : ''} · personal details hidden
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-2.5 inline-flex items-center gap-1.5 rounded text-left text-[0.8125rem] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <ZoomIn className="size-4" aria-hidden="true" /> See the certificate full size
        </button>
      </div>

      <p className="col-span-2 m-0 flex items-baseline justify-center gap-2.5 rounded-[18px] bg-field-mint px-6 py-3 text-field-ink sm:col-span-1 sm:block sm:py-4 sm:text-center">
        <span className="block font-display text-[2.75rem] font-extrabold leading-none tracking-[-0.03em] sm:text-[3.25rem]">{result.band}</span>
        <span className="text-[0.8125rem] font-bold">IELTS {result.skill}</span>
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[94vh] max-w-[min(94vw,760px)] gap-3 overflow-y-auto p-3 sm:p-4">
          <DialogTitle className="pr-8 text-base">{certAlt}</DialogTitle>
          <DialogDescription className="sr-only">
            {result.band} in IELTS {result.skill}, {result.test}{date ? `, ${date}` : ''}. Personal details are hidden.
          </DialogDescription>
          <img src={result.imageUrl} alt={certAlt} className="block h-auto w-full rounded-lg border border-[var(--border-color)] bg-white" />
        </DialogContent>
      </Dialog>
    </article>
  );
}
