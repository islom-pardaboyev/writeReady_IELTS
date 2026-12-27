import phoneArt from '@/assets/people/phone.svg';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { signInWithCustomToken } from 'firebase/auth';
import { Loader2, LogIn, LogOut, Link2, Share2, SmartphoneNfc } from 'lucide-react';
import { auth } from '@/firebase/config';
import { background } from '@/lib/background';
import { useAuth } from '@/hooks/useAuth';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/Button';
import { Vocabulary } from '@/components/miniapp/Vocabulary';
import { HomeScreen, type WriteMode } from '@/components/miniapp/HomeScreen';
import { WriteScreen } from '@/components/miniapp/WriteScreen';
import { MyProgress } from '@/components/miniapp/MyProgress';
import { BandCalcScreen } from '@/components/miniapp/BandCalcScreen';
import { LevelTestScreen } from '@/components/miniapp/LevelTestScreen';
import { ProfileScreen, LoadingValue, type ProfileLink } from '@/components/miniapp/ProfileScreen';
import { TabBar, TAB_BAR_ROOM, type Tab } from '@/components/miniapp/TabBar';
import { MistakesScreen } from '@/components/miniapp/MistakesScreen';
import { OwnMistakes } from '@/components/miniapp/OwnMistakes';
import { ChannelGate, type GateNotice } from '@/components/miniapp/ChannelGate';
import { ExamCard } from '@/components/miniapp/ExamCard';
import { call, ApiError, onJoinRequired, type JoinChannel, type TopicSummary } from '@/components/miniapp/api';
import { readCache, seedVocab } from '@/components/miniapp/cache';
import { answerHaptic, rightValueOf, type Answered, type AppState, type GoalView, type MistakeQuestion, type OwnMistakeCard, type Question } from '@/components/miniapp/practice';
import { PrimaryButton } from '@/components/miniapp/ui';
import { PLAN_INFO, effectivePlan } from '@/lib/plans';
import { targetBandValue } from '@/lib/studyGoal';
import { freeReportBackOn, hasFreeReport } from '@/lib/freeAllowance';
import { TELEGRAM_BOT_URL } from '@/lib/links';
import { cn } from '@/lib/utils';
import { initDataFromAddress, inTelegram, matchTelegramColours, scrollToTop, takeEarlyOpen, telegramWebApp, telegramWebAppLoaded, type TelegramWebApp } from '@/lib/telegramWebApp';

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

/**
 * Signed out on this phone: the Telegram account stays connected, but the Mini App
 * does not sign it in again on open. Kept per account, cleared by "Sign in again".
 */
const SIGNED_OUT_KEY = 'wr-app-signed-out';
function signedOutUid(): string | null {
  try {
    return localStorage.getItem(SIGNED_OUT_KEY);
  } catch {
    return null;
  }
}
function setSignedOutUid(uid: string | null) {
  try {
    if (uid) localStorage.setItem(SIGNED_OUT_KEY, uid);
    else localStorage.removeItem(SIGNED_OUT_KEY);
  } catch {
    // No storage (private mode): nothing to keep, the next open signs in again.
  }
}


/** Vocabulary keeps where the student was here (src/components/miniapp/Vocabulary.tsx), so coming back from Mock or Practice lands on the same screen. */
const VOCAB_STACK_KEY = 'wr-app-vocab';

type VocabList = { topics: TopicSummary[]; continueId: string | null };

/**
 * The Telegram Mini App (writeready.uz/app, opened by the bot's "Open
 * WriteReady" button), laid out as in the handoff "design_handoff_mini_app":
 * a bottom tab bar with Home · Write · Words · Mistakes · Profile. A student
 * whose site account is connected to their Telegram is signed in on the spot.
 * Everything goes through /api/tg-app with what Telegram signed, so the page
 * can only ever act as the Telegram account it was opened from.
 */
export function TelegramAppPage() {
  const navigate = useNavigate();
  const { user, profile, logOut } = useAuth();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [app, setApp] = useState<TelegramWebApp | null>(null);
  const [phase, setPhase] = useState<'loading' | 'outside' | 'ready' | 'failed'>(inTelegram() ? 'loading' : 'outside');
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** What is on the way: 'more', 'mistakes', 'check' or 'connect'. (Answers save in the background.) */
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;
  const [checkingJoin, setCheckingJoin] = useState(false);
  /** They tapped "I've joined" and the channel still does not list them. */
  const [stillOut, setStillOut] = useState(false);
  /** Just joined: the join screen says so for a moment before the app shows. */
  const [welcome, setWelcome] = useState(false);
  /** The channels the join screen is showing; null while it is not up. */
  const gated = useRef<JoinChannel[] | null>(null);
  const [signInUid, setSignInUid] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  /** The answer just given to the daily question, kept with its day and question so it never marks another one. */
  const [todayAnswer, setTodayAnswer] = useState<{ day: string; id: string; answered: Answered } | null>(null);
  /** The question "Next question" brought, which takes the card's place for the rest of that day; `no` counts them. */
  const [extra, setExtra] = useState<{ day: string; no: number; question: Question; answered: Answered | null } | null>(null);
  const [view, setView] = useState<Tab>(() => {
    // Back from Mock or Practice opened in Vocabulary: straight back there.
    try { return sessionStorage.getItem(VOCAB_STACK_KEY) ? 'words' : 'home'; } catch { return 'home'; }
  });
  /** A tool screen opened from Profile (band calculator, level test); it takes the whole screen. */
  const [tool, setTool] = useState<'calc' | 'level' | null>(null);
  const openTool = (t: 'calc' | 'level' | null) => {
    setTool(t);
    scrollToTop();
  };
  const [mistakes, setMistakes] = useState<MistakeQuestion[] | null>(null);
  /** "From your essays" on My mistakes: sentences a full report corrected (null until loaded). */
  const [ownCards, setOwnCards] = useState<OwnMistakeCard[] | null>(null);
  /** Telegram's answer to "is the icon on the home screen?" ('added', 'missed', 'unknown', 'unsupported'); null before it answers. */
  const [homeStatus, setHomeStatus] = useState<string | null>(null);
  const [vocabList, setVocabList] = useState<VocabList | null>(null);
  /** What Telegram signed: from the address at once, or from Telegram's script once it loads. */
  const [initData, setInitData] = useState(() => (inTelegram() ? initDataFromAddress() : ''));
  const opening = useRef(false);
  /**
   * Not in the channel yet: Home shows first, so a new student sees what
   * WriteReady is; the join screen opens on their first tap of anything, or
   * when the server refuses an action (api/_lib/routes/tgApp.ts).
   */
  const [gateOpen, setGateOpen] = useState(false);
  /** The first open of a visit also asks for the Vocabulary data (index.html's early request does the same). */
  const bundled = useRef(false);

  /** Resolves true when this call was answered and the channel is still not joined. */
  const open = useCallback(async (data: string): Promise<boolean | undefined> => {
    if (opening.current) return;
    opening.current = true;
    try {
      // The first time, index.html has usually asked already, while the code was downloading.
      const early = await takeEarlyOpen(data);
      if (early && !early.ok) throw new ApiError((early.data as { error?: string }).error ?? 'Something went wrong. Please try again.');
      const answer = early ? (early.data as AppState) : await call<AppState>({ action: 'open', initData: data, ...(bundled.current ? {} : { bundle: true }) });
      const { vocab, ...s } = answer;
      // Held at the channel gate, no Vocabulary data came: the next open asks again.
      const held = !!s.joinFirst?.length;
      if (!held) {
        bundled.current = true;
        setStillOut(false);
        if (gated.current) {
          // The gate stays up for the notice, so nothing flashes in between.
          setWelcome(true);
          window.setTimeout(() => { setWelcome(false); gated.current = null; }, 800);
        }
      } else {
        gated.current = s.joinFirst!;
      }
      if (vocab) {
        seedVocab(data, vocab);
        setVocabList({ topics: vocab.topics, continueId: vocab.continueId });
      } else {
        // Later opens: the list the Vocabulary screens keep on the phone.
        setVocabList((v) => v ?? readCache<VocabList>(data, 'topics'));
      }
      setState(s);
      setPhase('ready');
      setError(null);
      if (s.customToken) {
        const uid = uidOf(s.customToken);
        setSignInUid(uid);
        const outHere = !!uid && signedOutUid() === uid;
        setSignedOut(outHere);
        // Signed out on this phone: the account stays connected, but it is not signed in again until "Sign in again".
        if (outHere) return held;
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
      return held;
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

  // Left the channel with the app open: the server refuses the next action and
  // the join screen comes back. They return to Home, so no screen is left
  // waiting on the request that was refused.
  useEffect(() => onJoinRequired((joinFirst) => {
    gated.current = joinFirst;
    setState((s) => (s ? { ...s, joinFirst } : s));
    setGateOpen(true);
    setStillOut(false);
    setView('home');
    setTool(null);
  }), []);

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

  const goTab = useCallback((tab: Tab) => {
    setView(tab);
    scrollToTop();
  }, []);

  // Telegram's back button on Write, Mistakes and Profile goes Home (Vocabulary runs its own).
  useEffect(() => {
    if (!app || phase !== 'ready' || view === 'home' || view === 'words') return;
    // A tool screen opened from Profile closes first.
    const back = () => (tool ? setTool(null) : goTab('home'));
    app.BackButton.show();
    app.BackButton.onClick(back);
    return () => {
      app.BackButton.offClick(back);
      app.BackButton.hide();
    };
  }, [app, phase, view, goTab, tool]);

  // The phone's back (Android's back button and gesture) closes the Mini App
  // unless Telegram's back button is showing. So on the home screen, when the
  // student came here from another page of the site, it shows and goes back
  // to that page, like the browser's back. With nothing behind it, back
  // closes WriteReady, as Telegram's own close button does.
  useEffect(() => {
    // Never on the join screen: going back would be a way past it.
    if (!app || phase !== 'ready' || view !== 'home' || state?.joinFirst?.length) return;
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx <= 0) return;
    const back = () => navigate(-1);
    app.BackButton.show();
    app.BackButton.onClick(back);
    return () => {
      app.BackButton.offClick(back);
      app.BackButton.hide();
    };
  }, [app, phase, view, navigate, state?.joinFirst?.length]);

  // Telegram's own top bar and bottom strip take the page's colours (Vocabulary paints its own).
  useEffect(() => {
    if (!app || view === 'words') return;
    matchTelegramColours(app);
  }, [app, view, phase, resolvedTheme]);

  // Back on Home from Vocabulary: its progress, as it kept it on the phone, for the Continue card.
  useEffect(() => {
    if (view !== 'home' || !initData) return;
    const kept = readCache<VocabList>(initData, 'topics');
    if (kept) setVocabList(kept);
  }, [view, initData]);

  const run = async <T,>(what: string, fn: () => Promise<T>): Promise<T | undefined> => {
    setPending(what);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      // Refused at the channel gate: the join screen says it, no error line.
      if (!gated.current) setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
      return undefined;
    } finally {
      setPending(null);
    }
  };

  /** The answers still being saved, one after another; "Next question" waits for them, since the server checks against the question it gave. */
  const saving = useRef<Promise<void>>(Promise.resolve());

  const save = async (id: string, option: number): Promise<{ message: string; offline: boolean } | null> => {
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await call<{ state: AppState }>({ action: 'answer', initData, id, option });
        setState((s) => ({ ...r.state, customToken: s?.customToken, joinFirst: s?.joinFirst, goal: s?.goal, ownMistakes: s?.ownMistakes }));
        return null;
      } catch (e) {
        // A refusal (the question changed) will not go better the second time.
        const offline = e instanceof ApiError && /connection|too long/i.test(e.message);
        if (!offline || attempt >= SAVE_TRIES) {
          return { offline, message: e instanceof ApiError ? `Your answer was not saved. ${e.message}` : 'Your answer was not saved. Please try again later.' };
        }
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  };

  /** Marks the answer at once from the question itself; the server only keeps the score, in the background. */
  const answer = (question: Question, option: number, isExtra: boolean) => {
    if (!state) return;
    const before = state;
    const right = rightValueOf(question) === option;
    answerHaptic(right);
    if (isExtra) setExtra((x) => (x ? { ...x, answered: { chosen: option, right } } : x));
    else setTodayAnswer({ day: before.day, id: question.id, answered: { chosen: option, right } });
    setState((s) => (s ? withAnswer(s, right) : s));
    setMistakes(null);
    setError(null);
    saving.current = saving.current.then(async () => {
      const failed = await save(question.id, option);
      if (!failed) return;
      // Not saved: the card opens again for another tap, and the numbers go back.
      if (isExtra) setExtra((x) => (x?.question.id === question.id ? { ...x, answered: null } : x));
      else setTodayAnswer(null);
      setState((s) => (s && s.day === before.day ? { ...s, streak: before.streak, week: before.week, days: before.days } : s));
      // Refused rather than unreachable: the question may have changed, so ask what it is now.
      if (!failed.offline) await open(initData);
      if (!gated.current) setError(failed.message);
    });
  };

  /** "Next question": one more from the server, in the same card. */
  const next = () =>
    run('more', async () => {
      await saving.current;
      const r = await call<{ question: Question | null }>({ action: 'more', initData });
      if (!r.question) throw new ApiError('No more questions right now. Come back tomorrow!');
      const question = r.question;
      const day = state?.day ?? '';
      setExtra((x) => ({ day, no: x?.day === day ? x.no + 1 : 1, question, answered: null }));
    });

  const loadMistakes = () =>
    run('mistakes', async () => {
      await saving.current;
      // The student's own report sentences come along, for a connected account; a failure there leaves the daily list alone.
      const own = state?.connected
        ? call<{ cards: OwnMistakeCard[] }>({ action: 'own-mistakes', initData }).then((o) => setOwnCards(o.cards)).catch(() => setOwnCards((c) => c ?? []))
        : null;
      const r = await call<{ mistakes: MistakeQuestion[] }>({ action: 'mistakes', initData });
      setMistakes(r.mistakes);
      await own;
    });

  /** Own sentences answered right on this visit: gone from the list the next time the tab opens. */
  const fixedOwn = useRef(new Set<string>());

  /** "Which is better?" on one of the student's own sentences: right takes it off the list on the server. */
  const answerOwn = (c: OwnMistakeCard, option: number): Promise<boolean> => {
    setError(null);
    // The screen has already marked the pick from the card; the server hears it in the background, in order, with retries.
    return background('miniapp:own', () => call<{ right: boolean; left: number }>({ action: 'own-mistake', initData, id: c.id, option }), {
      onSaved: (r) => {
        if (r.right) fixedOwn.current.add(c.id);
        setState((s) => (s ? { ...s, ownMistakes: r.left } : s));
      },
      onFail: (e) => setError(e instanceof ApiError ? `Not saved. ${e.message}` : 'Not saved. Please try again.'),
    });
  };

  /** The exam card's Save: an error message to show, or null once saved. */
  const saveGoal = async (goal: { band: GoalView['band']; examDate: string | null }): Promise<string | null> => {
    try {
      const r = await call<{ goal: GoalView | null }>({ action: 'goal', initData, ...goal });
      setState((s) => (s ? { ...s, goal: r.goal } : s));
      return null;
    } catch (e) {
      return e instanceof ApiError ? e.message : 'Could not save. Please try again.';
    }
  };

  /** Telegram's story editor, with a picture of the student's week drawn and signed by the server. */
  const canStory = !!app?.shareToStory && app.isVersionAtLeast('7.8') && /^(ios|android)/.test(app.platform);
  const shareStory = () =>
    run('story', async () => {
      const r = await call<{ url: string }>({ action: 'story', initData });
      app?.shareToStory?.(r.url, { text: 'My IELTS practice this week with WriteReady' });
    });

  // Whether the Mini App's icon can still go on the home screen (Bot API 8.0).
  useEffect(() => {
    if (!app?.checkHomeScreenStatus || !app.isVersionAtLeast('8.0')) return;
    const added = () => setHomeStatus('added');
    try {
      app.checkHomeScreenStatus((status) => setHomeStatus(status));
      app.onEvent('homeScreenAdded', added);
    } catch {
      /* an older Telegram app */
    }
    return () => app.offEvent('homeScreenAdded', added);
  }, [app]);

  /** Mistakes fixed on this visit to the tab: gone from the list the next time it opens. */
  const fixedHere = useRef(new Set<string>());

  /** "Try again" on a mistake: saved on the server, which sends back how many are left for the tab's badge. */
  const retryMistake = (q: MistakeQuestion, option: number): Promise<boolean> => {
    setError(null);
    // The screen has already marked the pick from the question; the badge count follows at once and the server's count replaces it.
    const right = rightValueOf(q) === option;
    const wasFixed = fixedHere.current.has(q.id);
    const delta = right && !wasFixed ? -1 : !right && wasFixed ? 1 : 0;
    if (right) fixedHere.current.add(q.id);
    else fixedHere.current.delete(q.id);
    if (delta) setState((s) => (s ? { ...s, mistakes: Math.max(0, s.mistakes + delta) } : s));
    return background(
      'miniapp:retry',
      async () => {
        await saving.current;
        return call<{ right: boolean; mistakes: number }>({ action: 'retry', initData, id: q.id, option });
      },
      {
        onSaved: (r) => setState((s) => (s ? { ...s, mistakes: r.mistakes } : s)),
        onFail: (e) => {
          if (wasFixed) fixedHere.current.add(q.id);
          else fixedHere.current.delete(q.id);
          if (delta) setState((s) => (s ? { ...s, mistakes: Math.max(0, s.mistakes - delta) } : s));
          setError(e instanceof ApiError ? `Not saved. ${e.message}` : 'Not saved. Please try again.');
        },
      },
    );
  };

  const pickTab = (tab: Tab) => {
    // Picking a tab starts afresh: the kept Vocabulary screen is only for coming back from Mock or Practice.
    try { sessionStorage.removeItem(VOCAB_STACK_KEY); } catch { /* private mode */ }
    if (tab === 'mistakes') {
      // The list is read again each time; the old one, without what was fixed, shows meanwhile.
      const gone = new Set(fixedHere.current);
      fixedHere.current.clear();
      if (gone.size) setMistakes((m) => m?.filter((q) => !gone.has(q.id)) ?? m);
      const ownGone = new Set(fixedOwn.current);
      fixedOwn.current.clear();
      if (ownGone.size) setOwnCards((c) => c?.filter((x) => !ownGone.has(x.id)) ?? c);
      if (tab !== view) void loadMistakes();
    }
    goTab(tab);
  };

  /** Opens a Vocabulary topic straight from Home. */
  const openTopic = (id: string) => {
    try {
      sessionStorage.setItem(VOCAB_STACK_KEY, JSON.stringify([{ name: 'topics' }, { name: 'topic', id }]));
    } catch { /* private mode: Vocabulary opens at its list */ }
    goTab('words');
  };

  /** A writing mode: signed in, it opens; with no site account yet, one is made from the Telegram account first, so the tap just works. */
  const openMode = (mode: string) => {
    if (signedIn) return navigate(`/writing/${mode}`);
    if (signedOut) return void signInAgain();
    void run('start', async () => {
      const r = await call<{ customToken: string }>({ action: 'start', initData });
      await signInWithCustomToken(auth, r.customToken);
      setSignInUid(uidOf(r.customToken));
      setState((s) => (s ? { ...s, connected: true } : s));
      navigate(`/writing/${mode}`);
    });
  };

  const connect = () =>
    run('connect', async () => {
      const r = await call<{ url: string }>({ action: 'connect', initData });
      app?.openLink(r.url);
    });

  /** Signs the WriteReady account out of this phone (the same sign-out as the website), and keeps it out until "Sign in again". */
  const signOutHere = async () => {
    if (!signInUid) return;
    setSignedOutUid(signInUid);
    setSignedOut(true);
    try {
      await logOut();
    } catch {
      setSignedOutUid(null);
      setSignedOut(false);
      setError('Could not sign out. Please try again.');
    }
  };

  const signInAgain = () => {
    setSignedOutUid(null);
    setSignedOut(false);
    if (initData) void open(initData);
  };

  const checkEssay = () =>
    run('check', async () => {
      await call<{ ok: boolean }>({ action: 'check', initData });
      app?.close();
    });

  const homeTopic = useMemo(() => {
    const topics = vocabList?.topics ?? [];
    if (!topics.length) return null;
    const resume = topics.find((t) => t.id === vocabList?.continueId);
    if (resume) return { summary: resume, started: true };
    const first = topics.find((t) => t.learned < t.words) ?? topics[0];
    return { summary: first, started: first.learned > 0 };
  }, [vocabList]);

  /** `fade` off for the loading screen, whose logo takes over from the splash without a blink. */
  const shell = (children: React.ReactNode, fade = true) => (
    <div data-miniapp className="min-h-dvh">
      <main className={cn('mx-auto w-full max-w-[480px] px-4 pb-10 pt-5', fade && 'mx-screen')}>{children}</main>
    </div>
  );

  if (phase === 'outside') {
    return shell(
      <div className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
        <div className="grid w-full place-items-end justify-items-center overflow-hidden rounded-[28px] bg-field-lilac pt-5">
          <img src={phoneArt} alt="" aria-hidden="true" className="h-[168px] w-auto dark:drop-shadow-[0_0_2px_rgb(255_255_255/0.85)]" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-extrabold tracking-[-0.02em]">Open this page in Telegram</h1>
        <p className="mt-2 text-pretty leading-relaxed text-[var(--ma-muted)]">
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
        <p role="status" className="mt-6 text-[var(--ma-muted)]">Opening WriteReady…</p>
      </div>,
      false,
    );
  }

  if (phase === 'failed' || !state) {
    return shell(
      <div className="flex min-h-[80dvh] flex-col items-center justify-center gap-6 text-center">
        <div>
          <h1 className="text-xl font-extrabold">WriteReady didn't open</h1>
          <p role="alert" className="mt-2 text-pretty text-[var(--ma-muted)]">{error}</p>
        </div>
        <PrimaryButton onClick={() => { if (initData) { setPhase('loading'); void open(initData); } }}>Try again</PrimaryButton>
      </div>,
    );
  }

  if ((state.joinFirst?.length && gateOpen) || welcome) {
    const checkAgain = async () => {
      if (!initData) return;
      setCheckingJoin(true);
      setStillOut(false);
      setError(null);
      const held = await open(initData);
      setStillOut(held === true);
      setCheckingJoin(false);
    };
    const notice: GateNotice = welcome
      ? { tone: 'ok', text: "You're in. Opening WriteReady." }
      : checkingJoin ? null
        : stillOut ? { tone: 'warn', text: "We can't see you in the channel yet. Tap Join channel, then come back here." }
          // A check that never got an answer (no connection) says why.
          : error ? { tone: 'warn', text: error } : null;
    return (
      <ChannelGate
        channels={state.joinFirst?.length ? state.joinFirst : gated.current ?? []}
        checking={checkingJoin}
        tried={stillOut}
        notice={notice}
        onJoin={(url) => app?.openTelegramLink(url)}
        onCheck={checkAgain}
        onClose={welcome ? undefined : () => setGateOpen(false)}
      />
    );
  }

  const signedIn = !!signInUid && user?.uid === signInUid;

  // Words: the Vocabulary screens, which run their own back button; the tab bar shows on their topic list.
  if (view === 'words') {
    return (
      <Vocabulary
        app={app}
        initData={initData}
        signedIn={signedIn}
        onExit={() => goTab('home')}
        tabBar={<TabBar active="words" mistakes={state.mistakes + (state.ownMistakes ?? 0)} onPick={pickTab} />}
      />
    );
  }

  const errorLine = error && (
    <p role="alert" className="rounded-xl bg-[var(--ma-err-bg)] px-3 py-2.5 text-[13px] text-[var(--ma-err-text)]">
      {error}
    </p>
  );

  const planLabel = signedIn && profile ? PLAN_INFO[effectivePlan(profile)].label : undefined;

  const statusText = signedIn
    ? 'Your account'
    : signedOut
      ? 'Signed out on this phone'
      : signInUid
        ? 'Signing you in…'
        : "We couldn't sign you in. Close WriteReady and open it again.";

  /** The account: its state, sign out or sign in again, or connecting it (Profile tab). */
  // The status when this phone is signed in (or signed out here); otherwise the connect card, so the student can always connect.
  const accountBlock = signedIn || signedOut || signInUid ? (
    <section className="flex flex-col gap-2" aria-label="Account">
      <h2 className="flex items-center gap-1.5 px-1 pt-1 text-[13px] font-semibold text-[var(--ma-muted)]">
        {!signedIn && !signedOut && signInUid && <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />}
        {statusText}
      </h2>
      {(signedIn || signedOut) && (
        <div className="overflow-hidden ma-card">
          {signedOut ? (
            <button
              type="button"
              onClick={signInAgain}
              disabled={busy}
              className="flex w-full items-center gap-3 px-4 py-[15px] text-left transition-colors active:bg-[var(--ma-raised)] focus-visible:outline-none disabled:opacity-50"
            >
              <LogIn className="size-4 text-[var(--ma-lilac)]" aria-hidden />
              <span className="flex-1 text-[15px] font-bold text-[var(--ma-lilac)]">Sign in again</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={signOutHere}
              className="flex w-full items-center gap-3 px-4 py-[15px] text-left transition-colors active:bg-[var(--ma-raised)] focus-visible:outline-none"
            >
              <LogOut className="size-4 text-[var(--ma-err-text)]" aria-hidden />
              <span className="flex-1 text-[15px] font-semibold text-[var(--ma-err-text)]">Sign out of WriteReady</span>
            </button>
          )}
        </div>
      )}
    </section>
  ) : (
    <section className="flex flex-col gap-4 ma-card p-4" aria-label="Connect your account">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[var(--ma-soft)]">
          <Link2 className="size-[18px] text-[var(--ma-lilac)]" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-[15px] font-bold text-[var(--ma-text)]">Use the full WriteReady here</h2>
          <p className="text-[13px] leading-normal text-[var(--ma-muted)]">
            Connect your WriteReady account once: sign in or sign up in the browser, then come back. After that,
            your dashboard, practice, mock exams and reports open right here in Telegram.
          </p>
        </div>
      </div>
      <PrimaryButton disabled={busy} loading={pending === 'connect'} onClick={connect}>Connect account</PrimaryButton>
    </section>
  );

  /** Profile's links with a real page in the app: the others (essays, notifications, language) have none yet. */
  const profileLinks: ProfileLink[] = [
    { label: 'Dashboard', meta: 'Progress & history', disabled: !signedIn, onPress: () => navigate('/dashboard') },
    { label: 'Band calculator', meta: 'Overall band', onPress: () => openTool('calc') },
    { label: 'Level test', meta: 'A1 to C2', onPress: () => openTool('level') },
    { label: 'Plan', meta: planLabel ?? (signedIn && !profile ? <LoadingValue /> : undefined), disabled: !signedIn, onPress: () => navigate('/pricing') },
    // The free report only matters to a student on the free plan: when it is ready, or the day it is back.
    { label: 'Example report', meta: 'See the feedback', onPress: () => navigate('/sample-report') },
    ...(signedIn && profile && effectivePlan(profile) === 'free'
      ? [{
          label: 'Free AI report',
          meta: hasFreeReport(profile.freeUsage) ? 'Ready' : `Back on ${freeReportBackOn(profile.freeUsage)}`,
          onPress: () => navigate('/writing/quick'),
        }]
      : []),
  ];

  // Home's report card: the free report for a free-plan student, the example report before sign-in.
  const freePlan = signedIn && !!profile && effectivePlan(profile) === 'free';
  const homeReportCard = freePlan
    ? hasFreeReport(profile?.freeUsage)
      ? { title: 'Your free AI report is ready', sub: 'Write an essay and get the full report', ready: true, onPress: () => openMode('quick') }
      : { title: 'Next free AI report', sub: `Back on ${freeReportBackOn(profile?.freeUsage)}`, ready: false, onPress: () => openMode('quick') }
    : !signedIn
      ? { title: 'See an example report', sub: 'What the AI feedback looks like', ready: false, onPress: () => navigate('/sample-report') }
      : undefined;
  const targetBand = profile?.goal?.band ? targetBandValue(profile.goal.band) : null;

  let body: React.ReactNode;
  if (view === 'home') {
    const today = state.today;
    const local = todayAnswer && todayAnswer.day === state.day && todayAnswer.id === today?.question.id ? todayAnswer.answered : null;
    const todayAnswered: Answered | null =
      local ?? (today && today.chosen !== null ? { chosen: today.chosen, right: rightValueOf(today.question) === today.chosen } : null);
    const more = extra?.day === state.day ? extra : null;
    body = (
      <HomeScreen
        state={state}
        tgUser={app?.initDataUnsafe?.user}
        question={more?.question ?? today?.question ?? null}
        questionNo={1 + (more?.no ?? 0)}
        review={!!today?.review}
        answered={more ? more.answered : todayAnswered}
        onAnswer={(v) => {
          if (more) answer(more.question, v, true);
          else if (today) answer(today.question, v, false);
        }}
        onNext={next}
        nextLoading={pending === 'more'}
        error={error}
        exam={<ExamCard goal={state.goal ?? null} onSave={saveGoal} />}
        topic={homeTopic}
        onTopic={() => homeTopic && openTopic(homeTopic.summary.id)}
        onMistakes={() => pickTab('mistakes')}
        onCheckEssay={() => pickTab('write')}
        onMode={(mode: WriteMode) => openMode(mode)}
        reportCard={homeReportCard}
      />
    );
  } else if (view === 'mistakes') {
    body = (
      <MistakesScreen
        mistakes={mistakes}
        loading={pending === 'mistakes'}
        error={error}
        onReload={loadMistakes}
        onRetry={retryMistake}
        own={<OwnMistakes cards={state.connected ? ownCards : []} connected={state.connected} onAnswer={answerOwn} />}
        onWrite={() => pickTab('write')}
      />
    );
  } else if (view === 'write') {
    body = (
      <WriteScreen
        busy={busy}
        checking={pending === 'check'}
        error={error}
        onCheckEssay={checkEssay}
        onMode={(mode) => openMode(mode)}
      />
    );
  } else {
    body = (
      <ProfileScreen
        tgUser={app?.initDataUnsafe?.user}
        name={state.name}
        plan={planLabel}
        stats={[
          { label: 'Day streak', value: state.streak },
          { label: 'Answered this week', value: state.week.answered },
          { label: 'Right this week', value: state.week.right },
        ]}
        links={profileLinks}
        progress={signedIn && signInUid ? <MyProgress uid={signInUid} target={targetBand} onOpen={(id) => navigate(`/feedback/${id}`)} onAll={() => navigate('/dashboard')} /> : undefined}
        theme={theme}
        onTheme={setTheme}
      >
        {errorLine}
        {(canStory || homeStatus === 'missed' || homeStatus === 'unknown') && (
          <div className="overflow-hidden ma-card">
            {canStory && (
              <button
                type="button"
                onClick={() => void shareStory()}
                disabled={busy}
                className="flex w-full items-center gap-3 px-4 py-[15px] text-left transition-colors active:bg-[var(--ma-raised)] focus-visible:bg-[var(--ma-raised)] focus-visible:outline-none disabled:opacity-50"
              >
                {pending === 'story' ? <Loader2 className="size-4 animate-spin text-[var(--ma-lilac)] motion-reduce:animate-none" aria-hidden /> : <Share2 className="size-4 text-[var(--ma-lilac)]" aria-hidden />}
                <span className="flex flex-1 flex-col">
                  <span className="text-[15px] font-semibold text-[var(--ma-text)]">Share my week to Story</span>
                  <span className="text-[12px] text-[var(--ma-muted)]">Your streak and this week, as a picture</span>
                </span>
              </button>
            )}
            {(homeStatus === 'missed' || homeStatus === 'unknown') && (
              <button
                type="button"
                onClick={() => app?.addToHomeScreen?.()}
                className={cn(
                  'flex w-full items-center gap-3 px-4 py-[15px] text-left transition-colors active:bg-[var(--ma-raised)] focus-visible:bg-[var(--ma-raised)] focus-visible:outline-none',
                  canStory && 'border-t border-[var(--ma-divide)]',
                )}
              >
                <SmartphoneNfc className="size-4 text-[var(--ma-lilac)]" aria-hidden />
                <span className="flex flex-1 flex-col">
                  <span className="text-[15px] font-semibold text-[var(--ma-text)]">Add to home screen</span>
                  <span className="text-[12px] text-[var(--ma-muted)]">Open WriteReady in one tap, like an app</span>
                </span>
              </button>
            )}
          </div>
        )}
        {accountBlock}
      </ProfileScreen>
    );
  }

  if (tool) {
    return (
      <div data-miniapp className="min-h-dvh bg-[var(--ma-bg)] text-[var(--ma-text)]">
        <main key={tool} className="mx-screen mx-auto w-full max-w-[480px] px-4 pb-[calc(40px+var(--tg-bottom,0px))] pt-5">
          {tool === 'calc' ? (
            <BandCalcScreen onBack={() => openTool(null)} />
          ) : (
            <LevelTestScreen onBack={() => openTool(null)} onWrite={() => { setTool(null); pickTab('write'); }} />
          )}
        </main>
      </div>
    );
  }

  const outOfChannel = !!state.joinFirst?.length;
  return (
    <div
      data-miniapp
      className="min-h-dvh bg-[var(--ma-bg)] text-[var(--ma-text)]"
      // Not in the channel: any tap on a button or link opens the join screen instead.
      onClickCapture={outOfChannel ? (e) => {
        if (!(e.target as HTMLElement).closest('button, a, [role="button"], input, label')) return;
        e.preventDefault();
        e.stopPropagation();
        setGateOpen(true);
      } : undefined}
    >
      <main key={view} className={cn('mx-screen mx-auto w-full max-w-[480px] px-4', view === 'home' ? 'pt-[18px]' : 'pt-5', TAB_BAR_ROOM)}>
        {outOfChannel && (
          <button
            type="button"
            className="mb-3.5 flex w-full items-center gap-3 rounded-[16px] bg-[#4f46e5] px-4 py-3 text-left text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span className="flex-1">
              <span className="block text-[15px] font-bold">Join our channel to start</span>
              <span className="block text-[13px] text-[#e0e7ff]">One tap in Telegram, then everything here opens.</span>
            </span>
            <span className="rounded-[10px] bg-[#c8f03c] px-3 py-1.5 text-[13px] font-bold text-[#14142b]">Join</span>
          </button>
        )}
        {body}
      </main>
      <TabBar active={view} mistakes={state.mistakes + (state.ownMistakes ?? 0)} onPick={pickTab} />
    </div>
  );
}
