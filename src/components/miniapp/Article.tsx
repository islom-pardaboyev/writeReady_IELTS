import { useState, type KeyboardEvent } from 'react';
import { Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { articleWords, grammarSentence, isForm, pieces, type Piece } from '@shared/vocab/article';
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
  word: 'rounded-[5px] bg-[var(--mx-tint)] px-1 font-bold text-[var(--mx-primary-text)]',
  colloc: 'underline decoration-[var(--mx-ok)] decoration-2 underline-offset-[3px]',
  grammar: 'rounded-[4px] bg-[var(--mx-warn-bg)] px-0.5',
};

/** What the card under a paragraph says about the mark that was tapped. */
function Detail({ mark, topic, article }: { mark: Mark; topic: TopicView; article: Article }) {
  if (mark.kind === 'word') {
    const w = topic.words.find((x) => isForm(mark.text, x.word));
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-[16px] font-extrabold">{w?.word ?? mark.text}</span>
          {w && <span className="mx-mono text-[11px] text-[var(--mx-subtle)]">{w.pos}</span>}
        </div>
        {w ? (
          <>
            <div className="text-[14px] leading-normal">{w.meaning}</div>
            {w.example && <div className="text-[13px] italic leading-normal text-[var(--mx-body-2)]"><Example text={w.example} /></div>}
          </>
        ) : <div className="text-[13px] text-[var(--mx-muted)]">A word of this topic.</div>}
      </div>
    );
  }
  if (mark.kind === 'colloc') {
    const c = article.collocations.find((x) => isForm(mark.text, x.phrase));
    return (
      <div className="flex flex-col gap-1.5">
        <div className="text-[16px] font-extrabold">{c?.phrase ?? mark.text}</div>
        <div className="text-[14px] leading-normal">{c ? c.meaning : 'A useful collocation: words that often go together.'}</div>
        {c?.example && <div className="text-[13px] italic leading-normal text-[var(--mx-body-2)]">“{c.example}”</div>}
      </div>
    );
  }
  const g = article.grammar[mark.n - 1];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-[16px] font-extrabold">{g?.name ?? 'Grammar'}</div>
      {g && <div className="mx-mono w-fit max-w-full rounded-lg bg-[var(--mx-tint-2)] px-2 py-1 text-[11.5px] text-[var(--mx-primary-text)]">{g.formula}</div>}
      {g && <div className="text-[14px] leading-normal">{g.explanation}</div>}
    </div>
  );
}

export function ArticleBody({ topic, article }: { topic: TopicView; article: Article }) {
  const [active, setActive] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const words = articleWords(article);
  const toggle = (id: string) => setActive((a) => (a === id ? null : id));
  const onKey = (id: string) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle(id);
    }
  };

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
      <div className="flex flex-wrap gap-2 text-[12px] font-semibold text-[var(--mx-muted)]">
        <span className="rounded-full bg-[var(--mx-badge)] px-2.5 py-1">{words} words</span>
        <span className="rounded-full bg-[var(--mx-badge)] px-2.5 py-1">{Math.max(1, Math.round(words / 200))} min read</span>
        <span className="rounded-full bg-[var(--mx-badge)] px-2.5 py-1">{topic.words.length} topic words</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] font-semibold text-[var(--mx-muted)]">
        <span className={cn('py-0.5', MARK_STYLE.word)}>topic word</span>
        <span className={cn('py-0.5', MARK_STYLE.colloc)}>collocation</span>
        <span className={cn('py-0.5', MARK_STYLE.grammar)}>grammar</span>
        <span className="text-[var(--mx-subtle)]">Tap one to learn it</span>
      </div>

      <article className="flex flex-col gap-3 rounded-[18px] border-[1.5px] border-[var(--mx-border)] bg-[var(--mx-card)] px-4 pt-4 pb-3.5">
        <h2 className="text-[19px] font-extrabold leading-snug tracking-[-.01em]">{article.title}</h2>
        {article.sections.map((s, si) => {
          const parts = pieces(s.text);
          const open = parts.map((p, pi) => ({ p, id: `${si}:${pi}` })).find((x) => x.id === active && x.p.kind !== 'text');
          return (
            <section key={si} className="flex flex-col gap-1.5">
              {s.heading && <h3 className="mt-1 text-[15px] font-extrabold">{s.heading}</h3>}
              <p className="text-[14.5px] leading-[1.75] text-[var(--mx-body-2)]">
                {parts.map((p, pi) => {
                  if (p.kind === 'text') return p.text;
                  const id = `${si}:${pi}`;
                  return (
                    <span
                      key={pi}
                      role="button"
                      tabIndex={0}
                      aria-expanded={active === id}
                      onClick={() => toggle(id)}
                      onKeyDown={onKey(id)}
                      className={cn('cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)]', MARK_STYLE[p.kind], active === id && 'ring-2 ring-[var(--mx-primary)]')}
                    >
                      {p.text}
                      {p.kind === 'grammar' && (
                        <sup className="ml-0.5 inline-flex size-[14px] items-center justify-center rounded-full bg-[var(--mx-warn)] align-super text-[9px] font-extrabold leading-none text-white">{p.n}</sup>
                      )}
                    </span>
                  );
                })}
              </p>
              {open && (
                <div role="status" className="rounded-xl bg-[var(--mx-tint-2)] px-3 py-2.5">
                  <Detail mark={open.p as Mark} topic={topic} article={article} />
                </div>
              )}
            </section>
          );
        })}
      </article>

      {article.grammar.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label>GRAMMAR IN THIS ARTICLE</Label>
          {article.grammar.map((g, i) => (
            <div key={i} className="flex gap-3 rounded-2xl border-[1.5px] border-[var(--mx-border)] bg-[var(--mx-card)] p-3.5">
              <span aria-hidden className="mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-full bg-[var(--mx-warn)] text-[12px] font-extrabold text-white">{i + 1}</span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="text-[15px] font-extrabold">{g.name}</div>
                <div className="mx-mono w-fit max-w-full rounded-lg bg-[var(--mx-tint-2)] px-2 py-1 text-[11.5px] text-[var(--mx-primary-text)]">{g.formula}</div>
                <div className="text-[13.5px] leading-normal text-[var(--mx-body-2)]">{g.explanation}</div>
                {grammarSentence(article, i + 1) && <div className="text-[13px] italic leading-normal">In the article: “{grammarSentence(article, i + 1)}”</div>}
                {g.example && <div className="text-[13px] italic leading-normal text-[var(--mx-muted)]">Another: “{g.example}”</div>}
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
              <li key={i} className="flex flex-col gap-1 rounded-2xl border-[1.5px] border-[var(--mx-border)] bg-[var(--mx-card)] px-3.5 py-3">
                <div className="text-[15px] font-extrabold"><span className={MARK_STYLE.colloc}>{c.phrase}</span></div>
                <div className="text-[13.5px] leading-normal text-[var(--mx-body-2)]">{c.meaning}</div>
                {c.example && <div className="text-[13px] italic leading-normal text-[var(--mx-muted)]">“{c.example}”</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col items-start gap-1.5">
        <Chip>PDF</Chip>
        <p className="text-[13px] leading-normal text-[var(--mx-muted)]">The PDF has the article, the grammar and collocations, and every topic word with its meaning and example.</p>
      </div>
      {error && <p role="alert" className="text-[13px] text-[var(--mx-err-text)]">{error}</p>}

      <div className="fixed inset-x-0 bottom-0 z-10 bg-[linear-gradient(to_top,var(--mx-page)_70%,transparent)] pb-[var(--tg-bottom,0px)]">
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
