import { useState, useRef, useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { ArrowUp, Check, GitCompareArrows, Gift, GraduationCap, ListTree, MoreHorizontal, Send, Sparkles, SquarePen, X, type LucideIcon } from 'lucide-react';
import { TOGGLE_ASSISTANT_EVENT, compactShortcut, useShortcutBindings, useShortcutHints } from '@/lib/shortcuts';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { readAssistantHistory, saveAssistantHistory, type AssistantMessage as Message } from '@/lib/assistantHistory';
import { readProgressCache } from '@/lib/progressCache';
import { dashboardStats, isTask1, nextHalfBand, RECENT } from '@/lib/dashboardStats';
import { profileName } from '@/lib/profileInfo';
import { criterionLabel } from '@/components/dashboard/EstimatedBandCard';

// Ask AI, from the redesign (design_handoff_writeready_app, Sidebar.dc.html):
// a dark pill at the bottom right, and a 400px panel 24px from the edges.
// It knows the student's band and criteria from the reports this device
// already holds (src/lib/progressCache.ts) and sends them with each question.

/** Leftover markdown the model may still write: headings, bold, star bullets. */
function plain(text: string): string {
  return text
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^\s*\*\s+/gm, '- ');
}

/** The same limits as api/chat.ts: one question at most this many words. */
const MAX_WORDS = 70;
const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/**
 * The conversation as the server takes it: the newest 12 turns, no question
 * over the word limit (an older chat may hold one), replies cut to size.
 */
function forServer(history: Message[]): Message[] {
  return history
    .filter((m) => m.role === 'assistant' || countWords(m.content) <= MAX_WORDS)
    .map((m) => (m.role === 'assistant' ? { ...m, content: m.content.slice(0, 2500) } : m))
    .slice(-12);
}

/** Today's messages, from api/chat.ts. */
interface Allowance { limit: number; remaining: number; signedIn: boolean }

interface Snapshot {
  firstName: string;
  band: number | null;
  next: number | null;
  criteria: { name: string; score: number }[];
  lowest: { name: string; score: number } | null;
}

/** The student's band and criteria from the reports saved on this device. */
function useStudentSnapshot(open: boolean): Snapshot | null {
  const { user, profile } = useAuth();
  return useMemo(() => {
    if (!user) return null;
    const firstName = profileName(user, profile).split(' ')[0];
    const saved = readProgressCache(user.uid);
    const reports = saved?.reports ?? [];
    const stats = reports.length ? dashboardStats(reports) : null;
    const anyTask1 = reports.slice(-RECENT).some((r) => isTask1(r.taskType));
    const criteria = (stats?.criteria ?? []).map((c) => ({ name: criterionLabel(c.criterion, anyTask1).name, score: c.average }));
    const w = stats?.weakest;
    const band = stats?.currentBand ?? null;
    return {
      firstName,
      band,
      next: band === null ? null : nextHalfBand(band)?.next ?? null,
      criteria,
      lowest: w ? { name: criterionLabel(w.criterion, anyTask1).name, score: w.average } : null,
    };
    // Read again each time the panel opens, so a new report shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile, open]);
}

export function ChatBot({ hideOverId }: {
  /** The id of a block (the home page hero) the launcher must not sit on: it stays out of sight while that block reaches the bottom of the screen. */
  hideOverId?: string;
} = {}) {
  const { user } = useAuth();
  // Starts tucked away when there is a block to avoid, so it never flashes over it on load.
  const [overBlock, setOverBlock] = useState(Boolean(hideOverId));
  useEffect(() => {
    const block = hideOverId ? document.getElementById(hideOverId) : null;
    if (!block) return;
    let frame = 0;
    // 96px: the launcher's height plus its gap from the bottom edge.
    const check = () => {
      frame = 0;
      setOverBlock(block.getBoundingClientRect().bottom > window.innerHeight - 96);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [hideOverId]);
  const assistantKey = useShortcutBindings().toggleAssistant;
  const showHints = useShortcutHints();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(readAssistantHistory);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const me = useStudentSnapshot(open);

  // The conversation follows the student from page to page (src/lib/assistantHistory.ts).
  useEffect(() => {
    saveAssistantHistory(messages);
  }, [messages]);

  // Hand focus back to the launcher so keyboard users don't land on <body>.
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => toggleRef.current?.focus());
  };

  // The "open or close the AI assistant" keyboard shortcut (and the
  // Dashboard's Ask AI button). Cancelling the event tells the sender this
  // page has an assistant.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    const onToggle = (e: Event) => {
      e.preventDefault();
      if (openRef.current) close();
      else setOpen(true);
    };
    window.addEventListener(TOGGLE_ASSISTANT_EVENT, onToggle);
    return () => window.removeEventListener(TOGGLE_ASSISTANT_EVENT, onToggle);
  }, []);

  // Esc closes from anywhere on the page.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 30);
  }, [open]);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loading, open]);

  // Today's allowance, read (not counted) whenever the panel opens or the
  // student signs in or out, then updated by every answer.
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  const authHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = await user?.getIdToken().catch(() => null);
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };
  useEffect(() => {
    if (!open) return;
    let live = true;
    (async () => {
      try {
        const res = await fetch('/api/chat', { headers: await authHeaders() });
        const data = await res.json() as Partial<Allowance>;
        if (live && res.ok && typeof data.remaining === 'number') setAllowance(data as Allowance);
      } catch { /* the bar just stays hidden */ }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user]);

  const words = countWords(input);
  const tooLong = words > MAX_WORDS;
  const usedUp = allowance?.remaining === 0;

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading || usedUp || countWords(trimmed) > MAX_WORDS) return;

    const newMessages: Message[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(newMessages);
    setInput('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    setLoading(true);

    try {
      // A signed-in student gets a larger daily allowance (api/chat.ts).
      const student = me && me.band !== null ? { name: me.firstName, band: me.band, criteria: me.criteria } : me ? { name: me.firstName } : undefined;
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ messages: forServer(newMessages), student }),
      });
      const data = await res.json() as { reply?: string; error?: string } & Partial<Allowance>;
      if (typeof data.remaining === 'number' && typeof data.limit === 'number') {
        setAllowance({ limit: data.limit, remaining: data.remaining, signedIn: Boolean(data.signedIn) });
      }
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: plain(data.reply ?? data.error ?? 'Sorry, I could not answer right now. Please try again in a moment.').trim(),
      }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Sorry, I could not answer right now. Please try again in a moment.' }]);
    } finally {
      setLoading(false);
    }
  };

  const newChat = () => {
    if (loading) return;
    setMessages([]);
    setInput('');
    inputRef.current?.focus();
  };

  // The keyboard shortcut still opens the assistant while the launcher is tucked away.
  const tucked = overBlock && !open;

  const suggestions: { icon: LucideIcon; text: string }[] = [
    me?.lowest
      ? { icon: GraduationCap, text: `How do I raise my ${me.lowest.name.split(' ')[0].toLowerCase()} from ${me.lowest.score.toFixed(1)} to ${(me.lowest.score + 1 > 9 ? 9 : me.lowest.score + 1).toFixed(1)}?` }
      : { icon: GraduationCap, text: 'How do I improve my band score?' },
    { icon: Check, text: 'Check my sentence: "The graph show a increase."' },
    { icon: ListTree, text: 'What is a good Task 2 essay structure?' },
    { icon: GitCompareArrows, text: 'Difference between Task 1 and Task 2?' },
    // Two about the site itself, which the assistant also knows (api/chat.ts).
    { icon: Gift, text: 'What do I get on the free plan?' },
    { icon: Send, text: 'Is there a WriteReady Telegram bot?' },
  ];

  const contextLine = me?.band != null
    ? `Knows your reports · band ${me.band.toFixed(1)}${me.next ? `, next ${me.next.toFixed(1)}` : ''}`
    : 'Ask about IELTS Writing';
  const canSend = input.trim().length > 0 && !loading && !tooLong && !usedUp;

  return (
    <>
      {/* Launcher: a dark pill, hidden while the panel is open */}
      {!open && (
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          aria-controls="ielts-assistant"
          aria-hidden={tucked || undefined}
          tabIndex={tucked ? -1 : undefined}
          aria-label="Open IELTS assistant"
          className={cn(
            'fixed bottom-[24px] right-[24px] z-50 flex h-[48px] cursor-pointer items-center gap-[8px] rounded-full border-0 bg-ds-fab pl-[14px] pr-[18px] font-sans text-[14px] font-bold text-white shadow-[var(--ds-shadow-fab)] transition-[background-color,opacity,transform] hover:bg-ds-fab-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2 motion-reduce:transition-none dark:border dark:border-solid dark:border-ds-border max-sm:bottom-[16px] max-sm:right-[16px]',
            tucked && 'pointer-events-none translate-y-4 opacity-0',
          )}
        >
          <Sparkles className="size-[20px] fill-ds-lime text-ds-lime" aria-hidden="true" />
          Ask AI
          {assistantKey && showHints && (
            <kbd aria-hidden="true" className="hidden rounded-[5px] border border-[#3A3A5C] px-[5px] py-[1px] font-mono text-[11px] font-normal text-[#B9B9CF] md:inline">
              {compactShortcut(assistantKey)}
            </kbd>
          )}
        </button>
      )}

      {/* Panel */}
      {open && (
        <div
          id="ielts-assistant"
          role="dialog"
          aria-label="IELTS Writing assistant"
          className="fixed bottom-[24px] right-[24px] top-[24px] z-[60] flex w-[400px] max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-[18px] border border-ds-border bg-ds-raised font-sans text-ds-ink shadow-[var(--ds-shadow-panel)] max-sm:bottom-[12px] max-sm:right-[12px] max-sm:top-[12px] max-sm:max-w-[calc(100vw-24px)]"
        >
          <div className="flex shrink-0 items-center gap-[12px] border-b border-ds-border-soft px-[16px] pb-[14px] pt-[16px]">
            <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-[11px] bg-[#14142B] dark:bg-ds-bg">
              <Sparkles className="size-[20px] fill-ds-lime text-ds-lime" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-extrabold">IELTS Writing assistant</div>
              <div className="truncate text-[12px] text-ds-subtle">{contextLine}</div>
            </div>
            <button
              type="button"
              onClick={newChat}
              disabled={loading}
              title="New chat"
              aria-label="Start a new chat"
              className="grid size-[32px] cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-ds-subtle transition-colors hover:bg-ds-nav-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary disabled:cursor-default disabled:opacity-50"
            >
              <SquarePen className="size-[19px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={close}
              title="Close (Esc)"
              aria-label="Close IELTS assistant"
              className="grid size-[32px] cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-ds-subtle transition-colors hover:bg-ds-nav-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
            >
              <X className="size-[20px]" aria-hidden="true" />
            </button>
          </div>


          <div ref={scrollRef} aria-live="polite" className="flex flex-1 flex-col gap-[12px] overflow-y-auto p-[16px]">
            {messages.length === 0 && (
              <div className="flex flex-col gap-[14px]">
                <div className="text-[15px] leading-[1.55] text-ds-ai-text">
                  Hi{me?.firstName ? ` ${me.firstName}` : ''}! Ask me about essay structure, vocabulary, grammar or band scores. I can also check a sentence for you.
                </div>
                {me?.lowest && (
                  <div className="rounded-[12px] bg-ds-primary-tint px-[14px] py-[12px] text-[13px] leading-[1.5] text-ds-ai-suggest-text">
                    <b>Suggested for you:</b> your lowest criterion is {me.lowest.name} ({me.lowest.score.toFixed(1)}).
                  </div>
                )}
                <div className="text-[12px] font-bold uppercase tracking-[0.05em] text-ds-faint">Try asking</div>
                <div className="flex flex-col gap-[6px]">
                  {suggestions.map(({ icon: Icon, text }) => (
                    <button
                      key={text}
                      type="button"
                      onClick={() => send(text)}
                      className="flex cursor-pointer items-center gap-[10px] rounded-[10px] border border-ds-border bg-ds-surface px-[12px] py-[10px] text-left font-[inherit] text-[14px] font-medium text-ds-ink transition-colors hover:border-ds-primary hover:bg-ds-primary-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                    >
                      <Icon className="size-[18px] shrink-0 text-ds-primary-text" aria-hidden="true" />
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[85%] whitespace-pre-wrap text-pretty rounded-[14px] px-[13px] py-[10px] text-[14px] leading-[1.55] [overflow-wrap:anywhere]',
                    m.role === 'user' ? 'bg-ds-primary text-white' : 'bg-ds-chip-2 text-ds-ink',
                  )}
                >
                  {m.role === 'user' ? m.content : plain(m.content)}
                </div>
              </div>
            ))}
            {loading && (
              <div role="status" className="flex items-center gap-[8px] text-[13px] text-ds-subtle">
                <MoreHorizontal className="size-[18px] text-ds-primary-text" aria-hidden="true" />
                Thinking…
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-ds-border-soft px-[14px] pb-[14px] pt-[12px]">
            {allowance && (
              <div className="mb-[10px]">
                <div className="flex items-baseline justify-between text-[12px] text-ds-subtle">
                  <span>Messages today</span>
                  <span>
                    <b className={cn('text-ds-ink', usedUp && 'text-ds-danger-text')}>{allowance.remaining}</b> of {allowance.limit} left
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Messages left today"
                  aria-valuemin={0}
                  aria-valuemax={allowance.limit}
                  aria-valuenow={allowance.remaining}
                  className="mt-[6px] h-[4px] overflow-hidden rounded-full bg-ds-chip-2"
                >
                  <div
                    className={cn('h-full rounded-full transition-[width] motion-reduce:transition-none', allowance.remaining <= 1 ? 'bg-ds-danger' : 'bg-ds-primary')}
                    style={{ width: `${(allowance.remaining / allowance.limit) * 100}%` }}
                  />
                </div>
              </div>
            )}
            {usedUp ? (
              allowance?.signedIn ? (
                <div className="rounded-[12px] bg-ds-chip-2 px-[14px] py-[12px] text-center text-[13px] leading-[1.5] text-ds-ink">
                  You have used today's {allowance.limit} messages. They come back tomorrow.
                </div>
              ) : (
                <div className="flex flex-col gap-[8px] text-center">
                  <div className="text-[13px] leading-[1.5] text-ds-ink">
                    You have used today's {allowance?.limit} free messages. A free account gets 15 a day.
                  </div>
                  <Link
                    to="/auth?mode=signup"
                    onClick={() => setOpen(false)}
                    className="rounded-[12px] bg-ds-primary px-[16px] py-[10px] text-[14px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2"
                  >
                    Create a free account
                  </Link>
                  <Link
                    to="/auth?mode=login"
                    onClick={() => setOpen(false)}
                    className="rounded-[12px] border border-ds-border px-[16px] py-[9px] text-[14px] font-bold text-ds-ink no-underline transition-colors hover:border-ds-primary hover:bg-ds-primary-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                  >
                    Sign in
                  </Link>
                </div>
              )
            ) : (<>
            <div className={cn(
              'flex items-end gap-[8px] rounded-[14px] border-[1.5px] border-solid bg-ds-surface py-[6px] pl-[12px] pr-[6px]',
              tooLong ? 'border-ds-danger' : 'border-ds-input-border focus-within:border-ds-primary',
            )}>
              <textarea
                name="message-to-ielts-assistant"
                autoComplete="off"
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                placeholder="Ask about IELTS Writing…"
                aria-label="Message to IELTS assistant"
                className="max-h-[120px] flex-1 resize-none border-0 bg-transparent py-[6px] font-[inherit] text-[14px] leading-[1.5] text-ds-ink outline-none placeholder:text-ds-faint"
              />
              <button
                type="button"
                onClick={() => send(input)}
                disabled={!canSend}
                title="Send"
                aria-label="Send message"
                className={cn(
                  'grid size-[36px] shrink-0 place-items-center rounded-[10px] border-0 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2',
                  canSend ? 'cursor-pointer bg-ds-primary hover:bg-ds-primary-hover' : 'cursor-not-allowed bg-ds-send-off',
                )}
              >
                <ArrowUp className="size-[19px]" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-[8px] flex justify-between gap-[8px] text-[11px] text-ds-faint">
              <span>AI can make mistakes. Enter to send.</span>
              <span aria-live="polite" className={cn('shrink-0 tabular-nums', tooLong && 'font-bold text-ds-danger-text')}>
                {words}/{MAX_WORDS} words
              </span>
            </div>
            {tooLong && (
              <div className="mt-[4px] text-[12px] leading-[1.4] text-ds-danger-text">
                Keep a question under {MAX_WORDS} words. For a whole essay, use Get AI feedback after you write it.
              </div>
            )}
            </>)}
          </div>
        </div>
      )}
    </>
  );
}
