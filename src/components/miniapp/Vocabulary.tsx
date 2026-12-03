import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ChevronDown, Loader2, Search } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';
import { scrollToTop, type TelegramWebApp } from '@/lib/telegramWebApp';
import { call, errorText, wordKey, type TopicSummary, type TopicView } from './api';
import { ArticleBody } from './Article';
import { readCache, takeSeed, writeCache } from './cache';
import { Bar, Chip, Collapse, Example, Feedback, Label, OptionRow, OutlineButton, PrimaryButton, Segmented, Skeleton, Skeletons, TopicPicture, type OptionState } from './ui';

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
  | { name: 'exercises'; id: string; tab: 'abc' | 'story' }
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

const SHOWN_TOPICS = 6;

export function Vocabulary({
  app,
  initData,
  signedIn,
  onExit,
}: {
  app: TelegramWebApp | null;
  initData: string;
  /** Mock and Practice mode are site pages, so they need the student signed in. */
  signedIn: boolean;
  onExit: () => void;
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
        onTab={(tab) => (tab === 'article' ? replace({ name: 'article', id: detail.id }) : push(tab === 'exam' ? { name: 'exam', id: detail.id } : { name: 'exercises', id: detail.id, tab: 'abc' }))}
      />
    );
  } else if (screen.name === 'article') {
    // A topic without an article has no such tab: a saved or typed address falls back to the words.
    body = detail.article ? (
      <ArticleScreen
        topic={detail}
        article={detail.article}
        onTab={(tab) => (tab === 'words' ? replace({ name: 'topic', id: detail.id }) : push(tab === 'exam' ? { name: 'exam', id: detail.id } : { name: 'exercises', id: detail.id, tab: 'abc' }))}
      />
    ) : (
      <Waiting screen="topic" error="This topic has no article yet." onBack={back} />
    );
  } else if (screen.name === 'exercises') {
    body = <ExercisesScreen key={detail.id} topic={detail} tab={screen.tab} onTab={(tab) => replace({ name: 'exercises', id: detail.id, tab })} onDone={back} />;
  } else {
    body = <ExamScreen topic={detail} initData={initData} signedIn={signedIn} />;
  }

  // A new key for each screen (and once its topic has loaded) fades the new one in.
  const screenKey = `${screen.name}:${topicId ?? ''}:${detail ? 1 : 0}`;
  return (
    <div data-miniapp className="min-h-dvh">
      <div key={screenKey} className="mx-screen">{body}</div>
    </div>
  );
}

/** While a topic loads: the shape of the screen that is coming, or what went wrong. */
function Waiting({ screen, error, onBack }: { screen: Screen['name']; error: string | null; onBack: () => void }) {
  if (error) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p role="alert" className="text-[15px] text-[var(--mx-muted)]">{error}</p>
        <div className="w-full max-w-[280px]"><OutlineButton onClick={onBack}>Back</OutlineButton></div>
      </div>
    );
  }
  if (screen === 'topic' || screen === 'article') {
    return (
      <Skeletons label="Opening the topic" className="mx-auto w-full max-w-[480px]">
        <Skeleton className="-mt-[var(--tg-top,0px)] h-[calc(150px+var(--tg-top,0px))] w-full rounded-none" />
        <div className="relative -mt-6 flex flex-col gap-4 rounded-t-3xl bg-[var(--mx-page)] px-[18px] pt-5">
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

// ── 1b Topics ────────────────────────────────────────────────────────────────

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
  const [showAll, setShowAll] = useState(false);
  const query = q.trim().toLowerCase();
  const filtered = useMemo(
    () => (topics ?? []).filter((t) => !query || t.name.toLowerCase().includes(query) || t.wordList.some((w) => w.toLowerCase().includes(query))),
    [topics, query],
  );
  const visible = query || showAll ? filtered : filtered.slice(0, SHOWN_TOPICS);
  const resume = topics?.find((t) => t.id === continueId);

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col">
      <div className="sticky top-[var(--tg-top,0px)] z-[2] flex flex-col gap-3.5 bg-[var(--mx-page)] px-[18px] pt-[22px] pb-3.5">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] font-extrabold tracking-[-.02em]">Vocabulary</h1>
          <p className="text-[14px] text-[var(--mx-muted)]">Pick a topic. Learn the words, then use them.</p>
        </div>
        <label className="flex h-[51px] items-center gap-2.5 rounded-[14px] border-[1.5px] border-[var(--mx-border-2)] bg-[var(--mx-card)] px-3.5 focus-within:border-[var(--mx-primary)]">
          <Search className="size-[18px] shrink-0 text-[var(--mx-subtle)]" strokeWidth={2} aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search topics or words"
            aria-label="Search topics or words"
            className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[var(--mx-ink)] outline-none placeholder:text-[var(--mx-subtle)]"
          />
        </label>
      </div>

      <div className="flex flex-col gap-4 px-[18px] pb-6">
        {resume && !query && (
          <button
            type="button"
            onClick={() => onOpen(resume.id)}
            className="mx-rise flex items-center gap-3 rounded-[20px] bg-[var(--mx-primary)] p-3.5 text-left text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)] focus-visible:ring-offset-2"
          >
            <TopicPicture name={resume.name} tint="#5A51DE" image={resume.image} width={52} eager className="size-[52px] shrink-0 rounded-[14px]" letterClass="text-xl !text-white/60" />
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="text-[11px] font-bold tracking-[.06em] text-[#D9D7FF]">CONTINUE</div>
              <div className="text-[15px] font-bold">{resume.name} · {resume.learned} of {resume.words} words</div>
              <Bar value={resume.learned / resume.words} height={5} track="rgba(255,255,255,.22)" fill="#FFD66B" />
            </div>
          </button>
        )}

        <div className="flex items-baseline justify-between">
          <h2 className="text-[17px] font-extrabold">All topics</h2>
          {topics && <span className="text-[13px] text-[var(--mx-muted)]">{query ? `${filtered.length} found` : `${topics.length} topics`}</span>}
        </div>

        {error && !topics ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p role="alert" className="text-[14px] text-[var(--mx-muted)]">{error}</p>
            <OutlineButton onClick={onRetry}>Try again</OutlineButton>
          </div>
        ) : !topics ? (
          <Skeletons label="Loading topics" className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex flex-col gap-2.5 rounded-[18px] border border-[var(--mx-border)] bg-[var(--mx-card)] p-2">
                <Skeleton className="h-[104px] rounded-xl" />
                <Skeleton className="mx-1.5 h-4 w-2/3" />
                <Skeleton className="mx-1.5 mb-1.5 h-1 rounded-full" />
              </div>
            ))}
          </Skeletons>
        ) : (
          <>
            <div className="mx-stagger grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3">
              {visible.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onOpen(t.id)}
                  className="flex min-w-0 flex-col gap-2.5 rounded-[18px] border border-[var(--mx-border)] bg-[var(--mx-card)] p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)]"
                >
                  <TopicPicture name={t.name} tint={t.tint} image={t.image} width={220} className="h-[104px] w-full rounded-xl" letterClass="text-4xl" />
                  <div className="flex flex-col gap-1.5 px-1.5 pb-1.5">
                    <div className="text-[15px] font-bold">{t.name}</div>
                    <div className="flex items-center gap-2">
                      <Bar value={t.words ? t.learned / t.words : 0} height={4} className="min-w-0 flex-1 shrink" />
                      <div className="text-[11px] font-semibold text-[var(--mx-muted)]">{t.words} words</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
            {filtered.length === 0 && (
              <p className="p-6 text-center text-[14px] text-[var(--mx-muted)]">{query ? `No topics match “${q.trim()}”.` : 'No topics yet. Check back soon.'}</p>
            )}
            {!query && filtered.length > SHOWN_TOPICS && (
              <OutlineButton onClick={() => setShowAll((s) => !s)}>
                {showAll ? 'Show fewer' : `Show ${filtered.length - SHOWN_TOPICS} more topics`}
              </OutlineButton>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── 1c Topic: words ──────────────────────────────────────────────────────────

function TopicScreen({
  topic,
  initData,
  onLearned,
  onTab,
}: {
  topic: TopicView;
  initData: string;
  onLearned: (learned: string[]) => void;
  onTab: (tab: 'exercises' | 'exam' | 'article') => void;
}) {
  // Each word opens and closes on its own; the first starts open.
  const [open, setOpen] = useState<Set<string>>(() => new Set(topic.words[0] ? [topic.words[0].word] : []));
  const toggleOpen = (word: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (!n.delete(word)) n.add(word);
      return n;
    });
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const learned = new Set(topic.learned);

  const toggleLearned = async (word: string) => {
    const key = wordKey(word);
    const next = !learned.has(key);
    setSaving(key);
    setError(null);
    // Shown at once; put back if the server says no.
    onLearned(next ? [...topic.learned, key] : topic.learned.filter((k) => k !== key));
    try {
      const r = await call<{ learned: string[] }>({ action: 'vocab-learn', initData, topic: topic.id, word, learned: next });
      onLearned(r.learned);
    } catch (e) {
      onLearned(topic.learned);
      setError(errorText(e));
    } finally {
      setSaving(null);
    }
  };

  return (
    <TopicShell topic={topic} active="words" onTab={(tab) => tab !== 'words' && onTab(tab)}>
      {error && <p role="alert" className="text-[13px] text-[var(--mx-err-text)]">{error}</p>}

      <ul className="mx-stagger flex flex-col gap-2">
        {topic.words.map((w, i) => {
          const isOpen = open.has(w.word);
          const known = learned.has(wordKey(w.word));
          const panel = `word-${i}`;
          return (
            <li key={w.word} className={cn('rounded-2xl border-[1.5px] bg-[var(--mx-card)] transition-colors duration-200', isOpen ? 'border-[var(--mx-tint-border)]' : 'border-[var(--mx-border)]')}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panel}
                onClick={() => toggleOpen(w.word)}
                className="flex w-full items-center gap-3 rounded-2xl p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)]"
              >
                <span className="flex flex-1 flex-wrap items-baseline gap-2">
                  <span className="text-[16px] font-extrabold">{w.word}</span>
                  <span className="mx-mono text-[11px] text-[var(--mx-subtle)]">{w.pos}</span>
                </span>
                {known && <span className="rounded-full bg-[var(--mx-ok-bg)] px-2 py-[3px] text-[11px] font-bold text-[var(--mx-ok-text)]">Learned</span>}
                <ChevronDown
                  className={cn('size-[18px] shrink-0 text-[var(--mx-muted)] transition-transform duration-200 motion-reduce:transition-none', isOpen && 'rotate-180')}
                  aria-hidden
                />
              </button>
              <Collapse open={isOpen} id={panel}>
                <div className="flex flex-col gap-3 px-3.5 pb-3.5">
                  <div className="flex flex-col gap-1">
                    <Label>MEANING</Label>
                    <div className="text-[14px] leading-normal">{w.meaning}</div>
                  </div>
                  {w.example && (
                    <div className="flex flex-col gap-1 rounded-xl bg-[var(--mx-tint-2)] px-3 py-2.5">
                      <Label className="text-[var(--mx-primary-text)]">EXAMPLE</Label>
                      <div className="text-[14px] italic leading-normal"><Example text={w.example} /></div>
                    </div>
                  )}
                  {w.warning && (
                    <div className="flex gap-2.5 rounded-xl bg-[var(--mx-warn-bg)] px-3 py-2.5">
                      <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--mx-warn)] text-[13px] font-extrabold text-white">!</span>
                      <div className="text-[13px] leading-normal text-[var(--mx-warn-text)]">{w.warning}</div>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={saving === wordKey(w.word)}
                    onClick={() => toggleLearned(w.word)}
                    className="self-start py-1 text-[13px] font-bold text-[var(--mx-primary-text)] focus-visible:outline-none focus-visible:underline disabled:opacity-60"
                  >
                    {known ? '✓ Learned — undo' : 'Mark as learned'}
                  </button>
                </div>
              </Collapse>
            </li>
          );
        })}
      </ul>

    <div className="fixed inset-x-0 bottom-0 z-10 bg-[linear-gradient(to_top,var(--mx-page)_70%,transparent)] pb-[var(--tg-bottom,0px)]">
      <div className="mx-auto w-full max-w-[480px] px-[18px] pt-3.5 pb-[18px]">
        <PrimaryButton shadow onClick={() => onTab('exercises')}>Practice these words</PrimaryButton>
      </div>
    </div>
    </TopicShell>
  );
}

/**
 * What the Words and Article tabs of a topic share: the cover, the name, how
 * many words are learned and the tabs (Article only when the topic has one).
 */
function TopicShell({
  topic,
  active,
  onTab,
  children,
}: {
  topic: TopicView;
  active: 'words' | 'article';
  onTab: (tab: 'words' | 'article' | 'exercises' | 'exam') => void;
  children: React.ReactNode;
}) {
  const tabs = [
    { value: 'words' as const, label: 'Words' },
    ...(topic.article ? [{ value: 'article' as const, label: 'Article' }] : []),
    { value: 'exercises' as const, label: 'Exercises' },
    { value: 'exam' as const, label: 'Exam' },
  ];
  return (
    <div className="relative mx-auto w-full max-w-[480px]">
      <TopicPicture
        name={topic.name}
        tint={topic.tint}
        image={topic.image}
        width={480}
        eager
        className="-mt-[var(--tg-top,0px)] h-[calc(150px+var(--tg-top,0px))] w-full"
        letterClass="text-7xl"
      />
      <div className="relative -mt-6 flex flex-col gap-4 rounded-t-3xl bg-[var(--mx-page)] px-[18px] pt-5 pb-[calc(100px+var(--tg-bottom,0px))]">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-extrabold tracking-[-.02em]">{topic.name}</h1>
          <div className="flex items-center gap-2.5">
            <Bar value={topic.words.length ? topic.learned.length / topic.words.length : 0} height={6} track="var(--mx-border-2)" className="min-w-0 flex-1 shrink" />
            <div className="text-[12px] font-semibold text-[var(--mx-muted)]">{topic.learned.length} / {topic.words.length} learned</div>
          </div>
        </div>

        <Segmented label="Topic" value={active} options={tabs} onChange={onTab} />

        {children}
      </div>
    </div>
  );
}

/** The Article tab: the topic's reading text, its grammar and collocations, and the PDF button. */
function ArticleScreen({
  topic,
  article,
  onTab,
}: {
  topic: TopicView;
  article: NonNullable<TopicView['article']>;
  onTab: (tab: 'words' | 'exercises' | 'exam') => void;
}) {
  return (
    <TopicShell topic={topic} active="article" onTab={(tab) => tab !== 'article' && onTab(tab)}>
      <ArticleBody topic={topic} article={article} />
    </TopicShell>
  );
}

// ── 1d / 1e Exercises ────────────────────────────────────────────────────────

function ExercisesScreen({
  topic,
  tab,
  onTab,
  onDone,
}: {
  topic: TopicView;
  tab: 'abc' | 'story';
  onTab: (tab: 'abc' | 'story') => void;
  onDone: () => void;
}) {
  const [qIndex, setQIndex] = useState(0);
  const [picked, setPicked] = useState<(number | null)[]>(() => topic.abc.map(() => null));
  const [storyIndex, setStoryIndex] = useState(0);
  const story = topic.stories[storyIndex];
  const [answers, setAnswers] = useState<string[]>(() => (story ? story.blanks.map(() => '') : []));
  const [checked, setChecked] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);

  const total = topic.abc.length;
  const q = topic.abc[qIndex];
  const pick = picked[qIndex];
  const filled = answers.filter(Boolean).length;
  const blanks = story?.blanks.length ?? 0;
  const correct = story ? answers.filter((a, i) => a === story.blanks[i].options[story.blanks[i].answer]).length : 0;
  const allRight = checked && correct === blanks;

  const choose = (i: number) => {
    if (pick !== null) return;
    setPicked((p) => p.map((v, j) => (j === qIndex ? i : v)));
    requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };

  const next = () => {
    if (pick === null) return;
    if (qIndex < total - 1) setQIndex(qIndex + 1);
    else if (topic.stories.length) onTab('story');
    else onDone();
  };

  const storyButton = () => {
    if (!story) return;
    if (allRight) {
      const nextStory = (storyIndex + 1) % topic.stories.length;
      setStoryIndex(nextStory);
      setAnswers(topic.stories[nextStory].blanks.map(() => ''));
      setChecked(false);
    } else if (filled === blanks) {
      setChecked(true);
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }
  };

  const optionState = (i: number): OptionState => {
    if (pick === null) return 'idle';
    if (i === q.answer) return 'right';
    return i === pick ? 'wrong' : 'dim';
  };

  const right = pick !== null && pick === q?.answer;
  const lastAbc = qIndex === total - 1;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--tg-top,0px)-var(--tg-bottom,0px))] w-full max-w-[480px] flex-col">
      <div className="flex flex-col gap-3.5 px-[18px] pt-5">
        <div className="flex items-center justify-between">
          <div className="text-[13px] font-bold text-[var(--mx-muted)]">{topic.name} · Exercises</div>
          <div className="text-[13px] font-bold tabular-nums">
            {tab === 'abc' ? (total ? `${qIndex + 1} / ${total}` : '') : blanks ? `${filled} / ${blanks} filled` : ''}
          </div>
        </div>
        {tab === 'abc' && total > 0 && (
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }} aria-hidden>
            {topic.abc.map((_, i) => (
              <div
                key={i}
                className="h-[5px] rounded-[9px]"
                style={{ background: i < qIndex || (i === qIndex && pick !== null) ? 'var(--mx-ok)' : i === qIndex ? 'var(--mx-primary)' : 'var(--mx-border-2)' }}
              />
            ))}
          </div>
        )}
        <Segmented
          label="Exercise"
          value={tab}
          options={[{ value: 'abc', label: 'ABC questions' }, { value: 'story', label: 'Story' }]}
          onChange={onTab}
        />
      </div>

      {tab === 'abc' ? (
        <>
          <div key={`abc:${qIndex}`} className="mx-rise flex flex-1 flex-col gap-4 p-[18px]">
            {!q ? (
              <p className="py-8 text-center text-[14px] text-[var(--mx-muted)]">No questions for this topic yet.</p>
            ) : (
              <>
                <div className="flex flex-col gap-4 rounded-[22px] border border-[var(--mx-border)] bg-[var(--mx-card)] p-5">
                  <Chip>Choose the best word</Chip>
                  <p className="text-[19px] font-bold leading-[1.45]">
                    {q.sentence.split('___').map((part, i, all) => (
                      <span key={i}>
                        {part}
                        {i < all.length - 1 && (
                          <span className="inline-block min-w-20 border-b-[2.5px] border-[var(--mx-primary)] text-center text-[var(--mx-primary-text)]">
                            {pick === null ? ' ' : q.options[pick]}
                          </span>
                        )}
                      </span>
                    ))}
                  </p>
                </div>
                <div className="flex flex-col gap-2.5" role="group" aria-label="Answers">
                  {q.options.map((o, i) => (
                    <OptionRow key={o} letter={'ABCD'[i]} size="lg" state={optionState(i)} disabled={pick !== null} onClick={() => choose(i)}>
                      {o}
                    </OptionRow>
                  ))}
                </div>
                {pick !== null && (
                  <div ref={feedbackRef}>
                    <Feedback ok={right} title={right ? 'Correct!' : 'Not quite'}>
                      {right ? q.explain : `The answer is “${q.options[q.answer]}”. ${q.explain}`}
                    </Feedback>
                  </div>
                )}
              </>
            )}
          </div>
          {q && (
            <div className="sticky bottom-[var(--tg-bottom,0px)] bg-[var(--mx-page)] px-[18px] pt-3 pb-[18px]">
              <PrimaryButton disabled={pick === null} onClick={next}>
                {pick === null ? 'Pick an answer' : !lastAbc ? 'Next question' : topic.stories.length ? 'Go to the story' : 'Finish'}
              </PrimaryButton>
            </div>
          )}
        </>
      ) : (
        <>
          <div key={`story:${storyIndex}`} className="mx-rise flex flex-1 flex-col gap-3.5 p-[18px]">
            {!story ? (
              <p className="py-8 text-center text-[14px] text-[var(--mx-muted)]">No story for this topic yet.</p>
            ) : (
              <>
                <div className="flex flex-col gap-3.5 rounded-[22px] border border-[var(--mx-border)] bg-[var(--mx-card)] p-5">
                  <div className="flex flex-col gap-1">
                    <Label>STORY</Label>
                    <h2 className="text-[18px] font-extrabold">{story.title}</h2>
                  </div>
                  <p className="text-[16px] leading-[2.1] text-[var(--mx-body)]">
                    {story.text.split('{}').map((part, i, all) => {
                      if (i === all.length - 1) return <span key={i}>{part}</span>;
                      const b = story.blanks[i];
                      const v = answers[i];
                      const ok = v === b.options[b.answer];
                      const tone = !v
                        ? 'border-[var(--mx-icon)] bg-[var(--mx-page)] text-[var(--mx-muted)]'
                        : checked
                          ? ok
                            ? 'border-[var(--mx-ok)] bg-[var(--mx-ok-bg)] text-[var(--mx-ok-text)]'
                            : 'border-[var(--mx-err)] bg-[var(--mx-err-bg)] text-[var(--mx-err-text)]'
                          : 'border-[var(--mx-primary)] bg-[var(--mx-tint-2)] text-[var(--mx-primary-text)]';
                      return (
                        <span key={i}>
                          {part}
                          <select
                            value={v}
                            aria-label={`Blank ${i + 1}`}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAnswers((a) => a.map((x, j) => (j === i ? val : x)));
                              setChecked(false);
                            }}
                            className={cn('cursor-pointer rounded-lg border-[1.5px] border-dashed px-1 py-0.5 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)]', tone)}
                          >
                            <option value="">choose…</option>
                            {b.options.map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                        </span>
                      );
                    })}
                  </p>
                </div>
                {checked && (
                  <div ref={feedbackRef}>
                    <Feedback ok={allRight} title={allRight ? `${blanks} / ${blanks} — great reading!` : `${correct} / ${blanks} correct`}>
                      {allRight ? 'All words used in the right context.' : 'Red words don’t fit the sentence. Change them and check again.'}
                    </Feedback>
                  </div>
                )}
                <p className="text-center text-[12px] text-[var(--mx-subtle)]">Tap a dashed word to open the list</p>
              </>
            )}
          </div>
          {story && (
            <div className="sticky bottom-[var(--tg-bottom,0px)] bg-[var(--mx-page)] px-[18px] pt-3 pb-[18px]">
              <PrimaryButton disabled={!allRight && filled < blanks} onClick={storyButton}>
                {allRight ? (topic.stories.length > 1 ? 'Next story' : 'Try again') : filled < blanks ? `Fill ${blanks - filled} more` : 'Check answers'}
              </PrimaryButton>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── 1f Exam questions ────────────────────────────────────────────────────────

function ExamScreen({ topic, initData, signedIn }: { topic: TopicView; initData: string; signedIn: boolean }) {
  const navigate = useNavigate();
  const [opening, setOpening] = useState<string | null>(null);

  const open = async (e: TopicView['exam'][number], mode: 'mock' | 'practice') => {
    setOpening(`${e.id}:${mode}`);
    // Only for the "Tried" label: never stops the question from opening.
    await call({ action: 'vocab-exam', initData, topic: topic.id, exam: e.id }).catch(() => undefined);
    navigate(`/writing/${mode === 'mock' ? 'quick' : 'relax'}?task=${e.task}&text=${encodeURIComponent(e.text)}`);
  };

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col gap-4 px-[18px] pt-[22px] pb-6">
      <div className="flex flex-col gap-1">
        <div className="text-[13px] font-bold text-[var(--mx-muted)]">{topic.name}</div>
        <h1 className="text-[26px] font-extrabold tracking-[-.02em]">Exam questions</h1>
        <p className="text-[14px] leading-normal text-[var(--mx-muted)]">Real exam prompts on this topic. Train in Mock or Practice mode.</p>
      </div>
      {!signedIn && topic.exam.length > 0 && (
        <p className="rounded-xl bg-[var(--mx-tint-2)] px-3 py-2.5 text-[13px] leading-normal text-[var(--mx-body-2)]">
          Mock and Practice open on the WriteReady website. Connect your account on the home screen first.
        </p>
      )}
      {topic.exam.length === 0 ? (
        <p className="rounded-[20px] border border-[var(--mx-border)] bg-[var(--mx-card)] p-6 text-center text-[14px] text-[var(--mx-muted)]">
          No exam questions for this topic yet.
        </p>
      ) : (
        <ul className="mx-stagger flex flex-col gap-3">
          {topic.exam.map((e) => (
            <li key={e.id} className="flex flex-col gap-3 rounded-[20px] border border-[var(--mx-border)] bg-[var(--mx-card)] p-4">
              <div className="flex items-center justify-between gap-2">
                <Chip tone="ok">Writing task {e.task}</Chip>
                <span className={cn('text-[12px] font-bold', e.opened ? 'text-[var(--mx-ok-text)]' : 'text-[var(--mx-primary-text)]')}>{e.opened ? 'Tried' : 'New'}</span>
              </div>
              <p className="whitespace-pre-line text-[15px] font-semibold leading-normal">{e.text}</p>
              {e.hint && <p className="text-[13px] leading-normal text-[var(--mx-muted)]">Hint: {e.hint}</p>}
              <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
                <button
                  type="button"
                  disabled={!signedIn || !!opening || !e.mock}
                  onClick={() => open(e, 'mock')}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--mx-primary)] text-[14px] font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)] focus-visible:ring-offset-2 active:bg-[var(--mx-primary-dark)] disabled:opacity-50"
                >
                  {opening === `${e.id}:mock` ? <><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Opening…</> : 'Mock mode'}
                </button>
                <button
                  type="button"
                  disabled={!signedIn || !!opening || !e.practice}
                  onClick={() => open(e, 'practice')}
                  className="flex h-[47px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-[var(--mx-tint-border)] bg-[var(--mx-card)] text-[14px] font-bold text-[var(--mx-primary-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mx-primary)] active:bg-[var(--mx-tint-2)] disabled:opacity-50"
                >
                  {opening === `${e.id}:practice` ? <><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Opening…</> : 'Practice mode'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
