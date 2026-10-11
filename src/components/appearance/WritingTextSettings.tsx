import { useId, useRef } from "react";
import {
  answerTextStyle,
  isDefaultWriting,
  resetWritingSettings,
  useWritingSettings,
} from "@/lib/writingSettings";
import { WritingSettingsFields } from "./WritingSettingsFields";

const SAMPLE =
  "Some people believe that working from home will soon replace the office. In my view, although remote work saves " +
  "time and money, most companies will keep a shared workplace, because teams solve problems faster when they meet " +
  "in person.";

/**
 * The text settings from the "Aa" button in each writing mode, as rows, with a
 * sample answer under them that changes as you choose. The middle of My
 * Account's Preferences card.
 */
export function WritingTextSettings() {
  const s = useWritingSettings();
  const titleRef = useRef<HTMLDivElement>(null);
  const id = useId();

  return (
    <div ref={titleRef} tabIndex={-1} className="outline-none">
      <WritingSettingsFields showExamLook rows />

      <div className="mt-4">
        <p id={`${id}-preview`} className="mb-1.5 text-sm font-medium text-[var(--text-primary)]">
          Preview
        </p>
        <div
          role="note"
          aria-labelledby={`${id}-preview`}
          className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-4 py-3 text-[var(--text-primary)] dark:bg-[var(--bg-base)]"
          style={answerTextStyle(s)}
        >
          {SAMPLE}
        </div>
      </div>

      {!isDefaultWriting(s) && (
        <button
          type="button"
          onClick={() => {
            resetWritingSettings();
            // This button disappears once everything is back to default.
            titleRef.current?.focus();
          }}
          className="mt-3 rounded p-0 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
        >
          Reset to defaults
        </button>
      )}
    </div>
  );
}
