import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Tooltip } from 'radix-ui';
import { ArrowDown, ChevronRight, ExternalLink, FileText, PenLine } from 'lucide-react';
import { PageBanner } from '@/components/ui/PageBanner';
import { PROMPT_SOURCES } from '@/lib/promptSources';
import { layoutTask2 } from '@shared/questionLayout';
import {
  fmtBand, questionPath, taskLabel, titleCase, writeItPathFor,
  type PublicSample, type PublicVocab, type QuestionPageData, type QuestionSummary,
} from '@/lib/questionData';
import { useGlide } from '@/hooks/useMotion';
import { paragraphSegments, type EssaySegment } from '@/lib/essayHighlights';

/**
 * One question's public page: the question, its chart (Task 1), the outline,
 * the published sample answers, vocabulary with Uzbek, grammar highlights,
 * related questions and the question's source. Rendered to HTML at build time
 * and again by the app, from the same data, so it must stay free of browser
 * and Firebase calls.
 */

const MODE_NAMES: Record<string, string> = { mock: 'Mock exam', practice: 'Practice', quickwrite: 'Quick Write', relax: 'Relax' };

const WRITE_TONE = {
  ink: 'h-[40px] rounded-[10px] bg-ds-primary px-[16px] text-[14px] text-white hover:bg-ds-primary-hover hover:text-white focus-visible:ring-ds-primary',
  lime: 'h-[44px] rounded-[10px] bg-ds-lime px-[18px] text-[14px] text-[#14142B] hover:bg-ds-lime-hover hover:text-[#14142B] focus-visible:ring-white focus-visible:ring-offset-ds-hero',
};

function WriteButton({ data, className = '', tone = 'ink', label = 'Write your own' }: { data: QuestionPageData; className?: string; tone?: keyof typeof WRITE_TONE; label?: string }) {
  return (
    <Link
      to={writeItPathFor(data)}
      className={`inline-flex shrink-0 items-center justify-center gap-[6px] text-center font-bold no-underline transition-colors hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${WRITE_TONE[tone]} ${className}`}
    >
      <PenLine className="size-[18px] shrink-0" aria-hidden />
      {label}
    </Link>
  );
}

/** The colour fields, in the order numbered tiles and criteria take them. */
const TILE = ['bg-field-lilac text-field-ink', 'bg-field-mint text-field-ink', 'bg-field-amber text-field-ink'];

function Criteria({ sample, taskType }: { sample: PublicSample; taskType: QuestionPageData['taskType'] }) {
  if (!sample.criteria) return null;
  const c = sample.criteria;
  const items: [string, string, number][] = [
    [taskType === 'task1' ? 'TA' : 'TR', taskType === 'task1' ? 'Task Achievement' : 'Task Response', c.taskScore],
    ['CC', 'Coherence and Cohesion', c.cc],
    ['LR', 'Lexical Resource', c.lr],
    ['GRA', 'Grammatical Range and Accuracy', c.gra],
  ];
  return (
    <ul className="m-0 mb-[20px] grid list-none grid-cols-2 gap-[10px] p-0 sm:grid-cols-4" aria-label="Band for each criterion">
      {items.map(([short, long, band], i) => (
        <li key={short} title={long} className={`flex flex-col rounded-[18px] px-[14px] py-[12px] ${TILE[i % TILE.length]}`}>
          <span className="font-mono text-[28px] font-semibold leading-none tabular-nums">{fmtBand(band)}</span>
          <abbr title={long} className="mt-[6px] block text-[12px] font-semibold leading-[1.3] no-underline">{long}</abbr>
        </li>
      ))}
    </ul>
  );
}

/** A highlighted vocabulary word, with its meaning on hover or focus. */
function VocabMark({ segment }: { segment: Extract<EssaySegment, { type: 'vocab' }> }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <mark
          tabIndex={0}
          className="cursor-help rounded-[4px] bg-[#E6E3FF] px-[3px] py-px text-inherit outline-none focus-visible:ring-2 focus-visible:ring-ds-primary dark:bg-ds-primary/25"
        >
          {segment.text}
        </mark>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={6} collisionPadding={8} className="z-[300] max-w-[280px] rounded-[12px] bg-[#14142B] px-[16px] py-[12px] text-left text-white shadow-[var(--ds-shadow-panel)] dark:border dark:border-ds-border dark:bg-ds-raised">
          <p className="m-0 text-[14px] font-bold">
            {segment.text} <span lang="uz" className="ml-[6px] font-medium text-ds-lime">{segment.vocab.uz}</span>
          </p>
          <p className="m-0 mt-[4px] text-[13px] leading-[1.45] text-[#C9C9DB] dark:text-ds-muted">{segment.vocab.meaning}</p>
          <Tooltip.Arrow className="fill-[#14142B] dark:fill-ds-raised" width={10} height={5} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** A highlighted grammar structure, labelled Advanced, with the examiner's note on hover or focus. */
function GrammarMark({ segment }: { segment: Extract<EssaySegment, { type: 'grammar' }> }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <mark
          tabIndex={0}
          className="cursor-help rounded-[4px] bg-[#D4F5E6] px-[3px] py-px text-inherit outline-none focus-visible:ring-2 focus-visible:ring-ds-primary dark:bg-ds-success/20"
        >
          {segment.text}
        </mark>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={6} collisionPadding={8} className="z-[300] max-w-[300px] rounded-[12px] bg-[#14142B] px-[16px] py-[12px] text-left text-white shadow-[var(--ds-shadow-panel)] dark:border dark:border-ds-border dark:bg-ds-raised">
          <span className="text-[14px] font-bold">Advanced grammar</span>
          <p className="m-0 mt-[4px] text-[13px] leading-[1.45] text-[#C9C9DB] dark:text-ds-muted">{segment.note}</p>
          <Tooltip.Arrow className="fill-[#14142B] dark:fill-ds-raised" width={10} height={5} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function EssayParagraph({ segments }: { segments: EssaySegment[] }) {
  return (
    <p>
      {segments.map((seg, i) => {
        if (seg.type === 'vocab') return <VocabMark key={i} segment={seg} />;
        if (seg.type === 'grammar') return <GrammarMark key={i} segment={seg} />;
        return <span key={i}>{seg.text}</span>;
      })}
    </p>
  );
}

/** "Body 1: makes products seem desirable" -> its label and what the paragraph does. */
function splitOutline(line: string): { label: string; note: string } {
  const m = /^([^:]{2,30}):\s*(.+)$/.exec(line.trim());
  return m ? { label: m[1].trim(), note: m[2].trim() } : { label: '', note: line.trim() };
}

/**
 * What each paragraph of a Task 2 essay is for. When the outline has one line
 * per paragraph, its lines are the labels and notes. Otherwise only the
 * paragraphs that are plainly the first and the last are named, so a label is
 * never guessed for a paragraph the outline does not describe.
 */
function paragraphRoles(count: number, outline: string[] | undefined) {
  const mapped = !!outline && outline.length === count && outline.every((l) => splitOutline(l).label);
  const roles = Array.from({ length: count }, (_, i) => {
    if (mapped) return splitOutline(outline![i]);
    return { label: i === 0 ? 'Introduction' : i === count - 1 && count > 2 ? 'Conclusion' : 'Body', note: '' };
  });
  return { mapped, roles };
}

function SampleAnswer({
  sample, taskType, index, highlight, outline, onActiveStep,
}: {
  sample: PublicSample;
  taskType: QuestionPageData['taskType'];
  index: number;
  /** This sample's own vocabulary and grammar notes, marked inline when given. */
  highlight?: { vocabulary: PublicVocab[]; grammarHighlights: string[] };
  /** Task 2: the outline of the answer these notes belong to, to label each paragraph with. */
  outline?: string[];
  /** Task 2: told which outline step is in view, so the question card can follow the reader. */
  onActiveStep?: (step: number) => void;
}) {
  const student = sample.sourceType === 'student';
  const headingId = `sample-${index}`;
  // A long essay in full size reads as a wall of text on a phone; a touch
  // smaller keeps more of it on screen without feeling cramped on desktop.
  const long = sample.wordCount > 250;

  // Task 2 essays are shown paragraph by paragraph, each with its role in the essay.
  const essay = taskType === 'task2';
  const [plain, setPlain] = useState(false);
  const paragraphs = sample.sampleAnswer.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const { mapped, roles } = paragraphRoles(paragraphs.length, outline);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!essay || !mapped || plain || !onActiveStep || !listRef.current) return;
    const rows = Array.from(listRef.current.querySelectorAll<HTMLElement>('[data-para]'));
    const seen = new Set<number>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const i = Number((e.target as HTMLElement).dataset.para);
        if (e.isIntersecting) seen.add(i); else seen.delete(i);
      }
      if (seen.size) onActiveStep(Math.min(...seen));
    }, { rootMargin: '-25% 0px -55% 0px' });
    rows.forEach((r) => io.observe(r));
    return () => io.disconnect();
  }, [essay, mapped, plain, onActiveStep]);
  const segments = highlight ? paragraphSegments(sample.sampleAnswer, highlight.vocabulary, highlight.grammarHighlights) : null;
  return (
    <article aria-labelledby={headingId} className="rounded-[22px] border border-ds-border bg-ds-surface p-[28px] max-sm:p-[18px]">
      <header className="mb-[14px] flex flex-wrap items-center justify-between gap-[10px]">
        <div className="min-w-0">
          <h3 id={headingId} className="m-0 font-display text-[22px] font-extrabold tracking-[-0.025em] text-ds-ink">
            {student ? 'Student answer' : 'Model answer'} · Band {fmtBand(sample.band)}
          </h3>
          <p className="m-0 mt-[4px] text-[13px] leading-[1.5] text-ds-subtle">
            {student
              ? `Written by a WriteReady student${sample.mode && MODE_NAMES[sample.mode] ? ` in ${MODE_NAMES[sample.mode]}` : ''}, shared anonymously`
              : 'Written by WriteReady AI and reviewed by our team'}
            {' · '}
            <span className="font-mono tabular-nums">{sample.wordCount}</span> words
          </p>
        </div>
        {essay && paragraphs.length > 1 && (
          <div role="group" aria-label="Essay view" className="flex gap-[4px] rounded-[10px] bg-ds-chip p-[3px]">
            {[{ id: false, label: 'Annotated' }, { id: true, label: 'Plain' }].map((v) => (
              <button
                key={v.label}
                type="button"
                aria-pressed={plain === v.id}
                onClick={() => setPlain(v.id)}
                className={`h-[28px] cursor-pointer rounded-[8px] border-0 px-[10px] font-[inherit] text-[12px] font-semibold transition-colors focus-ring-ds ${
                  plain === v.id ? 'bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]' : 'bg-transparent text-ds-subtle hover:text-ds-ink'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
        {highlight && !plain && (
          <p className="m-0 flex flex-wrap items-center gap-x-[12px] gap-y-1 text-[12px] text-ds-muted">
            {highlight.vocabulary.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-[12px] rounded-[3px] bg-[#E6E3FF] dark:bg-ds-primary/25" /> Vocabulary
              </span>
            )}
            {highlight.grammarHighlights.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-[12px] rounded-[3px] bg-[#D4F5E6] dark:bg-ds-success/20" /> Grammar
              </span>
            )}
          </p>
        )}
      </header>
      <Criteria sample={sample} taskType={taskType} />
      {essay && paragraphs.length > 1 && !plain ? (
        <div ref={listRef} className={`leading-[1.75] text-ds-ai-text ${long ? 'text-[15px] sm:text-[16px]' : 'text-[16px]'}`}>
          {paragraphs.map((text, i) => (
            <div
              key={i}
              id={mapped && onActiveStep ? `para-${i}` : undefined}
              data-para={i}
              className="scroll-mt-24 border-t border-ds-border-soft py-[18px] first:border-t-0 first:pt-0 [&_p]:m-0"
            >
              <p className="!mb-[10px] flex flex-wrap items-center gap-[10px] leading-[1.4]">
                <span className={`inline-flex items-center gap-[6px] rounded-full px-[12px] py-[4px] text-[13px] font-bold ${TILE[i % TILE.length]}`}>
                  <span className="font-mono tabular-nums">{i + 1}</span> {roles[i].label}
                </span>
                {roles[i].note && <span className="hidden text-[13px] text-ds-subtle md:inline">{roles[i].note}</span>}
              </p>
              {segments ? <EssayParagraph segments={segments[i] ?? [{ type: 'text', text }]} /> : <p>{text}</p>}
            </div>
          ))}
        </div>
      ) : (
        <div className={`flex max-w-[70ch] flex-col gap-[14px] leading-[1.75] text-ds-ai-text [&_p]:m-0 ${long ? 'text-[15px] sm:text-[16px]' : 'text-[16px]'}`}>
          {highlight && !plain && segments
            ? segments.map((segs, i) => <EssayParagraph key={i} segments={segs} />)
            : paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        </div>
      )}
      {highlight && !plain && <p className="m-0 mt-[14px] text-[12px] text-ds-faint">Tap or hover a highlighted phrase to see its meaning in Uzbek.</p>}
    </article>
  );
}

/**
 * Vocabulary and grammar notes under the essay, in two tabs. Both panels are
 * always in the HTML (the inactive one is only hidden), so search engines read
 * every note and nothing depends on a click.
 */
function NotesTabs({ vocabulary, grammarHighlights }: { vocabulary: PublicVocab[]; grammarHighlights: string[] }) {
  const tabs = [
    ...(vocabulary.length > 0 ? [{ id: 'vocabulary', label: 'Vocabulary', count: vocabulary.length }] : []),
    ...(grammarHighlights.length > 0 ? [{ id: 'grammar', label: 'Grammar', count: grammarHighlights.length }] : []),
  ];
  const [active, setActive] = useState(tabs[0]?.id ?? 'vocabulary');
  const tabsRef = useGlide<HTMLDivElement>();
  if (!tabs.length) return null;
  return (
    <section aria-labelledby="notes-title" className="rounded-[22px] border border-ds-border bg-ds-surface p-[28px] max-sm:p-[18px]">
      <h2 id="notes-title" className="m-0 mb-[14px] font-display text-[22px] font-extrabold tracking-[-0.025em] text-ds-ink">Learn from this answer</h2>
      <div ref={tabsRef} role="tablist" aria-label="Notes on the answer" className="sweep-tabs flex w-max gap-[4px] rounded-[10px] bg-ds-chip p-[3px]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setActive(t.id)}
            className={`flex h-[36px] cursor-pointer items-center gap-[6px] rounded-[8px] border-0 px-[12px] font-[inherit] text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary ${
              active === t.id ? 'bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]' : 'bg-transparent text-ds-subtle hover:text-ds-ink'
            }`}
          >
            {t.label} <span className="tabular-nums">{t.count}</span>
          </button>
        ))}
      </div>

      {vocabulary.length > 0 && (
        <div role="tabpanel" id="panel-vocabulary" aria-labelledby="tab-vocabulary" hidden={active !== 'vocabulary'} className="mt-[14px]">
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-[10px] p-0">
            {vocabulary.map((v) => (
              <li key={v.word} className="rounded-[18px] bg-ds-panel p-[16px]">
                <p className="m-0 font-display text-[18px] font-extrabold tracking-[-0.02em] text-ds-ink">{v.word}</p>
                <p className="m-0 mt-[6px]" lang="uz">
                  <span className="inline-block rounded-full bg-field-mint px-[10px] py-[3px] text-[13px] font-semibold text-field-ink">{v.uz}</span>
                </p>
                <p className="m-0 mt-[6px] text-[13px] leading-[1.45] text-ds-muted">{v.meaning}</p>
                {v.example && (
                  <details className="group mt-2 text-[0.8125rem]">
                    <summary className="cursor-pointer list-none text-[12px] font-semibold text-ds-primary-text marker:hidden focus-ring-ds [&::-webkit-details-marker]:hidden">
                      Example <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
                    </summary>
                    <p className="m-0 mt-[4px] italic leading-[1.5] text-ds-muted">{v.example}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {grammarHighlights.length > 0 && (
        <div role="tabpanel" id="panel-grammar" aria-labelledby="tab-grammar" hidden={active !== 'grammar'} className="mt-[14px]">
          <ol className="m-0 list-none rounded-[12px] border border-ds-border-soft p-0 dark:border-ds-border">
            {grammarHighlights.map((g, i) => (
              <li key={i} className="grid grid-cols-[24px_1fr] gap-[10px] border-t border-ds-border-soft px-[14px] py-[12px] text-[14px] leading-[1.5] text-ds-ink first:border-t-0 dark:border-ds-border">
                <span aria-hidden className={`grid size-[24px] place-items-center rounded-[8px] font-mono text-[12px] font-semibold tabular-nums ${TILE[i % TILE.length]}`}>{i + 1}</span>
                <span>{g}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function RelatedList({ items }: { items: QuestionSummary[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-[12px] p-0">
      {items.map((q) => (
        <li key={`${q.taskType}/${q.slug}`}>
          <Link
            to={questionPath(q.taskType, q.slug)}
            className="flex h-full flex-col gap-[10px] rounded-[22px] border border-ds-border bg-ds-surface p-[20px] text-ds-ink no-underline transition-colors hover:border-ds-primary hover:text-ds-ink hover:no-underline focus-ring-ds"
          >
            <span className="flex justify-between gap-[8px] text-[12px]">
              <span className="min-w-0 truncate font-semibold text-ds-primary-text">{taskLabel(q.taskType)} · {q.taskType === 'task1' ? q.chartType ?? q.topic : q.essayType ?? q.topic}</span>
              <span className="shrink-0 font-mono font-semibold text-ds-success-text">Band {fmtBand(q.bestBand)}</span>
            </span>
            <span className="font-display text-[18px] font-extrabold tracking-[-0.02em]">{titleCase(q.title)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SourceCredit() {
  return (
    <p className="m-0 text-[12px] italic text-ds-faint">
      Question source:{' '}
      {PROMPT_SOURCES.map((s, i) => (
        <span key={s.name}>
          {i > 0 && ' / '}
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-ds-faint underline-offset-2 hover:text-ds-ink hover:underline">
            {s.name}
          </a>
        </span>
      ))}
    </p>
  );
}

export function QuestionView({ data }: { data: QuestionPageData }) {
  const task = taskLabel(data.taskType);
  const kind = data.taskType === 'task1' && data.chartType ? data.chartType : data.topic;
  const heading = titleCase(data.title);
  const hasNotes = data.vocabulary.length > 0 || data.grammarHighlights.length > 0;
  // The vocabulary and grammar notes are the reviewed AI answer's own (or the student's, when there is no AI one) — scripts/lib/questionSite.tsx.
  const notesSampleId = data.samples.find((s) => s.sourceType === 'ai')?.id ?? data.samples[0]?.id;
  const best = fmtBand(Math.max(...data.samples.map((s) => s.band)));
  const first = data.samples[0];
  const answers = data.samples.length > 1
    ? `${data.samples.length} answers`
    : `${first?.sourceType === 'student' ? 'Student' : 'Model'} answer, ${first?.wordCount ?? 0} words`;
  const [activeStep, setActiveStep] = useState(-1);
  const stepsMapped = data.taskType === 'task2' && data.samples.some((s) => s.id === notesSampleId && paragraphRoles(s.sampleAnswer.split(/\n+/).filter((x) => x.trim()).length, data.outline).mapped);
  const metaBits = [`IELTS Writing ${task}`, kind, ...(kind !== data.topic ? [data.topic] : [])];
  return (
    <div className="min-h-screen bg-ds-bg px-4 pb-[48px] pt-[24px] leading-[normal] text-ds-ink sm:px-[32px] sm:pt-[28px]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[20px]">
        <nav aria-label="Breadcrumb" className="text-[13px] text-ds-subtle">
          <ol className="m-0 flex list-none flex-wrap items-center gap-[6px] p-0">
            <li><Link to="/questions" className="text-ds-subtle no-underline hover:text-ds-ink hover:underline">Sample answers</Link></li>
            <li aria-hidden><ChevronRight className="size-[16px]" /></li>
            <li><Link to={`/questions?task=${data.taskType}`} className="text-ds-subtle no-underline hover:text-ds-ink hover:underline">{task}</Link></li>
          </ol>
        </nav>

        <PageBanner
          tone="lilac"
          art="/people/words.svg"
          title={
            <>
              {/* "Band 8 sample answer" stays in the heading for search, read out but not shown: the band is in the row below. */}
              {heading}<span className="sr-only">: Band {best} sample answer</span>
            </>
          }
          actions={<WriteButton data={data} />}
        >
          <p className="m-0 flex flex-wrap items-center gap-[8px] text-[13px] font-semibold">
            <span className="rounded-full bg-white px-[12px] py-[4px] font-mono tabular-nums text-[#14132b]">Band {best}</span>
            {[...metaBits, answers].map((b) => (
              <span key={b} className="rounded-full border border-current/25 px-[12px] py-[3px]">{b}</span>
            ))}
          </p>
        </PageBanner>

        {/* The question stays in view beside the answer on wide screens, so a student can check the chart against the essay. */}
        <div className="flex flex-wrap items-start gap-[20px]">
          <section
            aria-labelledby="question-title"
            className="flex min-w-0 flex-[1_1_380px] flex-col gap-[18px] rounded-[22px] border border-ds-border bg-ds-surface p-[24px] max-sm:p-[18px] lg:sticky lg:top-[calc(var(--sticky-top,0px)+20px)] lg:max-h-[calc(100vh-var(--sticky-top,0px)-40px)] lg:overflow-y-auto"
          >
            <h2 id="question-title" className="m-0 font-display text-[22px] font-extrabold tracking-[-0.025em]">The question</h2>
            <div className="flex shrink-0 flex-col gap-[10px] rounded-[18px] bg-field-amber p-[18px] text-[16px] font-semibold leading-[1.55] text-field-ink [&_p]:m-0">
              {(data.taskType === 'task2' ? layoutTask2(data.questionText) : data.questionText).split(/\n+/).filter((p) => p.trim()).map((p, i) => <p key={i}>{p.trim()}</p>)}
            </div>
            {data.image && data.image.kind === 'image' && (
              <figure className="m-0">
                {/* The chart is the page's main content: it loads at once, never lazily, with its size set so nothing jumps. Tapping opens it full size. */}
                <a href={data.image.src} target="_blank" rel="noopener" className="block overflow-hidden rounded-[12px] border border-ds-border-soft bg-white focus-ring-ds">
                  <img
                    src={data.image.src}
                    alt={data.image.alt}
                    width={data.image.width}
                    height={data.image.height}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    className="block h-auto w-full"
                  />
                </a>
                <figcaption className="mt-[8px] flex items-center gap-[6px] text-[12px] text-ds-faint">
                  <ExternalLink className="size-[14px]" aria-hidden /> Tap the chart to open it full size.
                </figcaption>
              </figure>
            )}
            {data.image && data.image.kind === 'pdf' && (
              <a
                href={data.image.src}
                target="_blank"
                rel="noopener"
                className="inline-flex w-max items-center gap-[8px] rounded-[10px] border border-ds-border bg-ds-panel px-[14px] py-[10px] text-[14px] font-semibold text-ds-ink no-underline hover:border-ds-border-hover hover:text-ds-ink hover:no-underline"
              >
                <FileText className="size-[16px] text-ds-primary-text" aria-hidden /> Open the chart (PDF)
                <span className="sr-only">: {data.image.alt}</span>
              </a>
            )}
            {data.outline.length > 0 && (
              <div className="mt-[4px]">
                <h2 id="outline-title" className="m-0 font-display text-[18px] font-extrabold tracking-[-0.02em]">How the answer is built</h2>
                <ol className="m-0 mt-[10px] flex list-none flex-col gap-[2px] p-0">
                  {data.outline.map((line, i) => {
                    const { label, note } = splitOutline(line);
                    const on = stepsMapped && activeStep === i;
                    const body = (
                      <>
                        <span aria-hidden className={`flex size-[28px] shrink-0 items-center justify-center rounded-[9px] font-mono text-[13px] font-semibold tabular-nums ${on ? 'bg-ds-primary text-white' : TILE[i % TILE.length]}`}>{i + 1}</span>
                        <span>
                          {label && <b className="text-ds-ink">{label}</b>} <span className="text-ds-muted">{note}</span>
                        </span>
                      </>
                    );
                    const cls = `flex items-start gap-[10px] rounded-[10px] px-[6px] py-[5px] text-[14px] leading-[1.45] transition-colors ${on ? 'bg-ds-primary-tint' : ''}`;
                    return (
                      <li key={i}>
                        {stepsMapped && data.taskType === 'task2' ? (
                          <a href={`#para-${i}`} aria-current={on ? 'step' : undefined} className={`${cls} no-underline hover:bg-ds-nav-hover hover:no-underline`}>{body}</a>
                        ) : (
                          <div className={cls}>{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
            {hasNotes && (
              <a href="#notes-title" className="inline-flex w-max items-center gap-[4px] text-[13px] font-semibold text-ds-primary-text no-underline hover:underline lg:hidden">
                <ArrowDown className="size-[14px]" aria-hidden /> Jump to the notes
              </a>
            )}
          </section>

          <section aria-labelledby="samples-title" className="flex min-w-0 flex-[1.4_1_460px] flex-col gap-[20px]">
            <h2 id="samples-title" className="sr-only">{data.samples.length > 1 ? 'Sample answers' : 'Sample answer'}</h2>
            <Tooltip.Provider delayDuration={150}>
              {data.samples.map((s, i) => (
                <SampleAnswer
                  key={s.id}
                  sample={s}
                  taskType={data.taskType}
                  index={i}
                  highlight={hasNotes && s.id === notesSampleId ? { vocabulary: data.vocabulary, grammarHighlights: data.grammarHighlights } : undefined}
                  outline={s.id === notesSampleId ? data.outline : undefined}
                  onActiveStep={s.id === notesSampleId ? setActiveStep : undefined}
                />
              ))}
            </Tooltip.Provider>
            {hasNotes && <NotesTabs vocabulary={data.vocabulary} grammarHighlights={data.grammarHighlights} />}
          </section>
        </div>

        <section className="flex items-stretch justify-between gap-[20px] overflow-hidden rounded-[32px] bg-ds-hero px-[36px] text-white max-sm:px-[22px]">
          <div className="min-w-0 py-[32px]">
            <h2 className="m-0 text-balance font-display text-[clamp(24px,3vw,34px)] font-extrabold leading-[1.1] tracking-[-0.03em]">Can you write a Band {best} answer?</h2>
            <p className="m-0 mt-[8px] max-w-[52ch] text-[15px] leading-[1.5] text-[#E6E3FF]">
              Write this question in {data.custom ? 'Relax' : 'Quick write'} and see your band for each criterion. Free to start.
            </p>
            <WriteButton data={data} tone="lime" label="Write your answer" className="mt-[18px]" />
          </div>
          <img src="/people/write.svg" alt="" aria-hidden="true" className="hidden h-[170px] w-auto self-end sm:block" />
        </section>

        {data.related.length > 0 && (
          <section aria-labelledby="related-title" className="flex flex-col gap-[12px]">
            <h2 id="related-title" className="m-0 font-display text-[22px] font-extrabold tracking-[-0.025em]">Related questions</h2>
            <RelatedList items={data.related} />
          </section>
        )}

        {data.sourceCredit && <SourceCredit />}
      </div>
    </div>
  );
}
