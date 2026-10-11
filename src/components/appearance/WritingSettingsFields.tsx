import { useId, type ReactNode } from "react";
import {
  LINE_SPACINGS,
  TEXT_SIZES,
  WRITING_FONTS,
  updateWritingSettings,
  useWritingSettings,
  type LineSpacing,
  type TextSize,
  type WritingFont,
} from "@/lib/writingSettings";
import { SegmentedControl } from "./SegmentedControl";

// The visible "A" on each text-size segment grows with the size it stands for.
const GLYPH_PX: Record<TextSize, number> = { s: 12, m: 14, l: 16, xl: 18 };

/**
 * One setting. Stacked (the "Aa" popover, which is narrow) it is a label over
 * its control. As a row (My Account) the label and its note sit at the left and
 * the control at the right, so a list of settings lines up on one edge.
 */
function Field({
  rows,
  labelId,
  label,
  note,
  noteId,
  children,
}: {
  rows: boolean;
  labelId: string;
  label: string;
  note?: ReactNode;
  noteId?: string;
  children: ReactNode;
}) {
  if (rows) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-t border-[var(--border-color)] py-3.5 first:border-t-0 first:pt-0">
        <div className="min-w-0">
          <p id={labelId} className="text-sm font-medium text-[var(--text-primary)]">
            {label}
          </p>
          {note && (
            <p id={noteId} className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {note}
            </p>
          )}
        </div>
        <div className="shrink-0">{children}</div>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <p id={labelId} className="text-sm font-medium text-[var(--text-primary)]">
          {label}
        </p>
      </div>
      {children}
      {note && (
        <p id={noteId} className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          {note}
        </p>
      )}
    </div>
  );
}

/**
 * Text size, font and line spacing for the answer box, and the Mock Exam
 * "exam look" switch. Used by the Preferences card on My Account (as rows) and
 * by the text settings popover in every writing mode (stacked), so both
 * always agree.
 */
export function WritingSettingsFields({
  showExamLook,
  examLookLocksFont = false,
  rows = false,
}: {
  /** Show the exam look switch (My Account and Mock Exam only). */
  showExamLook: boolean;
  /**
   * On the Mock Exam screen the exam look replaces the font with Arial, so the
   * font choice is locked there while it is on, instead of silently doing nothing.
   */
  examLookLocksFont?: boolean;
  /** Lay the settings out as label-and-control rows, for a wide card. */
  rows?: boolean;
}) {
  const s = useWritingSettings();
  const id = useId();
  const size = TEXT_SIZES.find((t) => t.id === s.size) ?? TEXT_SIZES[1];
  const font = WRITING_FONTS.find((f) => f.id === s.font) ?? WRITING_FONTS[0];
  const fontLocked = examLookLocksFont && s.examLook;

  return (
    <div className={rows ? "flex flex-col" : "flex flex-col gap-4"}>
      <Field rows={rows} labelId={`${id}-size`} label="Text size" note={rows ? `${size.px} px` : undefined}>
        <SegmentedControl<TextSize>
          labelledBy={`${id}-size`}
          value={s.size}
          onChange={(v) => updateWritingSettings({ size: v })}
          options={TEXT_SIZES.map((t) => ({
            value: t.id,
            ariaLabel: `${t.label}, ${t.px} pixels`,
            title: `${t.label}, ${t.px} px`,
            label: (
              <span aria-hidden="true" className="leading-none" style={{ fontSize: GLYPH_PX[t.id] }}>
                A
              </span>
            ),
          }))}
        />
      </Field>

      <Field
        rows={rows}
        labelId={`${id}-font`}
        label="Font"
        noteId={`${id}-font-hint`}
        note={fontLocked ? "The exam look always uses Arial. Turn it off to use your own font." : font.hint}
      >
        <SegmentedControl<WritingFont>
          labelledBy={`${id}-font`}
          describedBy={`${id}-font-hint`}
          value={s.font}
          disabled={fontLocked}
          onChange={(v) => updateWritingSettings({ font: v })}
          options={WRITING_FONTS.map((f) => ({
            value: f.id,
            label: <span style={{ fontFamily: f.family }}>{f.label}</span>,
          }))}
        />
      </Field>

      <Field rows={rows} labelId={`${id}-spacing`} label="Line spacing">
        <SegmentedControl<LineSpacing>
          labelledBy={`${id}-spacing`}
          value={s.spacing}
          onChange={(v) => updateWritingSettings({ spacing: v })}
          options={LINE_SPACINGS.map((l) => ({ value: l.id, label: l.label }))}
        />
      </Field>

      {showExamLook && (
        <div
          className={
            rows
              ? "flex items-center justify-between gap-6 border-t border-[var(--border-color)] pt-3.5"
              : "flex items-start justify-between gap-4 border-t border-[var(--border-color)] pt-4"
          }
        >
          <div className="min-w-0">
            <p id={`${id}-exam`} className="text-sm font-medium text-[var(--text-primary)]">
              Exam look in Mock Exam
            </p>
            <p id={`${id}-exam-hint`} className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Arial text on a plain black and white screen, like the real test. Turn it off for WriteReady colors.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={s.examLook}
            aria-labelledby={`${id}-exam`}
            aria-describedby={`${id}-exam-hint`}
            onClick={() => updateWritingSettings({ examLook: !s.examLook })}
            className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)] ${
              s.examLook ? "bg-[var(--ink-blue)]" : "bg-[var(--border-strong)]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,0.25)] transition-transform duration-200 motion-reduce:transition-none ${
                s.examLook ? "translate-x-[22px]" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>
      )}
    </div>
  );
}
