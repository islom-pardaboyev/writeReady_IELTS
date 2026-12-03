import type { CSSProperties, KeyboardEvent } from 'react';
import { CARD, FOCUS, INK_BTN, LABEL, OUTLINE_BTN, SectionHead } from './ui';
import { KIND_LOOK, type EssayFilter, type EssayPiece, type IssueKind, type ReportSentence } from './model';

const CHIPS: { k: EssayFilter; label: string }[] = [
  { k: 'all', label: 'All issues' },
  { k: 'grammar', label: 'Grammar' },
  { k: 'word', label: 'Word choice' },
  { k: 'flow', label: 'Coherence' },
  { k: 'read', label: 'Hard to read' },
  { k: 'good', label: 'Strengths' },
];

/**
 * The essay with every sentence the report talks about marked, filter chips
 * above it, and a sticky panel beside it with the selected sentence, its
 * better version and why.
 */
export function EssayTab({
  sentences, paragraphs, sel, filter, applied, position, copied,
  onPick, onFilter, onMove, onApply, onApplyAll, onCopy,
  highlightStyle = 'Underline', showStrengths = true,
}: {
  sentences: ReportSentence[];
  paragraphs: EssayPiece[][];
  sel: number | null;
  filter: EssayFilter;
  applied: Set<number>;
  /** "Issue 2 of 9", "Issue" or "Strength". */
  position: string;
  copied: boolean;
  onPick: (i: number) => void;
  onFilter: (f: EssayFilter) => void;
  onMove: (d: 1 | -1) => void;
  onApply: (i: number) => void;
  onApplyAll: () => void;
  onCopy: () => void;
  highlightStyle?: 'Underline' | 'Background';
  showStrengths?: boolean;
}) {
  const byIndex = new Map(sentences.map((s) => [s.i, s]));
  const issues = sentences.filter((s) => s.isIssue);
  const fixable = issues.filter((s) => s.fix);
  const count = (k: EssayFilter) =>
    k === 'all' ? issues.length : k === 'good' ? sentences.filter((s) => !s.isIssue).length : sentences.filter((s) => s.kinds.includes(k as IssueKind)).length;
  const chips = CHIPS.filter((c) => c.k === 'all' || count(c.k) > 0);
  const s = sel === null ? undefined : byIndex.get(sel);

  const sentStyle = (x: ReportSentence): CSSProperties => {
    const look = KIND_LOOK[x.kinds[0]];
    const isSel = x.i === sel;
    const isGood = !x.isIssue;
    const base: CSSProperties = {
      cursor: 'pointer', borderRadius: 4, padding: '2px 1px', transition: 'background .15s, opacity .15s',
      boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone',
    };
    const matches = filter === 'all' ? true : filter === 'good' ? isGood : x.kinds.includes(filter);
    if (applied.has(x.i)) {
      return {
        ...base, background: isSel ? 'var(--ds-success-bg)' : 'transparent', textDecoration: 'underline',
        textDecorationColor: 'var(--ds-success)', textDecorationThickness: 2, textUnderlineOffset: 5, opacity: matches ? 1 : 0.4,
      };
    }
    if (!matches) return { ...base, opacity: 0.4 };
    if (isGood && !showStrengths && filter !== 'good') return { ...base, background: isSel ? 'var(--ds-chip)' : 'transparent' };
    if (isSel) return { ...base, background: look.bg, boxShadow: `0 0 0 2px ${look.line}` };
    if (isGood) return { ...base, textDecoration: 'underline dotted', textDecorationColor: 'var(--ds-success)', textUnderlineOffset: 5 };
    return highlightStyle === 'Background'
      ? { ...base, background: look.bg }
      : { ...base, textDecoration: 'underline', textDecorationColor: look.line, textDecorationThickness: 2, textUnderlineOffset: 5 };
  };

  const onSentenceKey = (e: KeyboardEvent, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick(i);
    }
  };

  return (
    <div id="fr-panel-essay" role="tabpanel" aria-labelledby="fr-tab-essay" className="flex flex-wrap items-start gap-5">
      <section className={`${CARD} flex min-w-0 flex-[999_1_520px] flex-col gap-[18px] p-6`}>
        <SectionHead title="Your essay" sub="Click any highlighted sentence to see how to improve it." />
        <div role="group" aria-label="Show issues" className="flex flex-wrap gap-2">
          {chips.map((c) => {
            const on = filter === c.k;
            return (
              <button
                key={c.k}
                type="button"
                aria-pressed={on}
                onClick={() => onFilter(c.k)}
                className={`flex h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 font-[inherit] text-[13px] font-medium transition-colors ${FOCUS} ${
                  on ? 'border-ds-inverse bg-ds-inverse text-ds-inverse-text' : 'border-ds-input-border bg-ds-surface text-ds-ink-2 hover:bg-ds-panel'
                }`}
              >
                {c.k !== 'all' && <span aria-hidden className="size-2 rounded-full" style={{ background: KIND_LOOK[c.k as IssueKind].line }} />}
                {c.label}
                <span className="font-mono text-[12px] opacity-70">{count(c.k)}</span>
              </button>
            );
          })}
        </div>

        {paragraphs.length === 0 ? (
          <p className="m-0 text-[14px] text-ds-muted">No essay text in this report.</p>
        ) : (
          <div className="flex flex-col gap-4 text-[17px] leading-[1.9] text-ds-ai-text">
            {paragraphs.map((p, pi) => (
              <p key={pi} className="m-0 text-pretty">
                {p.map((piece, k) => {
                  const x = piece.sentence === undefined ? undefined : byIndex.get(piece.sentence);
                  if (!x) return <span key={k}>{piece.text}</span>;
                  return (
                    <span
                      key={k}
                      id={`fr-s-${x.i}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={x.i === sel}
                      aria-label={`${x.isIssue ? x.kinds.map((t) => KIND_LOOK[t].label).join(', ') : 'Strength'}: ${x.text}`}
                      onClick={() => onPick(x.i)}
                      onKeyDown={(e) => onSentenceKey(e, x.i)}
                      className="scroll-mt-32 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-primary"
                      style={sentStyle(x)}
                    >
                      {applied.has(x.i) ? x.fix : piece.text}
                    </span>
                  );
                })}
              </p>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 border-t border-ds-border-soft pt-4">
          <span className="text-[14px] text-ds-muted" aria-live="polite">
            <strong className="text-ds-ink">{applied.size} of {fixable.length}</strong> fixes applied
          </span>
          <div className="ml-auto flex flex-wrap gap-2">
            <button type="button" onClick={onApplyAll} disabled={fixable.length === 0 || applied.size === fixable.length} className={`${OUTLINE_BTN} h-[38px]`}>
              Apply all fixes
            </button>
            <button type="button" onClick={onCopy} className={`${INK_BTN} h-[38px]`}>
              {copied ? 'Copied ✓' : 'Copy improved essay'}
            </button>
          </div>
        </div>
      </section>

      <aside aria-label="Selected sentence" className={`${CARD} sticky top-[76px] flex max-w-full min-w-0 flex-[1_1_340px] flex-col gap-4 p-[22px]`}>
        {!s ? (
          <p className="m-0 text-[14px] leading-[1.6] text-ds-muted">Click a sentence in your essay to see how to improve it.</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[13px] text-ds-muted" aria-live="polite">{position}</span>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => onMove(-1)} aria-label="Previous issue" className={`${OUTLINE_BTN} size-[34px] px-0 text-[15px]`}>↑</button>
                <button type="button" onClick={() => onMove(1)} aria-label="Next issue" className={`${OUTLINE_BTN} size-[34px] px-0 text-[15px]`}>↓</button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {s.kinds.map((k) => (
                <span key={k} className="rounded-[6px] px-2 py-1 text-[12px] font-semibold" style={{ background: KIND_LOOK[k].bg, color: KIND_LOOK[k].fg }}>
                  {KIND_LOOK[k].label}
                </span>
              ))}
            </div>
            <div className="flex flex-col gap-1.5">
              <div className={`${LABEL} text-ds-faint`}>You wrote</div>
              <div className="text-[15px] leading-[1.6] text-ds-ink-2">{s.text}</div>
            </div>
            {s.isIssue && s.fix && (
              <div className="flex flex-col gap-1.5 rounded-[10px] bg-ds-success-bg px-3.5 py-3">
                <div className={`${LABEL} text-ds-success-text`}>Better version</div>
                <div className="text-[15px] leading-[1.6] text-ds-ink">{s.fix}</div>
              </div>
            )}
            {s.why && (
              <div className="flex flex-col gap-1.5">
                <div className={`${LABEL} text-ds-faint`}>{s.isIssue ? 'Why' : 'What works'}</div>
                <div className="text-pretty text-[14px] leading-[1.6] text-ds-ink-2">{s.why}</div>
              </div>
            )}
            {s.isIssue && s.fix && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onApply(s.i)}
                  disabled={applied.has(s.i)}
                  className={`h-[42px] flex-1 cursor-pointer rounded-[10px] border-0 bg-ds-primary font-[inherit] text-[14px] font-semibold text-white transition-colors hover:bg-ds-primary-hover disabled:cursor-default disabled:hover:bg-ds-primary ${FOCUS}`}
                >
                  {applied.has(s.i) ? 'Applied ✓' : 'Use this fix'}
                </button>
                <button type="button" onClick={() => onMove(1)} className={`${OUTLINE_BTN} h-[42px] rounded-[10px] px-4`}>Skip</button>
              </div>
            )}
            <div className="hidden text-[12px] text-ds-faint sm:block">
              Tip: <span className="font-mono">J</span> / <span className="font-mono">K</span> to move, <span className="font-mono">A</span> to apply
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
