import { useSyncExternalStore, type CSSProperties } from "react";

// How the student's own answer looks while they write: text size, font and
// line spacing, plus the plain "exam look" for Mock Exam. Every writing mode
// reads the same settings, so a change in one mode or on My Account shows up
// everywhere. Saved in this browser only, like the theme and the shortcuts.

export type TextSize = "s" | "m" | "l" | "xl";
export type WritingFont = "sans" | "serif" | "exam";
export type LineSpacing = "compact" | "normal" | "relaxed";
/** The real test's Options -> Text size: the whole exam screen grows, not only the answer. */
export type ExamZoom = "regular" | "large" | "xl";

interface WritingSettings {
  size: TextSize;
  font: WritingFont;
  spacing: LineSpacing;
  /** Every writing mode: a plain black-and-white screen instead of the accent. On unless switched off. */
  examLook: boolean;
  /** Options -> Text size on the exam screen. */
  zoom: ExamZoom;
  /** Options -> Contrast -> Yellow on black. Only shows while the theme is dark. */
  yellow: boolean;
}

export const TEXT_SIZES: { id: TextSize; label: string; px: number }[] = [
  { id: "s", label: "Small", px: 14 },
  { id: "m", label: "Medium", px: 16 },
  { id: "l", label: "Large", px: 18 },
  { id: "xl", label: "Extra large", px: 20 },
];

export const WRITING_FONTS: { id: WritingFont; label: string; hint: string; family: string }[] = [
  { id: "exam", label: "Arial", hint: "Arial, as on the real test.", family: 'Arial, "Helvetica Neue", Helvetica, sans-serif' },
  { id: "sans", label: "Sans", hint: "Inter, the site's own font.", family: '"Inter", sans-serif' },
  {
    id: "serif",
    label: "Serif",
    hint: "Source Serif, a calm book font for long answers.",
    family: '"Source Serif 4", Georgia, "Times New Roman", serif',
  },
];

/** The real test's three text sizes: 16, 19 and 22 px. */
export const EXAM_ZOOMS: { id: ExamZoom; label: string; factor: number }[] = [
  { id: "regular", label: "Regular", factor: 1 },
  { id: "large", label: "Large", factor: 19 / 16 },
  { id: "xl", label: "Extra large", factor: 22 / 16 },
];

export const LINE_SPACINGS: { id: LineSpacing; label: string; value: number }[] = [
  { id: "compact", label: "Compact", value: 1.5 },
  { id: "normal", label: "Normal", value: 1.7 },
  { id: "relaxed", label: "Relaxed", value: 2 },
];

export const DEFAULT_WRITING: WritingSettings = {
  size: "m",
  font: "exam",
  spacing: "normal",
  examLook: true,
  zoom: "regular",
  yellow: false,
};

const STORAGE_KEY = "writingSettings";
// Version 2 turned the exam look on by default. A value saved before that
// holds "off" only because off was the default then, so it is not a choice.
// Version 3 made Arial the default font, for the same reason: a saved "sans"
// from before is the old default, not a choice.
const STORAGE_VERSION = 3;

const pick = <T extends string>(options: { id: T }[], value: unknown, fallback: T): T =>
  options.some((o) => o.id === value) ? (value as T) : fallback;

// A hand-edited or older saved value never breaks the editor: anything unknown
// falls back to its default, one field at a time.
function readSettings(): WritingSettings {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    const s = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const v = typeof s.v === "number" ? s.v : 1;
    return {
      size: pick(TEXT_SIZES, s.size, DEFAULT_WRITING.size),
      font: v < 3 && s.font === "sans" ? DEFAULT_WRITING.font : pick(WRITING_FONTS, s.font, DEFAULT_WRITING.font),
      spacing: pick(LINE_SPACINGS, s.spacing, DEFAULT_WRITING.spacing),
      examLook: v >= 2 ? s.examLook !== false : DEFAULT_WRITING.examLook,
      zoom: pick(EXAM_ZOOMS, s.zoom, DEFAULT_WRITING.zoom),
      yellow: s.yellow === true,
    };
  } catch {
    return DEFAULT_WRITING;
  }
}

let settings = readSettings();
const listeners = new Set<() => void>();

function commit(next: WritingSettings) {
  settings = next;
  try {
    if (isDefaultWriting(next)) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, v: STORAGE_VERSION }));
  } catch {
    // Private mode or storage blocked: the change still applies until reload.
  }
  listeners.forEach((l) => l());
}

export const updateWritingSettings = (patch: Partial<WritingSettings>) => commit({ ...settings, ...patch });
export const resetWritingSettings = () => commit(DEFAULT_WRITING);

export const isDefaultWriting = (s: WritingSettings) =>
  s.size === DEFAULT_WRITING.size &&
  s.font === DEFAULT_WRITING.font &&
  s.spacing === DEFAULT_WRITING.spacing &&
  s.examLook === DEFAULT_WRITING.examLook &&
  s.zoom === DEFAULT_WRITING.zoom &&
  s.yellow === DEFAULT_WRITING.yellow;

// Another tab changed the settings.
const onStorage = (e: StorageEvent) => {
  if (e.key !== STORAGE_KEY && e.key !== null) return;
  settings = readSettings();
  listeners.forEach((l) => l());
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export const useWritingSettings = () => useSyncExternalStore(subscribe, () => settings);

export const fontFamilyOf = (s: WritingSettings) => (WRITING_FONTS.find((f) => f.id === s.font) ?? WRITING_FONTS[0]).family;
export const zoomOf = (s: WritingSettings) => (EXAM_ZOOMS.find((z) => z.id === s.zoom) ?? EXAM_ZOOMS[0]).factor;

/**
 * Inline style for an answer box. `onExamScreen` adds the Options -> Text size
 * step on top of the chosen size, as the rest of the exam screen grows with it.
 */
export function answerTextStyle(s: WritingSettings, onExamScreen = false): CSSProperties {
  const size = TEXT_SIZES.find((t) => t.id === s.size) ?? TEXT_SIZES[1];
  const spacing = LINE_SPACINGS.find((l) => l.id === s.spacing) ?? LINE_SPACINGS[1];
  const px = onExamScreen ? Math.round(size.px * zoomOf(s)) : size.px;
  return { fontSize: `${px}px`, lineHeight: spacing.value, fontFamily: fontFamilyOf(s) };
}
