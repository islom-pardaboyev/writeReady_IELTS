import { normalizeScores, type BandScores } from "@shared/bandScore";

// Reads the AI's report while it is still being written, so the feedback page
// can show real progress (which part is being written, how far along) and
// hand over the two things the student wants first, the bands and the three
// fixes, the moment they exist rather than when the whole report is done.
//
// The report is one JSON object whose parts arrive in a fixed order (the
// schema in api/feedback.ts, "scores still arrive early, where ScorePatch and
// the progress steps on the feedback page look for them"):
//
//   evidence, bandRationale, scores, feedback, priorityFixes, readability,
//   bandGapAnalysis, sampleResponse, sentenceAnalysis, vocabulary, grammar
//
// Two traps, both of which the page's first step detector fell into: the
// "evidence" block at the very start has its own "vocabulary" and "grammar"
// objects, and every sentence in "sentenceAnalysis" has "type": "grammar".
// So a part counts as started only when its key appears (a name followed by a
// colon) and, for the parts that share a name with something earlier, only
// after "bandRationale" has begun.
//
// Nothing here is trusted beyond what it can check: a band is shown only when
// the scores object parses and passes the same normalizeScores the server and
// the finished report use, so the number shown early is the number that ends
// up in the report. A reply that does not read this way simply shows no early
// bands, and the finished report is read by the usual, more forgiving path.

export interface ReportStep {
  key: string;
  /** The headline while this step is being written. */
  label: string;
  /** One word, for the progress rail. */
  short: string;
  /** What this step is doing, in a line. */
  detail: string;
}

export const REPORT_STEPS: readonly ReportStep[] = [
  { key: "read", label: "Reading your essay", short: "Reading", detail: "Noting how well it answers the question, and how it is built." },
  { key: "mark", label: "Marking the four criteria", short: "Marking", detail: "Placing each criterion on the official band descriptors." },
  { key: "fixes", label: "Finding what to work on", short: "Fixes", detail: "Listing what went well, what to improve, and your first fixes." },
  { key: "sample", label: "Writing a sample answer", short: "Sample", detail: "A Band 8 version of your own essay, built on your ideas." },
  { key: "sentences", label: "Checking sentence by sentence", short: "Sentences", detail: "Marking each sentence and rewriting the weak ones." },
  { key: "words", label: "Choosing better words", short: "Words", detail: "Finding precise words you could have used, with Uzbek meanings." },
  { key: "grammar", label: "Preparing grammar points", short: "Grammar", detail: "Collecting your repeat mistakes and structures to add." },
];

/** The free weekly report is the score only: it stops once the bands are written. */
export const SCORE_ONLY_STEPS: readonly ReportStep[] = REPORT_STEPS.slice(0, 2);

// About how many characters of JSON each step takes. A full report is around
// 25,000 characters (api/_lib/bandScore.ts, readJson). Only the shape matters:
// a long essay makes some steps longer, and a step is never shown as finished
// before the next part of the report has actually started.
const STEP_CHARS = [1500, 1200, 6000, 1700, 8000, 3300, 3200] as const;

// The key that starts step 1, 2, ... 6. Step 0 starts with the reply itself.
const STEP_MARKERS: readonly RegExp[] = [
  /"bandRationale"\s*:/,
  /"feedback"\s*:/,
  /"sampleResponse"\s*:/,
  /"sentenceAnalysis"\s*:/,
  /"vocabulary"\s*:/,
  /"grammar"\s*:/,
];

const SCORES_KEY = /"scores"\s*:\s*(\{[^{}]*\})/;
const FIXES_KEY = /"priorityFixes"\s*:\s*\[/;
const BAND_GAP_KEY = /"bandGapAnalysis"\s*:\s*("(?:[^"\\]|\\.)*")/;

/**
 * How much of the work each step is, for drawing the progress rail so that a
 * long step (the sentence by sentence one) is a long segment.
 */
export function stepWeights(scoreOnly: boolean): readonly number[] {
  return scoreOnly ? STEP_CHARS.slice(0, SCORE_ONLY_STEPS.length) : STEP_CHARS;
}

/** What the page can show about a report that is still being written. */
export interface ReportProgress {
  /** Index into REPORT_STEPS (or SCORE_ONLY_STEPS) of the part being written. */
  step: number;
  /** 0 to 99; the page shows the finished report instead of 100. */
  percent: number;
  /** How far through the current step the reply looks, 0 to 0.9: never full until the next part starts. */
  stepFraction: number;
  /** The four bands and the overall, once the scores object is complete. */
  scores: BandScores | null;
  /** The priority fixes written so far, each one complete. */
  fixes: string[];
  /** The fixes list has closed: there will be no more. */
  fixesDone: boolean;
  /** What the next band needs, once that part is written; the foot of the criteria card. */
  bandGap: string | null;
  scoreOnly: boolean;
}

export function emptyProgress(scoreOnly = false): ReportProgress {
  return { step: 0, percent: 3, stepFraction: 0, scores: null, fixes: [], fixesDone: false, bandGap: null, scoreOnly };
}

/**
 * Feed it the whole reply received so far, again and again; it only looks at
 * what is new. `update` returns a snapshot when something the page shows has
 * changed, and null when it has not (most chunks).
 */
export class ReportStreamReader {
  private readonly scoreOnly: boolean;
  private readonly steps: number;
  /** Where each step's marker key starts in the reply; -1 until it has arrived. */
  private readonly starts: number[];
  private scores: BandScores | null = null;
  private fixes: string[] = [];
  private fixesDone = false;
  private bandGap: string | null = null;
  /** Where the next fix string would start, once the fixes array has opened; -1 before that. */
  private fixesPos = -1;
  private shown: ReportProgress;

  constructor({ scoreOnly = false }: { scoreOnly?: boolean } = {}) {
    this.scoreOnly = scoreOnly;
    this.steps = scoreOnly ? SCORE_ONLY_STEPS.length : REPORT_STEPS.length;
    this.starts = Array.from({ length: this.steps - 1 }, () => -1);
    this.shown = emptyProgress(scoreOnly);
  }

  update(raw: string): ReportProgress | null {
    // Markers. bandRationale first: until it has started, we are inside the
    // evidence block, whose own "vocabulary" and "grammar" keys must not count.
    // After that, search only from the last marker found: the rest come after.
    if (this.starts[0] < 0) {
      const m = STEP_MARKERS[0].exec(raw);
      if (m) this.starts[0] = m.index;
    }
    if (this.starts[0] >= 0) {
      let from = 0;
      for (const s of this.starts) if (s > from) from = s;
      const tail = raw.slice(from);
      for (let i = 1; i < this.starts.length; i++) {
        if (this.starts[i] >= 0) continue;
        const m = STEP_MARKERS[i].exec(tail);
        if (m) this.starts[i] = from + m.index;
      }
    }
    let step = 0;
    this.starts.forEach((s, i) => { if (s >= 0) step = i + 1; });

    // The scores object sits right after bandRationale.
    if (!this.scores && this.starts[0] >= 0) {
      const m = SCORES_KEY.exec(raw.slice(this.starts[0]));
      if (m) {
        try { this.scores = normalizeScores(JSON.parse(m[1])); } catch { /* not readable: no early bands */ }
      }
    }

    // The fixes follow the scores. Strings are read one at a time, so a fix
    // appears as soon as it is complete, and a slip stops the reading cleanly.
    if (!this.scoreOnly && this.scores && !this.fixesDone) this.readFixes(raw);
    // What the next band needs comes after the fixes and the readability tips.
    if (!this.scoreOnly && this.fixesDone && this.bandGap === null && this.fixesPos >= 0) {
      const m = BAND_GAP_KEY.exec(raw.slice(this.fixesPos));
      if (m) {
        try { this.bandGap = (JSON.parse(m[1]) as string).trim() || null; } catch { /* leave it to the full report */ }
      }
    }

    const startOfStep = step === 0 ? 0 : this.starts[step - 1];
    let done = 0;
    for (let i = 0; i < step; i++) done += STEP_CHARS[i];
    const total = STEP_CHARS.slice(0, this.steps).reduce((a, b) => a + b, 0);
    // In steps of 5%, so the rail moves smoothly without a render per chunk.
    const fraction = Math.round(Math.min(0.9, Math.max(0, raw.length - startOfStep) / STEP_CHARS[step]) * 20) / 20;
    const percent = Math.min(99, Math.max(3, Math.round(((done + fraction * STEP_CHARS[step]) / total) * 100)));

    const prev = this.shown;
    const changed =
      step !== prev.step || percent !== prev.percent || fraction !== prev.stepFraction || this.scores !== prev.scores ||
      this.fixes.length !== prev.fixes.length || this.fixesDone !== prev.fixesDone || this.bandGap !== prev.bandGap;
    if (!changed) return null;
    // Never move backwards, whatever a chunk boundary does to the estimate.
    const nextStep = Math.max(step, prev.step);
    this.shown = {
      step: nextStep,
      percent: Math.max(percent, prev.percent),
      stepFraction: nextStep === prev.step ? Math.max(fraction, prev.stepFraction) : fraction,
      scores: this.scores,
      fixes: this.fixes,
      fixesDone: this.fixesDone,
      bandGap: this.bandGap,
      scoreOnly: this.scoreOnly,
    };
    return this.shown;
  }

  private readFixes(raw: string) {
    if (this.fixesPos < 0) {
      const open = FIXES_KEY.exec(raw.slice(this.starts[0]));
      if (!open) return;
      this.fixesPos = this.starts[0] + open.index + open[0].length;
    }
    let i = this.fixesPos;
    const next: string[] = [];
    for (;;) {
      while (i < raw.length && /[\s,]/.test(raw[i])) i++;
      if (i >= raw.length) break; // wait for more
      if (raw[i] === "]") { this.fixesDone = true; i++; break; }
      if (raw[i] !== '"') { this.fixesDone = true; break; } // not a list of strings: stop reading it
      let j = i + 1;
      while (j < raw.length && raw[j] !== '"') j += raw[j] === "\\" ? 2 : 1;
      if (j >= raw.length) break; // this string is still being written
      try {
        next.push(JSON.parse(raw.slice(i, j + 1)) as string);
      } catch {
        this.fixesDone = true; // a slip inside the string: leave the rest to the full report
        break;
      }
      i = j + 1;
    }
    if (next.length) this.fixes = [...this.fixes, ...next];
    this.fixesPos = i;
  }
}
