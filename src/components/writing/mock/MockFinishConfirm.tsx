import { Button } from "@/components/ui/Button";
import { ModalCard, ModalDescription, ModalTitle } from "@/components/ui/ModalCard";
import { timerText } from "@/lib/mockExam";
import { MIN_WORDS } from "@/lib/wordCount";

/**
 * Asked before a Mock Exam ends early. Finishing locks both answers, so the
 * student sees how much time is left and which part is short first.
 */
export function MockFinishConfirm({
  open,
  timeLeft,
  words,
  onKeepWriting,
  onFinish,
}: {
  open: boolean;
  timeLeft: number;
  words: Record<1 | 2, number>;
  onKeepWriting: () => void;
  onFinish: () => void;
}) {
  return (
    <ModalCard open={open} onClose={onKeepWriting}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-2xl dark:bg-neutral-900">
        <ModalTitle className="text-lg font-semibold text-slate-900 dark:text-neutral-100">Finish the exam?</ModalTitle>
        <ModalDescription className="mt-2 text-sm leading-6 text-slate-500 dark:text-neutral-400">
          You still have {timerText(timeLeft).replace(" left", "")}. After finishing you cannot go back to your
          answers.
        </ModalDescription>

        <dl className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
          {([1, 2] as const).map((part) => {
            const short = words[part] < MIN_WORDS[part];
            return (
              <div key={part} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-slate-700 dark:text-neutral-300">Part {part}</dt>
                <dd className={short ? "font-semibold text-amber-700 dark:text-amber-400" : "text-slate-900 dark:text-neutral-100"}>
                  {words[part] === 0
                    ? "empty"
                    : `${words[part]} words${short ? ` · under ${MIN_WORDS[part]}` : ""}`}
                </dd>
              </div>
            );
          })}
        </dl>

        <div className="mt-6 flex flex-col gap-2.5">
          <Button onClick={onKeepWriting} className="w-full bg-brand-blue-600 text-white hover:bg-brand-blue-700">
            Keep writing
          </Button>
          <Button onClick={onFinish} variant="outline" className="w-full">
            Finish exam
          </Button>
        </div>
      </div>
    </ModalCard>
  );
}
