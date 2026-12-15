import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Check, Eye } from 'lucide-react';
import { background, whenSaved } from '@/lib/background';
import { cn } from '@/lib/utils';
import { errorMessage, plural, updateKeptHome, useReview, vocabCall, type DueWord, type Rating } from './api';
import { BTN_PRIMARY, CARD, ErrorPanel, FOCUS, PageHeader, ProgressBar, Skeleton, Uz, VocabShell } from './parts';
import { ExampleSentence } from './WordsPanel';

/** /vocabulary/review: Smart Review (design 10-Smart-review). A learned word comes back after 1, 3 or 7 days, by how well it was remembered. */

const RATINGS: { id: Rating; label: string; when: string; style: string }[] = [
  { id: 'forgot', label: 'Forgot', when: 'in 1 day', style: 'border-ds-danger bg-ds-danger-bg text-ds-danger-text' },
  { id: 'almost', label: 'Almost', when: 'in 3 days', style: 'border-ds-warning-icon bg-ds-warning-bg text-ds-warning-text' },
  { id: 'knew', label: 'Knew it', when: 'in 7 days', style: 'border-ds-success bg-ds-success-bg text-ds-success-text' },
];

function whenText(day: string): string {
  const today = new Date();
  const d = new Date(`${day}T12:00:00`);
  const days = Math.round((d.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime()) / 86_400_000);
  if (days <= 1) return 'tomorrow';
  return `on ${d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}`;
}

function ComingUp({ upcoming }: { upcoming: { today: number; tomorrow: number; soon: number; week: number } }) {
  const rows = [
    { label: 'Today', n: upcoming.today, strong: true },
    { label: 'Tomorrow', n: upcoming.tomorrow },
    { label: 'In 2 to 3 days', n: upcoming.soon },
    { label: 'In 4 to 7 days', n: upcoming.week },
  ];
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <aside aria-labelledby="coming-h" className={cn(CARD, 'flex flex-col gap-4 p-6')}>
      <h2 id="coming-h" className="m-0 font-display text-[22px] font-extrabold text-ds-ink">Coming up</h2>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[110px_minmax(0,1fr)_32px] items-center gap-3 text-[15px]">
            <span className={r.strong ? 'font-bold text-ds-ink' : 'text-ds-muted'}>{r.label}</span>
            <span aria-hidden className="h-2 overflow-hidden rounded-full bg-ds-track"><span className={cn('block h-full rounded-full', r.strong ? 'bg-ds-primary' : 'bg-ds-primary-mid')} style={{ width: `${(r.n / max) * 100}%` }} /></span>
            <span className="text-right font-mono font-bold tabular-nums text-ds-ink">{r.n}</span>
          </li>
        ))}
      </ul>
      <p className="m-0 border-t border-ds-border-soft pt-4 text-[14px] leading-[1.55] text-ds-muted">Every word you mark as learned joins the review. Forget one and it comes back tomorrow.</p>
    </aside>
  );
}

export function ReviewPage() {
  const { data, error, reload } = useReview();
  const [queue, setQueue] = useState<DueWord[] | null>(null);
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const answerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { document.title = 'Smart review | Vocabulary | WriteReady'; }, []);
  // The session is fixed when it starts: a refresh in the background must not reshuffle the card on screen.
  useEffect(() => {
    if (data && queue === null) setQueue(data.items);
  }, [data, queue]);

  /** The next card comes at once; the rating is saved in the background, in order. A rating that cannot be saved puts its card back at the end. */
  const rate = (rating: Rating) => {
    if (!queue) return;
    const card = queue[at];
    setSaveError(null);
    updateKeptHome((h) => ({ ...h, due: Math.max(0, h.due - 1) }));
    setAt(at + 1);
    setShown(false);
    void background('vocab:review', () => vocabCall({ action: 'review-rate', topic: card.topicId, word: card.word.word, rating }), {
      onFail: (e) => {
        setQueue((q) => (q ? [...q, card] : q));
        updateKeptHome((h) => ({ ...h, due: h.due + 1 }));
        setSaveError(`A rating was not saved, so the word comes back: ${errorMessage(e)}`);
      },
    });
  };

  const restart = async () => {
    await whenSaved('vocab:review');
    setQueue(null);
    setAt(0);
    setShown(false);
    reload();
  };

  const finished = queue !== null && at >= queue.length && queue.length > 0;
  const card = queue && !finished ? queue[at] : null;

  return (
    <VocabShell>
      <div className="flex flex-col gap-6">
        <PageHeader title="Smart review" sub="Words come back after 1, 3 and 7 days, just before you forget them." active="review" />
        {error && !data ? (
          <ErrorPanel message={error} onRetry={reload} />
        ) : !data || queue === null ? (
          <div aria-busy="true" aria-label="Loading review" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]"><Skeleton className="h-[480px]" /><Skeleton className="h-[300px]" /></div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <div className="flex flex-col gap-5">
              {queue.length === 0 || finished ? (
                <section className={cn(CARD, 'flex flex-col items-center gap-4 px-6 py-14 text-center')}>
                  <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-ds-success-bg text-ds-success-text"><Check className="size-7" strokeWidth={3} /></span>
                  <h2 className="m-0 font-display text-[26px] font-extrabold text-ds-ink">{finished ? `Review done: ${plural(queue.length, 'word')}` : data.learnedTotal > 0 ? 'Nothing to review right now' : 'No words to review yet'}</h2>
                  <p className="m-0 max-w-[460px] text-[16px] leading-[1.55] text-ds-muted">
                    {finished
                      ? 'Well done. They will come back when they are due.'
                      : data.learnedTotal > 0
                        ? `Your words are fresh.${data.nextDue ? ` The next ones come back ${whenText(data.nextDue)}.` : ''}`
                        : 'Mark words as learned in a topic and they come back here before you forget them.'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    {finished && data.dueTotal > queue.length && <button type="button" onClick={restart} className={BTN_PRIMARY}>Review more</button>}
                    <Link to="/vocabulary" className={cn(finished && data.dueTotal > queue.length ? 'inline-flex h-[46px] items-center rounded-[12px] border border-ds-border bg-ds-surface px-5 text-[15px] font-semibold text-ds-ink-2 no-underline hover:no-underline' : BTN_PRIMARY, FOCUS)}>Browse topics <ArrowRight className="size-4" aria-hidden /></Link>
                  </div>
                </section>
              ) : card && (
                <>
                  <div className="flex items-center gap-4">
                    <ProgressBar value={at} max={queue.length} label="Words reviewed in this session" className="flex-1" />
                    <span className="font-mono text-[15px] font-semibold tabular-nums text-ds-ink">{at + 1} / {queue.length}</span>
                  </div>
                  <section aria-label="Review card" className="flex min-h-[380px] flex-col items-center justify-center gap-6 rounded-[24px] bg-ds-mode-relax-bg px-4 py-10 text-center sm:min-h-[420px] sm:px-8">
                    <p className="m-0 text-[16px] text-ds-ink-2">Do you remember this word?</p>
                    <p className="m-0 font-display text-[clamp(2.5rem,7vw,3.75rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-ds-ink [overflow-wrap:anywhere]">{card.word.word}</p>
                    {shown ? (
                      <div className="flex w-full max-w-[560px] flex-col items-center gap-3 rounded-[20px] bg-ds-surface px-6 py-6">
                        <p className="m-0 text-[20px] leading-[1.45] text-ds-ink">{card.word.meaning}</p>
                        {card.word.uz && <Uz className="text-[18px]">{card.word.uz}</Uz>}
                        <p className="m-0 text-[16px] leading-[1.5] text-ds-ink-2">“<ExampleSentence text={card.word.example} />”</p>
                      </div>
                    ) : (
                      <button ref={answerRef} type="button" autoFocus onClick={() => setShown(true)} className={cn(BTN_PRIMARY, 'h-[52px] px-7')}><Eye className="size-5" aria-hidden />Show answer</button>
                    )}
                  </section>
                  <div role="group" aria-label="How well did you remember it?" className="grid grid-cols-3 gap-3">
                    {RATINGS.map((r) => (
                      <button key={r.id} type="button" disabled={!shown} onClick={() => rate(r.id)} className={cn('flex min-h-[72px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[14px] border-[1.5px] font-[inherit] disabled:cursor-not-allowed disabled:opacity-45', r.style, FOCUS)}>
                        <span className="flex items-center gap-1.5 text-[17px] font-bold">{r.label}</span>
                        <span className="text-[14px]">{r.when}</span>
                      </button>
                    ))}
                  </div>
                  {saveError && <p role="alert" className="m-0 text-[14px] font-semibold text-ds-danger-text">{saveError}</p>}
                  {data.dueTotal > queue.length && <p className="m-0 text-[13px] text-ds-muted">{queue.length} of {data.dueTotal} words shown. The rest wait for the next session.</p>}
                </>
              )}
            </div>
            <ComingUp upcoming={data.upcoming} />
          </div>
        )}
      </div>
    </VocabShell>
  );
}

export default ReviewPage;
