/**
 * "New" beside the part heading in Mock, Practice and Quick, for a question
 * added, brought back from the archive or seen in an exam again in the last two weeks
 * (src/lib/questionPool.ts). It shows students the bank really is kept up to date.
 */
export function NewQuestionLabel() {
  return (
    <span
      title="Added to WriteReady, or seen in an exam again, in the last two weeks"
      className="ml-2 inline-flex translate-y-[-1px] items-center rounded-[3px] bg-[#1f5fbf] px-1.5 py-px align-middle text-[11px] font-bold uppercase tracking-wide text-white dark:bg-[#3b82f6]"
    >
      New
    </span>
  );
}
