import { cn } from "@/lib/utils";
import { layoutTask2 } from "@shared/questionLayout";

interface Props {
  task2: string;
  /** Mock Exam: the question set as on the exam paper, with no box round it. */
  paper?: boolean;
}

export default function WritingTask2Preview({ task2, paper = false }: Props) {
  return (
    <div className={cn("space-y-4", paper ? "text-base leading-relaxed" : "text-sm")}>
      <p className="text-black! dark:text-neutral-200!">Write about the following topic:</p>
      <div className={cn("space-y-4 font-bold text-gray-900 dark:text-neutral-100 leading-relaxed", !paper && "border border-gray-200 dark:border-neutral-800 p-4")}>
        {layoutTask2(task2).split("\n\n").map((p, i) => <p key={i}>{p}</p>)}
      </div>
      <p className="text-black! dark:text-neutral-200!">
        Give reasons for your answer and include relevant examples from your own
        knowledge or experience.
      </p>
    </div>
  );
}
