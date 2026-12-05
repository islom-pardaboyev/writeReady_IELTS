import type { ComponentProps } from "react";
import { MoveHorizontal } from "lucide-react";

/** The bar between the question and the answer, dragged to resize them (hooks/useSplitPane.ts). */
export function ExamSplitHandle(props: ComponentProps<"div">) {
  return (
    <div
      {...props}
      data-tour="divider"
      className="group relative z-10 hidden w-3 shrink-0 cursor-col-resize touch-none select-none items-center justify-center before:absolute before:inset-y-0 before:left-1/2 before:w-[2px] before:-translate-x-1/2 before:bg-[#535353] hover:before:bg-black focus-ring-exam md:flex dark:before:bg-neutral-400 dark:hover:before:bg-white"
    >
      <span className="absolute flex size-9 items-center justify-center border-2 border-[#535353] bg-[#f9f9f9] text-[#535353] dark:border-neutral-400 dark:bg-neutral-900 dark:text-neutral-200">
        <MoveHorizontal aria-hidden="true" className="size-4" strokeWidth={2.5} />
      </span>
    </div>
  );
}
