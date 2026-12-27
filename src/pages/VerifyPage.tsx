import compareArt from '@/assets/people/compare.svg';
import { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AlertTriangle, Check, CircleSlash, Download, Info, Link2, SearchX } from 'lucide-react';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { bandLabel, CRITERIA, type Criterion } from '@shared/bandScore';
import { formatCode, parseCode } from '@shared/verifyCode';
import { IELTS_DISCLAIMER } from '@/lib/legal';
import { cardFileName, cardImage, cardPdf, quotesFor, saveFile, taskPage, writingBandPage, type CardPage } from '@/lib/scoreCard';
import Logo from '/logo.svg';

type Scores = Record<Criterion, number> & { overall: number };

interface VerifiedTask {
  taskType: 'Task 1' | 'Task 2';
  scores: Scores;
  markedAt: string;
}

type State =
  | { status: 'loading' }
  | {
      status: 'valid';
      code: string;
      name: string;
      kind: 'task' | 'full';
      tasks: VerifiedTask[];
      writing: { band: number; weighted: number } | null;
      issuedAt: string;
    }
  | { status: 'revoked' }
  | { status: 'not_found' }
  | { status: 'error' };

const LABELS: Record<Criterion, string> = {
  taskAchievement: 'Task Achievement',
  coherenceCohesion: 'Coherence and Cohesion',
  lexicalResource: 'Lexical Resource',
  grammaticalRangeAccuracy: 'Grammatical Range and Accuracy',
};
const CODES: Record<Criterion, string> = {
  taskAchievement: 'TA',
  coherenceCohesion: 'CC',
  lexicalResource: 'LR',
  grammaticalRangeAccuracy: 'GRA',
};

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * What a score card's QR code opens: writeready.uz/v/7F3K9Q2M. It shows the
 * name and bands WriteReady really gave, straight from the server (see
 * api/verify.ts), so an edited card cannot pass. Public, no sign-in, and
 * kept out of search engines.
 */
export function VerifyPage() {
  const { code: param } = useParams<{ code?: string }>();
  const code = param ? parseCode(param) : null;
  const [state, setState] = useState<State>({ status: code ? 'loading' : 'not_found' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Someone's name and score: never for search results. index.html has a
    // robots tag for the rest of the site, so change that one and put it back.
    const existing = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const meta = existing ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'robots' }));
    const before = meta.content;
    meta.content = 'noindex, nofollow';
    return () => {
      if (existing) meta.content = before;
      else meta.remove();
    };
  }, []);

  useEffect(() => {
    document.title = state.status === 'valid' ? `Verified score: ${state.name} | WriteReady IELTS` : 'Verify a score | WriteReady IELTS';
  }, [state]);

  useEffect(() => {
    if (!code) {
      setState({ status: 'not_found' });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    fetch(`/api/verify?code=${encodeURIComponent(code)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data.status === 'valid' || data.status === 'revoked' || data.status === 'not_found') setState(data as State);
        else setState({ status: 'error' });
      })
      .catch(() => { if (!cancelled) setState({ status: 'error' }); });
    return () => { cancelled = true; };
  }, [code, attempt]);

  return (
    <div className="flex min-h-dvh flex-col items-center bg-ds-bg px-[20px] pb-[40px] pt-[28px] leading-[normal] text-ds-ink">
      <div className="flex w-full max-w-[520px] flex-1 flex-col gap-[14px]">
        <header className="flex items-center justify-between gap-[8px]">
          <Link to="/" className="flex items-center gap-[10px] text-ds-ink no-underline hover:text-ds-ink hover:no-underline">
            <img src={Logo} width={30} height={30} className="size-[30px] rounded-[8px]" alt="" />
            <span className="text-[15px] font-extrabold">WriteReady</span>
          </Link>
          {state.status === 'valid' && <CardActions state={state} />}
        </header>

        <main className="flex flex-1 flex-col gap-[14px]">
          {state.status === 'loading' && (
            <div className="flex flex-col items-center gap-3 py-24 text-ds-muted">
              <LogoLoader size={48} />
              <span className="text-sm">Checking the code…</span>
            </div>
          )}
          {state.status === 'valid' && <Verified state={state} />}
          {state.status === 'revoked' && (
            <Outcome
              icon={<CircleSlash className="w-5 h-5" aria-hidden />}
              title="This card was withdrawn"
              body="The person who made this score card has withdrawn its verification, so WriteReady no longer confirms it."
            />
          )}
          {state.status === 'not_found' && (
            <Outcome
              icon={<SearchX className="w-5 h-5" aria-hidden />}
              title={param ? 'We could not verify this code' : 'Verify a score card'}
              body={code
                ? `No score card has the code ${formatCode(code)}. Check it against the card. If it matches, the card was not issued by WriteReady.`
                : param
                  ? `“${param.slice(0, 20)}” is not a WriteReady code. A code is 8 letters and digits, like 7F3K-9Q2M.`
                  : 'Scan the QR code on a WriteReady score card, or type the code printed beside it.'}
            >
              <CodeForm />
            </Outcome>
          )}
          {state.status === 'error' && (
            <Outcome
              icon={<AlertTriangle className="w-5 h-5" aria-hidden />}
              title="Verification is unavailable right now"
              body="We could not reach our records. Check your connection and try again."
            >
              <button type="button" className={`${PRIMARY_BTN} mt-[20px]`} onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            </Outcome>
          )}
        </main>

        <p className="m-0 mt-[8px] text-center text-[11px] leading-[1.55] text-ds-faint">{IELTS_DISCLAIMER}</p>
      </div>
    </div>
  );
}

type Valid = Extract<State, { status: 'valid' }>;

const PRIMARY_BTN =
  'inline-flex h-[40px] cursor-pointer items-center rounded-[10px] border-0 bg-ds-primary px-[16px] font-[inherit] text-[14px] font-bold text-white transition-colors hover:bg-ds-primary-hover focus-ring-ds focus-visible:ring-offset-2';
const TOP_BTN =
  'flex h-[34px] cursor-pointer items-center gap-[6px] rounded-[9px] border border-ds-border bg-ds-surface px-[12px] font-[inherit] text-[13px] font-semibold text-ds-ink-2 transition-colors hover:border-ds-border-hover disabled:cursor-wait disabled:opacity-70 focus-ring-ds';

/** The card's pages, rebuilt from the verified bands, for the image or PDF download. */
function cardPages(state: Valid): CardPage[] {
  const verify = { code: state.code, url: `${window.location.origin}/v/${state.code}` };
  const t1 = state.tasks.find((t) => t.taskType === 'Task 1');
  const t2 = state.tasks.find((t) => t.taskType === 'Task 2');
  if (state.kind === 'full') {
    const lead = state.writing?.band ?? t2?.scores.overall ?? t1?.scores.overall ?? 0;
    const note = t1 && t2
      ? 'Part of a full Writing test. The Writing band from both tasks is on page 3.'
      : 'Part of a full Writing test. The Writing band needs feedback on both tasks.';
    const pages: CardPage[] = [];
    if (t1) pages.push(taskPage(state.name, 'Task 1', t1.scores, { context: 'Full test · Task 1', note }));
    if (t2) pages.push(taskPage(state.name, 'Task 2', t2.scores, { context: 'Full test · Task 2', note }));
    if (t1 && t2) pages.push(writingBandPage(state.name, t1.scores, t2.scores, quotesFor(lead)[0]));
    return pages.map((p) => ({ ...p, verify }));
  }
  const t = state.tasks[0];
  return t ? [{ ...taskPage(state.name, t.taskType, t.scores, { quote: quotesFor(t.scores.overall)[0] }), verify }] : [];
}

/** Copy link, and the card itself to save: a PNG for one task, a PDF for a full test. */
function CardActions({ state }: { state: Valid }) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pdf = state.kind === 'full';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/v/${state.code}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the address bar still has the link.
    }
  };

  const save = async () => {
    const pages = cardPages(state);
    if (pages.length === 0) return;
    setSaving(true);
    setFailed(false);
    try {
      const blob = pdf ? await cardPdf(pages) : await cardImage(pages[0]);
      await saveFile(blob, cardFileName(pages, pdf ? 'pdf' : 'png'));
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex gap-[6px]">
      <button type="button" onClick={copy} className={TOP_BTN}>
        {copied ? <Check className="size-[17px]" aria-hidden="true" /> : <Link2 className="size-[17px]" aria-hidden="true" />}
        <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
      </button>
      <button type="button" onClick={save} disabled={saving} className={TOP_BTN} title={failed ? 'Could not save. Try again.' : undefined}>
        <Download className="size-[17px]" aria-hidden="true" />
        {failed ? 'Try again' : pdf ? 'PDF' : 'Image'}
      </button>
    </div>
  );
}

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function Verified({ state }: { state: Valid }) {
  const full = state.kind === 'full' && state.writing;
  const lead = full ? state.writing!.band : state.tasks[0]?.scores.overall ?? 0;
  const marked = state.tasks.map((t) => shortDate(t.markedAt)).filter((d, i, all) => all.indexOf(d) === i).join(' and ');
  const markedLong = state.tasks.map((t) => longDate(t.markedAt)).filter((d, i, all) => all.indexOf(d) === i).join(' and ');

  return (
    <>
      <article className="overflow-hidden rounded-[20px] border border-ds-border bg-ds-surface shadow-[0_12px_40px_rgba(20,20,43,0.06)]">
        <div className="bg-ds-hero px-[24px] pb-[30px] pt-[22px] text-center text-white">
          <p className="m-0 flex justify-between gap-[12px] text-[12px] font-semibold text-[#D9D5FF]">
            <span className="text-left">{full ? 'Full Writing test' : `Writing ${state.tasks[0]?.taskType ?? ''}`} · Score card</span>
            <span className="font-mono">{formatCode(state.code)}</span>
          </p>
          <h1 className="m-0 mt-[18px] text-balance font-display text-[26px] font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere]">{state.name}</h1>
          <p className="m-0 mt-[2px] text-[13px] text-[#D9D5FF]">{full ? 'Task 1 and Task 2 · ' : ''}Marked {markedLong}</p>
          <p className="m-0 mt-[18px] text-[13px] font-semibold text-[#E6E3FF]">{full ? 'Writing band' : 'Overall band'}</p>
          <p className="m-0 font-mono text-[88px] font-semibold leading-none tracking-[-0.05em] tabular-nums">{lead.toFixed(1)}</p>
          <span className="mt-[10px] inline-block rounded-full bg-ds-lime px-[12px] py-[4px] text-[13px] font-bold text-[#14142B]">{bandLabel(lead)}</span>
        </div>

        <div className="relative -mt-[20px] flex justify-center">
          <div className="flex items-center gap-[8px] rounded-full border border-[#CDEFDF] bg-ds-surface py-[7px] pl-[8px] pr-[14px] shadow-[0_4px_12px_rgba(20,20,43,0.06)] dark:border-ds-success/40">
            <span aria-hidden="true" className="grid size-[24px] place-items-center rounded-full bg-ds-success text-white dark:text-[#0F0F1A]">
              <Check className="size-[16px]" strokeWidth={3} />
            </span>
            <span className="text-[13px] font-bold text-ds-success-text">Verified by WriteReady</span>
          </div>
        </div>

        <div className="flex flex-col gap-[16px] px-[24px] pb-[22px] pt-[16px] max-sm:px-[16px]">
          <p className="m-0 text-center text-[12px] text-ds-subtle">Scores confirmed from WriteReady&rsquo;s own records</p>
          <section aria-label="Band scores" className="flex flex-col gap-[16px]">
            {full ? (
              <>
                {state.tasks.map((t) => <TaskTiles key={t.taskType} task={t} heading />)}
                <p className="m-0 text-[12px] leading-[1.55] text-ds-subtle">
                  Task 2 counts twice as much as Task 1:{' '}
                  <span className="whitespace-nowrap font-mono tabular-nums text-ds-ink">
                    ({state.tasks[0].scores.overall.toFixed(1)} + 2 × {state.tasks[1].scores.overall.toFixed(1)}) ÷ 3 = {state.writing!.weighted.toFixed(2)}
                  </span>
                  , rounded to the nearest half band.
                </p>
              </>
            ) : (
              state.tasks[0] && <TaskTiles task={state.tasks[0]} />
            )}
          </section>
          <dl className="m-0 flex flex-wrap justify-between gap-[8px] border-t border-dashed border-ds-input-border pt-[14px] text-[12px] text-ds-subtle">
            <div className="flex gap-[4px]"><dt>Code</dt><dd className="m-0 font-mono font-bold text-ds-ink">{formatCode(state.code)}</dd></div>
            <div className="flex gap-[4px]"><dt>Marked</dt><dd className="m-0 font-bold text-ds-ink">{marked}</dd></div>
            <div className="flex gap-[4px]"><dt>Issued</dt><dd className="m-0 font-bold text-ds-ink">{shortDate(state.issuedAt)}</dd></div>
          </dl>
        </div>
      </article>

      <section className="flex gap-[12px] rounded-[16px] border border-ds-border bg-ds-surface px-[18px] py-[16px]">
        <Info className="size-[20px] shrink-0 text-ds-subtle" aria-hidden="true" />
        <div>
          <h2 className="m-0 text-[14px] font-bold">What this confirms</h2>
          <p className="m-0 mt-[4px] text-[13px] leading-[1.55] text-ds-muted">
            WriteReady gave these bands to writing submitted on its site. They are an AI estimate of IELTS Writing, not
            an official IELTS result. We confirm the scores, not the identity of the person: the account holder entered the name.
          </p>
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-[14px] rounded-[16px] bg-[#14142B] p-[18px] text-white dark:border dark:border-ds-border dark:bg-ds-raised">
        <div className="flex-[1_1_220px]">
          <h2 className="m-0 text-[16px] font-extrabold">Want to know your own band?</h2>
          <p className="m-0 mt-[2px] text-[13px] text-[#B9B9CF] dark:text-ds-muted">Write an IELTS essay and get your estimated band in minutes. One full report every 30 days is free.</p>
        </div>
        <Link to="/" className="flex h-[40px] items-center rounded-[10px] bg-ds-lime px-[16px] text-[14px] font-bold text-[#14142B] no-underline transition-colors hover:bg-ds-lime-hover hover:text-[#14142B] hover:no-underline">
          Check your writing
        </Link>
      </section>
    </>
  );
}

function TaskTiles({ task, heading = false }: { task: VerifiedTask; heading?: boolean }) {
  return (
    <div>
      {heading && (
        <p className="m-0 mb-[8px] flex items-baseline justify-between">
          <span className="text-[15px] font-extrabold">{task.taskType}</span>
          <span className="font-mono text-[18px] font-semibold tabular-nums">{task.scores.overall.toFixed(1)}</span>
        </p>
      )}
      <ul className="m-0 grid list-none grid-cols-2 gap-[10px] p-0" aria-label={`${task.taskType} criteria`}>
        {CRITERIA.map((k) => {
          const task2 = k === 'taskAchievement' && task.taskType === 'Task 2';
          const score = task.scores[k];
          return (
            <li key={k} className="flex min-w-0 flex-col gap-[8px] rounded-[14px] border border-ds-border-soft p-[14px] dark:border-ds-border">
              <div className="flex items-center justify-between">
                <span className="rounded-[5px] bg-ds-chip px-[6px] py-[2px] font-mono text-[11px] font-semibold text-ds-muted">{task2 ? 'TR' : CODES[k]}</span>
                <span className="font-mono text-[22px] font-semibold tabular-nums">{score.toFixed(1)}</span>
              </div>
              <div className="h-[5px] overflow-hidden rounded-full bg-ds-track" aria-hidden="true">
                <div className="h-full rounded-full bg-ds-primary" style={{ width: `${Math.max(0, Math.min(100, (score / 9) * 100))}%` }} />
              </div>
              <span className="text-[12px] leading-[1.35] text-ds-muted">{task2 ? 'Task Response' : LABELS[k]}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Outcome({ icon, title, body, children }: { icon: React.ReactNode; title: string; body: string; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col items-start overflow-hidden rounded-[22px] border border-ds-border bg-ds-surface p-[24px] max-sm:p-[18px]">
      <div aria-hidden="true" className="-mx-[24px] -mt-[24px] mb-[20px] flex h-[140px] items-end justify-center self-stretch bg-field-lilac pt-[12px] max-sm:-mx-[18px] max-sm:-mt-[18px]">
        <img src={compareArt} alt="" className="block h-full w-auto dark:drop-shadow-[0_0_2px_rgb(255_255_255/0.85)]" />
      </div>
      <span className="grid size-[44px] place-items-center rounded-[12px] bg-ds-chip text-ds-muted">{icon}</span>
      <h1 className="m-0 mt-[14px] font-display text-[22px] font-extrabold tracking-[-0.02em]">{title}</h1>
      <p className="m-0 mt-[6px] max-w-[52ch] text-[14px] leading-[1.55] text-ds-muted">{body}</p>
      {children}
    </section>
  );
}

function CodeForm() {
  const navigate = useNavigate();
  const inputId = useId();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      className="mt-[20px] flex w-full max-w-sm flex-col gap-[6px]"
      onSubmit={(e) => {
        e.preventDefault();
        const code = parseCode(value);
        if (!code) { setInvalid(true); return; }
        navigate(`/v/${code}`);
      }}
    >
      <label htmlFor={inputId} className="text-[13px] font-semibold">Code on the card</label>
      <div className="flex gap-2">
        <input
          id={inputId}
          name="code"
          value={value}
          onChange={(e) => { setValue(e.target.value); setInvalid(false); }}
          placeholder="7F3K-9Q2M"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${inputId}-error` : undefined}
          className="h-[40px] min-w-0 flex-1 rounded-[10px] border border-ds-input-border bg-ds-surface px-[12px] font-mono text-[14px] uppercase text-ds-ink outline-none placeholder:text-ds-faint focus:border-ds-primary"
        />
        <button type="submit" className={PRIMARY_BTN}>Verify</button>
      </div>
      {invalid && (
        <p id={`${inputId}-error`} role="alert" className="m-0 text-[12px] text-ds-danger-text">
          A code is 8 letters and digits, like 7F3K-9Q2M.
        </p>
      )}
    </form>
  );
}
