import { useRef, useEffect, useState, useId } from "react";
import { Link } from "react-router";
import { X, Copy, Send, Check, Gift, Infinity as InfinityIcon, TicketPercent } from "lucide-react";
import { Layout } from "../components/layout/Layout";
import { AppShell } from "../components/layout/AppShell";
import { Button } from "../components/ui/Button";
import { useAuth } from "../hooks/useAuth";
import { CUSTOM_PLAN_PRICES, PLAN_INFO, REPORT_PACKS, customPriceFor } from "../lib/plans";
import { formatSum } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { CoveringPlan } from "../lib/studyMonth";
import { discounted } from "@shared/promoRules";
import { ModalCard, ModalDescription, ModalTitle } from "../components/ui/ModalCard";
import { NOTIFICATIONS_CHANGED } from "@/lib/notificationEvents";

const CARD_NUMBER = "9860 1606 4046 4600";
const CARDHOLDER = "PI";
const TELEGRAM_USERNAME = "writeready_admin";

type PlanId = "basic" | "standard" | "premium";

/**
 * What one analysis works out at on each plan: the monthly price divided by
 * the analyses in it. It is a comparison, not a separate charge. Worked out
 * from PLAN_INFO, so it follows any price change. Savings compare with Basic
 * and round DOWN, so the page never claims more than a student can save
 * (48.4% shows as 48%); "up to" because they assume the whole month is used.
 */
const perAnalysis = (id: PlanId) => PLAN_INFO[id].monthlyPriceUZS / PLAN_INFO[id].monthlyAnalyses;
const perAnalysisText = (id: PlanId) => {
  const exact = perAnalysis(id);
  const shown = (Math.round(exact / 10) * 10).toLocaleString("en-US");
  return Number.isInteger(exact / 10) ? shown : `≈ ${shown}`;
};
/** Analyses a month spread over about four and a third weeks, as whole essays. */
const perWeek = (id: PlanId) => Math.max(1, Math.round(PLAN_INFO[id].monthlyAnalyses / 4.33));
const savingVsBasic = (id: PlanId) => Math.floor((1 - perAnalysis(id) / perAnalysis("basic")) * 100);

const customPerAnalysisText = (price: number, analyses: number) => {
  const exact = price / analyses;
  const shown = (Math.round(exact / 10) * 10).toLocaleString("en-US");
  return Number.isInteger(exact / 10) ? shown : `≈ ${shown}`;
};

interface SelectedPlan {
  id: PlanId;
  name: string;
  price: string;
  period: string;
  billingNote: string;
}

type PaymentTarget =
  | { kind: "plan"; plan: SelectedPlan }
  | { kind: "custom"; analyses: number; price: number }
  | { kind: "pack"; analyses: number; price: number };

interface Receipt {
  item: string;
  detail: string;
  amount: number;
  /** The price before a promo discount; set only when one was taken off. */
  fullAmount?: number;
  billing: string;
  done: string;
}

const uzsFigure = (n: number) => n.toLocaleString("en-US");

const PLANS: SelectedPlan[] = [
  {
    id: "basic",
    name: "Basic",
    price: "19,000",
    period: "UZS / month",
    billingNote: "One month per payment · no auto-renewal",
  },
  {
    id: "standard",
    name: "Standard",
    price: "29,000",
    period: "UZS / month",
    billingNote: "One month per payment · no auto-renewal",
  },
  {
    id: "premium",
    name: "Premium",
    price: "39,000",
    period: "UZS / month",
    billingNote: "One month per payment · no auto-renewal",
  },
];

/** What each plan includes, word for word as the plans are sold. */
const FEATURES: Record<CoveringPlan, string[]> = {
  free: ["1 score-only report a week", "Band for each IELTS criterion", "No sentence feedback", "All 4 writing modes", "Question bank + PDF export"],
  basic: [
    "5 essay reports a month",
    "Examiner-close band scores",
    "Every sentence corrected",
    "Feedback in Uzbek and English",
    "Vocabulary, grammar and a model answer",
    "Task 1 and Task 2, PDF download",
  ],
  standard: ["12 essay reports a month", "Everything in Basic", "Last 3 reports kept as PDF"],
  premium: ["20 essay reports a month", "Everything in Standard", "Last 10 reports kept as PDF"],
};

const TAGLINE: Record<CoveringPlan, string> = {
  free: "Start practising for free",
  basic: "Try AI feedback",
  standard: "For regular practice",
  premium: "For daily practice",
};

const PLAN_ORDER: CoveringPlan[] = ["free", "basic", "standard", "premium"];

/** How often a student writes, and the smallest plan that covers about that many essays a month. */
const FREQS: { label: string; plan: CoveringPlan }[] = [
  { label: "1 a week", plan: "free" },
  { label: "1–2 a week", plan: "basic" },
  { label: "3 a week", plan: "standard" },
  { label: "5 a week", plan: "premium" },
  { label: "Every day", plan: "premium" },
];

const planOf = (id: Exclude<CoveringPlan, "free">) => PLANS.find((p) => p.id === id)!;

/** A visitor sees the public header, sitting on the page's brand band. */
function PublicFrame({ children }: { children: React.ReactNode }) {
  return <Layout brandHeader>{children}</Layout>;
}

export function PricingPage() {
  const { user, profile, refreshProfile } = useAuth();
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);
  const [copied, setCopied] = useState(false);
  const [customAnalyses, setCustomAnalyses] = useState(10);
  // How often the student means to write; "3 a week" until they pick (Standard fits it).
  const [freq, setFreq] = useState(2);
  const modalTitleId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!paymentTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPaymentTarget(null);
        return;
      }
      // Keep Tab cycling inside the modal instead of reaching the page behind it.
      if (e.key !== "Tab" || !modalRef.current) return;
      const focusable = modalRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === modalRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paymentTarget]);

  useEffect(() => {
    if (paymentTarget) {
      lastFocusedRef.current = document.activeElement as HTMLElement | null;
      modalRef.current?.focus();
    } else {
      lastFocusedRef.current?.focus();
    }
  }, [paymentTarget]);

  // A visitor who is not signed in has no plan yet, so Free reads "Start for free".
  const currentPlan: string = user ? profile?.plan ?? "free" : "none";

  const openPaymentModal = (plan: SelectedPlan) => {
    setPaymentTarget({ kind: "plan", plan });
  };

  const customPrice = customPriceFor(customAnalyses);
  // A student already on the Customizable plan starts from their own number.
  const ownCustom = currentPlan === "custom" ? profile?.customAnalyses : undefined;
  useEffect(() => {
    if (ownCustom) setCustomAnalyses(ownCustom);
  }, [ownCustom]);

  const openCustomPayment = () => {
    setPaymentTarget({ kind: "custom", analyses: customAnalyses, price: customPrice });
  };

  // A promo code's discount comes off any plan or pack.
  const discount = profile?.promoDiscount ?? null;

  const baseReceipt: Receipt | null = !paymentTarget
    ? null
    : paymentTarget.kind === "pack"
    ? {
        item: `${paymentTarget.analyses} report pack`,
        detail: `${paymentTarget.analyses} full AI reports · never expire`,
        amount: paymentTarget.price,
        billing: "One-time payment · no subscription",
        done: `We add ${paymentTarget.analyses} reports to your account`,
      }
    : paymentTarget.kind === "custom"
    ? {
        item: "Customizable plan",
        detail: `${paymentTarget.analyses} AI analyses a month`,
        amount: paymentTarget.price,
        billing: "One month · no auto-renewal",
        done: "We activate your Customizable plan",
      }
    : {
        item: `${paymentTarget.plan.name} plan`,
        detail: `${PLAN_INFO[paymentTarget.plan.id].monthlyAnalyses} AI analyses a month`,
        amount: PLAN_INFO[paymentTarget.plan.id].monthlyPriceUZS,
        billing: "One month · no auto-renewal",
        done: `We activate your ${paymentTarget.plan.name} plan`,
      };

  const receipt: Receipt | null = baseReceipt && discount
    ? { ...baseReceipt, fullAmount: baseReceipt.amount, amount: discounted(baseReceipt.amount, discount.percent) }
    : baseReceipt;

  const handleCopyCard = async () => {
    try {
      await navigator.clipboard.writeText(CARD_NUMBER.replace(/\s/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy card number", err);
    }
  };

  // A signed-in student stays in the app, with the sidebar, like the
  // dashboard; a visitor gets the public site's header and footer.
  const Frame = user ? AppShell : PublicFrame;

  const lifetime = currentPlan === "forever";
  const fitting = FREQS[freq].plan;

  const planButton = (id: CoveringPlan, className: string) => {
    if (currentPlan === id) {
      return (
        <button type="button" className={className} disabled>
          Your current plan
        </button>
      );
    }
    if (id === "free") {
      return (
        <Link to={user ? "/dashboard" : "/auth?mode=signup"} className={className}>
          {user ? "Current free features" : "Start for free"}
        </Link>
      );
    }
    return (
      <button type="button" className={className} onClick={() => openPaymentModal(planOf(id))}>
        Choose {PLAN_INFO[id].label}
      </button>
    );
  };

  const customIndex = Math.max(0, CUSTOM_PLAN_PRICES.findIndex((c) => c.analyses === customAnalyses));
  const packBase = REPORT_PACKS[0] ? REPORT_PACKS[0].priceUZS / REPORT_PACKS[0].analyses : 0;

  return (
    <Frame>
      <div className="min-h-screen bg-ds-bg px-4 pb-[56px] pt-[24px] leading-[normal] text-ds-ink sm:px-[32px] sm:pt-[32px]">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-[24px]">
          <header className="mx-auto max-w-[680px] text-center">
            <h1 className="m-0 text-balance font-display text-[36px] font-extrabold tracking-[-0.035em] max-sm:text-[30px]">Pick the plan that fits your month</h1>
            <p className="m-0 mt-[8px] text-[15px] text-ds-muted">
              Examiner-close band scores on every plan. Bigger plans give you more AI analyses. Pay monthly, nothing renews automatically.
            </p>
          </header>

          {lifetime && (
            <div className="flex items-center gap-[12px] rounded-[12px] border border-[#F7E3AE] bg-ds-warning-bg-2 px-[16px] py-[12px] text-[14px] text-[#6B4A00] dark:border-ds-warning-icon/30 dark:text-ds-warning-text">
              <InfinityIcon className="size-[20px] shrink-0 text-ds-warning-icon" aria-hidden="true" />
              <span className="flex-1">
                You&rsquo;re on <b>Lifetime</b>: {formatSum(PLAN_INFO.forever.monthlyAnalyses)} analyses every month. You don&rsquo;t need to buy a plan.
              </span>
              <Link to="/account" className="font-bold text-[#6B4A00] hover:text-[#6B4A00] dark:text-ds-warning-text">Manage</Link>
            </div>
          )}

          <section aria-labelledby="freq-title" className="flex flex-wrap items-center gap-[16px] rounded-[16px] border border-ds-border bg-ds-surface p-[20px]">
            <div className="flex-[1_1_240px]">
              <h2 id="freq-title" className="m-0 text-[15px] font-bold">How often will you write?</h2>
              <p className="m-0 mt-[2px] text-[13px] text-ds-subtle">We&rsquo;ll highlight the plan that covers it.</p>
            </div>
            <div role="group" aria-labelledby="freq-title" className="flex flex-wrap gap-[4px] rounded-[10px] bg-ds-chip p-[3px]">
              {FREQS.map((f, i) => {
                const on = freq === i;
                return (
                  <button
                    key={f.label}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFreq(i)}
                    className={cn(
                      "h-[34px] cursor-pointer rounded-[8px] border-0 px-[12px] font-[inherit] text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary",
                      on ? "bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]" : "bg-transparent text-ds-subtle hover:text-ds-ink",
                    )}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="all-plans">
            <h2 id="all-plans" className="sr-only">Every plan</h2>
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] items-stretch gap-[14px] p-0">
              {PLAN_ORDER.map((id) => {
                const fits = fitting === id;
                const save = id === "standard" || id === "premium" ? savingVsBasic(id) : null;
                return (
                  <li
                    key={id}
                    className={cn(
                      "relative flex flex-col gap-[14px] rounded-[16px] border-2 p-[22px]",
                      fits ? "border-ds-hero bg-ds-hero text-white" : "border-ds-border bg-ds-surface text-ds-ink",
                    )}
                  >
                    <div className="flex min-h-[22px] flex-wrap gap-[6px]">
                      {fits && (
                        <span className="rounded-full bg-ds-lime px-[9px] py-[3px] text-[11px] font-extrabold tracking-[0.05em] text-[#14142B]">FITS YOUR MONTH</span>
                      )}
                      {save !== null && (
                        <span className={cn("rounded-full px-[9px] py-[3px] text-[11px] font-bold", fits ? "bg-white/[0.18] text-white" : "bg-ds-success-bg text-ds-success-text")}>
                          Save {save}%
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="m-0 text-[20px] font-extrabold">{PLAN_INFO[id].label}</h3>
                      <p className="m-0 mt-[2px] text-[13px] opacity-75">{TAGLINE[id]}</p>
                    </div>
                    <div>
                      <span className="font-mono text-[34px] font-semibold tracking-[-0.04em] tabular-nums">{id === "free" ? "Free" : formatSum(PLAN_INFO[id].monthlyPriceUZS)}</span>{" "}
                      <span className="text-[13px] opacity-75">{id === "free" ? "no card needed" : "UZS / month"}</span>
                      <div className="mt-[6px] text-[13px] font-bold">
                        {id === "free" ? "1 score-only report a week" : `About ${perWeek(id)} ${perWeek(id) === 1 ? "essay" : "essays"} a week`}
                      </div>
                      {id !== "free" && <div className="text-[12px] opacity-70">{perAnalysisText(id)} UZS per analysis</div>}
                    </div>
                    <ul className="m-0 flex flex-1 list-none flex-col gap-[8px] p-0 text-[14px]">
                      {FEATURES[id].map((f) => (
                        <li key={f} className="flex items-start gap-[8px] leading-[1.4]">
                          <Check className={cn("mt-px size-[18px] shrink-0", fits ? "text-ds-lime" : "text-ds-success")} strokeWidth={2.5} aria-hidden="true" />
                          {f}
                        </li>
                      ))}
                    </ul>
                    {!lifetime &&
                      planButton(
                        id,
                        cn(
                          "flex h-[44px] cursor-pointer items-center justify-center rounded-[10px] border border-solid font-[inherit] text-[14px] font-bold no-underline transition-colors hover:no-underline disabled:cursor-default disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2",
                          fits
                            ? "border-ds-lime bg-ds-lime text-[#14142B] hover:bg-ds-lime-hover hover:text-[#14142B]"
                            : "border-ds-input-border bg-ds-surface text-ds-ink hover:border-ds-border-hover hover:text-ds-ink",
                        ),
                      )}
                  </li>
                );
              })}
            </ul>
          </section>
          <p className="m-0 -mt-[8px] text-center text-[12px] text-ds-faint">
            Savings are compared with Basic, assuming you use the whole month. Pay by card transfer. Payments are final; see{" "}
            <Link to="/terms" className="text-ds-primary-text">Terms</Link>.
          </p>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-[16px]">
            <section aria-labelledby="packs-title" className="flex flex-col gap-[14px] rounded-[16px] border border-ds-border bg-ds-surface p-[22px]">
              <div>
                <h2 id="packs-title" className="m-0 text-[16px] font-bold">Just need a few reports?</h2>
                <p className="m-0 mt-[2px] text-[13px] text-ds-subtle">One-time packs. They never expire.</p>
              </div>
              {REPORT_PACKS.map((pack) => {
                const each = pack.priceUZS / pack.analyses;
                const off = packBase ? Math.floor((1 - each / packBase) * 100) : 0;
                return (
                  <div key={pack.analyses} className="flex items-center justify-between gap-[12px] border-t border-ds-border-soft pt-[12px]">
                    <div>
                      <div className="font-bold">
                        {pack.analyses} reports
                        {off > 0 && <span className="ml-[4px] rounded-full bg-ds-success-bg px-[7px] py-[2px] text-[11px] text-ds-success-text">−{off}%</span>}
                      </div>
                      <div className="text-[12px] text-ds-subtle">
                        <span className="font-mono">{formatSum(pack.priceUZS)}</span> UZS · {formatSum(each)} each
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPaymentTarget({ kind: "pack", analyses: pack.analyses, price: pack.priceUZS })}
                      className="h-[36px] shrink-0 cursor-pointer rounded-[9px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-bold text-ds-ink transition-colors hover:border-ds-border-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                    >
                      Buy {pack.analyses}
                    </button>
                  </div>
                );
              })}
            </section>

            <section aria-labelledby="custom-title" className="flex flex-col gap-[14px] rounded-[16px] border border-ds-border bg-ds-surface p-[22px]">
              <div>
                <h2 id="custom-title" className="m-0 text-[16px] font-bold">Custom monthly plan</h2>
                <p className="m-0 mt-[2px] text-[13px] text-ds-subtle">
                  {ownCustom ? `You're on ${ownCustom} analyses a month.` : "Pick the exact number of analyses."}
                </p>
              </div>
              <input
                type="range"
                aria-label="AI analyses a month"
                min={0}
                max={CUSTOM_PLAN_PRICES.length - 1}
                step={1}
                value={customIndex}
                aria-valuetext={`${customAnalyses} analyses a month`}
                onChange={(e) => setCustomAnalyses(CUSTOM_PLAN_PRICES[Number(e.target.value)].analyses)}
                className="w-full cursor-pointer accent-[var(--ds-primary)]"
              />
              <div className="flex items-baseline justify-between gap-[12px]">
                <span className="text-[14px]"><b className="font-mono">{customAnalyses}</b> analyses / month</span>
                <span>
                  <span className="font-mono text-[22px] font-semibold tabular-nums">{formatSum(customPrice)}</span>{" "}
                  <span className="text-[12px] text-ds-subtle">UZS</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-[12px]">
                <span className="text-[12px] text-ds-subtle">{customPerAnalysisText(customPrice, customAnalyses)} UZS per analysis</span>
                {!lifetime && (
                  <button
                    type="button"
                    disabled={ownCustom === customAnalyses}
                    onClick={openCustomPayment}
                    className="h-[36px] cursor-pointer rounded-[9px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-bold text-ds-ink transition-colors hover:border-ds-border-hover disabled:cursor-default disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                  >
                    {ownCustom === customAnalyses ? "Your current plan" : `Get ${customAnalyses} a month`}
                  </button>
                )}
              </div>
            </section>
          </div>

          {user && (
            <section className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-[24px] rounded-[16px] border border-ds-border bg-ds-surface p-[22px]">
              <PromoCodeForm discount={discount} onUsed={refreshProfile} />
            </section>
          )}
        </div>
      </div>

      {/* Payment receipt */}
      {paymentTarget && receipt && (
        <div
          onClick={() => setPaymentTarget(null)}
          className="fixed inset-0 z-[1000] overflow-y-auto bg-black/60 backdrop-blur-sm"
          style={{ overscrollBehavior: "contain" }}
        >
          <div className="flex min-h-full items-center justify-center px-4 py-8 sm:px-6">
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby={modalTitleId}
              ref={modalRef}
              tabIndex={-1}
              className="w-full max-w-[440px] outline-none drop-shadow-[0_8px_32px_rgba(15,23,42,0.14)] dark:drop-shadow-[0_8px_32px_rgba(0,0,0,0.5)]"
            >
              <div className="receipt-print">
                <section className="receipt-top rounded-t-[18px] bg-[var(--bg-card)] px-6 pt-4 pb-7 sm:px-8">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <img src="/logo.png" alt="" width={24} height={24} className="size-6 rounded-md" />
                      <span className="text-sm font-bold text-[var(--text-primary)]">WriteReady IELTS</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPaymentTarget(null)}
                      className="-mr-2.5 flex size-10 items-center justify-center rounded-[10px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] dark:hover:bg-[var(--bg-base)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      aria-label="Close"
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  </div>

                  <h2
                    id={modalTitleId}
                    className="mt-4 text-lg font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
                  >
                    Order summary
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    <time dateTime={new Date().toISOString().slice(0, 10)}>
                      {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </time>
                    {" · "}Paid by card transfer
                  </p>

                  <div className="mt-6 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-base font-medium text-[var(--text-primary)]">{receipt.item}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{receipt.detail}</p>
                    </div>
                    <p className={`font-mono shrink-0 text-base tabular-nums text-[var(--text-primary)]`}>
                      {uzsFigure(receipt.fullAmount ?? receipt.amount)}
                    </p>
                  </div>

                  {receipt.fullAmount !== undefined && discount && (
                    <div className="mt-3 flex items-start justify-between gap-4 text-sm">
                      <p className="m-0 text-emerald-700 dark:text-emerald-400">
                        Promo <span className="font-mono font-semibold">{discount.code}</span> · {discount.percent}% off
                      </p>
                      <p className="m-0 shrink-0 font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        −{uzsFigure(receipt.fullAmount - receipt.amount)}
                      </p>
                    </div>
                  )}

                  <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 border-t border-dashed border-[var(--border-strong)] pt-4 text-sm">
                    <dt className="text-[var(--text-secondary)]">Billing</dt>
                    <dd className="text-right text-[var(--text-primary)]">{receipt.billing}</dd>
                    <dt className="text-[var(--text-secondary)]">Account</dt>
                    <dd className="truncate text-right text-[var(--text-primary)]">
                      {user?.email ?? (
                        <Link
                          to="/auth?mode=signup"
                          className="font-medium text-[var(--ink-blue)] underline-offset-4 hover:underline"
                        >
                          Sign up first
                        </Link>
                      )}
                    </dd>
                  </dl>

                  <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-dashed border-[var(--border-strong)] pt-4">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">Total due</span>
                    <span className={`font-mono text-[1.875rem] font-semibold leading-none tabular-nums text-[var(--text-primary)]`}>
                      {uzsFigure(receipt.amount)}
                      <span className="ml-1.5 text-sm font-medium text-[var(--text-secondary)]">UZS</span>
                    </span>
                  </div>
                </section>

                <section
                  aria-label="How to pay"
                  className="receipt-stub relative rounded-b-[18px] bg-[var(--bg-card)] px-6 pt-7 pb-6 sm:px-8"
                >
                  <div aria-hidden="true" className="absolute inset-x-5 top-0 border-t-2 border-dashed border-[var(--border-color)]" />

                  <h3 className="text-base font-semibold text-[var(--text-primary)]">How to pay</h3>

                  <ol className="mt-4 space-y-5">
                    <li className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className={`font-mono flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-xs text-[var(--text-secondary)]`}
                      >
                        1
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-6 text-[var(--text-primary)]">
                          Transfer{" "}
                          <span className={`font-mono font-medium tabular-nums`}>{uzsFigure(receipt.amount)} UZS</span>{" "}
                          to this card
                        </p>
                        <div className="mt-2.5 rounded-[10px] bg-[var(--bg-subtle)] px-4 py-3 dark:bg-[var(--bg-base)]">
                          <p className={`font-mono whitespace-nowrap text-lg font-medium tabular-nums tracking-[0.02em] text-[var(--text-primary)]`}>
                            {CARD_NUMBER}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-3">
                            <p className="text-xs text-[var(--text-secondary)]">
                              Cardholder: <span className="font-medium text-[var(--text-primary)]">{CARDHOLDER}</span>
                            </p>
                            <button
                              type="button"
                              onClick={handleCopyCard}
                              className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] dark:hover:bg-[var(--border-color)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                            >
                              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                              {copied ? "Copied" : "Copy number"}
                            </button>
                          </div>
                          <span className="sr-only" aria-live="polite">{copied ? "Card number copied" : ""}</span>
                        </div>
                      </div>
                    </li>
                    <li className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className={`font-mono flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-xs text-[var(--text-secondary)]`}
                      >
                        2
                      </span>
                      <p className="min-w-0 flex-1 text-sm leading-6 text-[var(--text-secondary)]">
                        Send the transfer receipt to{" "}
                        <span className="font-semibold text-[var(--text-primary)]">@{TELEGRAM_USERNAME}</span>{" "}
                        on Telegram, with the email you signed up with
                        {receipt.fullAmount !== undefined && discount ? (
                          <> and your code <span className="font-mono font-semibold text-[var(--text-primary)]">{discount.code}</span></>
                        ) : null}
                        .
                      </p>
                    </li>
                  </ol>

                  <a
                    href={`https://t.me/${TELEGRAM_USERNAME}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-6 flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[var(--ink-blue-solid)] text-sm font-semibold text-white no-underline transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
                  >
                    <Send size={16} aria-hidden="true" />
                    Open Telegram
                  </a>
                  <p className="mt-3 text-center text-xs text-[var(--text-secondary)]">
                    {receipt.done} within 24 hours of your message.
                  </p>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}
    </Frame>
  );
}

type PromoResult = { kind: "reports"; value: number; bonusReports: number } | { kind: "percent"; value: number };

/**
 * A promo code from the admin (api/_lib/promo.ts, through /api/promo): free
 * reports go on the account at once; a discount waits for the next payment
 * and shows on this page's order summary.
 */
function PromoCodeForm({ discount, onUsed }: { discount: { code: string; percent: number } | null; onUsed: () => Promise<void> | void }) {
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [won, setWon] = useState<PromoResult | null>(null);

  const apply = async () => {
    if (!user || !code.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<PromoResult> & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "The code could not be used just now. Please try again.");
      } else {
        setWon(data as PromoResult);
        setCode("");
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
        await onUsed();
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setBusy(false);
  };

  return (
    <>
    <ModalCard open={won !== null} onClose={() => setWon(null)}>
      {won && (
        <div className="w-full max-w-[400px] rounded-[18px] bg-[var(--bg-card)] p-6 text-center shadow-xl sm:p-7">
          <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Gift size={26} />
          </span>
          <ModalTitle className="mt-4 font-display text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">
            {won.kind === "reports"
              ? `${won.value} full ${won.value === 1 ? "report" : "reports"} added`
              : `${won.value}% off is yours`}
          </ModalTitle>
          <ModalDescription className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {won.kind === "reports"
              ? <>You now have <strong className="text-[var(--text-primary)]">{won.bonusReports}</strong> full {won.bonusReports === 1 ? "report" : "reports"}, with every sentence corrected. They never expire.</>
              : "It comes off your next plan or report pack. Open one and the order summary shows the new price."}
          </ModalDescription>
          <div className="mt-6 flex flex-col gap-2">
            {won.kind === "reports" ? (
              <Button asChild className="h-11 rounded-xl">
                <Link to="/dashboard" onClick={() => setWon(null)}>Write an essay</Link>
              </Button>
            ) : (
              <Button className="h-11 rounded-xl" onClick={() => setWon(null)}>See the prices</Button>
            )}
            {won.kind === "reports" && (
              <Button variant="ghost" className="h-10 rounded-xl" onClick={() => setWon(null)}>Close</Button>
            )}
          </div>
        </div>
      )}
    </ModalCard>
    <form aria-labelledby="promo-title" onSubmit={(e) => { e.preventDefault(); apply(); }} className="flex min-w-0 flex-col gap-[10px]">
      <h2 id="promo-title" className="m-0 text-[16px] font-bold">Promo code</h2>
      <p className="m-0 text-[13px] text-ds-subtle">Got a code from WriteReady? Enter it here.</p>
      {discount && (
        <p className="m-0 flex items-start gap-[8px] rounded-[9px] bg-ds-success-bg px-[12px] py-[8px] text-[13px] text-ds-success-text">
          <TicketPercent className="mt-px size-[16px] shrink-0" aria-hidden="true" />
          <span>
            <b>{discount.percent}% off</b> your next plan or pack, from code <span className="font-mono font-semibold">{discount.code}</span>.
          </span>
        </p>
      )}
      <div className="flex gap-[8px]">
        <label htmlFor="promo-code" className="sr-only">Code</label>
        <input
          id="promo-code"
          name="promo-code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          translate="no"
          maxLength={24}
          placeholder="e.g. WRK7P2QX"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "promo-message" : undefined}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="h-[40px] min-w-0 flex-1 rounded-[9px] border border-ds-input-border bg-ds-surface px-[12px] font-mono text-[14px] uppercase text-ds-ink outline-none placeholder:text-ds-faint focus:border-ds-primary"
        />
        <button
          type="submit"
          disabled={busy || !code.trim()}
          className="h-[40px] shrink-0 cursor-pointer rounded-[9px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-bold text-ds-ink transition-colors hover:border-ds-border-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
        >
          {busy ? "Applying…" : "Apply"}
        </button>
      </div>
      {error && (
        <p id="promo-message" role="status" className="m-0 text-[12px] text-ds-danger-text">{error}</p>
      )}
    </form>
    </>
  );
}
