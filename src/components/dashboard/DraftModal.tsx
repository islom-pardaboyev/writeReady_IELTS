import { useEffect, useState } from 'react';
import { ArrowRight, Coffee, PenLine, Timer, Trash2, X, Zap } from 'lucide-react';
import { DRAFT_PAGES } from '@/hooks/useDraft';
import { ModalCard, ModalDescription, ModalTitle } from '@/components/ui/ModalCard';
import { MIN_WORDS, countWords } from '@/lib/wordCount';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

interface Details {
  /** Chip text and the name used in the title ("Relax", "Mock exam"). */
  label: string;
  /** 1 or 2 for a one-task draft (Relax, Quick); null for the two-task modes. */
  task: 1 | 2 | null;
  question: string;
  image: string | null;
  words: number;
  target: number;
  plural: boolean;
}

/** Reads what a page saved (the shape each page's useDraft stores) into what this window shows. */
function details(page: string, value: unknown): Details {
  const v = obj(value);
  const label = DRAFT_PAGES[page]?.label ?? 'Writing';
  if (page === 'relax' || page === 'quick') {
    const task: 1 | 2 = (page === 'relax' ? v.activeTask : v.selectedTaskType) === 1 ? 1 : 2;
    const question = page === 'relax' ? str(task === 1 ? v.prompt : v.task2Prompt) : str(obj(task === 1 ? v.task1 : v.task2).report);
    const image = page === 'relax' && task === 1 && str(v.imageUrl).startsWith('data:image/') ? str(v.imageUrl) : null;
    return { label, task, question: question.trim(), image, words: countWords(str(page === 'relax' ? v.userText : v.userText)), target: MIN_WORDS[task], plural: false };
  }
  // Mock and Practice: both tasks in one sitting.
  const active = v.activeTask === 2 ? 2 : 1;
  return {
    label,
    task: null,
    question: str(obj(active === 2 ? v.task2 : v.task1).report).trim(),
    image: null,
    words: countWords(str(v.userText1)) + countWords(str(v.userText2)),
    target: MIN_WORDS[1] + MIN_WORDS[2],
    plural: true,
  };
}

const MODE_ICON: Record<string, typeof Coffee> = { mock: Timer, practice: PenLine, quick: Zap, relax: Coffee };

const savedTime = (savedAt: number) =>
  new Date(savedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

const secondary =
  'h-10 cursor-pointer rounded-[10px] border border-ds-border bg-ds-surface px-4 text-sm font-medium text-ds-ink transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:hover:bg-white/10';

/**
 * "Continue your {label} draft?" on the dashboard. Discard asks first, in the
 * same window; Esc then goes back to the draft instead of closing it.
 */
export function DraftModal({
  page,
  value,
  savedAt,
  onContinue,
  onClose,
  onDiscard,
}: {
  page: string;
  value: unknown;
  savedAt: number;
  onContinue: () => void;
  onClose: () => void;
  onDiscard: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const d = details(page, value);
  const { label, task, question, image, words, target } = d;
  const Icon = MODE_ICON[page] ?? Coffee;
  const pct = Math.min(100, (words / target) * 100);

  return (
    <ModalCard open onClose={confirming ? () => setConfirming(false) : onClose} overlayClassName="bg-slate-900/40 backdrop-blur-[6px]">
      <div className="w-full max-w-[460px] rounded-2xl border border-ds-border bg-ds-surface text-ds-ink shadow-[0_24px_48px_rgba(15,23,42,0.16)]">
        {confirming ? (
          <div className="flex flex-col gap-4 p-6">
            <span className="flex size-10 items-center justify-center rounded-[10px] bg-[#ffe2e2] text-[#c10007] dark:bg-red-500/15 dark:text-red-400">
              <Trash2 size={20} aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-1">
              <ModalTitle className="font-display text-xl font-extrabold leading-[1.3]">Discard this draft?</ModalTitle>
              <ModalDescription className="text-sm leading-normal text-ds-subtle">
                {image
                  ? `Your ${words} words, question and chart will be deleted. This cannot be undone.`
                  : `Your ${words} words and ${d.plural ? 'questions' : 'question'} will be deleted. This cannot be undone.`}
              </ModalDescription>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" autoFocus onClick={() => setConfirming(false)} className={secondary}>
                Keep draft
              </button>
              <button
                type="button"
                onClick={onDiscard}
                className="h-10 cursor-pointer rounded-[10px] bg-[#e7000b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#c10007] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7000b]"
              >
                Discard draft
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4 px-6 pt-6">
              <div className="flex items-start justify-between gap-3">
                <span className="flex size-10 items-center justify-center rounded-[10px] bg-[#f3e8ff] text-[#7239d8] dark:bg-[#2c2662] dark:text-[#c4b0ff]">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-ds-subtle transition-colors hover:bg-slate-100 hover:text-ds-ink dark:hover:bg-white/10"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-col gap-1">
                <ModalTitle className="font-display text-xl font-extrabold leading-[1.3]">Continue your {label} draft?</ModalTitle>
                <ModalDescription className="text-sm leading-normal text-ds-subtle">
                  It&rsquo;s saved for 24 hours. Pick up where you stopped.
                </ModalDescription>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-ds-border p-3.5">
                <div className="flex items-start gap-3">
                  {image && (
                    <img src={image} alt="Your chart" className="h-14 w-[72px] shrink-0 rounded-lg border border-ds-border bg-slate-50 object-cover dark:bg-neutral-900" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-[22px] items-center rounded-md px-2 text-xs font-semibold ${task === 2 ? 'bg-[#e0e7ff] text-brand-600 dark:bg-brand-950 dark:text-brand-300' : 'bg-[#f3e8ff] text-[#7239d8] dark:bg-[#2c2662] dark:text-[#c4b0ff]'}`}
                      >
                        {task ? `Task ${task}` : label}
                      </span>
                      <span className="text-xs text-ds-subtle">
                        Saved <span className="font-mono">{savedTime(savedAt)}</span>
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm font-medium leading-[1.45]">{question || 'No question added yet'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <div className="h-full rounded-full bg-brand-600 dark:bg-brand-400" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="whitespace-nowrap text-xs text-ds-subtle">
                    <span className="font-mono font-semibold text-ds-ink">{words}</span>
                    <span className="font-mono"> / {target}</span> words
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 pb-6 pt-5">
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="-ml-2.5 flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] px-2.5 text-sm font-medium text-[#c10007] transition-colors hover:bg-[#ffe2e2] dark:text-red-400 dark:hover:bg-red-500/15"
              >
                <Trash2 size={16} aria-hidden="true" />
                Discard
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} className={secondary}>
                  Not now
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={onContinue}
                  className="flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                >
                  Continue
                  <ArrowRight size={15} strokeWidth={2.25} aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </ModalCard>
  );
}

/** A short "Draft discarded" note that goes away by itself. */
export function DiscardToast({ show, onDone }: { show: boolean; onDone: () => void }) {
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, [show, onDone]);
  if (!show) return null;
  return (
    <div role="status" className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-[10px] bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
      Draft discarded
    </div>
  );
}
