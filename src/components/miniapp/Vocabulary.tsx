import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Check, Search } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';
import { scrollToTop, type TelegramWebApp } from '@/lib/telegramWebApp';
import { call, errorText, type TopicSummary, type TopicView } from './api';
import { readCache, takeSeed, writeCache } from './cache';
import { TAB_BAR_ROOM } from './TabBar';
import { OutlineButton, Skeleton, Skeletons, TopicPicture } from './ui';
import { ArticleScreen, ExamScreen, ExercisesScreen, TopicScreen, type TopicTab } from './TopicDetail';

/**
 * Vocabulary in the Telegram Mini App: topics → a topic's words → exercises
 * (ABC questions and a story with blanks) → exam questions that open in Mock
 * or Practice mode. A topic with an article also has an Article tab next to Words. The screens follow the handoff design "Vocabulary Mini App"
 * (1b to 1f). Topics and progress come from /api/tg-app (api/_lib/vocab/).
 */

type Screen =
  | { name: 'topics' }
  | { name: 'topic'; id: string }
  | { name: 'article'; id: string }
  | { name: 'exercises'; id: string }
  | { name: 'exam'; id: string };

/** Where the student was, so coming back from Mock or Practice lands on the same screen. */
const STACK_KEY = 'wr-app-vocab';

function savedStack(): Screen[] {
  try {
    const s = JSON.parse(sessionStorage.getItem(STACK_KEY) ?? 'null') as Screen[] | null;
    return Array.isArray(s) && s.length && s[0]?.name === 'topics' ? s : [{ name: 'topics' }];
  } catch {
    return [{ name: 'topics' }];
  }
}

/** Telegram's own top bar takes the page colour. */
const PAGE = { light: '#f6f6f9', dark: '#0f0f1a' } as const;

export function Vocabulary({
  app,
  initData,
  signedIn,
  onExit,
  tabBar,
}: {
  app: TelegramWebApp | null;
  initData: string;
  /** Mock and Practice mode are site pages, so they need the student signed in. */
  signedIn: boolean;
  onExit: () => void;
  /** The Mini App's tab bar: shown on the topic list, hidden inside a topic. */
  tabBar?: React.ReactNode;
}) {
  const [stack, setStack] = useState<Screen[]>(savedStack);
  const screen = stack[stack.length - 1];
  // The home screen's answer already holds the list and the "Continue" topic. Failing that, what the phone
  // kept from last time shows at once, and the server's answer replaces it.
  const [seed] = useState(() => takeSeed(initData));
  const [kept] = useState(() => (seed ? null : readCache<{ topics: TopicSummary[]; continueId: string | null }>(initData, 'topics')));
  const [topics, setTopics] = useState<TopicSummary[] | null>((seed ?? kept)?.topics ?? null);
  const [continueId, setContinueId] = useState<string | null>((seed ?? kept)?.continueId ?? null);
  const [details, setDetails] = useState<Record<string, TopicView>>(() => (seed?.topic ? { [seed.topic.id]: seed.topic } : {}));
  const detailsRef = useRef(details);
  detailsRef.current = details;
  /** Topics read from the server in this visit, and topics whose learned words changed here since. */
  const freshRef = useRef(new Set<string>(seed?.topic ? [seed.topic.id] : []));
  const listFresh = useRef(!!seed);
  const touchedRef = useRef(new Set<string>());
  const inflightRef = useRef(new Map<string, Promise<void>>());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STACK_KEY, JSON.stringify(stack));
    } catch { /* private mode: the student starts at the topics next time */ }
  }, [stack]);

  const push = (s: Screen) => {
    setStack((st) => [...st, s]);
    scrollToTop();
  };
  const replace = (s: Screen) => {
    setStack((st) => [...st.slice(0, -1), s]);
    scrollToTop();
  };
  const back = useCallback(() => {
    if (stack.length <= 1) {
      sessionStorage.removeItem(STACK_KEY);
      onExit();
    } else {
      setStack((st) => st.slice(0, -1));
      scrollToTop();
    }
  }, [stack.length, onExit]);

  // Telegram's back button walks back through the screens, then to home.
  useEffect(() => {
    if (!app) return;
    app.BackButton.show();
    app.BackButton.onClick(back);
    return () => {
      app.BackButton.offClick(back);
      app.BackButton.hide();
    };
  }, [app, back]);

  const { resolvedTheme } = useTheme();
  useEffect(() => {
    try {
      app?.setHeaderColor(PAGE[resolvedTheme]);
    } catch { /* older Telegram versions keep their own colour */ }
  }, [app, resolvedTheme]);

  const loadTopics = useCallback(async () => {
    setError(null);
    try {
      const r = await call<{ topics: TopicSummary[]; continueId: string | null }>({ action: 'vocab', initData });
      setTopics(r.topics);
      setContinueId(r.continueId);
    } catch (e) {
      setError(errorText(e));
    }
  }, [initData]);

  useEffect(() => {
    // A list that came with the home screen is as new as one asked for now.
    if (listFresh.current) {
      listFresh.current = false;
      return;
    }
    void loadTopics();
  }, [loadTopics]);

  useEffect(() => {
    if (topics) writeCache(initData, 'topics', { topics, continueId });
  }, [initData, topics, continueId]);

  /** Reads a topic from the server once per visit, sharing the request with an earlier warm-up of the same topic. */
  const fetchTopic = useCallback((id: string): Promise<void> => {
    if (freshRef.current.has(id)) return Promise.resolve();
    const running = inflightRef.current.get(id);
    if (running) return running;
    const p = call<{ topic: TopicView }>({ action: 'vocab-topic', initData, topic: id })
      .then((r) => {
        freshRef.current.add(id);
        // Words marked here a moment ago stay marked, even if the answer was read before they saved.
        const cur = detailsRef.current[id];
        const topic = cur && touchedRef.current.has(id) ? { ...r.topic, learned: cur.learned } : r.topic;
        writeCache(initData, `topic:${id}`, topic);
        setDetails((d) => ({ ...d, [id]: topic }));
        setContinueId(topic.learned.length < topic.words.length ? topic.id : null);
      })
      .finally(() => { inflightRef.current.delete(id); });
    inflightRef.current.set(id, p);
    return p;
  }, [initData]);

  const topicId = screen.name === 'topics' ? null : screen.id;
  const detail = topicId ? details[topicId] : undefined;
  useEffect(() => {
    if (!topicId) return;
    setError(null);
    if (!detailsRef.current[topicId]) {
      const kept = readCache<TopicView>(initData, `topic:${topicId}`);
      if (kept) setDetails((d) => (d[topicId] ? d : { ...d, [topicId]: kept }));
    }
    let live = true;
    // With a kept copy on screen a failed refresh is silent; the student keeps reading.
    fetchTopic(topicId).catch((e) => live && !detailsRef.current[topicId] && setError(errorText(e)));
    return () => { live = false; };
  }, [topicId, initData, fetchTopic]);

  // The "Continue" topic is read while they look at the list: it is the one they most likely open (the server already counts it as the last opened, so this changes nothing there).
  useEffect(() => {
    if (!continueId || screen.name !== 'topics') return;
    const t = window.setTimeout(() => void fetchTopic(continueId).catch(() => undefined), 400);
    return () => window.clearTimeout(t);
  }, [continueId, screen.name, fetchTopic]);

  /** Applies a learned list from the server to the topic and its tile. */
  const learnedChanged = (id: string, learned: string[]) => {
    touchedRef.current.add(id);
    const cur = detailsRef.current[id];
    if (cur) writeCache(initData, `topic:${id}`, { ...cur, learned });
    setDetails((d) => (d[id] ? { ...d, [id]: { ...d[id], learned } } : d));
    setTopics((ts) => ts?.map((t) => (t.id === id ? { ...t, learned: learned.length } : t)) ?? ts);
  };

  /** Switching tab replaces the topic's screen: Back from any tab goes to the list. */
  const goTab = (tab: TopicTab) => {
    if (!topicId) return;
    replace(
      tab === 'words' ? { name: 'topic', id: topicId }
        : tab === 'article' ? { name: 'article', id: topicId }
        : tab === 'exercises' ? { name: 'exercises', id: topicId }
        : { name: 'exam', id: topicId },
    );
  };

  let body: React.ReactNode;
  if (screen.name === 'topics') {
    body = (
      <TopicsScreen
        topics={topics}
        continueId={continueId}
        error={error}
        onRetry={loadTopics}
        onOpen={(id) => push({ name: 'topic', id })}
      />
    );
  } else if (!detail) {
    body = <Waiting screen={screen.name} error={error} onBack={back} />;
  } else if (screen.name === 'topic') {
    body = (
      <TopicScreen
        topic={detail}
        initData={initData}
        onLearned={(l) => learnedChanged(detail.id, l)}
        onTab={goTab}
        onBack={back}
      />
    );
  } else if (screen.name === 'article') {
    // A topic without an article has no such tab: a saved or typed address falls back to the words.
    body = detail.article ? (
      <ArticleScreen topic={detail} article={detail.article} onTab={goTab} onBack={back} />
    ) : (
      <Waiting screen="topic" error="This topic has no article yet." onBack={back} />
    );
  } else if (screen.name === 'exercises') {
    body = <ExercisesScreen key={detail.id} topic={detail} onTab={goTab} onBack={back} />;
  } else {
    body = <ExamScreen topic={detail} initData={initData} signedIn={signedIn} onTab={goTab} onBack={back} />;
  }

  // A new key for each screen (and once its topic has loaded) fades the new one in.
  const screenKey = `${screen.name}:${topicId ?? ''}:${detail ? 1 : 0}`;
  return (
    <div data-miniapp className="min-h-dvh">
      <div key={screenKey} className="mx-screen">{body}</div>
      {screen.name === 'topics' && tabBar}
    </div>
  );
}

/** While a topic loads: the shape of the screen that is coming, or what went wrong. */
function Waiting({ screen, error, onBack }: { screen: Screen['name']; error: string | null; onBack: () => void }) {
  if (error) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p role="alert" className="text-[15px] text-[var(--ma-muted)]">{error}</p>
        <div className="w-full max-w-[280px]"><OutlineButton onClick={onBack}>Back</OutlineButton></div>
      </div>
    );
  }
  if (screen === 'topic' || screen === 'article') {
    return (
      <Skeletons label="Opening the topic" className="mx-auto w-full max-w-[480px]">
        <Skeleton className="-mt-[var(--tg-top,0px)] h-[calc(150px+var(--tg-top,0px))] w-full rounded-none" />
        <div className="relative -mt-6 flex flex-col gap-4 rounded-t-3xl bg-[var(--ma-bg)] px-[18px] pt-5">
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-7 w-1/2 rounded-lg" />
            <Skeleton className="h-1.5 w-full rounded-full" />
          </div>
          <Skeleton className="h-[38px] rounded-xl" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[52px] rounded-2xl" />
          ))}
        </div>
      </Skeletons>
    );
  }
  return (
    <Skeletons label={screen === 'exam' ? 'Opening the exam questions' : 'Opening the exercises'} className="mx-auto flex w-full max-w-[480px] flex-col gap-4 px-[18px] pt-[22px]">
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-[38px] rounded-xl" />
      <Skeleton className="h-[150px] rounded-[22px]" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-[58px] rounded-2xl" />
      ))}
    </Skeletons>
  );
}

// ── Words: the topic list (handoff "design_handoff_mini_app", screen 3) ──────

type TopicFilter = 'All' | 'In progress' | 'New' | 'Done';
const TOPIC_FILTERS: TopicFilter[] = ['All', 'In progress', 'New', 'Done'];

const isDone = (t: TopicSummary) => t.words > 0 && t.learned >= t.words;
const inFilter = (t: TopicSummary, f: TopicFilter) =>
  f === 'All' || (f === 'Done' ? isDone(t) : f === 'New' ? t.learned === 0 : t.learned > 0 && !isDone(t));

function TopicsScreen({
  topics,
  continueId,
  error,
  onRetry,
  onOpen,
}: {
  topics: TopicSummary[] | null;
  continueId: string | null;
  error: string | null;
  onRetry: () => void;
  onOpen: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<TopicFilter>('All');
  const query = q.trim().toLowerCase();
  const shown = useMemo(
    () =>
      (topics ?? [])
        // By name, as in the design; a topic whose words include the search matches too.
        .filter((t) => !query || t.name.toLowerCase().includes(query) || t.wordList.some((w) => w.toLowerCase().includes(query)))
        .filter((t) => inFilter(t, filter)),
    [topics, query, filter],
  );
  const resume = topics?.find((t) => t.id === continueId);
  // "Learn 12 words": the number every topic has, or plain "the words" while topics differ.
  const sizes = new Set((topics ?? []).map((t) => t.words));
  const size = sizes.size === 1 ? [...sizes][0] : null;

  return (
    <div className={cn('mx-auto flex w-full max-w-[480px] flex-col gap-3.5 px-4 pt-5', TAB_BAR_ROOM)}>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-extrabold tracking-[-.02em] text-[var(--ma-text)]">Vocabulary</h1>
        <p className="text-[14px] text-[var(--ma-muted)]">
          Pick a topic. Learn {size ? `${size} words` : 'the words'}, then use them in your essays.
        </p>
      </div>

      <label className="flex h-[46px] items-center gap-2.5 rounded-[14px] border border-[var(--ma-line)] bg-[var(--ma-surface)] px-3.5 focus-within:border-[var(--ma-lilac-2)]">
        <Search className="size-4 shrink-0 text-[var(--ma-faint)]" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search topics"
          aria-label="Search topics"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--ma-text)] outline-none placeholder:text-[var(--ma-faint)] [&::-webkit-search-cancel-button]:hidden"
        />
      </label>

      {resume && (
        <button
          type="button"
          onClick={() => onOpen(resume.id)}
          className="mx-rise flex items-center gap-3 rounded-[18px] bg-[#4b3cf0] p-3.5 text-left text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ma-bg)]"
        >
          <TopicPicture name={resume.name} tint="#5a4df2" image={resume.image} width={48} eager className="size-12 shrink-0 rounded-xl" letterClass="text-lg !text-white/60" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-[.06em] text-[#dcd8ff]">Continue</span>
            <span className="truncate text-[15px] font-bold">{resume.name}</span>
            <span className="flex items-center gap-2">
              <span className="h-[5px] flex-1 overflow-hidden rounded-[3px] bg-white/25">
                <span className="block h-full rounded-[3px] bg-[#c8f03c]" style={{ width: `${resume.words ? Math.round((resume.learned / resume.words) * 100) : 0}%` }} />
              </span>
              <span className="mx-mono text-[12px]">{resume.learned}/{resume.words}</span>
            </span>
          </span>
          <ChevronRight className="size-[18px] shrink-0" aria-hidden />
        </button>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Show topics">
        {TOPIC_FILTERS.map((f) => {
          const on = f === filter;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(f)}
              className={cn(
                'h-[34px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]',
                on ? 'border-[var(--ma-text)] bg-[var(--ma-text)] text-[var(--ma-bg)]' : 'border-[var(--ma-line)] bg-transparent text-[var(--ma-text-2)]',
              )}
            >
              {f}
            </button>
          );
        })}
      </div>

      {error && !topics ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <p role="alert" className="text-[14px] text-[var(--ma-muted)]">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="h-11 w-full rounded-xl border border-[var(--ma-line)] text-[14px] font-bold text-[var(--ma-lilac)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
          >
            Try again
          </button>
        </div>
      ) : !topics ? (
        <div role="status" aria-busy aria-label="Loading topics" className="grid animate-pulse grid-cols-2 gap-2.5 motion-reduce:animate-none">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2.5 rounded-[18px] border border-[var(--ma-line)] bg-[var(--ma-surface)] p-2 pb-3">
              <div className="h-24 rounded-xl bg-[var(--ma-raised)]" />
              <div className="mx-1 h-4 w-2/3 rounded bg-[var(--ma-raised)]" />
              <div className="mx-1 h-1 rounded-sm bg-[var(--ma-raised)]" />
            </div>
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="p-6 text-center text-[14px] text-[var(--ma-muted)]">
          {query ? `No topics match “${q.trim()}”.` : topics.length ? 'No topics here yet.' : 'No topics yet. Check back soon.'}
        </p>
      ) : (
        <div className="mx-stagger grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2.5">
          {shown.map((t) => {
            const done = isDone(t);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onOpen(t.id)}
                aria-label={`${t.name}, ${t.learned} of ${t.words} learned`}
                className="flex min-w-0 flex-col gap-2.5 rounded-[18px] border border-[var(--ma-line)] bg-[var(--ma-surface)] px-2 pt-2 pb-3 text-left text-[var(--ma-text)] transition-colors active:bg-[var(--ma-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-lilac)]"
              >
                <span className="relative block">
                  <TopicPicture name={t.name} tint={t.tint} image={t.image} width={180} className="h-24 w-full rounded-xl" letterClass="text-4xl" />
                  {done && (
                    <span aria-hidden className="absolute top-2 right-2 flex size-[22px] items-center justify-center rounded-full bg-[var(--ma-ok)] text-[var(--ma-on-mark)]">
                      <Check className="size-3" strokeWidth={4} />
                    </span>
                  )}
                </span>
                <span className="min-h-9 px-1 text-[14px] font-bold leading-[1.3]">{t.name}</span>
                <span aria-hidden className="flex items-center gap-2 px-1">
                  <span className="h-1 flex-1 overflow-hidden rounded-sm bg-[var(--ma-line)]">
                    <span
                      className={cn('block h-full rounded-sm', done ? 'bg-[var(--ma-ok)]' : 'bg-[var(--ma-btn)]')}
                      style={{ width: `${t.words ? Math.round((t.learned / t.words) * 100) : 0}%` }}
                    />
                  </span>
                  <span className="mx-mono text-[11px] text-[var(--ma-muted)]">{t.learned}/{t.words}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
