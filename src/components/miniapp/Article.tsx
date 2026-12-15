import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { CefrBadge } from './CefrBadge';
import { Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { articleWords, formulaParts, grammarSentence, isForm, pieces, type Piece } from '@shared/vocab/article';
import { inTelegram } from '@/lib/telegramWebApp';
import { loadArticlePdf } from '@/lib/pdfLoad';
import type { Article, TopicView } from './api';
import { Chip, Example, Label, PrimaryButton } from './ui';

/**
 * The Article tab of a vocabulary topic: a short reading text that uses the
 * topic's words. Topic words, collocations and grammar are marked in the text;
 * tapping one opens a small card under its paragraph. Below the text the
 * grammar notes and collocations are listed, and the button sends the whole
 * article as a PDF to the student's Telegram chat (src/lib/articlePdf.ts).
 */

type Mark = Exclude<Piece, { kind: 'text' }>;

const MARK_STYLE: Record<Mark['kind'], string> = {
  word: 'rounded-[5px] bg-[var(--ma-soft)] px-1 font-bold text-[var(--ma-lilac)]',
  colloc: 'rounded-[5px] border-b-[3px] border-[var(--ma-ok)] bg-[var(--ma-ok-bg)] px-1 font-bold text-[var(--ma-ok-text)]',
  grammar: 'rounded-[5px] border border-dashed border-[var(--ma-warn)] bg-[var(--ma-warn-bg)] px-1 font-bold text-[var(--ma-warn-text)]',
};

type Grammar = Article['grammar'][number];

/** The pattern as chips: what stays the same is amber, what the writer fills in is lilac. An old note without [brackets] stays plain text. */
function Pattern({ formula }: { formula: string }) {
  if (!formula.includes('[')) return <div className="mx-mono w-fit max-w-full rounded-lg bg-[var(--ma-soft)] px-2 py-1 text-[11.5px] text-[var(--ma-lilac)]">{formula}</div>;
  return (
    <div className="flex flex-wrap items-center gap-1 text-[12.5px] font-bold">
      {formulaParts(formula).map((x, i) => (
        <span key={i} className={cn('rounded-md px-1.5 py-0.5', x.slot ? 'bg-[var(--ma-soft)] text-[var(--ma-lilac)]' : 'bg-[var(--ma-warn-bg)] text-[var(--ma-warn-text)]')}>{x.text}</span>
      ))}
    </div>
  );
}

const SmallLabel = ({ children }: { children: string }) => <div className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--ma-muted)]">{children}</div>;

/** One grammar note: what it does, when to use it, the pattern, the article's sentence, a common mistake and where it helps. */
function GrammarBody({ g, here }: { g: Grammar; here: string | null }) {
  return (
    <div className="flex flex-col gap-2.5">
      {g.gist && <div className="text-[13.5px] leading-snug text-[var(--ma-muted)]">{g.gist}</div>}
      <div className="flex flex-col gap-1">
        <SmallLabel>When to use it</SmallLabel>
        <div className="text-[14px] leading-normal">{g.explanation}</div>
      </div>
      {g.formula && (
        <div className="flex flex-col gap-1">
          <SmallLabel>Pattern</SmallLabel>
          <Pattern formula={g.formula} />
        </div>
      )}
      {(here || g.example) && (
        <div className="flex flex-col gap-1">
          <SmallLabel>Example</SmallLabel>
          {here && <div className="text-[13px] italic leading-normal text-[var(--ma-text-2)]">In the article: “{here}”</div>}
          {g.example && <div className="text-[13px] italic leading-normal text-[var(--ma-muted)]">Another: “{g.example}”</div>}
        </div>
      )}
      {g.wrong && g.right && (
        <div className="flex flex-col gap-1.5 text-[12.5px] leading-snug">
          <div className="rounded-lg bg-[var(--ma-err-bg)] px-2.5 py-1.5 text-[var(--ma-err-text)]"><b className="block">Mistake</b>{g.wrong}</div>
          <div className="rounded-lg bg-[var(--ma-ok-bg)] px-2.5 py-1.5 text-[var(--ma-ok-text)]"><b className="block">Correct</b>{g.right}</div>
        </div>
      )}
      {g.tip && <div className="text-[12.5px] leading-normal text-[var(--ma-muted)]"><b className="text-[var(--ma-text)]">In your essay: </b>{g.tip}</div>}
    </div>
  );
}

/** What the card under a paragraph says about the mark that was tapped. */
function Detail({ mark, topic, article }: { mark: Mark; topic: TopicView; article: Article }) {
  if (mark.kind === 'word') {
    const w = topic.words.find((x) => isForm(mark.text, x.word));
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-[16px] font-extrabold">{w?.word ?? mark.text}</span>
          {w && <span className="mx-mono text-[11px] text-[var(--ma-faint)]">{w.pos}</span>}
          {w?.cefr && <CefrBadge level={w.cefr} />}
        </div>
        {w ? (
          <>
            <div className="text-[14px] leading-normal">{w.meaning}</div>
            {w.example && <div className="text-[13px] italic leading-normal text-[var(--ma-text-2)]"><Example text={w.example} /></div>}
          </>
        ) : <div className="text-[13px] text-[var(--ma-muted)]">A word of this topic.</div>}
      </div>
    );
  }
  if (mark.kind === 'colloc') {
    const c = article.collocations.find((x) => isForm(mark.text, x.phrase));
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2 text-[16px] font-extrabold">{c?.phrase ?? mark.text}{c?.cefr && <CefrBadge level={c.cefr} />}</div>
        <div className="text-[14px] leading-normal">{c ? c.meaning : 'A useful collocation: words that often go together.'}</div>
        {c?.example && <div className="text-[13px] italic leading-normal text-[var(--ma-text-2)]">“{c.example}”</div>}
      </div>
    );
  }
  const g = article.grammar[mark.n - 1];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-[16px] font-extrabold">{g?.name ?? 'Grammar'}</div>
      {g && <GrammarBody g={g} here={grammarSentence(article, mark.n)} />}
    </div>
  );
}

export function ArticleBody({ topic, article }: { topic: TopicView; article: Article }) {
  const [active, setActive] = useState<string | null>(null);
  /** Where the card of the open mark sits inside its paragraph: under the mark's last line, with the arrow at the mark. */
  const [pos, setPos] = useState<{ top: number; arrow: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const words = articleWords(article);
  const toggle = (id: string, el: HTMLElement) => {
    if (active === id) {
      setActive(null);
      return;
    }
    const para = el.closest('[data-para]');
    const rects = el.getClientRects();
    const last = rects[rects.length - 1];
    if (para && last) {
      const box = para.getBoundingClientRect();
      setPos({ top: last.bottom - box.top + 6, arrow: Math.min(Math.max(last.left + last.width / 2 - box.left, 18), box.width - 18) });
    }
    setActive(id);
  };
  const onKey = (id: string) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle(id, e.currentTarget);
    }
    if (e.key === 'Escape') setActive(null);
  };

  // The PDF code (jsPDF) is large: fetch it while the student reads, so the button does not wait for it.
  useEffect(() => {
    // Not on a slow or metered connection: there the code is fetched when the button is pressed.
    const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (net?.saveData || (net?.effectiveType && net.effectiveType !== '4g')) return;
    const warm = () => void loadArticlePdf().catch(() => undefined);
    const idle = (window as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    if (idle) idle(warm);
    else window.setTimeout(warm, 1500);
  }, []);

  // A tap anywhere else, or a change of width, closes the card.
  useEffect(() => {
    if (!active) return;
    const away = (e: Event) => {
      if (!(e.target as HTMLElement).closest('[data-mark],[data-pop]')) setActive(null);
    };
    const close = () => setActive(null);
    document.addEventListener('pointerdown', away);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('resize', close);
    };
  }, [active]);

  // A card that would sit under the fixed button is scrolled up into view.
  useEffect(() => {
    if (!active) return;
    const pop = document.querySelector('[data-pop]');
    if (!pop) return;
    const over = pop.getBoundingClientRect().bottom - (window.innerHeight - 96);
    if (over > 0) window.scrollBy({ top: over + 8, behavior: 'smooth' });
  }, [active, pos]);

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const { downloadArticlePdf } = await loadArticlePdf();
      await downloadArticlePdf({
        topicName: topic.name,
        imageSrc: topic.image ?? null,
        article,
        words: topic.words,
        fileName: `WriteReady-${topic.id.slice(0, 50)}-article.pdf`,
      });
    } catch {
      setError('The PDF could not be made. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2 text-[12px] font-semibold text-[var(--ma-muted)]">
        <span className="rounded-full bg-[var(--ma-raised)] px-2.5 py-1">{words} words</span>
        <span className="rounded-full bg-[var(--ma-raised)] px-2.5 py-1">{Math.max(1, Math.round(words / 200))} min read</span>
        <span className="rounded-full bg-[var(--ma-raised)] px-2.5 py-1">{topic.words.length} topic words</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] font-semibold text-[var(--ma-muted)]">
        <span className={cn('py-0.5', MARK_STYLE.word)}>topic word</span>
        <span className={cn('py-0.5', MARK_STYLE.colloc)}>collocation</span>
        <span className={cn('py-0.5', MARK_STYLE.grammar)}>grammar</span>
        <span className="text-[var(--ma-faint)]">Tap one to learn it</span>
      </div>

      <article className="flex flex-col gap-3 rounded-[18px] border-[1.5px] border-[var(--ma-line)] bg-[var(--ma-surface)] px-4 pt-4 pb-3.5">
        <h2 className="text-[19px] font-extrabold leading-snug tracking-[-.01em]">{article.title}</h2>
        {article.sections.map((s, si) => {
          const parts = pieces(s.text);
          const open = parts.map((p, pi) => ({ p, id: `${si}:${pi}` })).find((x) => x.id === active && x.p.kind !== 'text');
          return (
            <section key={si} className="flex flex-col gap-1.5">
              {s.heading && <h3 className="mt-1 text-[15px] font-extrabold">{s.heading}</h3>}
              <div data-para className="relative">
              <p className="text-[14.5px] leading-[1.75] text-[var(--ma-text-2)]">
                {parts.map((p, pi) => {
                  if (p.kind === 'text') return p.text;
                  const id = `${si}:${pi}`;
                  return (
                    <span
                      key={pi}
                      role="button"
                      tabIndex={0}
                      aria-expanded={active === id}
                      data-mark
                      onClick={(e: MouseEvent<HTMLElement>) => toggle(id, e.currentTarget)}
                      onKeyDown={onKey(id)}
                      className={cn('cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-btn)]', MARK_STYLE[p.kind], active === id && 'ring-2 ring-[var(--ma-btn)]')}
                    >
                      {p.text}
                      {p.kind === 'grammar' && (
                        <sup className="ml-0.5 inline-flex size-[14px] items-center justify-center rounded-full bg-[var(--ma-warn)] align-super text-[9px] font-extrabold leading-none text-white">{p.n}</sup>
                      )}
                    </span>
                  );
                })}
              </p>
              {open && pos && (
                <div
                  data-pop
                  role="status"
                  style={{ top: pos.top }}
                  className="absolute inset-x-0 z-20 rounded-xl bg-[var(--ma-surface)] px-3 py-2.5 text-[var(--ma-text-2)] shadow-[0_10px_30px_rgba(17,24,39,.28)] ring-[1.5px] ring-[var(--ma-btn)]"
                >
                  <span aria-hidden style={{ left: pos.arrow - 6 }} className="absolute -top-[7px] size-3 rotate-45 rounded-[2px] bg-[var(--ma-surface)] [border-left:1.5px_solid_var(--ma-btn)] [border-top:1.5px_solid_var(--ma-btn)]" />
                  <Detail mark={open.p as Mark} topic={topic} article={article} />
                </div>
              )}
              </div>
            </section>
          );
        })}
      </article>

      {article.grammar.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label>GRAMMAR IN THIS ARTICLE</Label>
          {article.grammar.map((g, i) => (
            <div key={i} className="flex gap-3 rounded-2xl border-[1.5px] border-[var(--ma-line)] bg-[var(--ma-surface)] p-3.5">
              <span aria-hidden className="mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-full bg-[var(--ma-warn)] text-[12px] font-extrabold text-white">{i + 1}</span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="text-[15px] font-extrabold">{g.name}</div>
                <GrammarBody g={g} here={grammarSentence(article, i + 1)} />
              </div>
            </div>
          ))}
        </div>
      )}

      {article.collocations.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label>USEFUL COLLOCATIONS</Label>
          <ul className="flex flex-col gap-2">
            {article.collocations.map((c, i) => (
              <li key={i} className="flex flex-col gap-1 rounded-2xl border-[1.5px] border-[var(--ma-line)] bg-[var(--ma-surface)] px-3.5 py-3">
                <div className="flex flex-wrap items-center gap-2 text-[15px] font-extrabold"><span className={MARK_STYLE.colloc}>{c.phrase}</span>{c.cefr && <CefrBadge level={c.cefr} />}</div>
                <div className="text-[13.5px] leading-normal text-[var(--ma-text-2)]">{c.meaning}</div>
                {c.example && <div className="text-[13px] italic leading-normal text-[var(--ma-muted)]">“{c.example}”</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col items-start gap-1.5">
        <Chip>PDF</Chip>
        <p className="text-[13px] leading-normal text-[var(--ma-muted)]">The PDF has the article, the grammar and collocations, and every topic word with its meaning and example.</p>
      </div>
      {error && <p role="alert" className="text-[13px] text-[var(--ma-err-text)]">{error}</p>}

      <div className="fixed inset-x-0 bottom-0 z-10 bg-[linear-gradient(to_top,var(--ma-bg)_70%,transparent)] pb-[var(--tg-bottom,0px)]">
        <div className="mx-auto w-full max-w-[480px] px-[18px] pt-3.5 pb-[18px]">
          <PrimaryButton shadow loading={sending} onClick={send}>
            <Send className="size-[18px]" aria-hidden />
            {sending ? 'Making the PDF…' : inTelegram() ? 'Send PDF to Telegram' : 'Download PDF'}
          </PrimaryButton>
        </div>
      </div>
    </>
  );
}
