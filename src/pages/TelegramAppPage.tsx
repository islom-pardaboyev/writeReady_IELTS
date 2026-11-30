import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { signInWithCustomToken } from 'firebase/auth';
import { BookOpen, Check, Flame, Loader2, Megaphone, RotateCcw, LayoutDashboard, Link2, PenLine, Send, Timer, X } from 'lucide-react';
import { auth } from '@/firebase/config';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { Button } from '@/components/ui/Button';
import { sanitizeHtml } from '@/lib/sanitizeHtml';
import { TELEGRAM_BOT_URL, TELEGRAM_CHANNEL_URL } from '@/lib/links';
import { cn } from '@/lib/utils';
import { inTelegram, matchTelegramColours, telegramWebApp, type TelegramWebApp } from '@/lib/telegramWebApp';
import Logo from '/logo.svg';

/** The same shapes api/_lib/routes/tgApp.ts sends. */
interface Question {
  id: string;
  title: string;
  prompt: string;
  options: { letter: string; text: string; value: number }[];
  rightLetter: string;
  explain: string;
}

interface AppState {
  name: string;
  connected: boolean;
  streak: number;
  week: { answered: number; right: number };
  days: { label: string; answered: boolean; today: boolean; future: boolean }[];
  today: { question: Question; chosen: number | null; review: boolean } | null;
  mistakes: number;
  dailyHour: number | null;
  customToken?: string | null;
  /** Whether they follow the news channel; null when Telegram wouldn't say. Only 'open' sends it. */
  followsChannel?: boolean | null;
}

/** Set once a student closed the channel reminder (used only when the app can't check). */
const CHANNEL_DONE_KEY = 'wr-tg-channel-done';

/** One answered question on screen: what was picked and whether it was right. */
interface Answered { chosen: number; right: boolean }

class ApiError extends Error {}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/tg-app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('No connection. Check your internet and try again.');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Please try again.');
  return data;
}

/** The uid a Firebase custom token signs in as, read from its payload (the server made it, so no check is needed here). */
function uidOf(customToken: string): string | null {
  try {
    const payload = customToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(payload)) as { uid?: string }).uid ?? null;
  } catch {
    return null;
  }
}

/** The bot's question titles start with an emoji for the chat; the page has its own label. */
const plainTitle = (title: string) => title.replace(/^[^\p{L}]+/u, '');

function Html({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}

function QuestionCard({
  question,
  label,
  answered,
  busy,
  pendingOption,
  onAnswer,
}: {
  question: Question;
  /** "Today", "One more"...; left out in the mistakes list. */
  label?: string;
  answered: Answered | null;
  busy: boolean;
  /** The option just tapped, while its answer is on the way. */
  pendingOption?: number | null;
  onAnswer: (value: number) => void;
}) {
  const rightValue = question.options.find((o) => o.letter === question.rightLetter)?.value;
  return (
    <div>
      <p className="inline-flex rounded-full bg-[color-mix(in_srgb,var(--ink-blue)_10%,var(--bg-card))] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--ink-blue)]">
        {label ? `${label} · ${plainTitle(question.title)}` : plainTitle(question.title)}
      </p>
      <p className="mt-3 whitespace-pre-line text-pretty text-[15px] leading-relaxed">
        <Html html={question.prompt} />
      </p>
      <div className="mt-4 grid gap-2" role="group" aria-label="Answers">
        {question.options.map((o) => {
          const isRight = answered && o.value === rightValue;
          const isWrongPick = answered && !answered.right && o.value === answered.chosen;
          const isPending = !answered && pendingOption === o.value;
          return (
            <button
              key={o.letter}
              type="button"
              disabled={!!answered || busy}
              aria-busy={isPending || undefined}
              onClick={() => onAnswer(o.value)}
              className={cn(
                'flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-[15px] transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                !answered && !isPending && 'border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] active:bg-[var(--bg-subtle)]',
                !answered && pendingOption != null && !isPending && 'opacity-60',
                isPending && 'border-[var(--ink-blue)] bg-[color-mix(in_srgb,var(--ink-blue)_8%,var(--bg-card))]',
                answered && !isRight && !isWrongPick && 'border-[var(--border-color)] bg-[var(--bg-card)] opacity-60',
                isRight && 'border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_12%,var(--bg-card))]',
                isWrongPick && 'border-[var(--coral)] bg-[color-mix(in_srgb,var(--coral)_12%,var(--bg-card))]',
              )}
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                  isRight ? 'bg-[var(--success)] text-white' : isWrongPick ? 'bg-[var(--coral)] text-white' : isPending ? 'bg-[var(--ink-blue)] text-white' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
                )}
                aria-hidden
              >
                {isRight ? <Check className="size-4" /> : isWrongPick ? <X className="size-4" /> : isPending ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : o.letter}
              </span>
              <Html html={o.text} />
            </button>
          );
        })}
      </div>
      {pendingOption != null && !answered && (
        <p role="status" className="mt-3 text-sm text-[var(--text-secondary)]">Checking your answer…</p>
      )}
      {answered && (
        <div role="status" className="mt-4 rounded-xl bg-[var(--bg-subtle)] p-3 text-sm leading-relaxed">
          <p className={cn('font-semibold', answered.right ? 'text-[var(--success)]' : 'text-[var(--coral)]')}>
            {answered.right ? 'Correct!' : `Not quite. The answer is ${question.rightLetter}.`}
          </p>
          <p className="mt-1 text-[var(--text-secondary)]">
            <Html html={question.explain} />
          </p>
        </div>
      )}
    </div>
  );
}

const card = 'rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4';

/** The home screen's blue band: its top colour also paints Telegram's own top bar. */
const HERO_TOP = { light: '#4338ca', dark: '#312e81' } as const;

type TgUser = NonNullable<NonNullable<TelegramWebApp['initDataUnsafe']>['user']>;

/** The student's Telegram photo, or their initials when they hide it or it will not load. */
function Avatar({ user, name }: { user: TgUser | undefined; name: string }) {
  const [broken, setBroken] = useState(false);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'W';
  const box = 'size-12 shrink-0 rounded-full border-2 border-white/60';
  if (user?.photo_url && !broken) {
    return <img src={user.photo_url} alt="" width={48} height={48} referrerPolicy="no-referrer" onError={() => setBroken(true)} className={cn(box, 'object-cover')} />;
  }
  return (
    <span aria-hidden className={cn(box, 'flex items-center justify-center bg-gradient-to-br from-amber-400 to-rose-500 text-lg font-extrabold text-white')}>
      {initials}
    </span>
  );
}

/** The blue top of the home screen: who is signed in, the streak and the week. */
function Hero({ state, tgUser }: { state: AppState; tgUser: TgUser | undefined }) {
  const fullName = [tgUser?.first_name, tgUser?.last_name].filter(Boolean).join(' ') || state.name || 'WriteReady';
  const handle = tgUser?.username ? `@${tgUser.username}` : tgUser?.id ? `ID ${tgUser.id}` : null;
  const next = state.dailyHour !== null ? `next question at ${String(state.dailyHour).padStart(2, '0')}:00` : null;
  return (
    <section
      aria-label="Your streak"
      // Under Telegram's floating buttons in fullscreen, so the blue reaches the top of the screen.
      className="-mt-[var(--tg-top,0px)] bg-gradient-to-br from-[#4338ca] via-[#3b2fd0] to-[#2e24a8] pt-[calc(var(--tg-top,0px)+20px)] pb-16 text-white dark:from-[#312e81] dark:via-[#2b2775] dark:to-[#1e1b4b]"
    >
      <div className="mx-auto w-full max-w-[480px] px-4">
        <div className="flex items-center gap-3">
          <Avatar user={tgUser} name={fullName} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-[family-name:var(--font-display)] text-lg font-bold">{fullName}</h1>
            {handle && <p className="truncate text-sm text-white/75">{handle}</p>}
          </div>
          <div className="text-right">
            <p className="flex items-center justify-end gap-1 text-2xl font-extrabold leading-none tabular-nums">
              <Flame className="size-6 fill-amber-400 text-amber-300" aria-hidden />
              {state.streak}
            </p>
            <p className="mt-1 text-[11px] text-white/75">day streak</p>
          </div>
        </div>
        <div className="mt-5 flex justify-between" aria-label={`This week: ${state.week.answered} answered, ${state.week.right} right`}>
          {state.days.map((d) => (
            <div key={d.label} className="flex flex-col items-center gap-1.5">
              <span
                aria-hidden
                className={cn(
                  'flex size-8 items-center justify-center rounded-full border text-xs',
                  d.answered
                    ? 'border-white bg-white text-[#3b2fd0] dark:text-[#312e81]'
                    : d.today
                      ? 'border-2 border-white'
                      : 'border-white/30',
                )}
              >
                {d.answered ? <Check className="size-4" strokeWidth={3} /> : ''}
              </span>
              <span className={cn('text-[11px]', d.today ? 'font-bold text-white' : 'text-white/70')}>{d.label}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[13px] text-white/85">
          This week: {state.week.right} of {state.week.answered} right{next ? ` · ${next}` : ''}
        </p>
      </div>
    </section>
  );
}

const SITE_LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/writing/practice', label: 'Practice', icon: PenLine },
  { to: '/writing/mock', label: 'Mock exam', icon: Timer },
  { to: '/pricing', label: 'Plans', icon: BookOpen },
];

/**
 * The Telegram Mini App's home screen (writeready.uz/app, opened by the bot's
 * "Open WriteReady" button): today's practice question, the streak and the
 * week, the questions still to get right, and the way into the rest of the
 * site. A student whose site account is connected to their Telegram is signed
 * in on the spot. Everything goes through /api/tg-app with what Telegram
 * signed, so the page can only ever act as the Telegram account it was
 * opened from.
 */
export function TelegramAppPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [app, setApp] = useState<TelegramWebApp | null>(null);
  const [phase, setPhase] = useState<'loading' | 'outside' | 'ready' | 'failed'>(inTelegram() ? 'loading' : 'outside');
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** What is on the way: 'answer:<id>:<option>', 'more', 'mistakes', 'check' or 'connect'. */
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;
  const [channelDone, setChannelDone] = useState(() => {
    try { return localStorage.getItem(CHANNEL_DONE_KEY) === '1'; } catch { return false; }
  });
  const extraRef = useRef<HTMLElement>(null);
  const [signInUid, setSignInUid] = useState<string | null>(null);
  const [todayAnswer, setTodayAnswer] = useState<Answered | null>(null);
  const [extra, setExtra] = useState<{ question: Question; answered: Answered | null } | null>(null);
  const [view, setView] = useState<'home' | 'mistakes'>('home');
  const [mistakes, setMistakes] = useState<Question[] | null>(null);
  const initData = app?.initData ?? '';
  const opening = useRef(false);

  const open = useCallback(async (tg: TelegramWebApp) => {
    if (opening.current) return;
    opening.current = true;
    try {
      const s = await call<AppState>({ action: 'open', initData: tg.initData });
      setState(s);
      setPhase('ready');
      setError(null);
      if (s.customToken) {
        const uid = uidOf(s.customToken);
        setSignInUid(uid);
        if (uid && auth.currentUser?.uid !== uid) {
          await signInWithCustomToken(auth, s.customToken).catch((e) => {
            console.error('Telegram sign-in failed:', e);
            setSignInUid(null);
          });
        }
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
      setPhase((p) => (p === 'ready' ? p : 'failed'));
    } finally {
      opening.current = false;
    }
  }, []);

  useEffect(() => {
    if (!inTelegram()) return;
    let live = true;
    telegramWebApp().then((tg) => {
      if (!live) return;
      if (!tg?.initData) return setPhase('outside');
      setApp(tg);
      matchTelegramColours(tg);
      void open(tg);
    });
    return () => { live = false; };
  }, [open]);

  // Back from the browser (after "Connect account"): look again, so a fresh connection signs in.
  useEffect(() => {
    if (!app) return;
    const again = () => { if (document.visibilityState !== 'hidden') void open(app); };
    app.onEvent('activated', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      app.offEvent('activated', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [app, open]);

  // The mistakes list has the Telegram back button too.
  useEffect(() => {
    if (!app || view !== 'mistakes') return;
    const back = () => setView('home');
    app.BackButton.show();
    app.BackButton.onClick(back);
    return () => {
      app.BackButton.offClick(back);
      app.BackButton.hide();
    };
  }, [app, view]);

  // Telegram's own top bar (outside fullscreen) takes the hero's blue on the home screen, the page's colour elsewhere.
  const { resolvedTheme } = useTheme();
  const onHome = phase === 'ready' && view === 'home';
  useEffect(() => {
    if (!app) return;
    if (!onHome) return matchTelegramColours(app);
    try {
      app.setHeaderColor(HERO_TOP[resolvedTheme]);
    } catch { /* older Telegram versions: their own colour stays */ }
  }, [app, onHome, resolvedTheme]);

  const run = async <T,>(what: string, fn: () => Promise<T>): Promise<T | undefined> => {
    setPending(what);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
      return undefined;
    } finally {
      setPending(null);
    }
  };

  const answer = (id: string, option: number, isExtra: boolean) =>
    run(`answer:${id}:${option}`, async () => {
      const r = await call<{ right: boolean; state: AppState }>({ action: 'answer', initData, id, option });
      setState((s) => ({ ...r.state, customToken: s?.customToken, followsChannel: s?.followsChannel }));
      if (isExtra) setExtra((x) => (x ? { ...x, answered: { chosen: option, right: r.right } } : x));
      else setTodayAnswer({ chosen: option, right: r.right });
      setMistakes(null);
    });

  const more = () =>
    run('more', async () => {
      const r = await call<{ question: Question | null }>({ action: 'more', initData });
      setExtra(r.question ? { question: r.question, answered: null } : null);
      // The new question lands below the fold on a phone: bring it up.
      requestAnimationFrame(() => extraRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    });

  const showMistakes = () =>
    run('mistakes', async () => {
      const r = await call<{ mistakes: Question[] }>({ action: 'mistakes', initData });
      setMistakes(r.mistakes);
      setView('mistakes');
      window.scrollTo(0, 0);
    });

  const connect = () =>
    run('connect', async () => {
      const r = await call<{ url: string }>({ action: 'connect', initData });
      app?.openLink(r.url);
    });

  const checkEssay = () =>
    run('check', async () => {
      await call<{ ok: boolean }>({ action: 'check', initData });
      app?.close();
    });

  const shell = (children: React.ReactNode) => (
    <div className="min-h-dvh bg-[var(--bg-base)] text-[var(--text-primary)]">
      <main className="mx-auto w-full max-w-[480px] px-4 pb-10 pt-5">{children}</main>
    </div>
  );

  if (phase === 'outside') {
    return shell(
      <div className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
        <img src={Logo} width={48} height={48} className="size-12" alt="" />
        <h1 className="mt-4 text-xl font-bold">Open this page in Telegram</h1>
        <p className="mt-2 text-pretty leading-relaxed text-[var(--text-secondary)]">
          This is WriteReady's Telegram app. Open our bot and tap <b>Open WriteReady</b> next to the message box.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button asChild size="lg">
            <a href={TELEGRAM_BOT_URL} target="_blank" rel="noopener noreferrer">Open the bot</a>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/dashboard">Go to the website</Link>
          </Button>
        </div>
      </div>,
    );
  }

  if (phase === 'loading' || (phase === 'ready' && !state)) {
    return shell(
      <div className="flex min-h-[80dvh] flex-col items-center justify-center">
        <LogoLoader />
        <p role="status" className="mt-6 text-[var(--text-secondary)]">Opening WriteReady…</p>
      </div>,
    );
  }

  if (phase === 'failed' || !state) {
    return shell(
      <div className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
        <h1 className="text-xl font-bold">WriteReady didn't open</h1>
        <p role="alert" className="mt-2 text-pretty text-[var(--text-secondary)]">{error}</p>
        <Button className="mt-6" size="lg" onClick={() => { if (app) { setPhase('loading'); void open(app); } }}>
          Try again
        </Button>
      </div>,
    );
  }

  const errorLine = error && (
    <p role="alert" className="mt-4 rounded-xl border border-[var(--coral)] bg-[color-mix(in_srgb,var(--coral)_8%,var(--bg-card))] p-3 text-sm">
      {error}
    </p>
  );

  if (view === 'mistakes') {
    return shell(
      <>
        <h1 className="text-xl font-bold">My mistakes</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          The questions you got wrong. Each one comes back in a review day until you get it right.
        </p>
        {errorLine}
        {mistakes && mistakes.length === 0 ? (
          <p className={cn(card, 'mt-5 text-center text-[var(--text-secondary)]')}>No mistakes to review. Nice work!</p>
        ) : (
          <ol className="mt-5 grid gap-3">
            {mistakes?.map((q) => {
              const right = q.options.find((o) => o.letter === q.rightLetter);
              return (
                <li key={q.id} className={card}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-blue)]">{plainTitle(q.title)}</p>
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed"><Html html={q.prompt} /></p>
                  {right && (
                    <p className="mt-3 flex gap-2 text-[15px] font-medium text-[var(--success)]">
                      <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <Html html={right.text} />
                    </p>
                  )}
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]"><Html html={q.explain} /></p>
                </li>
              );
            })}
          </ol>
        )}
        <Button className="mt-5 w-full" size="lg" variant="outline" onClick={() => setView('home')}>Back</Button>
      </>,
    );
  }

  const today = state.today;
  const chosen = todayAnswer?.chosen ?? today?.chosen ?? null;
  const todayAnswered: Answered | null =
    todayAnswer ??
    (today && chosen !== null
      ? { chosen, right: today.question.options.find((o) => o.letter === today.question.rightLetter)?.value === chosen }
      : null);
  const signedIn = !!signInUid && user?.uid === signInUid;
  const pendingFor = (id: string) => {
    const m = pending?.startsWith(`answer:${id}:`) ? Number(pending.slice(`answer:${id}:`.length)) : null;
    return m === null || Number.isNaN(m) ? null : m;
  };
  // Shown until Telegram says they follow; when it can't say, until they close it.
  const showChannel = state.followsChannel === false || (state.followsChannel !== true && !channelDone);
  const closeChannel = () => {
    setChannelDone(true);
    try { localStorage.setItem(CHANNEL_DONE_KEY, '1'); } catch { /* private mode: hidden for this visit only */ }
  };
  const openChannel = () => {
    if (app) app.openTelegramLink(TELEGRAM_CHANNEL_URL);
    else window.open(TELEGRAM_CHANNEL_URL, '_blank', 'noopener');
  };
  const spin = <Loader2 className="mb-1 size-5 animate-spin text-[var(--ink-blue)] motion-reduce:animate-none" aria-hidden />;

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] text-[var(--text-primary)]">
      <Hero state={state} tgUser={app?.initDataUnsafe?.user} />
      <main className="relative mx-auto -mt-12 w-full max-w-[480px] px-4 pb-10">
      <section className="rounded-2xl bg-[var(--bg-card)] p-5 shadow-[0_12px_32px_rgba(30,20,90,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.4)]" aria-label="Today's question">
        {today ? (
          <QuestionCard
            question={today.question}
            label={today.review ? "Today's review" : 'Today'}
            answered={todayAnswered}
            busy={busy}
            pendingOption={pendingFor(today.question.id)}
            onAnswer={(v) => answer(today.question.id, v, false)}
          />
        ) : (
          <p className="text-[var(--text-secondary)]">No question today. Come back tomorrow!</p>
        )}
        {todayAnswered && !extra && (
          <Button className="mt-4 w-full" variant="outline" disabled={busy} loading={pending === 'more'} onClick={more}>{pending === 'more' ? 'Finding a question…' : 'One more question'}</Button>
        )}
      </section>

      {errorLine}

      {!extra && pending === 'more' && (
        <section className={cn(card, 'mt-3 p-5')} aria-label="Loading one more question" aria-busy>
          <div className="animate-pulse motion-reduce:animate-none">
            <div className="h-6 w-40 rounded-full bg-[var(--bg-subtle)]" />
            <div className="mt-4 h-4 w-full rounded bg-[var(--bg-subtle)]" />
            <div className="mt-2 h-4 w-3/4 rounded bg-[var(--bg-subtle)]" />
            <div className="mt-5 grid gap-2">
              {[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-xl bg-[var(--bg-subtle)]" />)}
            </div>
          </div>
        </section>
      )}

      {extra && (
        <section ref={extraRef} className={cn(card, 'mt-3 scroll-mt-4 p-5', pending === 'more' && extra.answered && 'opacity-60')} aria-label="One more question">
          <QuestionCard
            question={extra.question}
            label="One more"
            answered={extra.answered}
            busy={busy}
            pendingOption={pendingFor(extra.question.id)}
            onAnswer={(v) => answer(extra.question.id, v, true)}
          />
          {extra.answered && (
            <Button className="mt-4 w-full" variant="outline" disabled={busy} loading={pending === 'more'} onClick={more}>{pending === 'more' ? 'Finding a question…' : 'One more question'}</Button>
          )}
        </section>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={showMistakes}
          disabled={busy}
          className={cn(card, 'flex flex-col items-start gap-1 text-left transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]')}
        >
          {pending === 'mistakes' ? spin : <RotateCcw className="mb-1 size-5 text-[var(--ink-blue)]" aria-hidden />}
          <span className="font-semibold">My mistakes</span>
          <span className="text-sm text-[var(--text-secondary)]">
            {state.mistakes === 0 ? 'Nothing to review' : `${state.mistakes} to review`}
          </span>
        </button>
        <button
          type="button"
          onClick={checkEssay}
          disabled={busy}
          className={cn(card, 'flex flex-col items-start gap-1 text-left transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]')}
        >
          {pending === 'check' ? spin : <Send className="mb-1 size-5 text-[var(--ink-blue)]" aria-hidden />}
          <span className="font-semibold">Check an essay</span>
          <span className="text-sm text-[var(--text-secondary)]">The bot asks for it in the chat</span>
        </button>
      </div>

      {showChannel && (
        <section className={cn(card, 'mt-3')} aria-label="Follow our channel">
          <div className="flex items-start gap-3">
            <Megaphone className="mt-0.5 size-5 shrink-0 text-[var(--ink-blue)]" aria-hidden />
            <div className="flex-1">
              <h2 className="font-semibold">Follow @writeready_ielts</h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                To get the most from the bot, follow our Telegram channel. New questions, tips and features come there first.
              </p>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Button className="flex-1" onClick={openChannel}>Open the channel</Button>
            {state.followsChannel !== false && (
              <Button variant="outline" onClick={closeChannel}>I've joined</Button>
            )}
          </div>
        </section>
      )}

      {state.connected ? (
        <section className="mt-6" aria-label="WriteReady website">
          <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
            {signedIn
              ? 'Your WriteReady account'
              : signInUid
                ? 'Signing you in…'
                : "We couldn't sign you in. Close WriteReady and open it again."}
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {SITE_LINKS.map(({ to, label, icon: Icon }) => (
              <button
                key={to}
                type="button"
                disabled={!signedIn}
                onClick={() => navigate(to)}
                className={cn(card, 'flex items-center gap-2.5 text-left font-semibold transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-50')}
              >
                <Icon className="size-4 text-[var(--ink-blue)]" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className={cn(card, 'mt-6')} aria-label="Connect your account">
          <div className="flex items-start gap-3">
            <Link2 className="mt-0.5 size-5 shrink-0 text-[var(--ink-blue)]" aria-hidden />
            <div>
              <h2 className="font-semibold">Use the full WriteReady here</h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                Connect your WriteReady account once: sign in or sign up in the browser, then come back. After that,
                your dashboard, practice, mock exams and reports open right here in Telegram.
              </p>
            </div>
          </div>
          <Button className="mt-4 w-full" size="lg" disabled={busy} loading={pending === 'connect'} onClick={connect}>Connect account</Button>
        </section>
      )}
      </main>
    </div>
  );
}
