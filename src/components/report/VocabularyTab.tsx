import { useState, type CSSProperties } from 'react';
import type { TopicCollocation, VocabItem } from '../../types';
import { looseText } from '../../lib/feedbackResult';
import { CARD, FOCUS, SectionHead, TextLink } from './ui';
import { splitVocabEnglish, type Collocation, type ReportSentence, type Upgrade } from './model';

/** One word to learn: the word, its Uzbek meaning, the English meaning and the essay sentence, all visible. */
function LearnCard({ item, n, delay }: { item: VocabItem; n: number; delay: number }) {
  const [open, setOpen] = useState(false);
  const { meaning } = splitVocabEnglish(item.english ?? '');
  const example = item.exampleFromEssay?.trim() ?? '';
  // Long sentences start folded to two lines; the button shows the rest.
  const long = example.length > 110;
  return (
    <article
      className={`learn-card flex flex-col gap-2.5 rounded-[14px] border border-ds-border bg-ds-surface p-4 transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-ds-border-hover motion-reduce:transition-none motion-reduce:hover:translate-y-0`}
      style={{ '--delay': `${delay}ms` } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="m-0 font-display text-[17px] font-bold leading-snug text-ds-ink">{item.word}</h3>
        <span className="shrink-0 font-mono text-[11px] text-ds-faint">{String(n).padStart(2, '0')}</span>
      </div>
      <p className="m-0 text-[14px] font-semibold text-ds-primary-deep" lang="uz">{item.uzbek}</p>
      {meaning && <p className="m-0 text-[13px] leading-[1.5] text-ds-muted">{meaning}</p>}
      {example && (
        <figure className="m-0 mt-auto flex flex-col items-start gap-1 border-l-2 border-ds-primary-mid pl-3">
          <blockquote
            className={`m-0 text-[13px] italic leading-[1.55] text-ds-ink-2 ${open || !long ? '' : 'line-clamp-2'}`}
          >
            “{example}”
          </blockquote>
          {long && (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className={`cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-ds-primary-text hover:underline ${FOCUS}`}
            >
              {open ? 'Show less' : 'Show more'}
            </button>
          )}
        </figure>
      )}
    </article>
  );
}

export function VocabularyTab({ upgrades, collocations, vocab, topic, sentences, onShow }: {
  upgrades: Upgrade[];
  collocations: Collocation[];
  vocab: VocabItem[];
  topic: TopicCollocation[];
  sentences: ReportSentence[];
  onShow: (i: number) => void;
}) {
  const loose = sentences.map((s) => looseText(s.text));
  const sentenceOf = (u: Upgrade) => {
    const ctx = looseText(`${u.before}${u.hit}${u.after}`);
    const k = ctx ? loose.findIndex((l) => !!l && (l.includes(ctx) || ctx.includes(l))) : -1;
    return k >= 0 ? sentences[k].i : -1;
  };
  const nothing = upgrades.length === 0 && collocations.length === 0 && vocab.length === 0 && topic.length === 0;

  return (
    <div id="fr-panel-vocab" role="tabpanel" aria-labelledby="fr-tab-vocab" className="flex flex-col gap-7">
      {nothing && <p className={`${CARD} m-0 p-6 text-[14px] text-ds-muted`}>No vocabulary notes for this essay.</p>}

      {upgrades.length > 0 && (
        <section aria-labelledby="fr-upgrade" className="flex flex-col gap-3.5 rounded-[18px] bg-ds-warning-bg p-[22px]">
          <SectionHead id="fr-upgrade" title="Words to upgrade" sub="General words you repeat. Swap them for more precise ones." />
          <div className="rounded-[14px] bg-ds-surface px-[18px]">
            {upgrades.map((u, k) => {
              const at = sentenceOf(u);
              return (
                <div key={u.key} className={`flex flex-wrap gap-x-6 gap-y-2.5 py-4 ${k < upgrades.length - 1 ? 'border-b border-ds-border-soft' : ''}`}>
                  <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[17px] font-bold text-ds-ink">{u.word}</span>
                      <span className="font-mono text-[12px] text-ds-danger-text">×{u.count} in essay</span>
                    </div>
                    {u.hit && (
                      <div className="text-[14px] leading-[1.55] text-ds-muted">
                        {u.before}
                        <strong className="text-ds-ink underline decoration-ds-warning-icon decoration-2 underline-offset-[3px]">{u.hit}</strong>
                        {u.after}
                      </div>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-[1_1_240px] flex-col items-start gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {u.alts.map((a) => (
                        <span key={a} className="rounded-full bg-ds-success-bg px-2.5 py-[5px] text-[13px] font-semibold text-ds-success-text">{a}</span>
                      ))}
                    </div>
                    {u.example && <span className="text-[13px] leading-[1.5] text-ds-muted">Better: “{u.example}”</span>}
                    {at >= 0 && <TextLink onClick={() => onShow(at)} />}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {collocations.length > 0 && (
        <section aria-labelledby="fr-colloc" className={`${CARD} flex min-w-0 flex-col gap-4 p-6`}>
          <SectionHead id="fr-colloc" title="Stronger collocations" sub="Natural word partners raise your Lexical Resource score." />
          <div className="flex flex-col">
            {collocations.map((c, k) => (
              <div key={k} className="grid grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] items-center gap-3 border-t border-ds-border-soft py-3">
                <span className="text-[15px] text-ds-danger-text line-through decoration-ds-danger-text/40">{c.weak}</span>
                <span aria-hidden className="text-center text-ds-faint">→</span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-[15px] font-semibold text-ds-success-text"><span className="sr-only">Better: </span>{c.strong}</span>
                  {c.uz && <span className="text-[13px] text-ds-subtle" lang="uz">{c.uz}</span>}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {vocab.length > 0 && (
        <section aria-labelledby="fr-learn" className="flex flex-col gap-4">
          <SectionHead id="fr-learn" title="Words to learn" sub="Each word with its Uzbek meaning, and the sentence it comes from in your essay." />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3">
            {vocab.map((v, i) => (
              <LearnCard key={i} item={v} n={i + 1} delay={i * 70} />
            ))}
          </div>
        </section>
      )}

      {topic.length > 0 && (
        <section aria-labelledby="fr-topic" className="flex flex-col gap-4">
          <SectionHead id="fr-topic" title="Topic collocations" sub="Precise, natural phrases for this topic. Examiners reward them." />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3">
            {topic.map((t, k) => (
              <div key={k} className="flex flex-col gap-1.5 rounded-[14px] border border-ds-border bg-ds-surface p-4">
                <span className="text-[16px] font-bold text-ds-ink">{t.collocation}</span>
                <span className="text-[14px] font-semibold text-ds-primary-deep" lang="uz">{t.uzbek}</span>
                <span className="text-[13px] text-ds-muted">{t.english}</span>
                {t.example && <span className="mt-1 rounded-[8px] bg-ds-panel px-2.5 py-2 text-[13px] leading-[1.5] text-ds-ink-2">“{t.example}”</span>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
