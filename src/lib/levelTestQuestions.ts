/* ────────────────────────────────────────────────────────────────
   QUESTION BANK — 40 questions across 7 CEFR levels
   ────────────────────────────────────────────────────────────────
   - level      : CEFR code (used for scoring)
   - levelLabel : human name shown in the UI
   - question   : the prompt text
   - options    : the 4 choices
   - answer     : INDEX (0-3) of the correct option in `options`

   The questions run from the easiest to the hardest, in this order. The
   level test page (src/pages/LevelTestPage.tsx) shows them in this order.
   The OPTIONS are shuffled on screen for every attempt (src/lib/levelTest.ts),
   so write them in any order and keep `answer` pointing at the right one here.
------------------------------------------------------------------- */

export interface LevelQuestion {
  id: number;
  level: string;
  levelLabel: string;
  question: string;
  options: string[];
  answer: number;
}

export const QUESTIONS: LevelQuestion[] = [
  // ── A1 · Beginner (6) ──────────────────────────────────────────
  { id: 1, level: "A1", levelLabel: "Beginner", question: "She ___ a teacher.", options: ["am", "is", "are", "be"], answer: 1 },
  { id: 2, level: "A1", levelLabel: "Beginner", question: "This ___ my brother.", options: ["are", "is", "am", "be"], answer: 1 },
  { id: 3, level: "A1", levelLabel: "Beginner", question: "I ___ from Uzbekistan.", options: ["is", "am", "are", "be"], answer: 1 },
  { id: 4, level: "A1", levelLabel: "Beginner", question: "They ___ students.", options: ["is", "am", "are", "be"], answer: 2 },
  { id: 5, level: "A1", levelLabel: "Beginner", question: "___ you a doctor?", options: ["Is", "Am", "Are", "Be"], answer: 2 },
  { id: 6, level: "A1", levelLabel: "Beginner", question: "This is ___ apple.", options: ["a", "an", "the", "some"], answer: 1 },

  // ── A2 · Elementary (6) ────────────────────────────────────────
  { id: 7, level: "A2", levelLabel: "Elementary", question: "He ___ to school every day.", options: ["go", "goes", "going", "gone"], answer: 1 },
  { id: 8, level: "A2", levelLabel: "Elementary", question: "There ___ two cats in the garden.", options: ["is", "are", "be", "was"], answer: 1 },
  { id: 9, level: "A2", levelLabel: "Elementary", question: "We ___ TV last night.", options: ["watch", "watched", "watches", "watching"], answer: 1 },
  { id: 10, level: "A2", levelLabel: "Elementary", question: "Can you ___ me the salt, please?", options: ["pass", "passed", "passing", "passes"], answer: 0 },
  { id: 11, level: "A2", levelLabel: "Elementary", question: "My sister is ___ than me.", options: ["tall", "taller", "tallest", "more tall"], answer: 1 },
  { id: 12, level: "A2", levelLabel: "Elementary", question: "I ___ swim when I was five.", options: ["can", "could", "am able", "will"], answer: 1 },

  // ── B1 · Pre-Intermediate (6) ────────────────────────────────────
  { id: 13, level: "B1", levelLabel: "Pre-Intermediate", question: "I ___ my keys. Have you seen them?", options: ["lose", "lost", "have lost", "losing"], answer: 2 },
  { id: 14, level: "B1", levelLabel: "Pre-Intermediate", question: "If it rains tomorrow, we ___ the picnic.", options: ["cancel", "will cancel", "would cancel", "canceled"], answer: 1 },
  { id: 15, level: "B1", levelLabel: "Pre-Intermediate", question: "This house ___ in 1990.", options: ["built", "was built", "is built", "has built"], answer: 1 },
  { id: 16, level: "B1", levelLabel: "Pre-Intermediate", question: "She said she ___ come to the party.", options: ["will", "would", "can", "shall"], answer: 1 },
  { id: 17, level: "B1", levelLabel: "Pre-Intermediate", question: "I'm looking forward ___ you.", options: ["to see", "seeing", "to seeing", "see"], answer: 2 },
  { id: 18, level: "B1", levelLabel: "Pre-Intermediate", question: "He asked me where ___.", options: ["do I live", "I live", "I did live", "did I live"], answer: 1 },

  // ── B1+ · Intermediate (6) ───────────────────────────────────────
  {
    id: 19, level: "B1+", levelLabel: "Intermediate",
    question: "By the time we arrived, the film ___.",
    options: ["already started", "has already started", "had already started", "already starts"],
    answer: 2,
  },
  { id: 20, level: "B1+", levelLabel: "Intermediate", question: "She's used to ___ up early.", options: ["get", "getting", "got", "have got"], answer: 1 },
  { id: 21, level: "B1+", levelLabel: "Intermediate", question: "I wish I ___ more time to finish this.", options: ["have", "had", "will have", "having"], answer: 1 },
  {
    id: 22, level: "B1+", levelLabel: "Intermediate",
    question: "The bridge ___ next year.",
    options: ["is going to repair", "is going to be repaired", "will repair", "repairs"],
    answer: 1,
  },
  { id: 23, level: "B1+", levelLabel: "Intermediate", question: "Neither of the answers ___ correct.", options: ["are", "is", "were", "be"], answer: 1 },
  { id: 24, level: "B1+", levelLabel: "Intermediate", question: "He apologized ___ being late.", options: ["for", "to", "about", "of"], answer: 0 },

  // ── B2 · Upper-Intermediate (6) ───────────────────────────────────
  { id: 25, level: "B2", levelLabel: "Upper-Intermediate", question: "___ the traffic, we arrived on time.", options: ["Although", "Despite", "However", "Because"], answer: 1 },
  {
    id: 26, level: "B2", levelLabel: "Upper-Intermediate",
    question: "The report ___ by Friday, or there will be trouble.",
    options: ["must finish", "must be finished", "must have finished", "must finishing"],
    answer: 1,
  },
  { id: 27, level: "B2", levelLabel: "Upper-Intermediate", question: "___ she studied harder, she would have passed.", options: ["If", "Had", "Unless", "Should"], answer: 1 },
  { id: 28, level: "B2", levelLabel: "Upper-Intermediate", question: "He's the man ___ car was stolen.", options: ["who", "whose", "which", "that"], answer: 1 },
  { id: 29, level: "B2", levelLabel: "Upper-Intermediate", question: "Not only ___ late, but he also forgot the documents.", options: ["he was", "was he", "he is", "is he"], answer: 1 },
  { id: 30, level: "B2", levelLabel: "Upper-Intermediate", question: "The company is looking into ways of ___ costs.", options: ["cut", "cutting", "to cut", "cuts"], answer: 1 },

  // ── C1 · Advanced (6) ────────────────────────────────────────────
  { id: 31, level: "C1", levelLabel: "Advanced", question: "Had I known about the delay, I ___ earlier.", options: ["would leave", "would have left", "left", "will leave"], answer: 1 },
  { id: 32, level: "C1", levelLabel: "Advanced", question: "It's high time you ___ that decision.", options: ["make", "made", "will make", "have made"], answer: 1 },
  { id: 33, level: "C1", levelLabel: "Advanced", question: "The proposal was rejected ___ its obvious merits.", options: ["despite of", "in spite", "notwithstanding", "regardless"], answer: 2 },
  { id: 34, level: "C1", levelLabel: "Advanced", question: "Scarcely ___ the room when the phone rang.", options: ["I had entered", "had I entered", "I entered", "did I entered"], answer: 1 },
  { id: 35, level: "C1", levelLabel: "Advanced", question: "The findings ___ to be presented at the conference.", options: ["is set", "are set", "was set", "sets"], answer: 1 },
  {
    id: 36, level: "C1", levelLabel: "Advanced",
    question: "He is said ___ the original manuscript.",
    options: ["to have destroyed", "having destroyed", "to destroy", "destroyed"],
    answer: 0,
  },

  // ── C2 · Proficient (4) ───────────────────────────────────────────
  { id: 37, level: "C2", levelLabel: "Proficient", question: "Rarely ___ such a compelling argument.", options: ["I have heard", "have I heard", "I heard", "did I heard"], answer: 1 },
  { id: 38, level: "C2", levelLabel: "Proficient", question: "The committee's decision, ___ controversial, was final.", options: ["as it was", "while", "however", "so"], answer: 2 },
  {
    id: 39, level: "C2", levelLabel: "Proficient",
    question: "So ___ was the evidence that the jury reached a verdict in minutes.",
    options: ["overwhelm", "overwhelming", "overwhelmed", "overwhelmingly"],
    answer: 1,
  },
  { id: 40, level: "C2", levelLabel: "Proficient", question: "Little ___ that his words would be quoted for decades.", options: ["he knew", "did he know", "he did know", "knew he"], answer: 1 },
];

export interface LevelStep {
  code: string;
  label: string;
  /** The fewest correct answers that reach this level. */
  min: number;
}

export const LEVEL_SCALE: LevelStep[] = [
  { code: "A1", label: "Beginner", min: 0 },
  { code: "A2", label: "Elementary", min: 8 },
  { code: "B1", label: "Pre-Intermediate", min: 15 },
  { code: "B1+", label: "Intermediate", min: 21 },
  { code: "B2", label: "Upper-Intermediate", min: 27 },
  { code: "C1", label: "Advanced", min: 33 },
  { code: "C2", label: "Proficient", min: 38 },
];
