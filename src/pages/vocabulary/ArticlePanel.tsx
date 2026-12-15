import { useEffect, useState } from 'react';
import { ArrowRight, Download, Loader2, X } from 'lucide-react';
import { articleWords, formulaParts, grammarSentence, isForm, pieces, type Piece } from '@shared/vocab/article';
import { loadArticlePdf } from '@/lib/pdfLoad';
import { cn } from '@/lib/utils';
import type { Article, TopicView } from '@/components/miniapp/api';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, CefrBadge, FOCUS, Uz } from './parts';
import { ExampleSentence } from './WordsPanel';

/**
 * The Article tab (design 03-Article). The marks come from the shared article code
 * (api/_lib/vocab/article.ts, also used by the Mini App and the PDF): a topic word, a
 * collocation or a grammar note. Choosing one shows it in the side panel; on a phone the
 * panel stays at the bottom of the screen.
 */

type Mark = Exclude<Piece, { kind: 'text' }>;

const MARK_STYLE: Record<Mark['kind'], string> = {
  word: 'rounded-[6px] bg-ds-primary-soft px-1.5 py-0.5 font-semibold text-ds-primary-text',
  colloc: 'rounded-[6px] border-b-[3px] border-ds-success bg-ds-success-bg px-1.5 py-0.5 font-semibold text-ds-success-text',
  grammar: 'rounded-[6px] border border-dashed border-ds-warning-icon bg-ds-warning-bg px-1.5 py-0.5 font-semibold text-ds-warning-ink',
};

const LABEL: Record<Mark['kind'], string> = {
  word: 'bg-ds-primary-soft text-ds-primary-text',
  colloc: 'bg-ds-success-bg text-ds-success-text',
  grammar: 'bg-ds-warning-bg text-ds-warning-ink',
};
/** The card takes the colour of the kind that is open, so the three are told apart at a glance. */
const TINT: Record<Mark['kind'], string> = {
  word: 'border-t-4 border-t-ds-primary',
  colloc: 'border-t-4 border-t-ds-success',
  grammar: 'border-t-4 border-t-ds-warning-icon',
};
const tag = (kind: Mark['kind']) => cn('m-0 w-fit rounded-full px-3 py-1 text-[13px] font-bold', LABEL[kind]);


type Grammar = Article['grammar'][number];

/** The pattern as chips: what stays the same is amber, what the writer fills in is blue. An old note without [brackets] stays plain text. */
function Pattern({ formula }: { formula: string }) {
  if (!formula.includes('[')) return <p className="m-0 w-fit max-w-full rounded-[10px] bg-ds-panel px-3 py-2 font-mono text-[13px] text-ds-ink-2">{formula}</p>;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
      {formulaParts(formula).map((x, i) => (
        <span key={i} className={cn('rounded-[6px] px-2 py-1', x.slot ? 'bg-ds-primary-soft text-ds-primary-text' : 'bg-ds-warning-bg text-ds-warning-ink')}>{x.text}</span>
      ))}
    </div>
  );
}

function SmallLabel({ children }: { children: string }) {
  return <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-ds-muted">{children}</p>;
}

/** One grammar note: what it does, when to use it, the pattern, the article's sentence, a common mistake and where it helps. */
function GrammarBody({ g, here }: { g: Grammar; here: string | null }) {
  return (
    <div className="flex flex-col gap-3.5">
      {g.gist && <p className="m-0 text-[15px] leading-[1.4] text-ds-muted">{g.gist}</p>}
      <div className="flex flex-col gap-1.5">
        <SmallLabel>When to use it</SmallLabel>
        <p className="m-0 text-[15px] leading-[1.5] text-ds-ink">{g.explanation}</p>
      </div>
      {g.formula && (
        <div className="flex flex-col gap-1.5">
          <SmallLabel>Pattern</SmallLabel>
          <Pattern formula={g.formula} />
        </div>
      )}
      {(here || g.example) && (
        <div className="flex flex-col gap-1.5">
          <SmallLabel>Example</SmallLabel>
          {here && <p className="m-0 text-[14px] italic leading-[1.5] text-ds-ink-2">In the article: “{here}”</p>}
          {g.example && <p className="m-0 text-[14px] italic leading-[1.5] text-ds-muted">Another: “{g.example}”</p>}
        </div>
      )}
      {g.wrong && g.right && (
        <div className="grid gap-2 text-[13px] leading-[1.4] sm:grid-cols-2">
          <p className="m-0 rounded-[10px] bg-ds-danger-bg px-3 py-2 text-ds-danger-text"><b className="block">Mistake</b>{g.wrong}</p>
          <p className="m-0 rounded-[10px] bg-ds-success-bg px-3 py-2 text-ds-success-text"><b className="block">Correct</b>{g.right}</p>
        </div>
      )}
      {g.tip && <p className="m-0 text-[13px] leading-[1.5] text-ds-muted"><b className="font-bold text-ds-ink">In your essay: </b>{g.tip}</p>}
    </div>
  );
}

function Side({ mark, topic, article, onClose }: { mark: Mark | null; topic: TopicView; article: Article; onClose?: () => void }) {
  if (!mark) {
    return <p className="m-0 text-[14px] leading-[1.5] text-ds-muted">Choose a highlighted word, collocation or grammar note in the text to learn it here.</p>;
  }
  const close = onClose && (
    <button type="button" onClick={onClose} aria-label="Close" className={cn('absolute top-3 right-3 inline-flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-ds-muted hover:bg-ds-chip lg:hidden', FOCUS)}>
      <X className="size-5" aria-hidden />
    </button>
  );
  if (mark.kind === 'word') {
    const w = topic.words.find((x) => isForm(mark.text, x.word));
    return (
      <div className="flex flex-col gap-3">
        {close}
        <p className={tag('word')}>Topic word{w ? `, ${w.pos}` : ''}</p>
        <h3 className="m-0 flex items-center gap-2 font-display text-[26px] font-extrabold leading-[1.1] text-ds-ink">{w?.word ?? mark.text}{w?.cefr && <CefrBadge level={w.cefr} />}</h3>
        {w?.uz && <Uz>{w.uz}</Uz>}
        {w ? <p className="m-0 text-[15px] leading-[1.5] text-ds-ink-2">{w.meaning}</p> : <p className="m-0 text-[14px] text-ds-muted">A word of this topic.</p>}
        {w?.example && <p className="m-0 text-[14px] italic leading-[1.5] text-ds-muted">“<ExampleSentence text={w.example} />”</p>}
        {w?.collocations?.length ? (
          <div className="flex flex-col gap-2">
            <h4 className="m-0 text-[13px] font-semibold text-ds-ink-2">Goes with</h4>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {w.collocations.map((c) => <li key={c} className="rounded-full border border-ds-border px-3 py-1 text-[13px] text-ds-ink">{c}</li>)}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }
  if (mark.kind === 'colloc') {
    const c = article.collocations.find((x) => isForm(mark.text, x.phrase));
    return (
      <div className="flex flex-col gap-3">
        {close}
        <p className={tag('colloc')}>Collocation</p>
        <h3 className="m-0 flex items-center gap-2 font-display text-[24px] font-extrabold leading-[1.15] text-ds-ink">{c?.phrase ?? mark.text}{c?.cefr && <CefrBadge level={c.cefr} />}</h3>
        {c?.uz && <Uz>{c.uz}</Uz>}
        <p className="m-0 text-[15px] leading-[1.5] text-ds-ink-2">{c ? c.meaning : 'Words that often go together.'}</p>
        {c?.example && <p className="m-0 text-[14px] italic leading-[1.5] text-ds-muted">“{c.example}”</p>}
      </div>
    );
  }
  const g = article.grammar[mark.n - 1];
  return (
    <div className="flex flex-col gap-3">
      {close}
      <p className={tag('grammar')}>Grammar</p>
      <h3 className="m-0 font-display text-[24px] font-extrabold leading-[1.15] text-ds-ink">{g?.name ?? 'Grammar'}</h3>
      {g && <GrammarBody g={g} here={grammarSentence(article, mark.n)} />}
    </div>
  );
}

export function ArticlePanel({ topic, article, onNext }: { topic: TopicView; article: Article; onNext: () => void }) {
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = articleWords(article);

  // The PDF code is large: fetch it while the student reads, unless the connection is slow or metered.
  useEffect(() => {
    const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (net?.saveData || (net?.effectiveType && net.effectiveType !== '4g')) return;
    const warm = () => void loadArticlePdf().catch(() => undefined);
    const idle = (window as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    if (idle) idle(warm);
    else window.setTimeout(warm, 1500);
  }, []);

  // Escape closes the phone panel.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setActive(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active]);

  const marked = (() => {
    if (!active) return null;
    const [si, pi] = active.split(':').map(Number);
    const p = pieces(article.sections[si]?.text ?? '')[pi];
    return p && p.kind !== 'text' ? (p as Mark) : null;
  })();

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const { downloadArticlePdf } = await loadArticlePdf();
      await downloadArticlePdf({ topicName: topic.name, imageSrc: topic.image ?? null, article, words: topic.words, fileName: `WriteReady-${topic.id.slice(0, 50)}-article.pdf` });
    } catch {
      setError('The PDF could not be made. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-8 pb-4">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <article className={cn(CARD, 'flex flex-col gap-5 p-5 sm:p-8')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[14px] text-ds-muted">{words} words · {Math.max(1, Math.round(words / 200))} min read</p>
            <button type="button" onClick={download} disabled={busy} className={cn(BTN_SECONDARY, 'h-11')}>
              {busy ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <Download className="size-4" aria-hidden />}
              {busy ? 'Making the PDF…' : 'Download PDF'}
            </button>
          </div>
          {error && <p role="alert" className="m-0 text-[14px] font-semibold text-ds-danger-text">{error}</p>}
          <h2 className="m-0 font-display text-[28px] font-extrabold leading-[1.15] tracking-[-0.02em] text-ds-ink sm:text-[32px]">{article.title}</h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ds-border-soft pb-5 text-[14px]">
            <span className={MARK_STYLE.word}>topic word</span>
            <span className={MARK_STYLE.colloc}>collocation</span>
            <span className={MARK_STYLE.grammar}>grammar</span>
            <span className="text-ds-muted">Choose any of them to learn it</span>
          </div>
          {article.sections.map((s, si) => (
            <section key={si} className="flex flex-col gap-2">
              {s.heading && <h3 className="m-0 mt-2 text-[18px] font-bold text-ds-ink">{s.heading}</h3>}
              <p className="m-0 text-[17px] leading-[1.95] text-ds-ink-2">
                {pieces(s.text).map((p, pi) => {
                  if (p.kind === 'text') return p.text;
                  const id = `${si}:${pi}`;
                  return (
                    <span
                      key={pi}
                      role="button"
                      tabIndex={0}
                      aria-pressed={active === id}
                      onClick={() => setActive(active === id ? null : id)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActive(active === id ? null : id); } }}
                      className={cn('cursor-pointer box-decoration-clone', MARK_STYLE[p.kind], active === id && 'ring-2 ring-ds-primary', FOCUS)}
                    >
                      {p.text}
                      {p.kind === 'grammar' && <sup className="ml-1 inline-flex size-[18px] items-center justify-center rounded-full bg-ds-warning-icon align-super text-[11px] font-extrabold leading-none text-white"><span className="sr-only">grammar note </span>{p.n}</sup>}
                    </span>
                  );
                })}
              </p>
            </section>
          ))}
        </article>

        {/* The side panel on a wide screen; a panel fixed at the bottom on a phone, only while something is chosen. */}
        <aside aria-label="Selected" className={cn(CARD, 'relative hidden p-5 lg:sticky lg:top-6 lg:block', marked && TINT[marked.kind])}>
          <Side mark={marked} topic={topic} article={article} />
        </aside>
        {marked && (
          <aside aria-label="Selected" className={cn('fixed inset-x-0 bottom-0 z-[70] max-h-[60vh] overflow-y-auto rounded-t-[22px] border border-b-0 border-ds-border bg-ds-surface p-5 pr-14 shadow-[0_-12px_40px_rgba(20,20,43,0.18)] lg:hidden', TINT[marked.kind])}>
            <div className="relative"><Side mark={marked} topic={topic} article={article} onClose={() => setActive(null)} /></div>
          </aside>
        )}
      </div>

      {(article.grammar.length > 0 || article.collocations.length > 0) && (
        <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
          {article.grammar.length > 0 && (
            <section className="flex flex-col gap-4">
              <h2 className="m-0 font-display text-[22px] font-extrabold text-ds-ink">Grammar in this article</h2>
              {article.grammar.map((g, i) => {
                const here = grammarSentence(article, i + 1);
                return (
                  <div key={i} className={cn(CARD, 'flex gap-3 p-5')}>
                    <span aria-hidden className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-ds-warning-bg text-[14px] font-extrabold text-ds-warning-text">{i + 1}</span>
                    <div className="flex min-w-0 flex-col gap-2">
                      <h3 className="m-0 text-[17px] font-bold text-ds-ink">{g.name}</h3>
                      <GrammarBody g={g} here={here} />
                    </div>
                  </div>
                );
              })}
            </section>
          )}
          {article.collocations.length > 0 && (
            <section className="flex flex-col gap-4">
              <h2 className="m-0 font-display text-[22px] font-extrabold text-ds-ink">Useful collocations</h2>
              <ul className={cn(CARD, 'm-0 list-none divide-y divide-ds-border-soft p-0')}>
                {article.collocations.map((c, i) => (
                  <li key={i} className="flex flex-col gap-1.5 p-5">
                    <p className="m-0 flex flex-wrap items-center gap-2 text-[17px] font-bold text-ds-ink">{c.phrase}{c.cefr && <CefrBadge level={c.cefr} />}</p>
                    <p className="m-0 text-[15px] leading-[1.5] text-ds-ink-2">{c.meaning}{c.uz && <> <strong lang="uz" className="text-ds-ink">{c.uz}</strong></>}</p>
                    {c.example && <p className="m-0 text-[14px] italic text-ds-muted">“{c.example}”</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <div className="flex justify-end">
        <button type="button" onClick={onNext} className={cn(BTN_PRIMARY, 'h-[52px] px-6')}>Go to exercises <ArrowRight className="size-5" aria-hidden /></button>
      </div>
    </div>
  );
}
