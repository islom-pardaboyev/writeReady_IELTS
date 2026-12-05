import type { StudyGoal } from '../../api/_lib/studyGoal.js';
export type Plan = 'free' | 'basic' | 'standard' | 'premium' | 'custom' | 'forever';

export interface UserProfile {
  uid: string;
  email: string;
  plan: Plan;
  subscription?: string;
  subscriptionExpiresAt: Date | null;
  createdAt: Date;
  bonusAnalyses?: number;
  /** Reports a month on the Customizable plan; set only while `plan` is 'custom'. */
  customAnalyses?: number;
  /** When the free report was last spent (api/_lib/freeReport.ts). */
  freeUsage?: { at?: number };
  /** When a bonus report was last used; its exercises can be checked for a while. */
  bonusReportAt?: number;
  notification?: string;
  centerId?: string;
  centerName?: string;
  studentLogin?: string;
  /** Set while the student has their own photo (profile_photos/{uid}); changes with each new one. */
  photoVersion?: number;
  /** A promo code's discount, waiting for their next card payment (api/_lib/promo.ts). */
  promoDiscount?: { code: string; percent: number; at: number };
  /** The band they need and their exam date, from the welcome steps (src/lib/studyGoal.ts). */
  goal?: StudyGoal;
  /** This plan month's AI reports, worked out from the same read (src/hooks/useUsage.ts). */
  usage: UsageRecord;
}

export interface UsageRecord {
  uid: string;
  /** The plan month the count belongs to (see api/_lib/planCycle.ts). */
  cycleKey: string;
  count: number;
  limit: number;
  /** When the monthly allowance refills; null on Free, or when the plan ends first. */
  renewsAt: Date | null;
  updatedAt: Date;
}

// ── Enhanced feedback (api/feedback.ts) ────────────────────────────────────

export interface FeedbackScores {
  taskAchievement: number;
  coherenceCohesion: number;
  lexicalResource: number;
  grammaticalRangeAccuracy: number;
  overall: number;
}

export interface CategoryFeedback {
  strengths: string[];
  issues: string[];
}

export interface EnhancedFeedbackCategories {
  taskAchievement: CategoryFeedback;
  coherenceCohesion: CategoryFeedback;
  lexicalResource: CategoryFeedback;
  grammaticalRangeAccuracy: CategoryFeedback;
}

export interface VocabItem {
  word: string;
  uzbek: string;
  english: string;
  exampleFromEssay: string;
}

/** A high-level collocation for the essay's topic. Newer reports only. */
export interface TopicCollocation {
  collocation: string;
  uzbek: string;
  english: string;
  example: string;
}

/** A passage an examiner could read as templated, and how to make it the student's own. Newer reports only. */
export interface OwnVoiceTip {
  signal: string;
  quote: string;
  why: string;
  makeItYours: string;
}

export interface GrammarPoint {
  point: string;
  explanation: string;
  example: string;
  /** Newer reports only: a mistake in this essay, or a structure it could add. */
  kind?: 'mistake' | 'add';
  /** Newer reports only: the student's own sentence that `example` fixes or rewrites. */
  yours?: string;
}

export type SentenceIssueType = 'word_choice' | 'grammar' | 'coherence' | 'structure' | 'ok';

export interface SentenceAnalysis {
  sentence: string;
  type: SentenceIssueType;
  feedback: string;
  improved: string;
}

/** One place the essay is harder to read than it needs to be, and a clearer version. */
export interface ReadabilityTip {
  problem: string;
  original: string;
  clearer: string;
}

export interface EnhancedFeedbackResult {
  taskType: 'Task 1' | 'Task 2';
  topic: string;
  wordCount: number;
  scores: FeedbackScores;
  feedback: EnhancedFeedbackCategories;
  priorityFixes: string[];
  /** Paid reports only; reports made before it existed have none. */
  readability?: { summary: string; tips: ReadabilityTip[] };
  bandGapAnalysis: string;
  sampleResponse: string;
  sentenceAnalysis: SentenceAnalysis[];
  vocabulary: VocabItem[];
  /** Newer reports only: topic-specific collocations, mostly noun collocations. */
  topicCollocations?: TopicCollocation[];
  /** Newer reports only: templated or generic passages and how to personalise them. Never a verdict on who wrote it. */
  ownVoice?: OwnVoiceTip[];
  grammar: GrammarPoint[];
  limited?: boolean;
  /** The feedback_reports entry this report is saved as. Needed to verify a score card. */
  reportId?: string;
  /**
   * How the bands were decided (api/feedback.ts): marked fresh, steadied by
   * a nearly identical earlier version, fixed because this exact essay was
   * marked before, or the student's saved report opened again.
   */
  basis?: 'fresh' | 'anchored' | 'locked' | 'saved';
}

