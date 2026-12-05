/**
 * The question pages are their own download, so nobody else pays for them.
 * Opened at a /questions address, main.tsx waits for this before the first
 * render: the build already put the page in the HTML, and it stays on screen
 * until the app can draw the same page, with no loading spinner between.
 */
type QuestionPagesModule = typeof import('./QuestionPages');

let loaded: QuestionPagesModule | undefined;

export const loadQuestionPages = () => import('./QuestionPages').then((m) => (loaded = m));

/** The pages, if their code has already arrived. */
export const loadedQuestionPages = () => loaded;
