import { cn } from "@/lib/utils";

interface Props {
  task2: string;
  /** Mock Exam: the question set as on the exam paper, with no box round it. */
  paper?: boolean;
}

export default function WritingTask2Preview({ task2, paper = false }: Props) {
  return (
    <div className={cn("space-y-4", paper ? "text-[15px] leading-relaxed" : "text-sm")}>
      <p className="text-black! dark:text-neutral-200!">Write about the following topic:</p>
      <p className={cn("font-bold text-gray-900 dark:text-neutral-100 leading-relaxed", !paper && "border border-gray-200 dark:border-neutral-800 p-4")}>{task2}</p>
      <p className="text-black! dark:text-neutral-200!">
        Give reasons for your answer and include relevant examples from your own
        knowledge or experience.
      </p>
    </div>
  );
}
