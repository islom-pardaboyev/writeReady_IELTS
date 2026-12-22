import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { DrawCheck } from '@/components/motion/DrawCheck';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowLeft, Check, Copy, Heart, PenLine, Server } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { USD_CARD, UZS_CARD } from '@/lib/supportCards';
// The same email check as the sign-in code (api/_lib/emailShape.ts), so a typo is caught here too.
import { emailProblem } from '@shared/emailShape';
// A plain address (a file in public/), like the site footer's.
const Logo = '/logo.svg';

/*
 * "Support the project", from design_handoff_support_page: a page of its own,
 * with no site header or footer. The story and the supporter wall on the left,
 * the gift on the right: pick an amount, send it to the card, say who you are.
 * The admin checks that the money arrived before a name goes on the wall
 * (docs/superpowers/specs/2026-12-05-support-the-project-design.md).
 *
 * Talks to two server routes: POST /api/support (a pending gift) and
 * GET /api/support-wall (confirmed supporters and their number). Until the
 * wall route answers, the wall is left out.
 */

type Currency = 'UZS' | 'USD';

const AMOUNTS: Record<Currency, number[]> = {
  UZS: [25_000, 50_000, 100_000, 250_000, 500_000],
  USD: [3, 5, 10, 25, 50],
};
const LIMITS: Record<Currency, { min: number; max: number }> = {
  UZS: { min: 5_000, max: 50_000_000 },
  USD: { min: 1, max: 5_000 },
};
const CARDS = { UZS: UZS_CARD, USD: USD_CARD };

/** "50 000" and "$5": a space between thousands, as the design writes them. */
const money = (n: number, currency: Currency) =>
  currency === 'USD' ? `$${n.toLocaleString('en-US')}` : n.toLocaleString('en-US').replace(/,/g, ' ');
const moneyWithCode = (n: number, currency: Currency) => (currency === 'USD' ? money(n, currency) : `${money(n, currency)} UZS`);

/** How a supporter is shown on the wall: first name and the first letter of the next word ("Kamron I."). */
const cap = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1);

function shownName(full: string): string {
  const [first = '', second = ''] = full.trim().split(/\s+/);
  return second ? `${cap(first)} ${second.charAt(0).toLocaleUpperCase()}.` : cap(first);
}

interface WallEntry {
  shownName: string;
  message: string | null;
  confirmedAt: string;
}

/** "2d ago", "1w ago": how long since a gift was confirmed. */
function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86_400) return `${Math.round(s / 3600)}h ago`;
  if (s < 7 * 86_400) return `${Math.round(s / 86_400)}d ago`;
  if (s < 30 * 86_400) return `${Math.round(s / (7 * 86_400))}w ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w.charAt(0))
    .join('')
    .replace(/[^\p{L}]/gu, '')
    .slice(0, 2)
    .toUpperCase();
}

/** A circle with a cross: the design's "AI scoring" mark. */
function ScoringIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v18" />
      <path d="M3 12h18" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

const GOES_TO = [
  { Icon: Server, title: 'Servers', text: 'Fast, reliable scoring during exam season.' },
  { Icon: ScoringIcon, title: 'AI scoring', text: 'Band scores and feedback on every essay.' },
  { Icon: PenLine, title: 'Better accuracy', text: 'Scoring that matches real examiners more closely.' },
];

// The dark panel matches the site footer: its colours in light mode, the footer's darker ground in dark mode.
const RAISED = 'rounded-[18px] border border-[#2c2b4d] bg-[#1e1d3a]';
const EYEBROW = 'm-0 text-[13px] font-bold uppercase tracking-[0.08em] text-[var(--lime)]';
const FOCUS = 'focus-ring-ds focus-visible:ring-offset-2 focus-visible:ring-offset-ds-surface';
const FIELD =
  'h-11 w-full rounded-lg border border-ds-border-hover bg-ds-surface px-3.5 text-[15px] text-ds-ink placeholder:text-ds-faint focus:border-ds-primary focus:outline-none focus:ring-2 focus:ring-ds-primary/25';

function Step({ n, title, aside, children }: { n: number; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 flex items-center gap-2.5 font-display text-base font-extrabold tracking-[-0.01em] text-ds-ink">
          <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-ds-primary-soft font-mono text-xs font-semibold text-ds-primary-text">
            {n}
          </span>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function useWall() {
  const [wall, setWall] = useState<{ count: number; supporters: WallEntry[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/support-wall')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.count === 'number' && Array.isArray(data.supporters)) setWall(data);
      })
      .catch(() => { /* no wall until the route answers */ });
    return () => { cancelled = true; };
  }, []);
  return wall;
}

export function SupportProjectPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const ids = useId();
  const wall = useWall();

  const [currency, setCurrency] = useState<Currency>('UZS');
  const [picked, setPicked] = useState(1);
  const [custom, setCustom] = useState('');
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [sending, setSending] = useState(false);
  // Set at once, unlike `sending`, so a second tap before the next paint sends nothing.
  const sendingRef = useRef(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ firstName: string; amount: string; email: string } | null>(null);

  // A signed-in student does not type who they are again.
  useEffect(() => {
    if (!user) return;
    setName((v) => v || user.displayName || '');
    setEmail((v) => v || user.email || '');
  }, [user]);

  const back = () => {
    if (location.key !== 'default') navigate(-1);
    else navigate(user ? '/dashboard' : '/', { replace: true });
  };

  const card = CARDS[currency] ?? UZS_CARD;
  const amount = custom ? Number(custom) : AMOUNTS[currency][picked];
  const { min, max } = LIMITS[currency];
  const amountOk = Number.isFinite(amount) && amount >= min && amount <= max;
  const emailIssue = emailProblem(email);
  const ready = name.trim().length > 0 && !emailIssue && amountOk;
  const preview = shownName(name) || 'Kamron I.';

  const switchCurrency = (next: Currency) => {
    setCurrency(next);
    setPicked(1);
    setCustom('');
  };

  const copyCard = async () => {
    try {
      await navigator.clipboard.writeText(card.number.replace(/\s/g, ''));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* the number stays on screen to copy by hand */
    }
  };

  const submit = async () => {
    if (!ready || sending || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, currency, name: name.trim(), email: email.trim(), message: message.trim(), website: honeypot }),
      });
      if (!res.ok) {
        // The server says what is wrong (a bad address, too many sends from here).
        const data = (await res.json().catch(() => null)) as { error?: unknown } | null;
        setError(typeof data?.error === 'string' ? data.error : 'We could not send this just now. Check your connection and press the button again.');
        return;
      }
      setSent({ firstName: cap(name.trim().split(/\s+/)[0]), amount: moneyWithCode(amount, currency), email: email.trim() });
    } catch {
      setError('We could not send this just now. Check your connection and press the button again.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const sendAnother = () => {
    setSent(null);
    setCustom('');
    setMessage('');
  };

  const hint = !amountOk
    ? `Enter an amount from ${moneyWithCode(min, currency)} to ${moneyWithCode(max, currency)}.`
    : ready
      ? 'Press after the transfer goes through. We confirm within 24 hours.'
      : (email.trim() && emailIssue) || 'Add your name and email to continue.';

  return (
    <div className="min-h-dvh bg-ds-bg font-sans text-ds-ink">
      <main id="main-content" className="mx-auto flex max-w-[1040px] flex-col gap-7 px-5 pb-[72px] pt-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={back}
            className={`-ml-2 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-ds-muted transition-colors hover:text-ds-ink ${FOCUS}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back
          </button>
          <Link to="/" className={`flex items-center gap-2 rounded-lg no-underline hover:no-underline ${FOCUS}`}>
            <img src={Logo} alt="" width={28} height={28} className="size-7" />
            <span className="whitespace-nowrap font-display text-base font-extrabold tracking-[-0.02em] text-ds-ink">
              WriteReady <span className="text-ds-primary-text">IELTS</span>
            </span>
          </Link>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,400px),1fr))] items-start gap-6">
          {/* ── The story ── */}
          <div className="flex flex-col gap-7 rounded-[22px] bg-[#14132b] px-8 py-9 text-white max-sm:px-6 dark:border dark:border-ds-border dark:bg-[#0b0b14]">
            <div className="flex flex-col gap-4">
              <span aria-hidden="true" className="grid size-12 place-items-center rounded-[14px] bg-[var(--lime)] text-[#14132b]">
                <Heart className="size-6" />
              </span>
              <h1 className="m-0 font-display text-[clamp(30px,4vw,40px)] font-extrabold leading-[1.08] tracking-[-0.03em] text-balance text-white">
                Keep WriteReady free for every student
              </h1>
              <p className="m-0 max-w-[46ch] text-base leading-[1.6] text-pretty text-[#c9c8dc]">
                WriteReady is built by a high-school student in Uzbekistan. Your support pays for servers and AI scoring, so students who
                can’t afford a tutor still get a band score and real feedback.
              </p>
            </div>

            <div className={`${RAISED} flex flex-col gap-3.5 p-[22px]`}>
              <p className={EYEBROW}>Where your support goes</p>
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {GOES_TO.map(({ Icon, title, text }) => (
                  <li key={title} className="flex items-start gap-3">
                    <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-[10px] bg-[#2c2b4d] text-[var(--lime)]">
                      <Icon className="size-4" />
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-white">{title}</span>
                      <span className="text-[13px] leading-[1.45] text-[#a9a8c2]">{text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {wall && (
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className={EYEBROW}>Supporter wall</h2>
                  {wall.count > 0 && (
                    <p className="m-0 font-mono text-[13px] text-[#a9a8c2] tabular-nums">
                      {wall.count.toLocaleString('en-US')} {wall.count === 1 ? 'supporter' : 'supporters'}
                    </p>
                  )}
                </div>
                {wall.supporters.length > 0 ? (
                  <ul className={`${RAISED} m-0 flex list-none flex-col gap-0.5 p-2`}>
                    {wall.supporters.slice(0, 4).map((s) => (
                      <li key={`${s.shownName}-${s.confirmedAt}`} className="flex items-start gap-3 rounded-[10px] px-3 py-2.5">
                        <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-[#2c2b4d] text-xs font-semibold text-[var(--lime)]">
                          {initials(s.shownName)}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="text-sm font-medium text-white">{s.shownName}</span>
                            <time dateTime={s.confirmedAt} className="flex-none text-xs text-[#8a89a6]">
                              {ago(s.confirmedAt)}
                            </time>
                          </span>
                          <span className="text-[13px] leading-[1.45] break-words text-[#a9a8c2]">{s.message || 'Supported quietly'}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={`${RAISED} m-0 px-5 py-4 text-sm text-[#a9a8c2]`}>Be the first name on the wall.</p>
                )}
              </div>
            )}
          </div>

          {/* ── The gift ── */}
          <div className="flex flex-col gap-7 rounded-[22px] bg-ds-surface p-8 shadow-[0_1px_3px_rgba(15,23,42,0.08)] max-sm:px-5 dark:ring-1 dark:ring-ds-border">
            {sent ? (
              <div role="status" className="flex flex-col items-start gap-4">
                <span aria-hidden="true" className="grid size-12 place-items-center rounded-[14px] bg-ds-success-bg text-ds-success-text">
                  <DrawCheck className="size-7" />
                </span>
                <h2 className="m-0 font-display text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-ds-ink">Thank you, {sent.firstName}</h2>
                <p className="m-0 text-[15px] leading-[1.6] text-ds-muted">
                  We’ll check the transfer of <b className="font-mono font-semibold text-ds-ink">{sent.amount}</b> and add you to the wall within
                  24 hours. A confirmation goes to <b className="font-semibold text-ds-ink">{sent.email}</b>.
                </p>
                <span className="rounded-full bg-ds-warning-bg px-3 py-1 text-xs font-semibold text-ds-warning-text">Pending confirmation</span>
                <div className="mt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={back}
                    className={`inline-flex h-11 items-center rounded-[10px] bg-ds-primary px-5 text-[15px] font-semibold text-white transition-colors hover:bg-ds-primary-hover ${FOCUS}`}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={sendAnother}
                    className={`inline-flex h-11 items-center rounded-[10px] border border-ds-border-hover bg-ds-surface px-5 text-[15px] font-semibold text-ds-ink transition-colors hover:border-ds-primary ${FOCUS}`}
                  >
                    Send another
                  </button>
                </div>
              </div>
            ) : (
              <>
                <Step
                  n={1}
                  title="Choose an amount"
                  aside={
                    USD_CARD && (
                      <div role="radiogroup" aria-label="Currency" className="flex gap-0.5 rounded-[10px] bg-ds-chip p-[3px]">
                        {(['UZS', 'USD'] as const).map((c) => (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={currency === c}
                            onClick={() => switchCurrency(c)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${FOCUS} ${
                              currency === c ? 'bg-ds-seg-on text-ds-ink shadow-[0_1px_3px_rgba(15,23,42,0.08)]' : 'text-ds-muted hover:text-ds-ink'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    )
                  }
                >
                  <div role="radiogroup" aria-label="Amount" className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
                    {AMOUNTS[currency].map((a, i) => {
                      const on = !custom && picked === i;
                      return (
                        <button
                          key={a}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => {
                            setPicked(i);
                            setCustom('');
                          }}
                          className={`h-12 rounded-[10px] border font-mono text-[15px] font-semibold tabular-nums transition-colors ${FOCUS} ${
                            on ? 'border-ds-primary bg-ds-primary-soft text-ds-primary-text' : 'border-ds-border bg-ds-surface text-ds-ink hover:border-ds-border-hover'
                          }`}
                        >
                          {money(a, currency)}
                        </button>
                      );
                    })}
                  </div>
                  <label className="relative block">
                    <span className="sr-only">Other amount in {currency}</span>
                    <input
                      inputMode="numeric"
                      value={custom}
                      onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 9))}
                      placeholder="Other amount"
                      className={`${FIELD} pr-16 font-mono font-medium tabular-nums ${custom ? 'border-ds-primary' : ''}`}
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-[13px] text-ds-muted">
                      {currency}
                    </span>
                  </label>
                </Step>

                <Step n={2} title="Transfer to this card">
                  <div className="flex flex-col gap-4 rounded-[18px] bg-ds-chip p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <p className="m-0 text-xs text-ds-muted">WriteReady IELTS support · {card.kind}</p>
                        <p className="m-0 whitespace-nowrap font-mono text-[clamp(16px,1.9vw,20px)] font-semibold tracking-[0.02em] text-ds-ink tabular-nums">
                          {card.number}
                        </p>
                        <p className="m-0 text-sm text-ds-muted">{card.holder}</p>
                      </div>
                      <button
                        type="button"
                        onClick={copyCard}
                        aria-label={copied ? 'Card number copied' : 'Copy the card number'}
                        className={`inline-flex h-9 flex-none items-center gap-1.5 rounded-lg border border-ds-border-hover bg-ds-surface px-3 text-[13px] font-semibold transition-colors hover:border-ds-primary ${FOCUS} ${
                          copied ? 'text-ds-success-text' : 'text-ds-ink'
                        }`}
                      >
                        {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-ds-border pt-4">
                      <span className="text-[13px] text-ds-muted">Send exactly</span>
                      <span className="font-mono text-[15px] font-semibold text-ds-ink tabular-nums">{amountOk ? moneyWithCode(amount, currency) : '—'}</span>
                    </div>
                  </div>
                  <p className="m-0 text-xs text-ds-muted">
                    {currency === 'USD' ? 'Pay from any Visa or Mastercard app.' : 'Pay from Payme, Click or any Uzcard, Humo, Visa or Mastercard app.'}
                  </p>
                </Step>

                <Step n={3} title="Tell us it was you">
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-ds-ink">Name</span>
                      <input value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} autoComplete="name" placeholder="Kamron Istamov" className={FIELD} />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-ds-ink">Email</span>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value.slice(0, 120))}
                        autoComplete="email"
                        placeholder="you@example.com"
                        className={FIELD}
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ds-ink">
                      Message <span className="font-normal text-ds-muted">(optional)</span>
                    </span>
                    <textarea
                      rows={2}
                      value={message}
                      onChange={(e) => setMessage(e.target.value.slice(0, 200))}
                      placeholder="Good luck to everyone preparing for IELTS"
                      className={`${FIELD} h-auto resize-y py-2.5 leading-[1.5]`}
                    />
                  </label>
                  {/* Left empty by people; bots that fill every field give themselves away. */}
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    className="absolute left-[-9999px] size-px opacity-0"
                  />
                  <p className="m-0 text-[13px] leading-normal text-ds-muted">
                    {/* The name already ends in a full stop ("Kamron I."), so the sentence adds none. */}
                    On the wall you’ll appear as <b className="font-semibold text-ds-ink">{preview}</b>{preview.endsWith('.') ? '' : '.'} We only use your email to confirm receipt.
                  </p>
                </Step>

                <div className="flex flex-col items-center gap-2.5">
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!ready || sending}
                    aria-describedby={`${ids}-hint`}
                    className={`inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[10px] text-[15px] font-semibold transition-colors ${FOCUS} ${
                      ready ? 'bg-ds-primary text-white hover:bg-ds-primary-hover disabled:opacity-70' : 'cursor-not-allowed bg-ds-track text-ds-muted'
                    }`}
                  >
                    <Heart aria-hidden="true" className="size-4" />
                    {sending ? 'Sending…' : amountOk ? `I’ve sent ${moneyWithCode(amount, currency)}` : 'I’ve sent it'}
                  </button>
                  <p id={`${ids}-hint`} className="m-0 text-center text-[13px] text-ds-muted">
                    {hint}
                  </p>
                  {error && (
                    <p role="alert" className="m-0 text-center text-[13px] font-medium text-ds-danger-text">
                      {error}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
