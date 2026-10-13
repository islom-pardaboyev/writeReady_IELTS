import { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AlertTriangle, BookOpen, Check, CircleSlash, Info, Link2, PenLine, SearchX, Target, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/input';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { bandLabel, CRITERIA, type Criterion } from '@shared/bandScore';
import { formatCode, parseCode } from '@shared/verifyCode';
import { IELTS_DISCLAIMER } from '@/lib/legal';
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
    <div className="flex min-h-dvh flex-col bg-[var(--bg-tint)] text-[var(--text-primary)]">
      <header className="mx-auto flex w-full max-w-[640px] items-center gap-2 px-4 py-5 sm:px-6">
        <Link to="/" className="flex items-center gap-2 no-underline text-[var(--text-primary)]">
          <img src={Logo} width={36} height={36} className="size-9" alt="" />
          <span className="text-lg font-bold">
            WriteReady <span className="text-[var(--ink-blue)]">IELTS</span>
          </span>
        </Link>
      </header>

      <main className="mx-auto w-full max-w-[640px] flex-1 px-4 pb-16 pt-2 sm:px-6 sm:pt-4">
        {state.status === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-24 text-[var(--text-secondary)]">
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
            <Button className="mt-6" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
          </Outcome>
        )}
      </main>

      <footer className="mx-auto w-full max-w-[640px] border-t border-[var(--border-color)] px-4 py-6 text-xs leading-relaxed text-[var(--text-secondary)] sm:px-6">
        {IELTS_DISCLAIMER}
      </footer>
    </div>
  );
}

/** Each criterion's tile: Ink Wash for the task criterion, then amber, mint and lilac. */
const TILES: Record<Criterion, { Icon: LucideIcon; tone: string }> = {
  taskAchievement: { Icon: Target, tone: 'bg-[var(--accent)] text-[var(--accent-foreground)]' },
  coherenceCohesion: { Icon: Link2, tone: 'bg-field-amber text-field-ink' },
  lexicalResource: { Icon: BookOpen, tone: 'bg-field-mint text-field-ink' },
  grammaticalRangeAccuracy: { Icon: PenLine, tone: 'bg-field-lilac text-field-ink' },
};

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function Verified({ state }: { state: Extract<State, { status: 'valid' }> }) {
  const full = state.kind === 'full' && state.writing;
  const lead = full ? state.writing!.band : state.tasks[0]?.scores.overall ?? 0;
  const [whole, tenth] = lead.toFixed(1).split('.');
  const marked = state.tasks.map((t) => shortDate(t.markedAt)).filter((d, i, all) => all.indexOf(d) === i).join(' and ');

  return (
    <article>
      <div className="overflow-hidden rounded-[28px] border border-[var(--border-color)] bg-[var(--bg-card)] shadow-[0_24px_60px_-24px_rgba(79,70,229,0.3),0_2px_6px_rgba(15,23,42,0.05)]">
        <div className="bg-brand-600 px-5 pb-16 pt-6 text-center text-white sm:px-10">
          <p className="flex items-center justify-between gap-3 text-[13px] text-white/85">
            <span>{full ? 'Full Writing test' : state.tasks[0]?.taskType} · Score card</span>
            <span className="font-mono tabular-nums">{formatCode(state.code)}</span>
          </p>
          <h1 className="mt-5 text-balance font-display text-[clamp(1.75rem,7vw,2.5rem)] font-extrabold leading-[1.05] tracking-[-0.03em]">
            {state.name}
          </h1>
          <p className="mt-1.5 text-white/80">
            {full ? 'Task 1 and Task 2 · ' : ''}Marked {state.tasks.map((t) => longDate(t.markedAt)).filter((d, i, all) => all.indexOf(d) === i).join(' and ')}
          </p>
          <p className="mt-6 text-white/85">{full ? 'Writing band score' : 'Overall band score'}</p>
          <p className="font-mono text-[6.5rem] font-medium leading-none tracking-[-0.05em] tabular-nums sm:text-[7.75rem]">
            {/* A monospaced point is as wide as a digit, which at this size
                reads as "7 . 0"; pull the digits in around it. */}
            {whole}
            <span className="-mx-[0.16em]">.</span>
            {tenth}
          </p>
          <p className="mt-3 inline-block rounded-full bg-white/15 px-4 py-1.5 font-semibold">{bandLabel(lead)}</p>
        </div>

        <div className="px-4 pb-6 text-center sm:px-10 sm:pb-8">
          <span className="relative -mt-10 mx-auto grid size-[76px] place-items-center rounded-full border-[6px] border-[var(--bg-card)] bg-field-mint text-field-ink">
            <Check size={34} strokeWidth={2.6} aria-hidden="true" />
          </span>
          <p className="mt-2.5 font-display text-base font-extrabold text-emerald-800 dark:text-emerald-300">Verified by WriteReady</p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Scores confirmed from WriteReady&rsquo;s own records</p>

          <section aria-label="Band scores" className="mt-6 text-left">
            {full ? (
              <>
                {state.tasks.map((t, i) => <TaskTiles key={t.taskType} task={t} heading first={i === 0} />)}
                <p className="mt-5 border-t border-dashed border-[var(--border-color)] pt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Task 2 counts twice as much as Task 1:{' '}
                  <span className="whitespace-nowrap font-mono tabular-nums text-[var(--text-primary)]">
                    ({state.tasks[0].scores.overall.toFixed(1)} + 2 × {state.tasks[1].scores.overall.toFixed(1)}) ÷ 3 = {state.writing!.weighted.toFixed(2)}
                  </span>
                  , rounded to the nearest half band.
                </p>
              </>
            ) : (
              state.tasks[0] && <TaskTiles task={state.tasks[0]} />
            )}
          </section>

          <dl className="mt-6 flex flex-col gap-1 border-t border-dashed border-[var(--border-color)] pt-4 text-left text-[13px] text-[var(--text-secondary)] sm:flex-row sm:justify-between sm:gap-3">
            <div className="flex gap-1.5"><dt>Code</dt><dd className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">{formatCode(state.code)}</dd></div>
            <div className="flex gap-1.5"><dt>Marked</dt><dd className="font-semibold text-[var(--text-primary)]">{marked}</dd></div>
            <div className="flex gap-1.5"><dt>Issued</dt><dd className="font-semibold text-[var(--text-primary)]">{shortDate(state.issuedAt)}</dd></div>
          </dl>
        </div>
      </div>

      <div className="mt-4 flex gap-3.5 rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field-amber text-field-ink">
          <Info size={20} aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-[1.0625rem] font-extrabold tracking-[-0.01em]">What this confirms</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            WriteReady gave these bands to writing submitted on its site. They are an AI estimate of IELTS Writing, not
            an official IELTS result. WriteReady confirms the scores, not the identity of the person named: the name
            was entered by the account holder.
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-col items-start justify-between gap-4 rounded-[22px] bg-field-lilac p-5 text-field-ink sm:flex-row sm:items-center sm:px-6">
        <div>
          <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">Want to know your own band?</h2>
          <p className="mt-0.5 text-sm text-field-ink/80">
            Write an IELTS essay and get your estimated band in minutes. One check a week is free.
          </p>
        </div>
        <Link to="/" className="shrink-0">
          <Button>Check your writing</Button>
        </Link>
      </div>
    </article>
  );
}

function TaskTiles({ task, heading = false, first = false }: { task: VerifiedTask; heading?: boolean; first?: boolean }) {
  return (
    <div className={heading && !first ? 'mt-6' : ''}>
      {heading && (
        <p className="mb-2 flex items-baseline justify-between">
          <span className="font-display text-lg font-extrabold tracking-[-0.02em]">{task.taskType}</span>
          <span className="font-mono text-xl font-semibold tabular-nums">{task.scores.overall.toFixed(1)}</span>
        </p>
      )}
      <ul className={['grid grid-cols-2 gap-2.5', heading ? 'sm:grid-cols-4 sm:gap-2' : ''].join(' ')} aria-label={`${task.taskType} criteria`}>
        {CRITERIA.map((k) => {
          const { Icon, tone } = TILES[k];
          const task2 = k === 'taskAchievement' && task.taskType === 'Task 2';
          return (
            <li key={k} className={['rounded-[18px]', heading ? 'p-3' : 'px-[18px] py-4', tone].join(' ')}>
              <p className="flex items-center justify-between text-xs opacity-80">
                <span className="font-mono">{task2 ? 'TR' : CODES[k]}</span>
                <Icon size={heading ? 16 : 18} aria-hidden="true" />
              </p>
              <p className={['mt-1 font-mono font-semibold leading-tight tabular-nums', heading ? 'text-2xl' : 'text-[2rem]'].join(' ')}>
                {task.scores[k].toFixed(1)}
              </p>
              <p className={['mt-0.5 leading-snug opacity-85', heading ? 'text-xs' : 'text-[13px]'].join(' ')}>
                {task2 ? 'Task Response' : LABELS[k]}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Outcome({ icon, title, body, children }: { icon: React.ReactNode; title: string; body: string; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col items-start py-10 sm:py-16">
      <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">{icon}</span>
      <h1 className="mt-4 text-2xl font-bold tracking-[-0.02em]">{title}</h1>
      <p className="mt-2 max-w-[52ch] text-[0.9375rem] leading-relaxed text-[var(--text-secondary)]">{body}</p>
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
      className="mt-6 flex w-full max-w-sm flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const code = parseCode(value);
        if (!code) { setInvalid(true); return; }
        navigate(`/v/${code}`);
      }}
    >
      <label htmlFor={inputId} className="text-sm font-medium">Code on the card</label>
      <div className="flex gap-2">
        <Input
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
          className="font-mono uppercase focus-visible:ring-[var(--ink-blue)]"
        />
        <Button type="submit">Verify</Button>
      </div>
      {invalid && (
        <p id={`${inputId}-error`} role="alert" className="text-xs text-red-700 dark:text-red-400">
          A code is 8 letters and digits, like 7F3K-9Q2M.
        </p>
      )}
    </form>
  );
}
