import { CheckIcon } from "lucide-react";
import type { useHumanCheck } from "@/hooks/useHumanCheck";
import { Button } from "@/components/ui/Button";
import { HumanCheckConfirmModal } from "@/components/ui/HumanCheckConfirmModal";
import { ModalCard, ModalDescription, ModalTitle } from "@/components/ui/ModalCard";
import { TeacherPickerModal } from "@/components/ui/TeacherPickerModal";

const DONE_BUTTON = {
  blue: "bg-brand-blue-600 hover:bg-brand-blue-700",
  violet: "bg-brand-violet-600 hover:bg-brand-violet-700",
} as const;

/**
 * Everything a writing mode shows once a student asks for a Human Check: the
 * price to confirm, the teacher to pick, the "sent" note, and an error if it
 * could not be sent. The same in every mode; `accent` is the mode's colour.
 */
export function HumanCheckDialogs({
  humanCheck,
  accent = "blue",
}: {
  humanCheck: ReturnType<typeof useHumanCheck>;
  accent?: keyof typeof DONE_BUTTON;
}) {
  return (
    <>
      <HumanCheckConfirmModal
        open={humanCheck.showCostConfirm}
        priceLoading={humanCheck.priceLoading}
        price={humanCheck.price}
        balance={humanCheck.balance}
        canAfford={humanCheck.canAfford}
        onCancel={humanCheck.cancelCostConfirm}
        onConfirm={humanCheck.confirmCost}
      />

      <TeacherPickerModal
        open={humanCheck.showPicker}
        onClose={humanCheck.closePicker}
        onSelect={humanCheck.handleSelectTeacher}
        submitting={humanCheck.submitting}
      />

      <ModalCard open={humanCheck.success} onClose={() => humanCheck.setSuccess(false)}>
        <div className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl overflow-hidden">
          <div className="h-1.5 bg-linear-to-r from-emerald-500 to-teal-500" />
          <div className="p-7 text-center">
            <div className="flex items-center justify-center w-11 h-11 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-950/40">
              <CheckIcon aria-hidden="true" className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <ModalTitle className="mt-4 text-base font-semibold text-slate-900 dark:text-neutral-100">
              Sent for human review
            </ModalTitle>
            <ModalDescription className="mt-2 text-sm leading-6 text-slate-500 dark:text-neutral-400">
              You'll get a notification once your teacher has reviewed your essay.
            </ModalDescription>
            <Button onClick={() => humanCheck.setSuccess(false)} className={`w-full mt-6 text-white ${DONE_BUTTON[accent]}`}>
              Done
            </Button>
          </div>
        </div>
      </ModalCard>

      {humanCheck.error && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-red-600 text-white text-sm px-4 py-2.5 rounded-lg shadow-lg"
        >
          {humanCheck.error}
        </div>
      )}
    </>
  );
}
