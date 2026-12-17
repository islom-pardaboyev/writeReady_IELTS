import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { inTelegram } from "@/lib/telegramWebApp";

/**
 * The Human Check button under "Get AI feedback", while Admin → Settings has
 * it turned on. The Mini App does not offer it yet, so inside Telegram a line
 * says where it is instead.
 */
export function HumanCheckButton({ onClick }: { onClick: () => void }) {
  const enabled = useFeatureFlag("humanCheck");
  if (!enabled) return null;
  if (inTelegram()) {
    return (
      <p className="m-0 text-center text-[13px] text-ds-muted">
        Human Check (a real teacher) is only on the website for now.
      </p>
    );
  }
  return (
    <Button onClick={onClick} variant="outline" className="w-full">
      <GraduationCap aria-hidden="true" className="w-4 h-4 mr-1.5" />
      Human Check
    </Button>
  );
}
