/**
 * Class names the writing screens share (Mock, Practice, Quick Write, Relax and
 * the page before the clock starts), so the exam room is styled in one place.
 */
export const examUi = {
  screen:
    "exam-screen flex flex-col min-h-screen bg-white dark:bg-neutral-900 md:h-dvh md:min-h-0 md:overflow-hidden",
  partNote:
    "exam-zoom mx-3 mt-4 shrink-0 rounded-[4px] border border-[#d5d5d5] bg-[#f1f2ec] px-4 py-3 text-base leading-snug text-black sm:mx-4 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100",
  questionPane:
    "mock-question-scroll max-h-[42vh] w-full overflow-y-auto border-b border-slate-200 px-3 pb-5 pt-1 text-slate-900 sm:px-5 md:max-h-none md:w-[calc(var(--split)*100%)] md:border-b-0 md:pb-6 dark:border-neutral-800 dark:text-neutral-100",
  answerPane:
    "flex min-w-0 flex-1 flex-col px-3 pt-3 sm:px-5 md:pl-7 md:pr-10 md:pt-1",
  answer:
    "exam-answer min-h-[300px] w-full flex-1 resize-none rounded-[3px] border border-neutral-400 bg-white px-4 py-3.5 text-slate-800 caret-[var(--ink-blue)] outline-none [scrollbar-gutter:stable] focus-visible:border-brand-blue-600 focus-visible:ring-1 focus-visible:ring-brand-blue-600 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200",
  answerFooter:
    "flex items-center justify-between gap-4 pt-2 text-sm text-slate-900 dark:text-neutral-100",
  bottomBar:
    "sticky bottom-0 z-20 mt-3 flex h-[54px] shrink-0 border-t border-neutral-300 bg-white md:mt-0 dark:border-neutral-700 dark:bg-neutral-900",
  finishButton:
    "flex w-[77px] shrink-0 items-center justify-center border-l border-neutral-300 bg-[#efefef] text-[#535353] transition-colors hover:bg-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700",
  modalCard:
    "w-full max-w-sm bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl overflow-hidden",
  modalIcon:
    "flex items-center justify-center w-11 h-11 mx-auto rounded-full bg-brand-blue-50 dark:bg-brand-blue-950/40",
  modalTitle:
    "mt-4 text-base font-semibold text-center text-slate-900 dark:text-neutral-100",
  modalText:
    "mt-2 text-sm leading-6 text-center text-slate-500 dark:text-neutral-400",
} as const;
