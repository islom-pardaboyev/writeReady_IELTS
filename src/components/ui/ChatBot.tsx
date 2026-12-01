import { useState, useRef, useEffect, type ReactNode } from 'react';
import { Plus, Send, Sparkles, X } from 'lucide-react';
import { TOGGLE_ASSISTANT_EVENT, useShortcutBindings, useShortcutHints } from '@/lib/shortcuts';
import { ShortcutKeys } from '@/components/shortcuts/ShortcutKeys';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import {
  readAssistantHistory,
  saveAssistantHistory,
  type AssistantMessage as Message,
} from '@/lib/assistantHistory';

function renderMarkdown(text: string): ReactNode[] {
  const lines = text.split('\n');
  return lines.map((line, li) => {
    // numbered list
    const numMatch = line.match(/^(\d+)\.\s+(.*)/);
    // bullet list
    const bulletMatch = line.match(/^[-*]\s+(.*)/);

    const parseLine = (raw: string): ReactNode[] => {
      // bold+italic ***text***, italic+bold
      // bold **text**, italic *text*, inline code `text`
      const parts: ReactNode[] = [];
      const re = /(\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|__(.+?)__|_(.+?)_|\*(.+?)\*|`(.+?)`)/g;
      let last = 0, m: RegExpExecArray | null;
      while ((m = re.exec(raw)) !== null) {
        if (m.index > last) parts.push(raw.slice(last, m.index));
        if (m[2]) parts.push(<strong key={m.index}><em>{m[2]}</em></strong>);
        else if (m[3]) parts.push(<strong key={m.index}>{m[3]}</strong>);
        else if (m[4]) parts.push(<strong key={m.index}>{m[4]}</strong>);
        else if (m[5]) parts.push(<em key={m.index}>{m[5]}</em>);
        else if (m[6]) parts.push(<em key={m.index}>{m[6]}</em>);
        else if (m[7]) parts.push(<code key={m.index} className="bg-black/10 dark:bg-white/10 rounded px-1 font-mono text-[0.8em]">{m[7]}</code>);
        last = m.index + m[0].length;
      }
      if (last < raw.length) parts.push(raw.slice(last));
      return parts;
    };

    if (numMatch) {
      return <div key={li} className="flex gap-1.5 my-0.5"><span className="shrink-0 font-semibold">{numMatch[1]}.</span><span>{parseLine(numMatch[2])}</span></div>;
    }
    if (bulletMatch) {
      return <div key={li} className="flex gap-1.5 my-0.5"><span className="shrink-0">•</span><span>{parseLine(bulletMatch[1])}</span></div>;
    }
    if (line === '') return <div key={li} className="h-2" />;
    return <div key={li}>{parseLine(line)}</div>;
  });
}

const SUGGESTIONS = [
  'How do I improve my band score?',
  'What is a good essay structure?',
  'Check my sentence: "The graph show…"',
  'Difference between Task 1 and Task 2?',
];

/** The assistant's picture: a mint square with a sparkle, so it never reads as a lock. */
function AssistantMark({ className = 'size-7 rounded-lg' }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('grid shrink-0 place-items-center bg-field-mint text-field-ink', className)}>
      <Sparkles className="size-[55%]" />
    </span>
  );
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
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // The conversation follows the student from page to page (src/lib/assistantHistory.ts).
  useEffect(() => {
    saveAssistantHistory(messages);
  }, [messages]);

  // Hand focus back to the launcher so keyboard users don't land on <body>.
  const close = () => {
    setOpen(false);
    toggleRef.current?.focus();
  };

  // The "open or close the AI assistant" keyboard shortcut. Cancelling the
  // event tells the shortcut this page has an assistant.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    const onToggle = (e: Event) => {
      e.preventDefault();
      if (openRef.current) {
        setOpen(false);
        toggleRef.current?.focus();
      } else {
        setOpen(true);
      }
    };
    window.addEventListener(TOGGLE_ASSISTANT_EVENT, onToggle);
    return () => window.removeEventListener(TOGGLE_ASSISTANT_EVENT, onToggle);
  }, []);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      inputRef.current?.focus();
    }
  }, [open, messages]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const newMessages: Message[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(newMessages);
    setInput('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    setLoading(true);

    try {
      // A signed-in student gets their own, larger daily allowance (api/chat.ts).
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = await user?.getIdToken().catch(() => null);
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({ messages: newMessages }),
      });
      const data = await res.json() as { reply?: string; error?: string };
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: data.reply ?? data.error ?? 'Something went wrong.',
      }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Network error. Please try again.' }]);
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  // The keyboard shortcut still opens the assistant while the launcher is tucked away.
  const tucked = overBlock && !open;

  // After the first answer, the questions not yet asked stay one tap away.
  const followUps = SUGGESTIONS.filter((s) => !messages.some((m) => m.role === 'user' && m.content === s)).slice(0, 3);

  return (
    <>
      {/* Launcher: a labelled pill, a round close button while the window is open */}
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="ielts-assistant"
        aria-hidden={tucked || undefined}
        tabIndex={tucked ? -1 : undefined}
        className={cn(
          'fixed bottom-4 right-4 z-[200] inline-flex h-13 items-center justify-center gap-2 rounded-full bg-[var(--ink-blue-solid)] text-white shadow-[0_12px_28px_-10px_rgba(79,70,229,0.7)] transition-[opacity,transform] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 motion-reduce:transition-none sm:bottom-6 sm:right-6',
          open ? 'w-13' : 'ai-launcher pl-4 pr-5',
          tucked && 'pointer-events-none translate-y-4 opacity-0',
        )}
        aria-label={open ? 'Close IELTS assistant' : 'Open IELTS assistant'}
      >
        {open ? (
          <X className="size-5" aria-hidden="true" />
        ) : (
          <>
            <Sparkles className="size-5" aria-hidden="true" />
            <span className="text-sm font-bold">Ask AI</span>
            {assistantKey && showHints && (
              <span className="hidden opacity-80 md:inline-flex" aria-hidden="true">
                <ShortcutKeys code={assistantKey} compact />
              </span>
            )}
          </>
        )}
      </button>

      {/* Chat window */}
      {open && (
        <div
          id="ielts-assistant"
          role="dialog"
          aria-label="IELTS assistant"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
          className="fixed bottom-[5.25rem] right-4 z-[200] flex h-[min(42rem,calc(100dvh-7rem))] w-[400px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] shadow-[0_24px_60px_-16px_rgba(20,19,43,0.35)] sm:bottom-24 sm:right-6"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center gap-3 border-b border-[var(--border-color)] px-4 py-3.5">
            <AssistantMark className="size-10 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="text-[0.9375rem] font-bold leading-tight text-[var(--text-primary)]">IELTS assistant</p>
              <p className="text-xs text-[var(--text-secondary)]">Ask about Writing</p>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={newChat}
                disabled={loading}
                aria-label="Start a new chat"
                title="New chat"
                className="grid size-9 cursor-pointer place-items-center rounded-lg border border-[var(--border-color)] bg-transparent text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-default disabled:opacity-50"
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={close}
              aria-label="Close IELTS assistant"
              className="grid size-9 cursor-pointer place-items-center rounded-lg border border-[var(--border-color)] bg-transparent text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.length === 0 ? (
              <>
                <div className="flex gap-2.5">
                  <AssistantMark className="mt-0.5 size-7 rounded-lg" />
                  <p className="text-[0.9375rem] leading-relaxed text-[var(--text-primary)]">
                    Hi! I'm your IELTS Writing assistant. Ask me about essay structure, vocabulary, grammar, or band
                    scores.
                  </p>
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Try asking</p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => send(s)}
                        className="cursor-pointer rounded-full border border-brand-200 bg-brand-50 px-3 py-2 text-left text-[0.8125rem] font-semibold text-[var(--ink-blue)] transition-colors hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] dark:border-brand-800 dark:bg-brand-900/20 dark:text-brand-300 dark:hover:bg-brand-900/40"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              messages.map((m, i) =>
                m.role === 'user' ? (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[80%] rounded-2xl rounded-br-md bg-[var(--ink-blue-solid)] px-3.5 py-2.5 text-sm leading-relaxed text-white [overflow-wrap:anywhere]">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div key={i} className="flex gap-2.5">
                    <AssistantMark className="mt-0.5 size-7 rounded-lg" />
                    <div className="min-w-0 flex-1 text-[0.9375rem] leading-relaxed text-[var(--text-primary)] [overflow-wrap:anywhere]">
                      {renderMarkdown(m.content)}
                    </div>
                  </div>
                ),
              )
            )}

            {loading && (
              <div className="flex gap-2.5" role="status" aria-label="The assistant is writing">
                <AssistantMark className="size-7 rounded-lg" />
                <div className="flex items-center gap-1 pt-2.5">
                  {[0, 150, 300].map((d) => (
                    <span
                      key={d}
                      className="size-1.5 animate-bounce rounded-full bg-[var(--text-secondary)] motion-reduce:animate-none"
                      style={{ animationDelay: `${d}ms` }}
                    />
                  ))}
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="shrink-0 border-t border-[var(--border-color)] px-3.5 pb-3 pt-3">
            {messages.length > 0 && !loading && followUps.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {followUps.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="cursor-pointer rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-blue)] transition-colors hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] dark:border-brand-800 dark:bg-brand-900/20 dark:text-brand-300 dark:hover:bg-brand-900/40"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] py-2 pl-4 pr-2 focus-within:border-[var(--ink-blue)] focus-within:ring-2 focus-within:ring-[var(--ink-blue)]/25">
              <textarea name="message-to-ielts-assistant" autoComplete="off"
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = Math.min(e.target.scrollHeight, 96) + 'px';
                }}
                onKeyDown={handleKeyDown}
                placeholder="Ask about IELTS Writing…"
                aria-label="Message to IELTS assistant"
                className="min-h-6 max-h-24 flex-1 resize-none self-center overflow-hidden bg-transparent text-[0.9375rem] leading-relaxed text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
              />
              <button
                type="button"
                onClick={() => send(input)}
                disabled={!input.trim() || loading}
                aria-label="Send message"
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border-0 bg-[var(--ink-blue-solid)] text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="size-[1.0625rem]" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 text-center text-[0.6875rem] text-[var(--text-secondary)]">
              AI can make mistakes. Enter to send, Shift+Enter for a new line.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
