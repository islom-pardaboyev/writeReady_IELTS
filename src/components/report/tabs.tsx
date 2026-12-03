import { useState } from 'react';
import type { EnhancedFeedbackResult, GrammarPoint, OwnVoiceTip, ReadabilityTip } from '../../types';
import { looseText } from '../../lib/feedbackResult';
import { CARD, INK_BTN, LABEL, SectionHead, SegmentedPick, TextLink } from './ui';
import {
  CRITERION_KEYS, asSentences, criterionName, diffHunks, findSentence, paragraphsOf, shortBand, signedBand, wordCount,
  type ReportSentence,
} from './model';
import type { ResultCompare } from './ScoreCard';

const ROW = 'border-t border-ds-border-soft pt-4';

// ── 2. Band scores ────────────────────────────────────────────────────────────

export function BandScoresTab({ feedback, task1, target, compare }: {
  feedback: EnhancedFeedbackResult;
  task1: boolean;
  target: number;
  compare: ResultCompare | null;
}) {
  return (
    <div id="fr-panel-criteria" role="tabpanel" aria-labelledby="fr-tab-criteria" className="flex flex-col gap-4">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-4">
        {CRITERION_KEYS.map((k) => {
          const cat = feedback.feedback?.[k] ?? { strengths: [], issues: [] };
          const band = feedback.scores[k];
          const delta = compare?.criteria[k];
          return (
            <div key={k} className={`${CARD} flex flex-col gap-3 p-5`}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="m-0 font-display text-[16px] font-bold text-ds-ink">{criterionName(k, task1)}</h3>
                <span className="flex items-baseline gap-2">
                  {typeof delta === 'number' && Math.abs(delta) >= 0.01 && (
                    <span className={`font-mono text-[12px] ${delta > 0 ? 'text-ds-success-text' : 'text-ds-danger-text'}`} title={`Since your last ${compare?.task}`}>
                      {signedBand(delta)}
                    </span>
                  )}
                  <span className="font-mono text-[20px] font-semibold text-ds-ink">{band.toFixed(1)}</span>
                </span>
              </div>
              {cat.strengths.length > 0 && (
                <div className="text-[14px] leading-[1.55] text-ds-ink-2">
                  <strong className="text-ds-success-text">Working well:</strong> {asSentences(cat.strengths)}
                </div>
              )}
              {cat.issues.length > 0 && (
                <div className="text-[14px] leading-[1.55] text-ds-ink-2">
                  <strong className="text-ds-primary-deep">For Band {shortBand(Math.max(target, Math.min(9, band + 0.5)))}:</strong> {asSentences(cat.issues)}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {feedback.bandGapAnalysis && (
        <div className={`${CARD} flex flex-col gap-2 p-5`}>
          <h3 className="m-0 font-display text-[16px] font-bold text-ds-ink">How to reach Band {shortBand(target)}</h3>
          <p className="m-0 max-w-[80ch] text-pretty text-[14px] leading-[1.6] text-ds-ink-2">{feedback.bandGapAnalysis}</p>
        </div>
      )}
    </div>
  );
}

// ── 3. Readability ────────────────────────────────────────────────────────────

function StatTile({ label, value, unit, note, good }: { label: string; value: string; unit: string; note: string; good: boolean }) {
  return (
    <div className={`${CARD} flex flex-col gap-1 p-5`}>
      <span className="text-[13px] text-ds-muted">{label}</span>
      <span className="font-mono text-[26px] font-semibold text-ds-ink">
        {value} <span className="text-[14px] text-ds-faint">{unit}</span>
      </span>
      <span className={`text-[13px] ${good ? 'text-ds-success-text' : 'text-ds-warning-text'}`}>{note}</span>
    </div>
  );
}

export function ReadabilityTab({ stats, hardCount, tips, summary, ownVoice, sentences, onShow }: {
  stats: { avg: number; max: number; count: number };
  hardCount: number;
  tips: ReadabilityTip[];
  summary: string;
  ownVoice: OwnVoiceTip[];
  sentences: ReportSentence[];
  onShow: (i: number) => void;
}) {
  const loose = sentences.map((s) => looseText(s.text));
  const avgOk = stats.avg >= 15 && stats.avg <= 22;
  const avgNote = avgOk ? 'Good — aim for 15–22' : stats.avg > 22 ? 'Long — aim for 15–22' : 'Short — aim for 15–22';
  const longOk = stats.max <= 30;
  const hardOk = stats.count === 0 || hardCount / stats.count <= 0.2;
  const rows = tips.filter((t) => t.clearer);
  return (
    <div id="fr-panel-read" role="tabpanel" aria-labelledby="fr-tab-read" className="flex flex-col gap-4">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-4">
        <StatTile label="Average sentence" value={stats.avg.toFixed(1)} unit="words" note={avgNote} good={avgOk} />
        <StatTile label="Longest sentence" value={String(stats.max)} unit="words" note={longOk ? 'Good length' : 'Too long — split it'} good={longOk} />
        <StatTile
          label="Hard to read"
          value={String(hardCount)}
          unit={`of ${stats.count} sentences`}
          note={hardOk ? 'Overall easy to follow' : 'Several to simplify'}
          good={hardOk}
        />
      </div>

      <div className={`${CARD} flex flex-col gap-4 p-6`}>
        <SectionHead
          title="Sentences to simplify"
          sub={summary || 'These sentences are long or repeat an idea. Here is a clearer version of each.'}
        />
        {rows.length === 0 ? (
          <p className={`${ROW} m-0 text-[14px] text-ds-muted`}>Nothing to simplify: your sentences are easy to follow.</p>
        ) : (
          rows.map((r, k) => {
            const at = r.original ? findSentence(loose, r.original) : -1;
            return (
              <div key={k} className={`${ROW} grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-3`}>
                {r.original ? (
                  <div className="flex flex-col gap-1.5">
                    <span className={`${LABEL} text-ds-faint`}>You wrote · {wordCount(r.original)} words</span>
                    <span className="text-[15px] leading-[1.6] text-ds-ink-2">{r.original}</span>
                  </div>
                ) : null}
                <div className="flex flex-col gap-1.5 rounded-[10px] bg-ds-success-bg px-3.5 py-3">
                  <span className={`${LABEL} text-ds-success-text`}>Clearer · {wordCount(r.clearer)} words</span>
                  <span className="text-[15px] leading-[1.6] text-ds-ink">{r.clearer}</span>
                </div>
                <div className="col-span-full flex flex-wrap items-center gap-4">
                  <span className="flex-[1_1_240px] text-[14px] leading-[1.5] text-ds-muted">{r.problem}</span>
                  {at >= 0 && <TextLink onClick={() => onShow(sentences[at].i)} />}
                </div>
              </div>
            );
          })
        )}
      </div>

      {ownVoice.length > 0 && (
        <div className={`${CARD} flex flex-col gap-4 p-6`}>
          <SectionHead
            title="Make it sound like you"
            sub="Examiners reward ideas that are specific and personal. These passages could open any essay, so they earn less than they could."
          />
          {ownVoice.map((t, k) => {
            const at = t.quote ? findSentence(loose, t.quote) : -1;
            return (
              <div key={k} className={`${ROW} grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-3`}>
                {t.quote ? (
                  <div className="flex flex-col gap-1.5">
                    <span className={`${LABEL} text-ds-faint`}>You wrote · {t.signal}</span>
                    <span className="text-[15px] leading-[1.6] text-ds-ink-2">{t.quote}</span>
                  </div>
                ) : null}
                <div className="flex flex-col gap-1.5 rounded-[10px] bg-ds-primary-tint px-3.5 py-3">
                  <span className={`${LABEL} text-ds-primary-deep`}>More personal</span>
                  <span className="text-[15px] leading-[1.6] text-ds-ink">{t.makeItYours}</span>
                </div>
                <div className="col-span-full flex flex-wrap items-center gap-4">
                  <span className="flex-[1_1_240px] text-[14px] leading-[1.5] text-ds-muted">{t.why}</span>
                  {at >= 0 && <TextLink onClick={() => onShow(sentences[at].i)} />}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── 5. Grammar ────────────────────────────────────────────────────────────────

function Pairs({ g, added }: { g: GrammarPoint; added: boolean }) {
  const hunks = g.yours && g.example ? diffHunks(g.yours, g.example) : [];
  const short = hunks.length > 0 && hunks.length <= 3 && hunks.every((h) => wordCount(h.wrong) <= 8 && wordCount(h.right) <= 8);
  const wrongCls = added
    ? 'rounded-[6px] bg-ds-chip px-2 py-1 text-ds-ink-2'
    : 'rounded-[6px] bg-ds-danger-bg px-2 py-1 text-ds-danger-text line-through';
  const rightCls = 'rounded-[6px] bg-ds-success-bg px-2 py-1 font-semibold text-ds-success-text';
  if (short) {
    return (
      <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-2 text-[15px]">
        {hunks.map((h, k) => (
          <div key={k} className="flex flex-wrap items-center gap-2.5">
            {h.wrong && <span className={wrongCls}>{h.wrong}</span>}
            <span aria-hidden className="text-ds-faint">→</span>
            <span className="sr-only">becomes</span>
            <span className={rightCls}>{h.right}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-2 text-[15px] leading-[1.6]">
      {g.yours && <span className="text-ds-ink-2"><span className={`${LABEL} mr-2 text-ds-faint`}>You wrote</span>{g.yours}</span>}
      {g.example && <span className="rounded-[10px] bg-ds-success-bg px-3 py-2 text-ds-ink">{g.example}</span>}
    </div>
  );
}

export function GrammarTab({ grammar, summary, sentences, onShow }: {
  grammar: GrammarPoint[];
  summary: string;
  sentences: ReportSentence[];
  onShow: (i: number) => void;
}) {
  const loose = sentences.map((s) => looseText(s.text));
  const mistakes = grammar.filter((g) => g.kind !== 'add');
  const adds = grammar.filter((g) => g.kind === 'add');
  const hasKinds = grammar.some((g) => g.kind);
  const row = (g: GrammarPoint, k: number, added: boolean) => {
    const at = g.yours ? findSentence(loose, g.yours) : -1;
    return (
      <div key={k} className={`${ROW} flex flex-wrap items-center gap-x-5 gap-y-3`}>
        <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
          <span className="text-[15px] font-semibold text-ds-ink">{g.point}</span>
          {g.explanation && <span className="text-[14px] leading-[1.5] text-ds-muted">{g.explanation}</span>}
        </div>
        <Pairs g={g} added={added} />
        {at >= 0 && <TextLink onClick={() => onShow(sentences[at].i)} />}
      </div>
    );
  };
  const n = mistakes.length;
  return (
    <div id="fr-panel-grammar" role="tabpanel" aria-labelledby="fr-tab-grammar" className="flex flex-col gap-4">
      <div className={`${CARD} flex flex-col gap-4 p-6`}>
        <SectionHead
          title={n === 0 ? 'No grammar errors' : hasKinds ? `${n} grammar error${n === 1 ? '' : 's'}` : `${n} grammar point${n === 1 ? '' : 's'}`}
          sub={summary}
        />
        {n === 0 ? <p className={`${ROW} m-0 text-[14px] text-ds-muted`}>Nothing to fix here.</p> : mistakes.map((g, k) => row(g, k, false))}
      </div>
      {adds.length > 0 && (
        <div className={`${CARD} flex flex-col gap-4 p-6`}>
          <SectionHead
            title="Structures to add"
            sub="Structures your essay does not use yet. Using them well raises your grammar score."
          />
          {adds.map((g, k) => row(g, k, true))}
        </div>
      )}
    </div>
  );
}

// ── 7. Model essay ────────────────────────────────────────────────────────────

export function ModelTab({ sample, fixedEssay, fixCount }: { sample: string; fixedEssay: string; fixCount: number }) {
  const [mode, setMode] = useState<'model' | 'fixed'>('model');
  const [copied, setCopied] = useState(false);
  const paras = paragraphsOf(mode === 'model' ? sample : fixedEssay);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(paras.join('\n\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: nothing to confirm */
    }
  };
  return (
    <div id="fr-panel-model" role="tabpanel" aria-labelledby="fr-tab-model" className={`${CARD} flex flex-col gap-[18px] p-6`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1">
          <h2 className="m-0 font-display text-[18px] font-bold text-ds-ink">{mode === 'model' ? 'Band 8–9 model answer' : 'Your essay with all fixes'}</h2>
          <div className="text-[14px] text-ds-muted">
            {mode === 'model'
              ? 'The same question, written at a higher band. Compare how each point is expressed.'
              : `Your own essay with all ${fixCount} suggested fix${fixCount === 1 ? '' : 'es'} applied.`}
          </div>
        </div>
        <SegmentedPick
          label="Which essay"
          value={mode}
          onChange={(m) => { setMode(m); setCopied(false); }}
          options={[{ value: 'model', label: 'Band 8–9 model' }, { value: 'fixed', label: 'My essay, fixed' }]}
        />
      </div>
      {paras.length === 0 ? (
        <p className="m-0 text-[14px] text-ds-muted">The model answer is not available for this report.</p>
      ) : (
        <div className="flex max-w-[760px] flex-col gap-4 text-[17px] leading-[1.85] text-ds-ai-text">
          {paras.map((p, k) => <p key={k} className="m-0 text-pretty">{p}</p>)}
        </div>
      )}
      <div className="flex gap-2 border-t border-ds-border-soft pt-4">
        <button type="button" onClick={copy} disabled={paras.length === 0} className={`${INK_BTN} h-[38px] disabled:opacity-50`}>
          {copied ? 'Copied ✓' : 'Copy'}
        </button>
      </div>
    </div>
  );
}
