import { useEffect, useRef, useState } from "react";
import { Puzzle, ShieldAlert } from "lucide-react";
import { ModalCard, ModalDescription, ModalTitle } from "@/components/ui/ModalCard";
import { probeAssistants, recheckAssistants, setProbeHost } from "@/lib/writingAssistants";

const LEAVE_MS = 180;

/**
 * The blocking alert shown while a writing assistant extension (Grammarly,
 * QuillBot and the like) is on the page, from the "Grammarly Alert" handoff.
 * `open` goes false on its own once the tool is no longer found (the parents
 * watch the page); the card then fades out and calls `onExited`, and nothing
 * here reloads the page. Cancel and Escape call `onCancel`, a click on the
 * backdrop does nothing. "I've turned it off" runs the live test at once (see
 * probeAssistants in lib/writingAssistants): when the tool is really off the
 * parents see it through recheckAssistants() and the card closes; when it is
 * still on the card shakes and says so. The card is where the live test puts
 * its text box, since the dialog keeps focus inside itself.
 */
export function AssistantNotice({
  open,
  names,
  onCancel,
  onExited,
}: {
  open: boolean;
  names: string[];
  onCancel: () => void;
  onExited?: () => void;
}) {
  const [mounted, setMounted] = useState(open);
  const [checking, setChecking] = useState(false);
  const [still, setStill] = useState(false);
  const [shake, setShake] = useState(0);
  const shown = useRef(names);
  const primary = useRef<HTMLButtonElement>(null);
  if (names.length > 0) shown.current = names;

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const t = window.setTimeout(() => {
      setMounted(false);
      onExited?.();
    }, LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [open, onExited]);

  // Initial focus goes to the primary button.
  useEffect(() => {
    if (!mounted) return;
    const t = window.setTimeout(() => primary.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [mounted, shake]);

  if (!mounted) return null;

  const list = shown.current.join(", ");
  const many = shown.current.length > 1;
  const leaving = !open;

  const turnedOff = () => {
    if (checking) return;
    setChecking(true);
    setStill(false);
    void probeAssistants().then((on) => {
      setChecking(false);
      if (on.length === 0) {
        recheckAssistants();
      } else {
        setStill(true);
        setShake((n) => n + 1);
      }
    });
  };

  const steps = [
    <>
      Click the{" "}
      <span className="inline-flex items-center gap-[4px] rounded-[4px] border border-ds-border bg-ds-bg px-[6px] py-[1px] align-[-3px] font-medium">
        <Puzzle size={13} aria-hidden="true" /> Extensions
      </span>{" "}
      icon in your browser toolbar.
    </>,
    many ? "Open each one and turn it off for this site, or disable the extension." : `Open ${list} and turn it off for this site, or disable the extension.`,
    "Come back to this tab. If this message stays open, reload the page.",
  ];

  return (
    <ModalCard open onClose={onCancel} overlayClassName={leaving ? "ga-scrim-out" : "ga-scrim"}>
      <div
        key={shake}
        ref={setProbeHost}
        className={`relative ${leaving ? "ga-card-out" : shake > 0 ? "ga-shake" : "ga-card"} max-h-[calc(100dvh-32px)] w-full max-w-[480px] overflow-y-auto rounded-[22px] border border-ds-border bg-ds-raised p-6 font-sans text-ds-ink shadow-[0_1px_2px_rgba(15,23,42,0.08),0_16px_40px_rgba(15,23,42,0.16)] sm:p-8`}
      >
        <div className="flex flex-col gap-[24px]">
          <div className="flex flex-col gap-[16px]">
            <div className="flex h-[44px] w-[44px] items-center justify-center rounded-[10px] bg-ds-warning-bg text-ds-warning-ink">
              <ShieldAlert size={22} strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-[8px]">
              <ModalTitle className="m-0 font-display text-[22px] font-extrabold leading-[1.25] tracking-[-0.01em] text-ds-ink [text-wrap:balance]">
                Turn off {list} to continue
              </ModalTitle>
              <ModalDescription className="m-0 text-[15px] leading-[1.6] text-ds-muted [text-wrap:pretty]">
                {many ? `${list} edit` : `${list} edits`} your essay as you type, so your report would score {many ? "their" : "its"} English, not yours. The real IELTS allows no such tools, and your text is also sent to {many ? "their" : `${list}'s`} servers.
              </ModalDescription>
            </div>
          </div>

          <ol className="m-0 flex list-none flex-col gap-[2px] rounded-[18px] bg-ds-chip p-[4px]">
            {steps.map((step, i) => (
              <li key={i} style={{ "--i": i } as React.CSSProperties} className="ga-step flex items-start gap-[12px] rounded-[14px] bg-ds-raised p-[12px]">
                <span className="flex h-[24px] w-[24px] flex-none items-center justify-center rounded-full bg-ds-primary-soft font-mono text-[13px] font-semibold text-ds-primary-text">
                  {i + 1}
                </span>
                <span className="pt-[2px] text-[14px] leading-[1.55] text-ds-ink [text-wrap:pretty]">{step}</span>
              </li>
            ))}
          </ol>

          <div role="status" aria-live="polite" className="-mt-[8px] flex items-center gap-[10px] text-[13px] leading-[1.4] text-ds-muted">
            <span className="ga-dot h-[8px] w-[8px] flex-none rounded-full bg-[#f59e0b]" />
            <span>
              {checking
                ? `Checking for ${list}…`
                : still
                  ? `${list} ${many ? "are" : "is"} still on. Reload the page after turning ${many ? "them" : "it"} off.`
                  : `Checking for ${list}. This closes on its own once it's off.`}
            </span>
          </div>

          <div className="-mt-[8px] flex flex-wrap justify-end gap-[8px] border-t border-ds-border pt-[24px]">
            <button
              type="button"
              onClick={onCancel}
              className="h-[44px] cursor-pointer rounded-[10px] border border-ds-border-hover bg-ds-raised px-[18px] font-[inherit] text-[15px] font-semibold text-ds-ink transition-colors hover:bg-ds-panel focus-ring-ds"
            >
              Cancel
            </button>
            <button
              ref={primary}
              type="button"
              onClick={turnedOff}
              disabled={checking}
              className="h-[44px] cursor-pointer rounded-[10px] border border-ds-hero bg-ds-hero px-[20px] font-[inherit] text-[15px] font-semibold text-white transition-colors hover:bg-ds-primary-hover focus-ring-ds focus-visible:ring-offset-2 focus-visible:ring-offset-ds-raised disabled:cursor-default disabled:opacity-80"
            >
              I've turned it off
            </button>
          </div>
        </div>
      </div>
    </ModalCard>
  );
}
