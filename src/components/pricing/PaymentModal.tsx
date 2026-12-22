import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { DrawCheck } from '@/components/motion/DrawCheck';
import { Check, Clock, Copy, Send, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { UZS_CARD } from "@/lib/supportCards";

// The payment popup on /pricing (design_handoff_topup_payment): a balance
// top-up, a plan or a report pack, paid by card transfer in three steps. The
// steps only guide; a student can do them in any order. From 900px it is two
// columns (order on the left, steps on the right); below that, a bottom sheet
// with "Open Telegram" always in view.

const CARDHOLDER = "PI";
const TELEGRAM_USERNAME = "writeready_admin";

export interface Receipt {
  title: string;
  /** The "For" row of the summary. */
  forText: string;
  billing: string;
  /** Ends "Hi, I paid X UZS for ..." in the message to the admin. */
  what: string;
  amount: number;
  /** The price before a promo discount; set only when one was taken off. */
  fullAmount?: number;
  /** What happens after paying, and the thank-you once Telegram is opened. */
  arrives: string;
  thanks: string;
}

type Flash = "card" | "amount" | "msg";

const uzs = (n: number) => n.toLocaleString("en-US");

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Some in-app browsers have no clipboard API.
    const field = document.createElement("textarea");
    field.value = text;
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  }
}

const SMALL_BUTTON =
  "flex h-[34px] shrink-0 cursor-pointer items-center gap-[6px] rounded-[8px] border border-ds-border bg-ds-surface px-[12px] font-[inherit] text-[13px] font-semibold text-ds-ink transition-colors hover:border-ds-primary focus-ring-ds";

function CopyIcon({ done, size }: { done: boolean; size: number }) {
  return done ? <Check size={size} strokeWidth={2.5} aria-hidden="true" /> : <Copy size={size} aria-hidden="true" />;
}

function Step({ n, done, active, last, title, children }: {
  n: number;
  done: boolean;
  active: boolean;
  last?: boolean;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-[14px]">
      <div aria-hidden="true" className="flex flex-col items-center">
        <span
          className={cn(
            "grid size-[28px] shrink-0 place-items-center rounded-full font-mono text-[13px] font-semibold",
            done ? "bg-ds-success-bg text-ds-success-text"
              : active ? "bg-ds-primary text-white"
              : "border-[1.5px] border-ds-border-hover text-ds-muted",
          )}
        >
          {done ? <Check size={15} strokeWidth={2.5} /> : n}
        </span>
        {!last && <span className="my-[6px] min-h-[12px] w-[2px] flex-1 rounded-[2px] bg-ds-border" />}
      </div>
      <div className={cn("flex min-w-0 flex-col gap-[12px]", !last && "pb-[22px]")}>
        <p className="m-0 pt-[4px] text-[15px] font-semibold leading-[1.35]">
          {title}
          {done && <span className="sr-only"> (done)</span>}
        </p>
        {children}
      </div>
    </li>
  );
}

export function PaymentModal({ receipt, account, promo, onClose }: {
  receipt: Receipt;
  /** What the admin finds the student by: their email, or their Telegram id. */
  account: string;
  promo: { code: string; percent: number } | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [copiedCard, setCopiedCard] = useState(false);
  const [paid, setPaid] = useState(false);
  const [sent, setSent] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  const flashTimer = useRef<number>(undefined);
  // "I've made the transfer" and Undo replace each other; focus follows the swap.
  const stepTwoButton = useRef<HTMLButtonElement>(null);
  const followSwap = useRef(false);

  useEffect(() => {
    if (followSwap.current) stepTwoButton.current?.focus();
    followSwap.current = false;
  }, [paid]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => {
      window.clearTimeout(flashTimer.current);
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      // Keep Tab cycling inside the modal instead of reaching the page behind it.
      const dialog = dialogRef.current;
      if (e.key !== "Tab" || !dialog) return;
      const focusable = dialog.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      // A step's button can disappear while focused, which drops focus to the body.
      const outside = !dialog.contains(active);
      if (e.shiftKey && (outside || active === first || active === dialog)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const amount = uzs(receipt.amount);
  const code = receipt.fullAmount !== undefined ? promo : null;
  const message = `Hi, I paid ${amount} UZS for ${receipt.what}. Account: ${account}${code ? `. Promo code: ${code.code}` : ""}`;

  const copy = async (key: Flash, text: string) => {
    if (!(await copyText(text))) return;
    window.clearTimeout(flashTimer.current);
    setFlash(key);
    if (key !== "msg") setCopiedCard(true);
    flashTimer.current = window.setTimeout(() => setFlash(null), 1600);
  };
  const copyCard = () => copy("card", UZS_CARD.number.replace(/\s/g, ""));

  const done = [copiedCard, paid, sent];
  const active = done.indexOf(false);

  return (
    <div onClick={onClose} className="fixed inset-0 z-[1000] overflow-y-auto overscroll-contain bg-black/60 backdrop-blur-sm">
      <div className="flex min-h-full items-end justify-center pt-[24px] min-[900px]:items-center min-[900px]:p-[16px]">
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(e) => e.stopPropagation()}
          className="sheet-spring relative flex max-h-[calc(100dvh-24px)] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[22px] border border-ds-border bg-ds-surface leading-[normal] text-ds-ink shadow-[0_1px_2px_rgba(15,23,42,0.08)] outline-none min-[900px]:grid min-[900px]:max-h-none min-[900px]:max-w-[880px] min-[900px]:grid-cols-[350px_minmax(0,1fr)] min-[900px]:grid-rows-[auto_auto_1fr_auto] min-[900px]:rounded-[22px]"
        >
          <span aria-hidden="true" className="mx-auto mt-[8px] h-[4px] w-[36px] shrink-0 rounded-full bg-ds-border-hover min-[900px]:hidden" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-[10px] top-[14px] z-10 grid size-[36px] cursor-pointer place-items-center rounded-[10px] border-0 bg-transparent text-ds-muted transition-colors hover:bg-ds-chip hover:text-ds-ink focus-ring-ds min-[900px]:right-[16px] min-[900px]:top-[18px]"
          >
            <X size={18} aria-hidden="true" />
          </button>

          <div className="px-[16px] pb-[12px] pr-[52px] pt-[10px] min-[900px]:col-start-1 min-[900px]:row-start-1 min-[900px]:border-r min-[900px]:border-ds-border min-[900px]:px-[24px] min-[900px]:pb-[18px] min-[900px]:pt-[22px]">
            <span className="mb-[18px] hidden items-center gap-[8px] font-display text-[16px] font-extrabold tracking-[-0.01em] min-[900px]:flex">
              <img src="/logo.png" alt="" width={24} height={24} className="size-[24px] rounded-[6px]" />
              <span>WriteReady <span className="text-ds-muted">IELTS</span></span>
            </span>
            <h2 id={titleId} className="m-0 text-balance font-display text-[20px] font-extrabold leading-[1.2] tracking-[-0.015em] min-[900px]:text-[24px]">
              {receipt.title}
            </h2>
            <p className="m-0 mt-[4px] text-[13px] text-ds-muted min-[900px]:text-[14px]">Pay by card transfer. Three quick steps.</p>
          </div>

          {/* The one scrolling part of the phone sheet; on desktop its children sit straight in the grid. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[16px] pb-[16px] min-[900px]:contents">
            <div className="min-[900px]:col-start-1 min-[900px]:row-start-2 min-[900px]:border-r min-[900px]:border-ds-border min-[900px]:px-[24px]">
              <div className="flex items-center justify-between gap-[12px] rounded-[14px] bg-field-lilac px-[14px] py-[10px] text-field-ink min-[900px]:rounded-b-none min-[900px]:rounded-t-[18px] min-[900px]:px-[20px] min-[900px]:pb-[18px] min-[900px]:pt-[20px]">
                <div>
                  <span className="block text-[12px] font-medium min-[900px]:text-[13px]">You pay</span>
                  <span className="flex flex-wrap items-baseline gap-x-[8px]">
                    <span className="font-mono text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] tabular-nums min-[900px]:text-[46px]">{amount}</span>
                    <span className="font-mono text-[13px] font-medium min-[900px]:text-[16px]">UZS</span>
                  </span>
                </div>
                <button type="button" onClick={() => copy("amount", String(receipt.amount))} className={cn(SMALL_BUTTON, "h-[40px] min-[900px]:hidden")}>
                  <CopyIcon done={flash === "amount"} size={14} />
                  {flash === "amount" ? "Copied" : "Copy"}
                  <span className="sr-only"> amount</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-[16px] pt-[16px] min-[900px]:col-start-2 min-[900px]:row-span-4 min-[900px]:row-start-1 min-[900px]:px-[24px] min-[900px]:py-[22px]">
              <div className="flex flex-col gap-[10px]">
                <div className="flex items-baseline justify-between gap-[12px] pr-[40px] max-[899px]:sr-only">
                  <h3 className="m-0 font-display text-[18px] font-extrabold">How to pay</h3>
                  <span className="text-[13px] text-ds-muted">
                    <span className="font-mono tabular-nums">{done.filter(Boolean).length}</span> of <span className="font-mono">3</span> done
                  </span>
                </div>
                <div aria-hidden="true" className="grid grid-cols-3 gap-[4px] min-[900px]:mt-[6px]">
                  {done.map((d, i) => (
                    <span key={i} className={cn("h-[4px] rounded-full transition-colors duration-200", d ? "bg-ds-success-text" : active === i ? "bg-ds-primary" : "bg-ds-border")} />
                  ))}
                </div>
              </div>

              <ol className="m-0 flex list-none flex-col p-0">
                <Step n={1} done={copiedCard} active={active === 0} title="Copy the card number">
                  <div className="flex flex-col gap-[18px] rounded-[18px] bg-ds-hero px-[18px] pb-[16px] pt-[18px] text-white">
                    <div className="flex items-center justify-between text-[12px] font-medium">
                      <span className="font-display text-[14px] font-extrabold">{UZS_CARD.kind}</span>
                      <span>Cardholder: <strong>{CARDHOLDER}</strong></span>
                    </div>
                    <button
                      type="button"
                      onClick={copyCard}
                      aria-label={`Copy card number ${UZS_CARD.number}`}
                      className="flex cursor-pointer flex-wrap gap-x-[10px] min-[900px]:gap-x-[14px] gap-y-[4px] rounded-[4px] border-0 bg-transparent p-0 text-left font-mono text-[21px] font-semibold text-white min-[900px]:text-[24px] min-[900px]:tracking-[0.04em] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                    >
                      {UZS_CARD.number.split(" ").map((group, i) => <span key={i}>{group}</span>)}
                    </button>
                    <button
                      type="button"
                      onClick={copyCard}
                      className="flex h-[44px] cursor-pointer items-center justify-center gap-[8px] rounded-[10px] border-0 bg-white min-[900px]:h-[40px] min-[900px]:self-start px-[16px] font-[inherit] text-[14px] font-semibold text-[#4b3cf0] transition-colors hover:bg-[#eeedfe] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <CopyIcon done={flash === "card"} size={16} />
                      {flash === "card" ? "Copied" : "Copy number"}
                    </button>
                  </div>
                </Step>

                <Step n={2} done={paid} active={active === 1} title="Transfer the exact amount in your bank app">
                  {/* On a phone the amount and its Copy button are at the top of the sheet. */}
                  <div className="hidden flex-wrap items-center justify-between gap-[12px] rounded-[10px] bg-ds-chip py-[8px] pl-[14px] pr-[8px] min-[900px]:flex">
                    <span className="font-mono text-[18px] font-semibold tabular-nums">
                      {amount} <span className="text-[13px] font-medium text-ds-muted">UZS</span>
                    </span>
                    <button type="button" onClick={() => copy("amount", String(receipt.amount))} className={SMALL_BUTTON}>
                      <CopyIcon done={flash === "amount"} size={14} />
                      {flash === "amount" ? "Copied" : "Copy amount"}
                    </button>
                  </div>
                  {paid ? (
                    <div className="flex items-center gap-[10px] text-[13px]">
                      <span className="font-semibold text-ds-success-text">Transfer marked as done</span>
                      <button
                        ref={stepTwoButton}
                        type="button"
                        onClick={() => { followSwap.current = true; setPaid(false); }}
                        className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-[13px] text-ds-muted underline underline-offset-[3px] hover:text-ds-ink focus-ring-ds"
                      >
                        Undo
                      </button>
                    </div>
                  ) : (
                    <button
                      ref={stepTwoButton}
                      type="button"
                      onClick={() => { followSwap.current = true; setPaid(true); setCopiedCard(true); }}
                      className="h-[44px] cursor-pointer rounded-[10px] border border-ds-border-hover bg-transparent px-[16px] font-[inherit] text-[14px] font-semibold text-ds-ink transition-colors hover:border-ds-primary hover:text-ds-primary-text focus-ring-ds min-[900px]:h-[40px] min-[900px]:self-start"
                    >
                      I&rsquo;ve made the transfer
                    </button>
                  )}
                </Step>

                <Step
                  n={3}
                  done={sent}
                  active={active === 2}
                  last
                  title={<>Send the receipt to <span className="text-ds-primary-text">@{TELEGRAM_USERNAME}</span> on Telegram</>}
                >
                  <div className="flex flex-col gap-[10px] rounded-[10px] bg-ds-chip px-[14px] py-[12px] min-[900px]:items-start">
                    <span className="text-[12px] font-medium text-ds-muted">Message to paste, with your receipt screenshot</span>
                    <p className="m-0 text-pretty text-[14px] leading-[1.5]">
                      Hi, I paid <span className="font-mono tabular-nums">{amount}</span> UZS for {receipt.what}. Account:{" "}
                      <strong className="font-semibold [overflow-wrap:anywhere]">{account}</strong>
                      {code && <>. Promo code: <strong className="font-mono font-semibold">{code.code}</strong></>}
                    </p>
                    <button type="button" onClick={() => copy("msg", message)} className={cn(SMALL_BUTTON, "justify-center max-[899px]:h-[40px]")}>
                      <CopyIcon done={flash === "msg"} size={14} />
                      {flash === "msg" ? "Copied" : "Copy message"}
                    </button>
                  </div>
                </Step>
              </ol>
            </div>

            <div className="mt-[18px] border-t border-ds-border pt-[14px] min-[900px]:col-start-1 min-[900px]:row-start-3 min-[900px]:mt-0 min-[900px]:border-r min-[900px]:border-t-0 min-[900px]:px-[24px] min-[900px]:pt-0">
              <dl className="m-0 min-[900px]:rounded-b-[18px] min-[900px]:bg-field-lilac min-[900px]:p-[6px] min-[900px]:pt-0">
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-[14px] gap-y-[9px] text-[13px] min-[900px]:rounded-[14px] min-[900px]:bg-ds-surface min-[900px]:px-[14px] min-[900px]:py-[12px] [&>dd]:m-0 [&>dd]:text-right [&>dd]:font-medium [&>dt]:text-ds-muted">
                  <dt>For</dt>
                  <dd>{receipt.forText}</dd>
                  <dt>Billing</dt>
                  <dd>{receipt.billing}</dd>
                  {code && receipt.fullAmount !== undefined && (
                    <>
                      <dt>Price</dt>
                      <dd className="font-mono tabular-nums">{uzs(receipt.fullAmount)}</dd>
                      <dt>Promo {code.code}</dt>
                      <dd className="text-ds-success-text">
                        {code.percent}% off <span className="font-mono tabular-nums">−{uzs(receipt.fullAmount - receipt.amount)}</span>
                      </dd>
                    </>
                  )}
                  <dt>Account</dt>
                  <dd className="truncate" title={account}>{account}</dd>
                  <dt>Date</dt>
                  <dd className="font-mono tabular-nums">
                    {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-[10px] border-t border-ds-border px-[16px] pt-[12px] pb-[calc(14px+env(safe-area-inset-bottom))] min-[900px]:col-start-1 min-[900px]:row-start-4 min-[900px]:border-r min-[900px]:border-t-0 min-[900px]:px-[24px] min-[900px]:pt-[18px] min-[900px]:pb-[22px]">
            <a
              href={`https://t.me/${TELEGRAM_USERNAME}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => { setCopiedCard(true); setPaid(true); setSent(true); }}
              className="flex h-[50px] items-center justify-center gap-[10px] rounded-[10px] bg-ds-primary text-[16px] font-semibold text-white no-underline transition-opacity hover:text-white hover:no-underline hover:opacity-90 focus-ring-ds focus-visible:ring-offset-2"
            >
              <Send size={18} aria-hidden="true" />
              Open Telegram
            </a>
            <div role="status">
              {sent ? (
                <p className="m-0 flex items-start gap-[10px] rounded-[10px] bg-ds-success-bg px-[14px] py-[12px] text-[13px] font-medium leading-[1.5] text-ds-success-text">
                  <DrawCheck className="size-5" />
                  {receipt.thanks}
                </p>
              ) : (
                <p className="m-0 flex items-center justify-center gap-[8px] text-center text-[13px] text-ds-muted">
                  <Clock size={14} className="shrink-0" aria-hidden="true" />
                  <span className="text-balance">{receipt.arrives}</span>
                </p>
              )}
            </div>
          </div>
          <span className="sr-only" aria-live="polite">{flash ? "Copied" : ""}</span>
        </div>
      </div>
    </div>
  );
}
