import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { AppearanceFields } from '../appearance/AppearanceFields';
import { WritingTextSettings } from '../appearance/WritingTextSettings';
import { ShortcutEditor } from '../shortcuts/ShortcutEditor';
import { ALT_LABEL, SHORTCUT_ACTIONS } from '@/lib/shortcuts';

// The anchors the rest of the site links to (the shortcut list's "Change
// shortcuts", older "Settings" links). All of them now land on this card.
const ANCHORS = ['preferences', 'appearance', 'writing', 'shortcuts'];

/**
 * My Account's Preferences card: how WriteReady looks (theme, accent), how
 * your answer looks while you write, and the keyboard shortcuts, in one place.
 * Everything here applies at once and is saved on this device. My Account
 * shows it in two panels (`part`): Appearance, with the writing text, and
 * Shortcuts, which is open from the start there.
 */
export function PreferencesCard({ className = '', part = 'all' }: { className?: string; part?: 'all' | 'appearance' | 'shortcuts' }) {
  const { hash } = useLocation();
  const shortcutsRef = useRef<HTMLDivElement>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(part === 'shortcuts');

  useEffect(() => {
    const id = hash.slice(1);
    if (!ANCHORS.includes(id)) return;
    if (id === 'shortcuts') setShortcutsOpen(true);
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [hash]);

  return (
    <Card id="preferences" className={`scroll-mt-6 rounded-3xl p-6 ${className}`}>
      <h2 className="font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">
        {part === 'shortcuts' ? 'Keyboard shortcuts' : part === 'appearance' ? 'Appearance' : 'Preferences'}
      </h2>
      {/* The shortcut editor opens with its own explanation. */}
      {part !== 'shortcuts' && (
        <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
          Saved on this device. Band scores, warnings and errors keep their own colors, so they always mean the same thing.
        </p>
      )}

      {part !== 'shortcuts' && (<>
      <section id="appearance" className="mt-6 scroll-mt-6">
        <h3 className="mb-3.5 text-sm font-bold text-[var(--text-primary)]">Appearance</h3>
        <AppearanceFields />
      </section>

      <section id="writing" className="mt-7 scroll-mt-6 border-t border-[var(--border-color)] pt-6">
        <h3 className="mb-1 text-sm font-bold text-[var(--text-primary)]">Writing text</h3>
        <p className="mb-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          How your answer looks in every writing mode. You can also change it with the Aa button while you write.
        </p>
        <WritingTextSettings />
      </section>
      </>)}

      {/* Touch-only devices have no keyboard, so there is nothing to set. */}
      {part !== 'appearance' && (
      <div id="shortcuts" ref={shortcutsRef} className={`hidden scroll-mt-6 pointer-fine:block ${part === 'all' ? 'mt-7 border-t border-[var(--border-color)] pt-5' : 'mt-5'}`}>
        {part === 'all' && (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Keyboard shortcuts</h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {SHORTCUT_ACTIONS.length} shortcuts · {ALT_LABEL} plus one key
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            aria-expanded={shortcutsOpen}
            aria-controls="shortcut-editor"
            onClick={() => setShortcutsOpen((o) => !o)}
          >
            {shortcutsOpen ? 'Hide' : 'Customize'}
          </Button>
        </div>
        )}
        {shortcutsOpen && (
          <div id="shortcut-editor">
            <ShortcutEditor />
          </div>
        )}
      </div>
      )}
    </Card>
  );
}
