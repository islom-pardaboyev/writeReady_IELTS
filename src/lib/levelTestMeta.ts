/**
 * What search results show for the level test (/level-test), kept apart from
 * the question bank so the app's title bar (src/components/layout/RouteTitle.tsx)
 * can use it without loading forty questions.
 *
 * The build writes the same title and description into the page's own HTML
 * (scripts/lib/questionSite.tsx, levelTestFile), and the app keeps the same
 * title once it starts, so Google reads one title whether or not it runs the
 * script. The Uzbek sentence is for students who search in Uzbek.
 * scripts/test-level-test.ts checks LEVEL_TEST_QUESTIONS against the bank.
 */
export const LEVEL_TEST_PATH = '/level-test';
export const LEVEL_TEST_QUESTIONS = 40;
/** About how long the whole test takes: grammar questions at roughly half a minute each. */
export const LEVEL_TEST_MINUTES = 20;
export const LEVEL_TEST_TITLE = 'English level check: free A1 to C2 test';
export const LEVEL_TEST_DESCRIPTION =
  `Free English level check: ${LEVEL_TEST_QUESTIONS} questions, about ${LEVEL_TEST_MINUTES} minutes, no sign-up. See your level from A1 to C2. Ingliz tili darajangizni bepul aniqlang.`;
