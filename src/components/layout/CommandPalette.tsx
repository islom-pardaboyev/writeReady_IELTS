import { blockWritingEntry } from "@/lib/writingAssistants";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Search } from "lucide-react";
import { ModalCard, ModalTitle } from "@/components/ui/ModalCard";
import { ShortcutKeys } from "@/components/shortcuts/ShortcutKeys";
import { announceOpening } from "./OpeningToast";
import { useAuth } from "@/hooks/useAuth";
import { useLatestReport } from "@/lib/latestReports";
import { useTheme } from "@/hooks/useTheme";
import { confirmLeaveUnsavedWork } from "@/hooks/useUnsavedWork";
import {
  COMMAND_PALETTE_EVENT,
  isRecordingShortcut,
  openShortcutsHelp,
  toggleAssistant,
  toggleSidebar,
  useShortcutBindings,
  type ShortcutId,
} from "@/lib/shortcuts";

interface Command {
  id: string;
  label: string;
  /** Extra words that should find this command. */
  words?: string;
  /** Shows the student's own key for this action. */
  shortcut?: ShortcutId;
  run: () => void;
}

/**
 * Press Ctrl+K (Cmd+K on a Mac) anywhere to jump to a page or run an action
 * without leaving the keyboard. It lists what the sidebar and the shortcuts
 * already do, so there is nothing new to learn: type a few letters, press Enter.
 */
export function CommandPalette() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const bindings = useShortcutBindings();
  const latest = useLatestReport(user?.uid);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isRecordingShortcut()) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setIndex(0);
        setOpen((v) => !v);
      }
    };
    const onOpen = () => {
      setQuery("");
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(COMMAND_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(COMMAND_PALETTE_EVENT, onOpen);
    };
  }, []);

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => {
      if (to !== pathname && confirmLeaveUnsavedWork() && !blockWritingEntry(to)) {
        announceOpening(to);
        navigate(to);
      }
    };
    return [
      { id: "dashboard", label: "Go to Dashboard", shortcut: "goDashboard", run: go(user ? "/dashboard" : "/auth") },
      { id: "mock", label: "Open Mock Exam", shortcut: "openMock", words: "write test exam 60 minutes", run: go("/writing/mock") },
      { id: "practice", label: "Open Practice", shortcut: "openPractice", words: "write plan", run: go("/writing/practice") },
      { id: "quick", label: "Open Quick Write", shortcut: "openQuick", words: "write timer", run: go("/writing/quick") },
      { id: "relax", label: "Open Relax", shortcut: "openRelax", words: "write own question", run: go("/writing/relax") },
      ...(latest ? [{ id: "report", label: "Latest report", words: "feedback result score", run: go(`/feedback/${latest.id}?latest=1`) }] : []),
      { id: "vocabulary", label: "Vocabulary", words: "words topics learn collocations", run: go("/vocabulary") },
      { id: "vocab-review", label: "Smart review", words: "vocabulary words repeat revise flashcards", run: go("/vocabulary/review") },
      { id: "level", label: "Level test", words: "english a1 c2 cefr", run: go("/level-test") },
      { id: "calculator", label: "Band calculator", words: "ielts overall score average rounding", run: go("/band-calculator") },
      { id: "samples", label: "Sample answers", words: "questions model", run: go("/questions") },
      { id: "blog", label: "Blog", words: "articles tips", run: go("/blog") },
      { id: "pricing", label: "Pricing", words: "plans upgrade pay", run: go("/pricing") },
      { id: "account", label: "My Account", words: "profile password settings appearance", run: go("/account") },
      { id: "support", label: "Help & support", words: "contact telegram admin problem bug payment", run: go("/support") },
      { id: "home", label: "Home page", shortcut: "goHome", run: go("/") },
      {
        id: "theme",
        label: "Switch light / dark",
        shortcut: "toggleTheme",
        words: "theme mode appearance",
        run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark", { from: "center" }),
      },
      { id: "assistant", label: "Ask AI", shortcut: "toggleAssistant", words: "assistant chat help", run: () => toggleAssistant() },
      { id: "sidebar", label: "Collapse or expand sidebar", shortcut: "toggleSidebar", words: "menu navigation", run: () => toggleSidebar() },
      { id: "shortcuts", label: "Show shortcuts", words: "keyboard keys", run: () => openShortcutsHelp() },
    ];
  }, [latest, navigate, pathname, resolvedTheme, setTheme, user]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => `${c.label} ${c.words ?? ""}`.toLowerCase().includes(q));
  }, [commands, query]);

  const active = Math.min(index, Math.max(0, results.length - 1));

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    setOpen(false);
    // Let the dialog close and give focus back before the action runs, so a
    // command that opens another dialog (shortcuts, the assistant) keeps focus.
    window.setTimeout(c.run, 0);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex(results.length ? (active + 1) % results.length : 0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex(results.length ? (active - 1 + results.length) % results.length : 0);
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(results[active]);
    }
  };

  return (
    <ModalCard open={open} onClose={() => setOpen(false)}>
      <div className="w-full max-w-[35rem] self-start overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl sm:mt-[12vh]">
        <ModalTitle className="sr-only">Search or jump to a page</ModalTitle>
        <div className="flex items-center gap-3 border-b border-[var(--border-color)] px-4 focus-within:border-[var(--ring)]">
          <Search className="size-5 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-list"
            aria-activedescendant={results[active] ? `command-${results[active].id}` : undefined}
            aria-label="Type a command or page"
            placeholder="Type a command or page"
            className="h-14 w-full border-0 bg-transparent text-base text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
          />
        </div>

        <ul ref={listRef} id="command-list" role="listbox" aria-label="Commands" className="max-h-[21rem] overflow-y-auto p-2">
          {results.map((c, i) => {
            const code = c.shortcut ? bindings[c.shortcut] : null;
            return (
              <li
                key={c.id}
                id={`command-${c.id}`}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setIndex(i)}
                onClick={() => run(c)}
                className={`flex h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-sm text-[var(--text-primary)] ${i === active ? "bg-[var(--bg-subtle)]" : ""}`}
              >
                <span className="truncate">{c.label}</span>
                {code && <ShortcutKeys code={code} compact />}
              </li>
            );
          })}
          {results.length === 0 && (
            <li role="presentation" className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">
              Nothing matches “{query.trim()}”.
            </li>
          )}
        </ul>

        <div className="flex items-center gap-4 border-t border-[var(--border-color)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
          <span><ShortcutKeys keys={["↑", "↓"]} /> move</span>
          <span><ShortcutKeys keys={["Enter"]} /> open</span>
          <span><ShortcutKeys keys={["Esc"]} /> close</span>
        </div>
      </div>
    </ModalCard>
  );
}
