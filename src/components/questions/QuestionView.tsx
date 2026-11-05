import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Tooltip } from 'radix-ui';
import { ArrowDown, ChevronRight, ExternalLink, FileText, PenLine } from 'lucide-react';
import { PROMPT_SOURCES } from '@/lib/promptSources';
import {
  fmtBand, taskLabel, titleCase, writeItPathFor,
  type PublicSample, type PublicVocab, type QuestionPageData, type QuestionSummary,
} from '@/lib/questionData';
import { paragraphSegments, type EssaySegment } from '@/lib/essayHighlights';
import { QuestionCard } from './QuestionList';

/**
 * One question's public page: the question, its chart (Task 1), the outline,
 * the published sample answers, vocabulary with Uzbek, grammar highlights,
 * related questions and the question's source. Rendered to HTML at build time
 * and again by the app, from the same data, so it must stay free of browser
 * and Firebase calls.
 */

const MODE_NAMES: Record<string, string> = { mock: 'Mock exam', practice: 'Practice', quickwrite: 'Quick Write', relax: 'Relax' };

const WRITE_TONE = {
  ink: 'bg-[var(--ink-blue-solid)] text-white shadow-[0_10px_22px_-8px_color-mix(in_srgb,var(--ink-blue-solid)_65%,transparent)] focus-visible:ring-[var(--ring)] focus-visible:ring-offset-[var(--bg-card)]',
  white: 'bg-white text-brand-700 focus-visible:ring-white focus-visible:ring-offset-brand-600',
};

function WriteButton({ data, className = '', tone = 'ink' }: { data: QuestionPageData; className?: string; tone?: keyof typeof WRITE_TONE }) {
  return (
    <Link
      to={writeItPathFor(data)}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-center text-[0.9375rem] font-bold no-underline transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0 ${WRITE_TONE[tone]} ${className}`}
    >
      <PenLine className="h-4 w-4 shrink-0" aria-hidden />
      Write your own answer and get your band score
    </Link>
  );
}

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
    <ul className="m-0 mt-4 grid max-w-[26rem] list-none grid-cols-4 gap-2 p-0" aria-label="Band for each criterion">
      {items.map(([short, long, band]) => (
        <li key={short} title={long} className="rounded-2xl bg-[var(--bg-base)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]">
          <abbr title={long} className="block no-underline">{short}</abbr>
          <span className="mt-0.5 block font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">{fmtBand(band)}</span>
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
          className="cursor-help rounded-[3px] bg-[var(--accent)]/70 px-0.5 py-px text-inherit underline decoration-dotted decoration-[var(--ink-blue)] underline-offset-[3px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          {segment.text}
        </mark>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={6} collisionPadding={8} className="z-[300] max-w-[260px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-left text-xs leading-snug text-[var(--text-primary)] shadow-[var(--shadow-lg)]">
          <p className="m-0 font-semibold">{segment.vocab.meaning}</p>
          <p className="m-0 mt-1" lang="uz">
            <span className="mr-1 rounded bg-[var(--accent)] px-1 py-0.5 font-mono text-[0.625rem] font-semibold text-[var(--accent-foreground)]">UZ</span>
            {segment.vocab.uz}
          </p>
          <Tooltip.Arrow className="fill-[var(--bg-card)]" width={10} height={5} />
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
          className="cursor-help rounded-[3px] bg-emerald-500/15 px-0.5 py-px text-inherit underline decoration-dotted decoration-emerald-600 underline-offset-[3px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] dark:decoration-emerald-400"
        >
          {segment.text}
        </mark>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={6} collisionPadding={8} className="z-[300] max-w-[280px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-left text-xs leading-snug text-[var(--text-primary)] shadow-[var(--shadow-lg)]">
          <span className="mb-1 inline-block rounded-full bg-emerald-600 px-2 py-[1px] text-[0.6875rem] font-bold text-white">Advanced</span>
          <p className="m-0">{segment.note}</p>
          <Tooltip.Arrow className="fill-[var(--bg-card)]" width={10} height={5} />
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
    <article aria-labelledby={headingId} className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-7">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h3 id={headingId} className="m-0 text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            {student ? 'Student answer' : 'Model answer'} — Band {fmtBand(sample.band)}
          </h3>
          <p className="m-0 mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {student
              ? `Written by a WriteReady student${sample.mode && MODE_NAMES[sample.mode] ? ` in ${MODE_NAMES[sample.mode]}` : ''}, shared anonymously`
              : 'Written by WriteReady AI and reviewed by our team'}
            {' · '}
            <span className="font-mono tabular-nums">{sample.wordCount}</span> words
          </p>
        </div>
        {essay && paragraphs.length > 1 && (
          <div role="group" aria-label="Essay view" className="inline-flex rounded-full border border-[var(--border-color)] bg-[var(--bg-base)] p-0.5">
            {[{ id: false, label: 'Annotated' }, { id: true, label: 'Plain' }].map((v) => (
              <button
                key={v.label}
                type="button"
                aria-pressed={plain === v.id}
                onClick={() => setPlain(v.id)}
                className={`h-8 cursor-pointer rounded-full border-0 px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                  plain === v.id ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
        {highlight && !plain && (
          <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
            {highlight.vocabulary.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-3 w-4 rounded-[3px] bg-[var(--accent)]" /> Vocabulary
              </span>
            )}
            {highlight.grammarHighlights.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-3 w-4 rounded-[3px] bg-emerald-500/25" /> Advanced grammar
              </span>
            )}
          </p>
        )}
      </header>
      <Criteria sample={sample} taskType={taskType} />
      {essay && paragraphs.length > 1 && !plain ? (
        <div ref={listRef} className={`mt-4 leading-[1.75] text-[var(--text-primary)] ${long ? 'text-[0.9375rem] sm:text-[1.0625rem]' : 'text-[1.0625rem]'}`}>
          {paragraphs.map((text, i) => (
            <div
              key={i}
              id={mapped && onActiveStep ? `para-${i}` : undefined}
              data-para={i}
              className="scroll-mt-24 border-t border-[var(--border-color)] py-5 first:border-t-0"
            >
              <p className="m-0 mb-2 text-xs font-bold uppercase tracking-[0.08em] text-[var(--ink-blue)]">
                <span className="font-mono tabular-nums">{i + 1}</span> · {roles[i].label}
                {roles[i].note && <span className="ml-2 hidden font-sans text-[0.8125rem] font-normal normal-case tracking-normal text-[var(--text-secondary)] md:inline">{roles[i].note}</span>}
              </p>
              {segments ? <EssayParagraph segments={segments[i] ?? [{ type: 'text', text }]} /> : <p>{text}</p>}
            </div>
          ))}
        </div>
      ) : (
        <div className={`mt-5 max-w-[70ch] space-y-4 leading-[1.75] text-[var(--text-primary)] ${long ? 'text-[0.9375rem] sm:text-[1.0625rem]' : 'text-[1.0625rem]'}`}>
          {highlight && !plain && segments
            ? segments.map((segs, i) => <EssayParagraph key={i} segments={segs} />)
            : paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        </div>
      )}
      {highlight && !plain && <p className="m-0 mt-5 text-xs text-[var(--text-secondary)]">Tap or hover a highlighted phrase to see its note.</p>}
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
  if (!tabs.length) return null;
  return (
    <section aria-labelledby="notes-title" className="mt-8">
      <h2 id="notes-title" className="sr-only">Notes on the answer</h2>
      <div role="tablist" aria-label="Notes on the answer" className="inline-flex rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setActive(t.id)}
            className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-full border-0 px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)] ${
              active === t.id
                ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label} <span className="font-mono text-xs tabular-nums opacity-70">{t.count}</span>
          </button>
        ))}
      </div>

      {vocabulary.length > 0 && (
        <div role="tabpanel" id="panel-vocabulary" aria-labelledby="tab-vocabulary" hidden={active !== 'vocabulary'} className="mt-4">
          <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
            {vocabulary.map((v) => (
              <li key={v.word} className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-3.5">
                <p className="m-0 font-bold text-[var(--text-primary)]">{v.word}</p>
                <p className="m-0 mt-1.5" lang="uz">
                  <span className="rounded-md bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-foreground)]">{v.uz}</span>
                </p>
                <p className="m-0 mt-2 text-[0.8125rem] leading-snug text-[var(--text-secondary)]">{v.meaning}</p>
                {v.example && (
                  <details className="group mt-2 text-[0.8125rem]">
                    <summary className="cursor-pointer list-none text-xs font-semibold text-[var(--ink-blue)] marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] [&::-webkit-details-marker]:hidden">
                      Example <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
                    </summary>
                    <p className="m-0 mt-1 italic leading-relaxed text-[var(--text-secondary)]">{v.example}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {grammarHighlights.length > 0 && (
        <div role="tabpanel" id="panel-grammar" aria-labelledby="tab-grammar" hidden={active !== 'grammar'} className="mt-4">
          <ol className="m-0 list-none rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-0">
            {grammarHighlights.map((g, i) => (
              <li key={i} className="grid grid-cols-[1.75rem_1fr] gap-2 border-t border-[var(--border-color)] px-4 py-3.5 text-[0.9375rem] leading-relaxed text-[var(--text-primary)] first:border-t-0">
                <span aria-hidden className="pt-0.5 font-mono text-[0.8125rem] font-semibold tabular-nums text-[var(--ink-blue)]">{i + 1}</span>
                <span>{g}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

export function RelatedList({ items }: { items: QuestionSummary[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-[1.125rem] p-0 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((q) => <li key={`${q.taskType}/${q.slug}`}><QuestionCard q={q} /></li>)}
    </ul>
  );
}

function SourceCredit() {
  return (
    <p className="m-0 text-xs italic text-[var(--text-secondary)]">
      Question source:{' '}
      {PROMPT_SOURCES.map((s, i) => (
        <span key={s.name}>
          {i > 0 && ' / '}
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-[var(--text-secondary)] underline-offset-2 hover:underline">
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
    <div className="mx-auto w-full max-w-[1160px] px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <nav aria-label="Breadcrumb" className="text-sm text-[var(--text-secondary)]">
        <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0">
          <li><Link to="/questions" className="text-[var(--text-secondary)] no-underline hover:text-[var(--text-primary)] hover:underline">Sample answers</Link></li>
          <li aria-hidden><ChevronRight className="h-3.5 w-3.5" /></li>
          <li><Link to={`/questions?task=${data.taskType}`} className="text-[var(--text-secondary)] no-underline hover:text-[var(--text-primary)] hover:underline">{task}</Link></li>
        </ol>
      </nav>

      <header className="mt-4">
        {/* "Band 8 sample answer" stays in the heading for search, set smaller under the title. */}
        <h1 className="m-0 max-w-[26ch] font-display text-[1.75rem] font-extrabold leading-[1.1] tracking-[-0.03em] text-balance text-[var(--text-primary)] sm:text-[2.5rem]">
          {heading}<span className="sr-only">: </span>
          <span className="mt-1.5 block text-base font-semibold tracking-normal text-[var(--text-secondary)] sm:text-lg">Band {best} sample answer</span>
        </h1>
        <p className="m-0 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--text-secondary)]">
          {metaBits.map((b) => <span key={b}>{b}<span aria-hidden className="ml-3 text-[var(--border-strong)]">·</span></span>)}
          <span><span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">Band {best}</span><span aria-hidden className="ml-3 text-[var(--border-strong)]">·</span></span>
          <span>{answers}</span>
        </p>
      </header>

      {/* The question stays in view beside the answer from 1024px, so a student can check the chart against the essay. */}
      <div className="mt-7 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-8">
        <section
          aria-labelledby="question-title"
          className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
        >
          <h2 id="question-title" className="m-0 text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)]">The question</h2>
          <div className="mt-2 space-y-3 text-base font-medium leading-relaxed text-[var(--text-primary)] sm:text-[1.0625rem]">
            {data.questionText.split(/\n+/).filter((p) => p.trim()).map((p, i) => <p key={i}>{p.trim()}</p>)}
          </div>
          {data.image && data.image.kind === 'image' && (
            <figure className="m-0 mt-4">
              {/* The chart is the page's main content: it loads at once, never lazily, with its size set so nothing jumps. Tapping opens it full size. */}
              <a href={data.image.src} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl border border-[var(--border-color)] bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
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
              <figcaption className="mt-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Tap the chart to open it full size.
              </figcaption>
            </figure>
          )}
          {data.image && data.image.kind === 'pdf' && (
            <a
              href={data.image.src}
              target="_blank"
              rel="noopener"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-base)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] no-underline hover:bg-[var(--bg-subtle)]"
            >
              <FileText className="h-4 w-4 text-[var(--ink-blue)]" aria-hidden /> Open the chart (PDF)
              <span className="sr-only">: {data.image.alt}</span>
            </a>
          )}
          {data.outline.length > 0 && (
            <div className="mt-5">
              <h2 id="outline-title" className="m-0 text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)]">How the answer is built</h2>
              <ol className="m-0 mt-2.5 flex list-none flex-col gap-0.5 p-0">
                {data.outline.map((line, i) => {
                  const { label, note } = splitOutline(line);
                  const on = stepsMapped && activeStep === i;
                  const body = (
                    <>
                      <span aria-hidden className={`mt-px flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums ${on ? 'bg-[var(--ink-blue-solid)] text-white' : 'bg-[var(--accent)] text-[var(--accent-foreground)]'}`}>{i + 1}</span>
                      <span>
                        {label && <b className="block text-[0.8125rem] font-bold text-[var(--text-primary)]">{label}</b>}
                        {note}
                      </span>
                    </>
                  );
                  const cls = `flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-[0.8125rem] leading-snug text-[var(--text-secondary)] transition-colors ${on ? 'bg-[var(--bg-subtle)] dark:bg-[var(--border-color)]' : ''}`;
                  return (
                    <li key={i}>
                      {stepsMapped && data.taskType === 'task2' ? (
                        <a href={`#para-${i}`} aria-current={on ? 'step' : undefined} className={`${cls} no-underline hover:bg-[var(--bg-subtle)]`}>{body}</a>
                      ) : (
                        <div className={cls}>{body}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          <div className="mt-5">
            <WriteButton data={data} className="w-full" />
            <p className="m-0 mt-2 text-xs text-[var(--text-secondary)]">Free to start. Your essay is marked against the official IELTS band descriptors.</p>
          </div>
          {hasNotes && (
            <a
              href="#notes-title"
              className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[var(--ink-blue)] no-underline hover:underline lg:hidden"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden /> Jump to the notes
            </a>
          )}
        </section>

        <section aria-labelledby="samples-title" className="mt-6 lg:mt-0">
          <h2 id="samples-title" className="sr-only">{data.samples.length > 1 ? 'Sample answers' : 'Sample answer'}</h2>
          <Tooltip.Provider delayDuration={150}>
            <div className="space-y-5">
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
            </div>
          </Tooltip.Provider>
          {hasNotes && <NotesTabs vocabulary={data.vocabulary} grammarHighlights={data.grammarHighlights} />}
        </section>
      </div>

      <section className="mt-12 rounded-[32px] bg-brand-600 px-6 py-10 text-center sm:py-12">
        <h2 className="m-0 font-display text-2xl font-extrabold tracking-[-0.02em] text-white sm:text-[1.75rem]">Can you write a Band {best} answer?</h2>
        <p className="m-0 mx-auto mt-2 max-w-[52ch] text-[0.9375rem] leading-relaxed text-white/85">Write this question in Quick Write and see your band for each criterion.</p>
        <WriteButton data={data} tone="white" className="mt-6 w-full sm:w-auto" />
      </section>

      {data.related.length > 0 && (
        <section aria-labelledby="related-title" className="mt-10">
          <h2 id="related-title" className="m-0 font-display text-xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">Related questions</h2>
          <div className="mt-4"><RelatedList items={data.related} /></div>
        </section>
      )}

      {data.sourceCredit && <div className="mt-10"><SourceCredit /></div>}
    </div>
  );
}
