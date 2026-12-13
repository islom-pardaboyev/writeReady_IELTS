/**
 * Under the part heading in Mock, Practice and Quick, when the student is given
 * a question they already wrote because it has appeared in an exam again
 * (src/lib/questionPool.ts). Without it the repeat would look like a mistake.
 */
export function RepeatedNote({ writtenAt }: { writtenAt: number | null }) {
  if (writtenAt === null) return null;
  const date = new Date(writtenAt);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return (
    <p className="mt-1 font-semibold text-[#1f5fbf] dark:text-[#60a5fa]">
      This appeared in the exam again. You last wrote it on {date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year })}.
    </p>
  );
}
