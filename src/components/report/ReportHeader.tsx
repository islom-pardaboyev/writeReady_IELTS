import { Link } from 'react-router';
import { useScrolled } from '@/hooks/useMotion';
import { BusyBar } from '@/components/ui/BusyBar';
import Logo from '/logo.svg';
import { FOCUS, OUTLINE_BTN } from './ui';

/**
 * The report's sticky header: logo, "Dashboard / Feedback report", and the
 * question toggle and PDF button once the report is there.
 */
export function ReportHeader({ questionOpen, onToggleQuestion, onDownload, downloading }: {
  questionOpen: boolean;
  onToggleQuestion?: () => void;
  onDownload?: () => void;
  downloading?: boolean;
}) {
  const scrolled = useScrolled();
  return (
    <header className="liquid-glass liquid-glass-bar sticky top-0 z-30 [--lg-tint:var(--ds-surface)]">
      <div data-scrolled={scrolled} className="hdr-shrink-pad [--shrunk-pad:6px] mx-auto flex max-w-[1200px] flex-wrap items-center gap-4 px-6 py-3 leading-normal">
        <Link
          to="/dashboard"
          className={`flex items-center gap-2 rounded-[6px] font-display text-[17px] font-extrabold tracking-[-0.01em] text-ds-ink no-underline hover:text-ds-ink hover:no-underline ${FOCUS}`}
        >
          <img src={Logo} width={22} height={22} alt="" className="rounded-[6px]" />
          WriteReady
        </Link>
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[14px] text-ds-subtle">
          <Link to="/dashboard" className={`rounded text-ds-subtle no-underline hover:text-ds-ink ${FOCUS}`}>Dashboard</Link>
          <span aria-hidden>/</span>
          <span aria-current="page" className="font-medium text-ds-ink">Feedback report</span>
        </nav>
        {(onToggleQuestion || onDownload) && (
          <div className="ml-auto flex gap-2">
            {onToggleQuestion && (
              <button type="button" onClick={onToggleQuestion} aria-expanded={questionOpen} aria-controls="fr-question" className={`${OUTLINE_BTN} h-9`}>
                {questionOpen ? 'Hide question' : 'Show question'}
              </button>
            )}
            {onDownload && (
              <button type="button" onClick={onDownload} disabled={downloading} className={`${OUTLINE_BTN} relative isolate h-9 overflow-hidden`}>
                <BusyBar busy={!!downloading} />
                {downloading ? 'Saving PDF…' : 'Download PDF'}
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
