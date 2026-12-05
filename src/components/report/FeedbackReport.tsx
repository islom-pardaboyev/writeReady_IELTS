import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { EnhancedFeedbackResult } from '../../types';
import { bandLabel } from '@shared/bandScore';
import { isEditableTarget } from '../../lib/shortcuts';
import { sendReport } from '../../lib/report';
import { FOCUS } from './ui';
import {
  CRITERION_KEYS, biggestWin, buildCollocations, buildNextSteps, buildQuiz, buildSentences, criterionName,
  essayParagraphs, essayWithFixes, sentenceStats, targetBand, useUpgrades, wordCount,
  type EssayFilter, type NextStep,
} from './model';
import { NextSteps, ScoreCard, type ResultCompare } from './ScoreCard';
import { EssayTab } from './EssayTab';
import { BandScoresTab, GrammarTab, ModelTab, ReadabilityTab } from './tabs';
import { VocabularyTab } from './VocabularyTab';
import { SpellingTab } from './SpellingTab';
import { useSpelling } from './spelling';
import { PracticeTab, type PracticeWord, type WordCheck } from './PracticeTab';

// The finished feedback report, built from design_handoff_feedback_report:
// score card and next steps, eight tabs in three numbered groups, a dark
// "What's next?" band and a helpfulness vote.

export type TabId = 'essay' | 'criteria' | 'read' | 'vocab' | 'grammar' | 'spelling' | 'model' | 'practice';

const TABS: { id: TabId; label: string; hint: string }[] = [
  { id: 'essay', label: 'My essay', hint: 'Sentence by sentence' },
  { id: 'criteria', label: 'Band scores', hint: 'The 4 IELTS criteria' },
  { id: 'read', label: 'Readability', hint: 'Long sentences' },
  { id: 'vocab', label: 'Vocabulary', hint: 'Better words' },
  { id: 'grammar', label: 'Grammar', hint: 'Errors + rules' },
  { id: 'spelling', label: 'Spelling', hint: 'Typos' },
  { id: 'model', label: 'Model essay', hint: 'Band 8–9 version' },
  { id: 'practice', label: 'Practice', hint: 'Quiz + new words' },
];

const GROUPS: { label: string; tabs: TabId[] }[] = [
  { label: 'Understand', tabs: ['essay', 'criteria', 'read'] },
  { label: 'Fix', tabs: ['vocab', 'grammar', 'spelling'] },
  { label: 'Improve', tabs: ['model', 'practice'] },
];

/** What the student did in this report, kept on this device so a reload keeps it. */
interface Saved {
  applied: number[];
  answers: Record<number, number>;
  sent: Record<number, string>;
  checks: Record<number, WordCheck>;
}

function loadSaved(key: string): Saved {
  const empty: Saved = { applied: [], answers: {}, sent: {}, checks: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Saved> | null;
    return raw ? { ...empty, ...raw } : empty;
  } catch {
    return empty;
  }
}

/** Every content word of the target, by its first letters, so "funds" counts for "fund". */
function usesWord(sentence: string, word: string): boolean {
  const text = sentence.toLowerCase();
  const stop = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'with', 'by', 'at']);
  const parts = word.toLowerCase().split(/[\s-]+/).filter((w) => w && !stop.has(w));
  if (parts.length === 0) return text.includes(word.toLowerCase());
  return parts.every((w) => text.includes(w.length > 4 ? w.slice(0, 4) : w));
}

function Vote({ id }: { id: string }) {
  const key = `rated:${id}`;
  const [vote, setVote] = useState<string | null>(() => {
    try { return sessionStorage.getItem(key); } catch { return null; }
  });
  const cast = (rating: 'up' | 'down') => {
    void sendReport({ type: 'rating', rating });
    try { sessionStorage.setItem(key, '1'); } catch { /* private window: just for this visit */ }
    setVote('1');
  };
  const btn = `h-[34px] cursor-pointer rounded-full border border-ds-input-border bg-ds-surface px-3.5 font-[inherit] text-[14px] text-ds-ink-2 transition-colors ${FOCUS}`;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 text-[14px] text-ds-muted" role="status">
      <span>{vote ? 'Thanks. Your answer helps us improve the reports.' : 'Was this report helpful?'}</span>
      {!vote && (
        <div className="flex gap-2">
          <button type="button" onClick={() => cast('up')} className={`${btn} hover:border-ds-success hover:text-ds-success-text`}>Yes</button>
          <button type="button" onClick={() => cast('down')} className={`${btn} hover:border-ds-danger hover:text-ds-danger-text`}>Not really</button>
        </div>
      )}
    </div>
  );
}

export function FeedbackReport({
  feedback, essay, question, task1, fixesKey, stateKey, compare, ratingId, freeCard, notices, onCheckWord, canCheckWords = true, sample,
}: {
  feedback: EnhancedFeedbackResult;
  essay: string;
  question: string;
  task1: boolean;
  /** localStorage key of the next-step ticks (shared with the loader's checklist). */
  fixesKey: string;
  /** localStorage key of everything else the student did in this report. */
  stateKey: string;
  compare: ResultCompare | null;
  ratingId: string;
  /** On a score-only report, shown where the next steps would be. */
  freeCard?: ReactNode;
  /** Shown between the score row and the tabs. */
  notices?: ReactNode;
  onCheckWord: (word: string, sentence: string, example: string) => Promise<WordCheck>;
  /** False locks "Check with AI" in the Practice tab. */
  canCheckWords?: boolean;
  /** The public example report: no spelling check over the network, no helpfulness vote. */
  sample?: boolean;
}) {
  const locked = !!feedback.limited;
  const target = targetBand(feedback.scores.overall);

  // ── What the report holds ──
  const sentences = useMemo(
    () => buildSentences(feedback.sentenceAnalysis ?? [], feedback.readability?.tips ?? [], essay),
    [feedback, essay],
  );
  const paragraphs = useMemo(() => essayParagraphs(essay, sentences), [essay, sentences]);
  const issues = useMemo(() => sentences.filter((s) => s.isIssue), [sentences]);
  const steps = useMemo(() => buildNextSteps(feedback.priorityFixes ?? [], sentences, task1), [feedback, sentences, task1]);
  const collocations = useMemo(() => buildCollocations(feedback.vocabulary ?? []), [feedback]);
  const quiz = useMemo(() => buildQuiz(feedback.grammar ?? [], collocations, feedback.vocabulary ?? []), [feedback, collocations]);
  const upgrades = useUpgrades(essay, question);
  const words: PracticeWord[] = useMemo(
    () => (feedback.vocabulary ?? []).slice(0, 5).map((v) => ({ word: v.word, uz: v.uzbek, example: v.exampleFromEssay })),
    [feedback],
  );
  const stats = useMemo(() => sentenceStats(sentences, essay), [sentences, essay]);
  const hardCount = sentences.filter((s) => s.kinds.includes('read')).length;
  const readRows = (feedback.readability?.tips ?? []).filter((t) => t.clearer).length;
  const mistakes = (feedback.grammar ?? []).filter((g) => g.kind !== 'add').length;
  const spelling = useSpelling(sample ? '' : essay);

  // ── What the student does ──
  const [saved] = useState(() => loadSaved(stateKey));
  const [tab, setTab] = useState<TabId>('essay');
  const [sel, setSel] = useState<number | null>(() => issues[0]?.i ?? sentences[0]?.i ?? null);
  const [filter, setFilter] = useState<EssayFilter>('all');
  const [applied, setApplied] = useState<Set<number>>(() => new Set(saved.applied));
  const [copied, setCopied] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>(saved.answers);
  const [sent, setSent] = useState<Record<number, string>>(saved.sent);
  const [checks, setChecks] = useState<Record<number, WordCheck | null>>(saved.checks);
  const [ex, setEx] = useState<Record<number, boolean>>({});
  const copyTimer = useRef<number | undefined>(undefined);
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const keep: Record<number, WordCheck> = {};
    for (const [k, c] of Object.entries(checks)) if (c && !c.loading) keep[Number(k)] = c;
    try {
      localStorage.setItem(stateKey, JSON.stringify({ applied: [...applied], answers, sent, checks: keep } satisfies Saved));
    } catch { /* storage full or private window: it lasts for this visit */ }
  }, [stateKey, applied, answers, sent, checks]);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);


  // Spelling is checked the first time its tab opens.
  const { status: spellStatus, run: runSpelling, lang: spellLang } = spelling;
  useEffect(() => {
    if (tab === 'spelling' && spellStatus === 'idle') void runSpelling(spellLang);
  }, [tab, spellStatus, runSpelling, spellLang]);

  const listFor = (f: EssayFilter) =>
    f === 'good' ? sentences.filter((s) => !s.isIssue) : issues.filter((s) => f === 'all' || s.kinds.includes(f));

  const scrollToSentence = (i: number, focus = false) =>
    requestAnimationFrame(() => {
      const el = document.getElementById(`fr-s-${i}`);
      el?.scrollIntoView({ block: focus ? 'center' : 'nearest' });
      if (focus) el?.focus({ preventScroll: true });
    });

  const move = (d: 1 | -1) => {
    const list = listFor(filter).map((s) => s.i);
    if (!list.length) return;
    const pos = sel === null ? -1 : list.indexOf(sel);
    const n = pos === -1 ? (d > 0 ? 0 : list.length - 1) : (pos + d + list.length) % list.length;
    setSel(list[n]);
    scrollToSentence(list[n]);
  };

  const apply = (i: number | null) => {
    const s = i === null ? undefined : sentences.find((x) => x.i === i);
    if (!s || !s.isIssue || !s.fix || applied.has(s.i)) return;
    setApplied((prev) => new Set(prev).add(s.i));
    setCopied(false);
    move(1);
  };

  const pickFilter = (f: EssayFilter) => {
    setFilter(f);
    const first = listFor(f)[0];
    if (first) setSel(first.i);
  };

  const showInEssay = (i: number) => {
    setTab('essay');
    setFilter('all');
    setSel(i);
    scrollToSentence(i, true);
  };

  const showStep = (st: NextStep) => {
    if (st.at === null) {
      setTab('essay');
      tabsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } else {
      showInEssay(st.at);
    }
  };

  const goTab = (t: TabId) => {
    setTab(t);
    tabsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const copyImproved = async () => {
    try {
      await navigator.clipboard.writeText(essayWithFixes(essay, sentences, (i) => applied.has(i)));
      setCopied(true);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked: nothing to confirm */ }
  };

  const checkWord = async (i: number) => {
    const w = words[i];
    const text = (sent[i] ?? '').trim();
    const set = (r: WordCheck | null) => setChecks((c) => ({ ...c, [i]: r }));
    if (!w || !text) return;
    if (!usesWord(text, w.word)) return set({ ok: false, msg: `Include "${w.word}" in your sentence.` });
    if (wordCount(text) < 5) return set({ ok: false, msg: 'Write a full sentence of at least 5 words.' });
    set({ loading: true });
    set(await onCheckWord(w.word, text, w.example));
  };

  // Keys: 1 to 8 open the tabs; J / K move between issues and A applies a fix
  // on the essay tab. Never while typing or with a modifier held.
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if (locked || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || isEditableTarget(e.target)) return;
    if (/^[1-8]$/.test(e.key)) {
      const t = TABS[Number(e.key) - 1];
      if (t) { e.preventDefault(); setTab(t.id); }
      return;
    }
    if (tab !== 'essay') return;
    const k = e.key.toLowerCase();
    if (k === 'j') { e.preventDefault(); move(1); }
    else if (k === 'k') { e.preventDefault(); move(-1); }
    else if (k === 'a') { e.preventDefault(); apply(sel); }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // ── Labels ──
  const selected = sel === null ? undefined : sentences.find((s) => s.i === sel);
  const visible = listFor(filter);
  const pos = selected ? visible.findIndex((s) => s.i === selected.i) : -1;
  const position = !selected ? '' : selected.isIssue
    ? (pos > -1 && filter !== 'good' ? `Issue ${pos + 1} of ${visible.length}` : 'Issue')
    : (pos > -1 && filter === 'good' ? `Strength ${pos + 1} of ${visible.length}` : 'Strength');

  const badge: Record<TabId, number> = {
    essay: issues.length,
    criteria: 0,
    read: readRows,
    vocab: upgrades.length + collocations.length,
    grammar: mistakes,
    spelling: spelling.status === 'done' ? spelling.matches.length : 0,
    model: 0,
    practice: quiz.length + words.length,
  };
  const intro: Record<TabId, string> = {
    essay: 'Your essay with every problem marked. Click a sentence to see the fix.',
    criteria: `How you scored on each IELTS criterion and what to do for Band ${target % 1 ? target.toFixed(1) : target}.`,
    read: 'Sentences that are too long or unclear, with simpler versions.',
    vocab: 'Words you repeat, stronger collocations (with Uzbek meanings), words to learn and phrases for this topic.',
    grammar: 'Each grammar error with the rule behind it.',
    spelling: 'Misspelled and mixed-up words.',
    model: 'A Band 8–9 answer to the same question, plus your own essay with all fixes applied.',
    practice: 'A quick quiz on your mistakes, then write your own sentences with new words for the AI to check.',
  };
  const shown = TABS.find((t) => t.id === tab) ?? TABS[0];
  const gra = feedback.feedback?.grammaticalRangeAccuracy?.strengths?.[0]?.trim() ?? '';
  const grammarSummary = [gra && (/[.!?]$/.test(gra) ? gra : `${gra}.`), mistakes ? 'Fix these to make most sentences error-free.' : '']
    .filter(Boolean).join(' ');

  return (
    <>
      <div className="flex flex-wrap gap-5">
        <ScoreCard
          overall={feedback.scores.overall}
          descriptor={bandLabel(feedback.scores.overall)}
          target={target}
          compare={compare}
          win={biggestWin(feedback, task1, target)}
          onCriteria={locked ? undefined : () => goTab('criteria')}
          criteria={CRITERION_KEYS.map((k) => ({ key: k, name: criterionName(k, task1), band: feedback.scores[k] }))}
        />
        {locked ? freeCard : steps.length > 0 && <NextSteps steps={steps} storageKey={fixesKey} onShow={showStep} />}
      </div>

      {notices}

      <div ref={tabsRef} className="flex scroll-mt-20 flex-col gap-3">
        <div role="tablist" aria-label="Report sections" className="flex flex-wrap gap-x-4 gap-y-3">
          {GROUPS.map((g, gi) => {
            const tabs = TABS.filter((t) => g.tabs.includes(t.id));
            if (tabs.length === 0) return null;
            return (
              <div key={g.label} className="flex min-w-0 max-w-full flex-col gap-1.5">
                <div className="flex items-center gap-1.5 pl-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-ds-subtle">
                  <span aria-hidden className="inline-flex size-[18px] items-center justify-center rounded-full bg-ds-inverse text-[11px] text-ds-inverse-text">{gi + 1}</span>
                  {g.label}
                </div>
                <div className="flex flex-wrap gap-1 rounded-[12px] bg-ds-track p-1">
                  {tabs.map((t) => {
                    const on = !locked && shown.id === t.id;
                    const n = badge[t.id];
                    const key = TABS.indexOf(t) + 1;
                    return (
                      <button
                        key={t.id}
                        id={`fr-tab-${t.id}`}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        aria-controls={`fr-panel-${t.id}`}
                        disabled={locked}
                        title={locked ? 'Included in a paid plan' : `Key ${key}`}
                        onClick={() => setTab(t.id)}
                        className={`flex flex-col items-start gap-0.5 whitespace-nowrap rounded-[8px] border-0 px-3.5 py-2 text-left font-[inherit] transition-colors ${FOCUS} ${
                          locked ? 'cursor-not-allowed bg-transparent text-ds-muted opacity-50'
                          : on ? 'cursor-pointer bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]'
                          : 'cursor-pointer bg-transparent text-ds-muted hover:text-ds-ink'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 text-[14px] font-semibold">
                          {t.label}
                          {n > 0 && !locked && (
                            <span
                              className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[9px] px-[5px] font-mono text-[11px] font-semibold ${
                                on ? 'bg-ds-primary-soft text-ds-primary-deep' : 'bg-ds-badge text-ds-muted'
                              }`}
                            >
                              {n}
                            </span>
                          )}
                        </span>
                        <span className={`text-[12px] font-normal ${on ? 'text-ds-muted' : 'text-ds-faint'}`}>{t.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-baseline gap-2.5 pl-1 text-[14px] text-ds-muted">
          {locked ? (
            <span>These sections are included in a paid plan.</span>
          ) : (
            <>
              <strong className="text-ds-ink">{shown.label}:</strong>
              <span className="flex-[1_1_300px] text-pretty">{intro[shown.id]}</span>
            </>
          )}
        </div>
      </div>

      {!locked && shown.id === 'essay' && (
        <EssayTab
          sentences={sentences}
          paragraphs={paragraphs}
          sel={sel}
          filter={filter}
          applied={applied}
          position={position}
          copied={copied}
          onPick={setSel}
          onFilter={pickFilter}
          onMove={move}
          onApply={apply}
          onApplyAll={() => { setApplied(new Set(issues.filter((s) => s.fix).map((s) => s.i))); setCopied(false); }}
          onCopy={copyImproved}
        />
      )}
      {!locked && shown.id === 'criteria' && <BandScoresTab feedback={feedback} task1={task1} target={target} compare={compare} />}
      {!locked && shown.id === 'read' && (
        <ReadabilityTab
          stats={stats}
          hardCount={hardCount}
          tips={feedback.readability?.tips ?? []}
          summary={feedback.readability?.summary ?? ''}
          ownVoice={feedback.ownVoice ?? []}
          sentences={sentences}
          onShow={showInEssay}
        />
      )}
      {!locked && shown.id === 'vocab' && (
        <VocabularyTab
          upgrades={upgrades}
          collocations={collocations}
          vocab={feedback.vocabulary ?? []}
          topic={feedback.topicCollocations ?? []}
          sentences={sentences}
          onShow={showInEssay}
        />
      )}
      {!locked && shown.id === 'grammar' && (
        <GrammarTab grammar={feedback.grammar ?? []} summary={grammarSummary} sentences={sentences} onShow={showInEssay} />
      )}
      {!locked && shown.id === 'spelling' && <SpellingTab essay={essay} spelling={spelling} sentences={sentences} onShow={showInEssay} />}
      {!locked && shown.id === 'model' && (
        <ModelTab
          sample={feedback.sampleResponse ?? ''}
          fixedEssay={essayWithFixes(essay, sentences, () => true)}
          fixCount={issues.filter((s) => s.fix && s.at).length}
        />
      )}
      {!locked && shown.id === 'practice' && (
        <PracticeTab
          quiz={quiz}
          answers={answers}
          onAnswer={(q, o) => setAnswers((a) => ({ ...a, [q]: o }))}
          onResetQuiz={() => setAnswers({})}
          words={words}
          sent={sent}
          onSent={(i, v) => { setSent((s) => ({ ...s, [i]: v })); setChecks((c) => ({ ...c, [i]: null })); }}
          checks={checks}
          onCheck={(i) => void checkWord(i)}
          canCheck={canCheckWords}
          ex={ex}
          onToggleEx={(i) => setEx((e) => ({ ...e, [i]: !e[i] }))}
        />
      )}

      <section aria-labelledby="fr-next" className="flex flex-wrap items-center gap-5 rounded-[16px] bg-ds-cta p-6 text-white">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
          <h2 id="fr-next" className="m-0 font-display text-[20px] font-bold text-white">What&rsquo;s next?</h2>
          <div className="text-[14px] text-ds-cta-sub">
            {locked
              ? 'Write another essay, or get the full report with a paid plan.'
              : issues.length
                ? `Practise the ${issues.length} mistake${issues.length === 1 ? '' : 's'} from this essay, or write a new one.`
                : 'Write a new essay and use what you learned here.'}
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {locked ? (
            <Link to="/pricing" className={`inline-flex h-11 items-center rounded-[10px] bg-ds-lime px-[18px] text-[15px] font-bold text-[#14142b] no-underline hover:bg-ds-lime-hover hover:text-[#14142b] hover:no-underline ${FOCUS}`}>
              See plans
            </Link>
          ) : issues.length > 0 && (
            <button
              type="button"
              onClick={() => goTab('practice')}
              className={`h-11 cursor-pointer rounded-[10px] border-0 bg-ds-lime px-[18px] font-[inherit] text-[15px] font-bold text-[#14142b] transition-colors hover:bg-ds-lime-hover ${FOCUS}`}
            >
              Practise my mistakes
            </button>
          )}
          <Link
            to="/dashboard"
            className={`inline-flex h-11 items-center rounded-[10px] border border-ds-cta-border bg-transparent px-[18px] text-[15px] font-medium text-white no-underline transition-colors hover:bg-ds-cta-hover hover:text-white hover:no-underline ${FOCUS}`}
          >
            Try another question
          </Link>
        </div>
      </section>

      {!sample && <Vote id={ratingId} />}
    </>
  );
}
