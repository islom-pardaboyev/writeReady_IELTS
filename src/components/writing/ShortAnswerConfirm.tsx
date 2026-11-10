import { Button } from "@/components/ui/Button";
import { ModalCard, ModalDescription, ModalTitle } from "@/components/ui/ModalCard";
import { MIN_WORDS } from "@/lib/wordCount";

/**
 * Asked before a one-task essay (Quick Write) is finished with fewer words than
 * the task asks for, as the Mock Exam asks before it ends early
 * (src/components/writing/mock/MockFinishConfirm.tsx). The student can keep
 * writing or finish anyway.
 */
export function ShortAnswerConfirm({
  open,
  task,
  words,
  onKeepWriting,
  onFinish,
}: {
  open: boolean;
  task: 1 | 2;
  words: number;
  onKeepWriting: () => void;
  onFinish: () => void;
}) {
  const min = MIN_WORDS[task];
  return (
    <ModalCard open={open} onClose={onKeepWriting}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-2xl dark:bg-neutral-900">
        <ModalTitle className="text-lg font-semibold text-slate-900 dark:text-neutral-100">Your answer is short</ModalTitle>
        <ModalDescription className="mt-2 text-sm leading-6 text-slate-500 dark:text-neutral-400">
          Part {task} asks for at least {min} words. In the exam an answer under that loses marks for Task{" "}
          {task === 1 ? "Achievement" : "Response"}.
        </ModalDescription>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm dark:border-neutral-800">
          <span className="text-slate-700 dark:text-neutral-300">Part {task}</span>
          <span className="font-semibold text-amber-700 dark:text-amber-400">
            {words === 0 ? "empty" : `${words} words · under ${min}`}
          </span>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <Button onClick={onKeepWriting} className="w-full bg-brand-violet-600 text-white hover:bg-brand-violet-700">
            Keep writing
          </Button>
          <Button onClick={onFinish} variant="outline" className="w-full">
            Finish anyway
          </Button>
        </div>
      </div>
    </ModalCard>
  );
}
