import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { signInWithCustomToken } from 'firebase/auth';
import { BookOpen, ChevronRight, Loader2, Megaphone, RotateCcw, Link2, Send } from 'lucide-react';
import { auth } from '@/firebase/config';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { Button } from '@/components/ui/Button';
import { Vocabulary } from '@/components/miniapp/Vocabulary';
import { call, ApiError, type VocabBundle } from '@/components/miniapp/api';
import { seedVocab } from '@/components/miniapp/cache';
import { Chip, OptionRow, OutlineButton, PrimaryButton, Skeleton, Skeletons, type OptionState } from '@/components/miniapp/ui';
import { PLAN_INFO, effectivePlan } from '@/lib/plans';
import { sanitizeHtml } from '@/lib/sanitizeHtml';
import { TELEGRAM_BOT_URL } from '@/lib/links';
import { cn } from '@/lib/utils';
import { initDataFromAddress, inTelegram, matchTelegramColours, scrollToTop, takeEarlyOpen, telegramWebApp, telegramWebAppLoaded, type TelegramWebApp } from '@/lib/telegramWebApp';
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
  /** The Vocabulary list and the "Continue" topic, sent with the first open of a visit. Handed to Vocabulary, not kept. */
  vocab?: VocabBundle;
  /** Channels to join before the app works (api/_lib/channelGate.ts). Only 'open' sends it. */
  joinFirst?: { name: string; url: string }[];
}

/** One answered question on screen: what was picked and whether it was right. */
interface Answered { chosen: number; right: boolean }

/** The value of the right option. The question already carries its answer, so the page marks a pick without asking the server. */
const rightValueOf = (q: Question) => q.options.find((o) => o.letter === q.rightLetter)?.value;

/**
 * The streak and the week as they will be once an answer is saved, so the top
 * of the screen moves at once. The same counting as recordAnswer in
 * api/_lib/studentBot.ts; the server's own numbers replace these when the save
 * comes back.
 */
function withAnswer(s: AppState, right: boolean): AppState {
  const today = s.days.find((d) => d.today);
  const first = !!today && !today.answered;
  return {
    ...s,
    streak: first ? s.streak + 1 : s.streak,
    week: { answered: s.week.answered + 1, right: s.week.right + (right ? 1 : 0) },
    days: s.days.map((d) => (d.today ? { ...d, answered: true } : d)),
  };
}

/** Saving an answer: tries again on a bad connection before giving up. */
const SAVE_TRIES = 3;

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
  onAnswer,
  aside,
}: {
  question: Question;
  /** "Today", "One more"...; left out in the mistakes list. */
  label?: string;
  answered: Answered | null;
  busy: boolean;
  onAnswer: (value: number) => void;
  /** Shown at the right of the label: "4/5 this week". */
  aside?: string;
}) {
  const rightValue = rightValueOf(question);
  const stateOf = (value: number): OptionState => {
    if (!answered) return 'idle';
    if (value === rightValue) return 'right';
    return !answered.right && value === answered.chosen ? 'wrong' : 'dim';
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Chip>{label ? `${label} · ${plainTitle(question.title)}` : plainTitle(question.title)}</Chip>
        {aside && <span className="shrink-0 text-[12px] text-[var(--mx-muted)]">{aside}</span>}
      </div>
      <p className="whitespace-pre-line text-pretty text-[16px] font-bold">
        <Html html={question.prompt} />
      </p>
      <div className="flex flex-col gap-2" role="group" aria-label="Answers">
        {question.options.map((o) => (
          <OptionRow
            key={o.letter}
            letter={o.letter}
            state={stateOf(o.value)}
            disabled={!!answered || busy}
            onClick={() => onAnswer(o.value)}
          >
            <Html html={o.text} />
          </OptionRow>
        ))}
      </div>
      {answered && (
        <div
          role="status"
          className={cn(
            'mx-rise rounded-xl px-3 py-2.5 text-[13px] leading-[1.45]',
            answered.right ? 'bg-[var(--mx-ok-bg)] text-[var(--mx-ok-strong)]' : 'bg-[var(--mx-err-bg)] text-[var(--mx-err-strong)]',
          )}
        >
          <b>{answered.right ? 'Correct!' : `Not quite. The answer is ${question.rightLetter}.`}</b>{' '}
          <Html html={question.explain} />
        </div>
      )}
    </div>
  );
}

/** A white card of the Mini App design. */
const card = 'rounded-[18px] border border-[var(--mx-border)] bg-[var(--mx-card)]';

/** The home screen's header gradient starts with this colour; Telegram's own top bar takes it. */
const HERO_TOP = { light: '#4A40DC', dark: '#312e81' } as const;

type TgUser = NonNullable<NonNullable<TelegramWebApp['initDataUnsafe']>['user']>;

/** The student's Telegram photo, or their initials when they hide it or it will not load. */
function Avatar({ user, name }: { user: TgUser | undefined; name: string }) {
  const [broken, setBroken] = useState(false);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'W';
  // 48px picture inside a 2px ring, as in the design.
  const box = 'size-[52px] shrink-0 rounded-full border-2 border-white/50';
  if (user?.photo_url && !broken) {
    return <img src={user.photo_url} alt="" width={52} height={52} referrerPolicy="no-referrer" onError={() => setBroken(true)} className={cn(box, 'object-cover')} />;
  }
  return (
    <span aria-hidden className={cn(box, 'flex items-center justify-center bg-gradient-to-br from-amber-400 to-rose-500 text-[18px] font-extrabold text-white')}>
      {initials}
    </span>
  );
}

/** "Good morning" by the phone's clock. */
function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** The indigo top of the home screen: who is signed in, the streak and the week. */
function Hero({ state, tgUser }: { state: AppState; tgUser: TgUser | undefined }) {
  const fullName = [tgUser?.first_name, tgUser?.last_name].filter(Boolean).join(' ') || state.name || 'WriteReady';
  return (
    <section
      aria-label="Your streak"
      // Under Telegram's floating buttons in fullscreen, so the colour reaches the top of the screen.
      className="mx-screen -mt-[var(--tg-top,0px)] bg-[image:var(--mx-hero)] pt-[calc(var(--tg-top,0px)+20px)] pb-[72px] text-white"
    >
      <div className="mx-auto flex w-full max-w-[480px] flex-col gap-[18px] px-5">
        <div className="flex items-center gap-3">
          <Avatar user={tgUser} name={fullName} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-[13px] text-[#D9D7FF]">{greeting()}</p>
            <h1 className="truncate text-[18px] font-extrabold">{fullName}</h1>
          </div>
          <p className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/[.14] px-3 py-2 text-[15px] font-extrabold" aria-label={`${state.streak} day streak`}>
            <span>🔥 {state.streak}</span>
            <span className="text-[12px] font-medium text-[#E4E2FF]">{state.streak === 1 ? 'day' : 'days'}</span>
          </p>
        </div>
        <div className="grid grid-cols-7 gap-1" aria-label={`This week: ${state.week.answered} answered, ${state.week.right} right`}>
          {state.days.map((d) => (
            <div key={d.label} className="flex flex-col items-center gap-1.5">
              <span
                aria-hidden
                className={cn(
                  'box-border flex size-[34px] items-center justify-center rounded-full transition-colors duration-300',
                  d.answered ? 'bg-white' : d.today ? 'border-[2.5px] border-white' : 'border-[1.5px] border-white/35',
                )}
              >
                {d.answered && (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3F35C9" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                )}
              </span>
              <span className={cn('text-[11px]', d.today ? 'font-extrabold' : 'font-medium', d.answered || d.today ? 'text-white' : 'text-[#C9C6FF]')}>{d.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The site's pages, and every writing mode (the same four as the "Go to" menu in src/components/writing/ModeMenu.tsx). */
const SITE_LINKS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/writing/mock', label: 'Mock exam', meta: '60 min' },
  { to: '/writing/practice', label: 'Practice', meta: 'Task 1 + 2' },
  { to: '/writing/quick', label: 'Quick Write', meta: 'One task' },
  { to: '/writing/relax', label: 'Relax', meta: 'Your own question' },
  { to: '/pricing', label: 'Plans' },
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
  const { user, profile } = useAuth();
  const [app, setApp] = useState<TelegramWebApp | null>(null);
  const [phase, setPhase] = useState<'loading' | 'outside' | 'ready' | 'failed'>(inTelegram() ? 'loading' : 'outside');
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** What is on the way: 'more', 'mistakes', 'check' or 'connect'. (Answers save in the background.) */
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;
  const [checkingJoin, setCheckingJoin] = useState(false);
  const extraRef = useRef<HTMLElement>(null);
  const [signInUid, setSignInUid] = useState<string | null>(null);
  const [todayAnswer, setTodayAnswer] = useState<Answered | null>(null);
  const [extra, setExtra] = useState<{ question: Question; answered: Answered | null } | null>(null);
  const [view, setView] = useState<'home' | 'mistakes' | 'vocab'>(() => {
    // Back from Mock or Practice opened in Vocabulary: straight back there.
    try { return sessionStorage.getItem('wr-app-vocab') ? 'vocab' : 'home'; } catch { return 'home'; }
  });
  const [mistakes, setMistakes] = useState<Question[] | null>(null);
  /** What Telegram signed: from the address at once, or from Telegram's script once it loads. */
  const [initData, setInitData] = useState(() => (inTelegram() ? initDataFromAddress() : ''));
  const opening = useRef(false);
  /** The first open of a visit also asks for the Vocabulary data (index.html's early request does the same). */
  const bundled = useRef(false);

  const open = useCallback(async (data: string) => {
    if (opening.current) return;
    opening.current = true;
    try {
      // The first time, index.html has usually asked already, while the code was downloading.
      const early = await takeEarlyOpen(data);
      if (early && !early.ok) throw new ApiError((early.data as { error?: string }).error ?? 'Something went wrong. Please try again.');
      const answer = early ? (early.data as AppState) : await call<AppState>({ action: 'open', initData: data, ...(bundled.current ? {} : { bundle: true }) });
      bundled.current = true;
      const { vocab, ...s } = answer;
      if (vocab) seedVocab(data, vocab);
      setState(s);
      setPhase('ready');
      setError(null);
      if (s.customToken) {
        const uid = uidOf(s.customToken);
        setSignInUid(uid);
        // The session this phone already keeps is read first: still signed in
        // as this account (every open after the first), nothing more to do.
        await auth.authStateReady();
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
    // The home screen does not wait for Telegram's script: what Telegram
    // signed is already in the address, so the request goes out at once.
    const fromAddress = initDataFromAddress();
    if (fromAddress) void open(fromAddress);
    telegramWebApp().then((tg) => {
      if (!live) return;
      if (tg) {
        setApp(tg);
        matchTelegramColours(tg);
      }
      const data = tg?.initData || fromAddress;
      if (!data) return setPhase('outside');
      setInitData(data);
      if (!fromAddress) void open(data);
    });
    // telegram.org slower than the wait above: the back button and colours still come once it loads.
    void telegramWebAppLoaded().then((tg) => {
      if (!live || !tg) return;
      setApp((a) => a ?? tg);
      matchTelegramColours(tg);
    });
    return () => { live = false; };
  }, [open]);

  // Back from the browser (after "Connect account"): look again, so a fresh connection signs in.
  useEffect(() => {
    if (!initData) return;
    const again = () => { if (document.visibilityState !== 'hidden') void open(initData); };
    app?.onEvent('activated', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      app?.offEvent('activated', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [app, initData, open]);

  // The mistakes list has the Telegram back button too.
  useEffect(() => {
    if (!app || view !== 'mistakes') return;
    const back = () => { setView('home'); scrollToTop(); };
    app.BackButton.show();
    app.BackButton.onClick(back);
    return () => {
      app.BackButton.offClick(back);
      app.BackButton.hide();
    };
  }, [app, view]);

  // The phone's back (Android's back button and gesture) closes the Mini App
  // unless Telegram's back button is showing. So on the home screen, when the
  // student came here from another page of the site, it shows and goes back
  // to that page, like the browser's back. With nothing behind it, back
  // closes WriteReady, as Telegram's own close button does.
  useEffect(() => {
    if (!app || phase !== 'ready' || view !== 'home') return;
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx <= 0) return;
    const back = () => navigate(-1);
    app.BackButton.show();
    app.BackButton.onClick(back);
    return () => {
      app.BackButton.offClick(back);
      app.BackButton.hide();
    };
  }, [app, phase, view, navigate]);

  // Telegram's own top bar (outside fullscreen) takes the hero's blue on the home screen, the page's colour elsewhere.
  const { resolvedTheme } = useTheme();
  const onHome = phase === 'ready' && view === 'home';
  useEffect(() => {
    if (!app) return;
    // Vocabulary paints the bar itself (its effect runs before this one).
    if (view === 'vocab') return;
    if (!onHome) return matchTelegramColours(app);
    try {
      app.setHeaderColor(HERO_TOP[resolvedTheme]);
    } catch { /* older Telegram versions: their own colour stays */ }
  }, [app, onHome, view, resolvedTheme]);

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

  /** The answers still being saved, one after another; "One more" waits for them, since the server checks against the question it gave. */
  const saving = useRef<Promise<void>>(Promise.resolve());

  const save = async (id: string, option: number) => {
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await call<{ state: AppState }>({ action: 'answer', initData, id, option });
        setState((s) => ({ ...r.state, customToken: s?.customToken, joinFirst: s?.joinFirst }));
        return;
      } catch (e) {
        // A refusal (the question changed) will not go better the second time.
        const offline = e instanceof ApiError && /connection|too long/i.test(e.message);
        if (!offline || attempt >= SAVE_TRIES) {
          setError(e instanceof ApiError ? `Your answer was not saved. ${e.message}` : 'Your answer was not saved. Please try again later.');
          return;
        }
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  };

  /** Marks the answer at once from the question itself; the server only keeps the score, in the background. */
  const answer = (question: Question, option: number, isExtra: boolean) => {
    const right = rightValueOf(question) === option;
    if (isExtra) setExtra((x) => (x ? { ...x, answered: { chosen: option, right } } : x));
    else setTodayAnswer({ chosen: option, right });
    setState((s) => (s ? withAnswer(s, right) : s));
    setMistakes(null);
    setError(null);
    saving.current = saving.current.then(() => save(question.id, option));
  };

  const more = () =>
    run('more', async () => {
      await saving.current;
      const r = await call<{ question: Question | null }>({ action: 'more', initData });
      setExtra(r.question ? { question: r.question, answered: null } : null);
      // The new question lands below the fold on a phone: bring it up.
      requestAnimationFrame(() => extraRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    });

  /** Opens the list at once; cards stand in for it until it comes. */
  const showMistakes = () => {
    setView('mistakes');
    scrollToTop();
    void run('mistakes', async () => {
      await saving.current;
      const r = await call<{ mistakes: Question[] }>({ action: 'mistakes', initData });
      setMistakes(r.mistakes);
    });
  };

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

  /** `fade` off for the loading screen, whose logo takes over from the splash without a blink. */
  const shell = (children: React.ReactNode, fade = true) => (
    <div data-miniapp className="min-h-dvh">
      <main className={cn('mx-auto w-full max-w-[480px] px-4 pb-10 pt-5', fade && 'mx-screen')}>{children}</main>
    </div>
  );

  if (phase === 'outside') {
    return shell(
      <div className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
        <img src={Logo} width={48} height={48} className="size-12" alt="" />
        <h1 className="mt-4 text-xl font-extrabold">Open this page in Telegram</h1>
        <p className="mt-2 text-pretty leading-relaxed text-[var(--mx-muted)]">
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
        <p role="status" className="mt-6 text-[var(--mx-muted)]">Opening WriteReady…</p>
      </div>,
      false,
    );
  }

  if (phase === 'failed' || !state) {
    return shell(
      <div className="flex min-h-[80dvh] flex-col items-center justify-center gap-6 text-center">
        <div>
          <h1 className="text-xl font-extrabold">WriteReady didn't open</h1>
          <p role="alert" className="mt-2 text-pretty text-[var(--mx-muted)]">{error}</p>
        </div>
        <PrimaryButton onClick={() => { if (initData) { setPhase('loading'); void open(initData); } }}>Try again</PrimaryButton>
      </div>,
    );
  }

  const errorLine = error && (
    <p role="alert" className="rounded-xl bg-[var(--mx-err-bg)] px-3 py-2.5 text-[13px] text-[var(--mx-err-text)]">
      {error}
    </p>
  );

  const signedIn = !!signInUid && user?.uid === signInUid;

  if (view === 'vocab') {
    return <Vocabulary app={app} initData={initData} signedIn={signedIn} onExit={() => { setView('home'); scrollToTop(); }} />;
  }

  if (view === 'mistakes') {
    return shell(
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] font-extrabold tracking-[-.02em]">My mistakes</h1>
          <p className="text-[14px] leading-normal text-[var(--mx-muted)]">
            The questions you got wrong. Each one comes back in a review day until you get it right.
          </p>
        </div>
        {errorLine}
        {!mistakes ? (
          pending === 'mistakes' || !error ? (
            <Skeletons label="Loading your mistakes" className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className={cn(card, 'flex flex-col gap-3 rounded-[20px] p-4')}>
                  <Skeleton className="h-6 w-32 rounded-full" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-[52px] rounded-[14px]" />
                </div>
              ))}
            </Skeletons>
          ) : (
            <OutlineButton onClick={showMistakes}>Try again</OutlineButton>
          )
        ) : mistakes.length === 0 ? (
          <p className={cn(card, 'mx-rise p-6 text-center text-[14px] text-[var(--mx-muted)]')}>No mistakes to review. Nice work!</p>
        ) : (
          <ol className="mx-stagger flex flex-col gap-3">
            {mistakes.map((q) => {
              const right = q.options.find((o) => o.letter === q.rightLetter);
              return (
                <li key={q.id} className={cn(card, 'flex flex-col gap-3 rounded-[20px] p-4')}>
                  <Chip>{plainTitle(q.title)}</Chip>
                  <p className="whitespace-pre-line text-[15px] font-semibold leading-normal"><Html html={q.prompt} /></p>
                  {right && (
                    <div className="flex items-center gap-3 rounded-[14px] border-[1.5px] border-[var(--mx-ok)] bg-[var(--mx-ok-bg)] p-3 text-[14px] leading-[1.4]">
                      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--mx-ok)] text-[13px] font-bold text-white">{right.letter}</span>
                      <Html html={right.text} />
                    </div>
                  )}
                  <p className="text-[13px] leading-normal text-[var(--mx-body-2)]"><Html html={q.explain} /></p>
                </li>
              );
            })}
          </ol>
        )}
        <OutlineButton onClick={() => { setView('home'); scrollToTop(); }}>Back</OutlineButton>
      </div>,
    );
  }

  if (state.joinFirst?.length) {
    const checkAgain = async () => {
      if (!initData) return;
      setCheckingJoin(true);
      await open(initData);
      setCheckingJoin(false);
    };
    return shell(
      <div className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-[var(--mx-tint)]">
          <Megaphone className="size-7 text-[var(--mx-primary-text)]" aria-hidden />
        </span>
        <h1 className="mt-4 text-xl font-extrabold">Join our channel first</h1>
        <p className="mt-2 text-pretty leading-relaxed text-[var(--mx-muted)]">
          To use WriteReady here, join our Telegram channel. New questions, tips and features come there first.
        </p>
        <div className="mt-6 flex w-full flex-col gap-2">
          {state.joinFirst.map((c) => (
            <PrimaryButton key={c.name} onClick={() => app?.openTelegramLink(c.url)}>Join {c.name}</PrimaryButton>
          ))}
          <OutlineButton loading={checkingJoin} onClick={checkAgain}>
            {checkingJoin ? 'Checking…' : "I've joined"}
          </OutlineButton>
        </div>
        {error && !checkingJoin && <p role="alert" className="mt-4 text-[14px] text-[var(--mx-err-text)]">{error}</p>}
      </div>,
    );
  }

  const today = state.today;
  const chosen = todayAnswer?.chosen ?? today?.chosen ?? null;
  const todayAnswered: Answered | null =
    todayAnswer ?? (today && chosen !== null ? { chosen, right: rightValueOf(today.question) === chosen } : null);
  const spin = <Loader2 className="size-[18px] animate-spin text-[var(--mx-primary-text)] motion-reduce:animate-none" aria-hidden />;
  const planLabel = signedIn && profile ? PLAN_INFO[effectivePlan(profile)].label : undefined;
  const tile = cn(card, 'flex flex-col items-start gap-2.5 p-3.5 text-left transition-colors active:bg-[var(--mx-tint-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)] disabled:opacity-60');
  const oneMore = (
    <OutlineButton disabled={busy} loading={pending === 'more'} onClick={more}>
      {pending === 'more' ? 'Finding a question…' : 'One more question'}
    </OutlineButton>
  );

  return (
    <div data-miniapp className="min-h-dvh">
      <Hero state={state} tgUser={app?.initDataUnsafe?.user} />
      <main className="mx-stagger relative mx-auto -mt-14 flex w-full max-w-[480px] flex-col gap-3.5 px-4 pb-6">
        <section className="flex flex-col gap-3 rounded-[22px] bg-[var(--mx-card)] p-[18px] shadow-[var(--mx-hero-shadow)]" aria-label="Today's question">
          {today ? (
            <QuestionCard
              question={today.question}
              label={today.review ? "Today's review" : 'Today'}
              aside={state.week.answered ? `${state.week.right}/${state.week.answered} this week` : undefined}
              answered={todayAnswered}
              busy={busy}
              onAnswer={(v) => answer(today.question, v, false)}
            />
          ) : (
            <p className="text-[var(--mx-muted)]">No question today. Come back tomorrow!</p>
          )}
          {todayAnswered && !extra && oneMore}
        </section>

        {errorLine}

        {!extra && pending === 'more' && (
          <section className={cn(card, 'rounded-[22px] p-[18px]')}>
            <Skeletons label="Loading one more question" className="flex flex-col gap-3">
              <Skeleton className="h-6 w-40 rounded-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 rounded-[14px]" />)}
            </Skeletons>
          </section>
        )}

        {extra && (
          <section
            ref={extraRef}
            className={cn(card, 'flex scroll-mt-4 flex-col gap-3 rounded-[22px] p-[18px]', pending === 'more' && extra.answered && 'opacity-60')}
            aria-label="One more question"
          >
            <QuestionCard
              question={extra.question}
              label="One more"
              answered={extra.answered}
              busy={busy}
              onAnswer={(v) => answer(extra.question, v, true)}
            />
            {extra.answered && oneMore}
          </section>
        )}

        <button
          type="button"
          onClick={() => { setView('vocab'); scrollToTop(); }}
          className="flex items-center gap-3.5 rounded-[22px] bg-[var(--mx-dark-card)] p-4 text-left text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)] focus-visible:ring-offset-2 dark:ring-1 dark:ring-[var(--mx-border)]"
        >
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--mx-yellow)]">
            <BookOpen className="size-[26px] text-[#111827]" strokeWidth={2} aria-hidden />
          </span>
          <span className="flex flex-1 flex-col gap-[3px]">
            <span className="flex items-center gap-2">
              <span className="text-[16px] font-extrabold">Vocabulary</span>
              <span className="rounded-full bg-[var(--mx-yellow)] px-[7px] py-0.5 text-[10px] font-extrabold text-[#111827]">NEW</span>
            </span>
            <span className="text-[13px] text-[var(--mx-dark-card-text)]">Topic words for your essays</span>
          </span>
          <ChevronRight className="size-5 shrink-0" aria-hidden />
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={showMistakes} disabled={busy} className={tile}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--mx-err-bg)]">
              {pending === 'mistakes' ? spin : <RotateCcw className="size-[18px] text-[var(--mx-err-text)]" aria-hidden />}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] font-bold">My mistakes</span>
              <span className="text-[12px] text-[var(--mx-muted)]">{state.mistakes === 0 ? 'Nothing to review' : `${state.mistakes} to review`}</span>
            </span>
          </button>
          <button type="button" onClick={checkEssay} disabled={busy} className={tile}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--mx-tint)]">
              {pending === 'check' ? spin : <Send className="size-[18px] text-[var(--mx-primary-text)]" aria-hidden />}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] font-bold">Check an essay</span>
              <span className="text-[12px] text-[var(--mx-muted)]">Send it in the chat</span>
            </span>
          </button>
        </div>

        {state.connected ? (
          <section className="flex flex-col gap-2" aria-label="WriteReady website">
            <h2 className="flex items-center gap-1.5 px-1 pt-1 text-[13px] font-bold text-[var(--mx-muted)]">
              {!signedIn && signInUid && <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />}
              {signedIn
                ? 'Your account'
                : signInUid
                  ? 'Signing you in…'
                  : "We couldn't sign you in. Close WriteReady and open it again."}
            </h2>
            <div className={cn(card, 'flex flex-col overflow-hidden')}>
              {SITE_LINKS.map(({ to, label, meta }, i) => (
                <button
                  key={to}
                  type="button"
                  disabled={!signedIn}
                  onClick={() => navigate(to)}
                  className={cn(
                    'flex items-center gap-3 px-4 py-3.5 text-left focus-visible:bg-[var(--mx-tint-2)] focus-visible:outline-none active:bg-[var(--mx-tint-2)] disabled:opacity-50',
                    i > 0 && 'border-t border-[var(--mx-divider)]',
                  )}
                >
                  <span aria-hidden className="size-2 rounded-full bg-[var(--mx-primary)]" />
                  <span className="flex-1 text-[15px] font-semibold">{label}</span>
                  {to === '/pricing' && signedIn && !profile ? (
                    <Skeletons label="Loading your plan"><Skeleton className="h-3 w-10" /></Skeletons>
                  ) : (
                    (to === '/pricing' ? planLabel : meta) && <span className="mx-rise text-[12px] text-[var(--mx-muted)]">{to === '/pricing' ? planLabel : meta}</span>
                  )}
                  <ChevronRight className="size-4 text-[var(--mx-icon)]" aria-hidden />
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section className={cn(card, 'flex flex-col gap-4 p-4')} aria-label="Connect your account">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--mx-tint)]">
                <Link2 className="size-[18px] text-[var(--mx-primary-text)]" aria-hidden />
              </span>
              <div className="flex flex-col gap-1">
                <h2 className="text-[15px] font-bold">Use the full WriteReady here</h2>
                <p className="text-[13px] leading-normal text-[var(--mx-muted)]">
                  Connect your WriteReady account once: sign in or sign up in the browser, then come back. After that,
                  your dashboard, practice, mock exams and reports open right here in Telegram.
                </p>
              </div>
            </div>
            <PrimaryButton disabled={busy} loading={pending === 'connect'} onClick={connect}>Connect account</PrimaryButton>
          </section>
        )}
      </main>
    </div>
  );
}
