import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { Check, Gift, GraduationCap, Infinity as InfinityIcon, Sparkles, TicketPercent } from "lucide-react";
import { Layout } from "../components/layout/Layout";
import { AppShell } from "../components/layout/AppShell";
import { Button } from "../components/ui/Button";
import { useAuth } from "../hooks/useAuth";
import { CUSTOM_PLAN_PRICES, PLAN_INFO, REPORT_PACKS, customPriceFor } from "../lib/plans";
import { formatSum } from "@/lib/money";
import { FEATURES, PLAN_ORDER, TAGLINE } from "@/lib/planCopy";
import type { CoveringPlan } from "../lib/planCopy";
import { cn } from "@/lib/utils";
import { useStagger } from "@/hooks/useMotion";
import { discounted } from "@shared/promoRules";
import { ModalCard, ModalDescription, ModalTitle } from "../components/ui/ModalCard";
import { NOTIFICATIONS_CHANGED } from "@/lib/notificationEvents";
import { PaymentModal, type Receipt } from "@/components/pricing/PaymentModal";

/** The smallest balance top-up (Human Check is paid from the balance). api/chat.ts says the same. */
const MIN_TOPUP_UZS = 35000;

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
  | { kind: "balance"; amount: number }
  | { kind: "custom"; analyses: number; price: number }
  | { kind: "pack"; analyses: number; price: number };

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


/** How often a student writes, and the smallest plan that covers about that many essays a month. */
const FREQS: { label: string; plan: CoveringPlan }[] = [
  { label: "1 a month", plan: "free" },
  { label: "1 a week", plan: "basic" },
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
  const { user, profile, loading, refreshProfile } = useAuth();
  const plansRef = useStagger<HTMLUListElement>();
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);
  const [customAnalyses, setCustomAnalyses] = useState(10);
  const [topUpAmount, setTopUpAmount] = useState("");
  // How often the student means to write; "3 a week" until they pick (Standard fits it).
  const [freq, setFreq] = useState(2);
  const closePayment = useCallback(() => setPaymentTarget(null), []);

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

  const balance = profile?.balanceUZS ?? 0;
  const topUpValue = Number(topUpAmount);
  const topUpTooLow = topUpAmount !== "" && topUpValue < MIN_TOPUP_UZS;
  const openBalanceTopUp = () => {
    if (!topUpValue || topUpValue < MIN_TOPUP_UZS) return;
    setPaymentTarget({ kind: "balance", amount: topUpValue });
  };

  // A promo code's discount comes off any plan or pack, not off a balance top-up.
  const discount = profile?.promoDiscount ?? null;

  const within = "within 24 hours of your message";
  const activates = (plan: string) => ({
    arrives: `Your plan starts ${within}`,
    thanks: `Thanks. Your ${plan} starts ${within}.`,
  });

  const baseReceipt: Receipt | null = !paymentTarget
    ? null
    : paymentTarget.kind === "balance"
    ? {
        title: "Top up your balance",
        forText: "Human Check (a real teacher)",
        billing: "One-time payment",
        what: "a balance top-up",
        amount: paymentTarget.amount,
        arrives: `Balance arrives ${within}`,
        thanks: `Thanks. Your ${formatSum(paymentTarget.amount)} UZS arrives ${within}.`,
      }
    : paymentTarget.kind === "pack"
    ? {
        title: `Buy ${paymentTarget.analyses} reports`,
        forText: `${paymentTarget.analyses} full AI reports, never expire`,
        billing: "One-time payment",
        what: `a pack of ${paymentTarget.analyses} reports`,
        amount: paymentTarget.price,
        arrives: `Your reports arrive ${within}`,
        thanks: `Thanks. Your ${paymentTarget.analyses} reports arrive ${within}.`,
      }
    : paymentTarget.kind === "custom"
    ? {
        title: "Get your custom plan",
        forText: `Customizable plan, ${paymentTarget.analyses} reports a month`,
        billing: "One month, no auto-renewal",
        what: `the Customizable plan (${paymentTarget.analyses} reports a month)`,
        amount: paymentTarget.price,
        ...activates("Customizable plan"),
      }
    : {
        title: `Get the ${paymentTarget.plan.name} plan`,
        forText: `${paymentTarget.plan.name} plan, ${PLAN_INFO[paymentTarget.plan.id].monthlyAnalyses} reports a month`,
        billing: "One month, no auto-renewal",
        what: `the ${paymentTarget.plan.name} plan`,
        amount: PLAN_INFO[paymentTarget.plan.id].monthlyPriceUZS,
        ...activates(`${paymentTarget.plan.name} plan`),
      };

  const receipt: Receipt | null = baseReceipt && discount && paymentTarget?.kind !== "balance"
    ? { ...baseReceipt, fullAmount: baseReceipt.amount, amount: discounted(baseReceipt.amount, discount.percent) }
    : baseReceipt;

  // A visitor sees the plans on the home page (its #pricing section); payment,
  // packs, the Customizable plan and promo codes are for signed-in students here.
  if (!loading && !user) return <Navigate to="/#pricing" replace />;

  // A signed-in student stays in the app, with the sidebar, like the
  // dashboard; while sign-in is still checked the public frame stands in.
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
            {/* What hurts first (a score with no reasons), then the relief, then the plans with one highlighted button. */}
            <h1 className="m-0 text-balance font-display text-[36px] font-extrabold tracking-[-0.035em] max-sm:text-[30px]">One essay a month is a start</h1>
            <p className="m-0 mt-[8px] text-[15px] text-ds-muted">
              The free plan gives you one full report every 30 days. Paid plans give you the same report more often, in Uzbek and
              English, and check your practice sentences. From {formatSum(PLAN_INFO.basic.monthlyPriceUZS)} UZS a month, and nothing renews automatically.
            </p>
          </header>

          {/* Two separate things to pay for, so nobody tops up the balance hoping for reports. */}
          <section aria-label="What you can pay for" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-[12px]">
            <a href="#plans" className="flex gap-[12px] rounded-[16px] border border-ds-border bg-ds-surface p-[18px] text-ds-ink no-underline transition-colors hover:border-ds-border-hover hover:text-ds-ink hover:no-underline focus-ring-ds">
              <span aria-hidden="true" className="grid size-[36px] shrink-0 place-items-center rounded-[10px] bg-ds-primary-soft text-ds-primary-text"><Sparkles className="size-[18px]" /></span>
              <span>
                <span className="block text-[15px] font-bold">A plan: AI reports</span>
                <span className="mt-[2px] block text-[13px] leading-[1.5] text-ds-subtle">One report marks one essay. A plan also marks Mock exams (2 reports, both tasks) and opens Practice.</span>
              </span>
            </a>
            <a href={user ? "#balance-title" : "/auth?mode=signup"} className="flex gap-[12px] rounded-[16px] border border-ds-border bg-ds-surface p-[18px] text-ds-ink no-underline transition-colors hover:border-ds-border-hover hover:text-ds-ink hover:no-underline focus-ring-ds">
              <span aria-hidden="true" className="grid size-[36px] shrink-0 place-items-center rounded-[10px] bg-ds-chip text-ds-ink-2"><GraduationCap className="size-[18px]" /></span>
              <span>
                <span className="block text-[15px] font-bold">Balance: a real teacher</span>
                <span className="mt-[2px] block text-[13px] leading-[1.5] text-ds-subtle">Human Check is paid from your balance, not from a plan. A plan does not add balance, and balance does not buy reports.</span>
              </span>
            </a>
          </section>

          {lifetime && (
            <div className="flex items-center gap-[12px] rounded-[12px] border border-[#F7E3AE] bg-ds-warning-bg-2 px-[16px] py-[12px] text-[14px] text-[#6B4A00] dark:border-ds-warning-icon/30 dark:text-ds-warning-text">
              <InfinityIcon className="size-[20px] shrink-0 text-ds-warning-icon" aria-hidden="true" />
              <span className="flex-1">
                You&rsquo;re on <b>Lifetime</b>: {formatSum(PLAN_INFO.forever.monthlyAnalyses)} reports every month. You don&rsquo;t need to buy a plan.
              </span>
              <Link to="/account" className="font-bold text-[#6B4A00] hover:text-[#6B4A00] dark:text-ds-warning-text">Manage</Link>
            </div>
          )}

          <section aria-labelledby="freq-title" className="flex flex-wrap items-center gap-[16px] rounded-[16px] border border-ds-border bg-ds-surface p-[20px]">
            <div className="flex-[1_1_240px]">
              <h2 id="freq-title" className="m-0 text-[15px] font-bold">How often will you write?</h2>
              <p className="m-0 mt-[2px] text-[13px] text-ds-subtle">We&rsquo;ll highlight the plan that covers it, so you don&rsquo;t overpay.</p>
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
                      "h-[34px] cursor-pointer rounded-[8px] border-0 px-[12px] font-[inherit] text-[13px] font-semibold transition-colors focus-ring-ds",
                      on ? "bg-ds-seg-on text-ds-ink shadow-[var(--ds-shadow-seg)]" : "bg-transparent text-ds-subtle hover:text-ds-ink",
                    )}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section id="plans" aria-labelledby="all-plans" className="scroll-mt-[24px]">
            <h2 id="all-plans" className="sr-only">Every plan</h2>
            <ul ref={plansRef} className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] items-stretch gap-[14px] p-0">
              {PLAN_ORDER.map((id) => {
                const fits = fitting === id;
                const save = id === "standard" || id === "premium" ? savingVsBasic(id) : null;
                return (
                  <li
                    key={id}
                    data-st
                    style={{ "--spot": fits ? "var(--lime)" : undefined } as React.CSSProperties}
                    className={cn(
                      "spotlight relative flex flex-col gap-[14px] rounded-[16px] border-2 p-[22px]",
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
                        {id === "free" ? "1 full report every 30 days" : `About ${perWeek(id)} ${perWeek(id) === 1 ? "essay" : "essays"} a week`}
                      </div>
                      {id !== "free" && <div className="text-[12px] opacity-70">{perAnalysisText(id)} UZS per report</div>}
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
                          "flex h-[44px] cursor-pointer items-center justify-center rounded-[10px] border border-solid font-[inherit] text-[14px] font-bold no-underline transition-colors hover:no-underline disabled:cursor-default disabled:opacity-60 focus-ring-ds focus-visible:ring-offset-2",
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
                <h2 id="packs-title" className="m-0 text-[16px] font-bold">Exam soon? Buy only the reports you need</h2>
                <p className="m-0 mt-[2px] text-[13px] text-ds-subtle">One-time packs, no monthly plan. They never expire.</p>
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
                      className="h-[36px] shrink-0 cursor-pointer rounded-[9px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-bold text-ds-ink transition-colors hover:border-ds-border-hover focus-ring-ds"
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
                  {ownCustom ? `You're on ${ownCustom} reports a month.` : "Pick the exact number of reports."}
                </p>
              </div>
              <input
                type="range"
                aria-label="Reports a month"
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
                <span className="text-[12px] text-ds-subtle">{customPerAnalysisText(customPrice, customAnalyses)} UZS per report</span>
                {!lifetime && (
                  <button
                    type="button"
                    disabled={ownCustom === customAnalyses}
                    onClick={openCustomPayment}
                    className="h-[36px] cursor-pointer rounded-[9px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-bold text-ds-ink transition-colors hover:border-ds-border-hover disabled:cursor-default disabled:opacity-60 focus-ring-ds"
                  >
                    {ownCustom === customAnalyses ? "Your current plan" : `Get ${customAnalyses} a month`}
                  </button>
                )}
              </div>
            </section>
          </div>

          {user && (
            <section aria-labelledby="balance-title" className="flex flex-wrap items-end justify-between gap-[16px] rounded-[16px] border border-ds-border bg-ds-surface p-[22px]">
              <div className="flex-[1_1_260px]">
                <h2 id="balance-title" className="m-0 scroll-mt-[24px] text-[16px] font-bold">Balance for Human Check</h2>
                <p className="m-0 mt-[2px] text-[13px] text-ds-subtle">Only for Human Check: a real teacher marks your essay. It does not buy AI reports.</p>
                <p className="m-0 mt-[10px] font-mono text-[26px] font-semibold tabular-nums">
                  {formatSum(balance)} <span className="font-sans text-[12px] font-medium text-ds-subtle">UZS</span>
                </p>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); openBalanceTopUp(); }} className="flex flex-[1_1_300px] flex-col gap-[6px]">
                <label htmlFor="top-up-amount" className="text-[13px] font-semibold">Top up</label>
                <div className="flex gap-[8px]">
                  <input
                    id="top-up-amount"
                    name="top-up-amount"
                    autoComplete="off"
                    type="number"
                    inputMode="numeric"
                    min={MIN_TOPUP_UZS}
                    step="1000"
                    placeholder="Amount in UZS"
                    aria-describedby="top-up-hint"
                    aria-invalid={topUpTooLow}
                    value={topUpAmount}
                    onChange={(e) => setTopUpAmount(e.target.value)}
                    className="h-[36px] min-w-0 flex-1 rounded-[9px] border border-ds-input-border bg-ds-surface px-[12px] font-mono text-[14px] text-ds-ink focus-ring-ds"
                  />
                  <button
                    type="submit"
                    disabled={!topUpValue || topUpValue < MIN_TOPUP_UZS}
                    className="h-[36px] shrink-0 cursor-pointer rounded-[9px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-bold text-ds-ink hover:border-ds-border-hover disabled:cursor-default disabled:opacity-60 focus-ring-ds"
                  >
                    Top up
                  </button>
                </div>
                <p id="top-up-hint" className={cn("m-0 text-[12px]", topUpTooLow ? "text-ds-danger-text" : "text-ds-subtle")}>
                  The minimum is {formatSum(MIN_TOPUP_UZS)} UZS.
                </p>
              </form>
            </section>
          )}

          {user && (
            <section className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-[24px] rounded-[16px] border border-ds-border bg-ds-surface p-[22px]">
              <PromoCodeForm discount={discount} onUsed={refreshProfile} />
            </section>
          )}
        </div>
      </div>

      {paymentTarget && receipt && user && (
        <PaymentModal
          receipt={receipt}
          // A Telegram sign-up has no email; this is how the admin's user list names them.
          account={user.email ?? (user.uid.startsWith("tg_") ? `Telegram ${user.uid.slice(3)}` : user.uid)}
          promo={discount}
          onClose={closePayment}
        />
      )}
    </Frame>
  );
}

type PromoResult = { kind: "reports"; value: number; bonusReports: number } | { kind: "percent"; value: number };

/**
 * A promo code from the admin (api/_lib/promo.ts, through /api/promo): free
 * reports go on the account at once; a discount waits for the next payment
 * and shows in the payment popup.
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
              : "It comes off your next plan or report pack. Open one and the payment popup shows the new price."}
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
          className="h-[40px] shrink-0 cursor-pointer rounded-[9px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-bold text-ds-ink transition-colors hover:border-ds-border-hover disabled:cursor-not-allowed disabled:opacity-50 focus-ring-ds"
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
