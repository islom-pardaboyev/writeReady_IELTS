import { useCallback, useRef, useEffect, useState, useId } from "react";
import { Link } from "react-router";
import { X, Copy, Send, Check, CircleCheck, Gift, TicketPercent } from "lucide-react";
import { Layout } from "../components/layout/Layout";
import { AppShell } from "../components/layout/AppShell";
import { Button } from "../components/ui/Button";
import { useAuth } from "../hooks/useAuth";
import { CUSTOM_PLAN_PRICES, PLAN_INFO, REPORT_PACKS, customPriceFor } from "../lib/plans";
import { formatSum, formatUZS } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CapacityScale, StudyCalendar } from "../components/pricing/StudyMonth";
import { PRESETS, presetDays, spanTitle, useStudyMonth, type CoveringPlan } from "../lib/studyMonth";
import { discounted } from "@shared/promoRules";
import { ModalCard, ModalDescription, ModalTitle } from "../components/ui/ModalCard";
import { NOTIFICATIONS_CHANGED } from "@/lib/notificationEvents";

const CARD_NUMBER = "9860 1606 4046 4600";
const CARDHOLDER = "PI";
const TELEGRAM_USERNAME = "writeready_admin";
const MIN_TOPUP_UZS = 50000;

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

/** The colour field of each plan column, the same fields as the home page's band strip. Standard wears the brand ink. */
const PLAN_FIELD: Record<CoveringPlan, string> = {
  free: "bg-tint text-[var(--text-primary)]",
  basic: "bg-field-mint text-field-ink",
  standard: "bg-brand-600 text-white",
  premium: "bg-field-lilac text-field-ink",
};
const planOf = (id: Exclude<CoveringPlan, "free">) => PLANS.find((p) => p.id === id)!;

/** How many essays a month the student's current plan already holds (Free: one a week). */
function currentAllowance(plan: string, customAnalyses?: number): number | null {
  if (plan === "forever") return Infinity;
  if (plan === "custom") return customAnalyses ?? null;
  if (plan === "basic" || plan === "standard" || plan === "premium") return PLAN_INFO[plan].monthlyAnalyses;
  return null;
}

/** A visitor sees the public header, sitting on the page's brand band. */
function PublicFrame({ children }: { children: React.ReactNode }) {
  return <Layout brandHeader>{children}</Layout>;
}

export function PricingPage() {
  const { user, profile, refreshProfile } = useAuth();
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);
  const [copied, setCopied] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState("");
  const [customAnalyses, setCustomAnalyses] = useState(10);
  const { span, selected, setSelected, activePreset, recommendation } = useStudyMonth();
  // The calendar opens on "3 a week". Until the student marks days of their
  // own, no card claims to fit a month they never described.
  const [touched, setTouched] = useState(false);
  const mark = useCallback((days: Set<number>) => {
    setTouched(true);
    setSelected(days);
  }, [setSelected]);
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
  const balance = profile?.balanceUZS ?? 0;

  const openPaymentModal = (plan: SelectedPlan) => {
    setPaymentTarget({ kind: "plan", plan });
  };

  const openBalanceTopUp = () => {
    const amount = Number(topUpAmount);
    if (!amount || amount < MIN_TOPUP_UZS) return;
    setPaymentTarget({ kind: "balance", amount });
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

  // A promo code's discount comes off any plan or pack, not off a balance top-up.
  const discount = profile?.promoDiscount ?? null;

  const baseReceipt: Receipt | null = !paymentTarget
    ? null
    : paymentTarget.kind === "balance"
    ? {
        item: "Balance top-up",
        detail: "For Human Check and other pay-per-use features",
        amount: paymentTarget.amount,
        billing: "One-time payment",
        done: "We top up your balance",
      }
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

  const receipt: Receipt | null = baseReceipt && discount && paymentTarget?.kind !== "balance"
    ? { ...baseReceipt, fullAmount: baseReceipt.amount, amount: discounted(baseReceipt.amount, discount.percent) }
    : baseReceipt;

  const topUpValue = Number(topUpAmount);
  const topUpTooLow = topUpAmount !== "" && topUpValue < MIN_TOPUP_UZS;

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

  const rec = recommendation;
  const allowance = currentAllowance(currentPlan, profile?.customAnalyses);
  const lifetime = currentPlan === "forever";
  // A paid plan the student already holds that covers the marked month.
  const covered = rec.count > 0 && allowance !== null && allowance >= rec.count;
  const recLabel = rec.plan ? PLAN_INFO[rec.plan].label : "";
  const spare = rec.plan && rec.plan !== "free" ? PLAN_INFO[rec.plan].monthlyAnalyses - rec.count : 0;
  const summary =
    rec.count === 0 ? "Mark the days you'll write, or start from a pattern."
    : covered ? `Your ${PLAN_INFO[currentPlan as keyof typeof PLAN_INFO]?.label ?? "current"} plan already covers this.`
    : rec.plan === "free" ? "One essay a week at most: the Free plan covers that."
    : rec.over ? `More than any plan holds. Premium gives you ${PLAN_INFO.premium.monthlyAnalyses}, nearly one a day.`
    : spare === 0 ? `${recLabel} covers exactly that.`
    : `${recLabel} covers them, with ${spare} to spare.`;

  // The one card that carries the solid button: the plan that fits the marked
  // month, or Standard before any day has been marked.
  const featured: CoveringPlan = touched && rec.plan ? rec.plan : "standard";

  const planButton = (id: CoveringPlan, variant: "default" | "outline", className?: string) => {
    if (currentPlan === id) {
      return (
        <Button variant="outline" className={className} disabled>
          Your current plan
        </Button>
      );
    }
    if (id === "free") {
      return (
        <Button asChild variant="outline" className={className}>
          <Link to={user ? "/dashboard" : "/auth?mode=signup"}>{user ? "Switch to Free" : "Start for free"}</Link>
        </Button>
      );
    }
    return (
      <Button variant={variant} className={className} onClick={() => openPaymentModal(planOf(id))}>
        Get {PLAN_INFO[id].label}
      </Button>
    );
  };

  const priceLine = (id: CoveringPlan) =>
    id === "free" ? "No card needed" : (
      <>
        About {perWeek(id)} {perWeek(id) === 1 ? "essay" : "essays"} a week
        <span className="mt-1 block text-xs font-normal opacity-80">{perAnalysisText(id)} UZS per analysis</span>
      </>
    );

  return (
    <Frame>
      <div className="bg-[var(--bg-base)] pb-20 sm:pb-24">
        {/* Header band, on the brand field like the home page */}
        <header className="bg-brand-700 text-white dark:bg-brand-900">
          <div className="mx-auto max-w-[900px] px-4 py-12 text-center sm:px-6 sm:py-16">
            <h1 className="mx-auto max-w-[16ch] font-display text-[clamp(2.25rem,5.4vw,4rem)] font-extrabold leading-[1.03] tracking-[-0.04em] text-balance">
              Pick the plan that fits your month
            </h1>
            <p className="mx-auto mt-5 max-w-[52ch] text-[1.0625rem] leading-relaxed text-white/85 sm:text-lg">
              Examiner-close band scores on every plan. Bigger plans give you more AI analyses. Pay monthly, nothing renews.
            </p>
          </div>
        </header>

        {/* Every plan, side by side, as four colour fields */}
        <section aria-labelledby="all-plans">
          <h2 id="all-plans" className="sr-only">Every plan</h2>
          <ul className="m-0 grid list-none p-0 md:grid-cols-2 xl:grid-cols-4">
            {PLAN_ORDER.map((id) => {
              const fits = touched && rec.plan === id;
              const lead = featured === id;
              return (
                <li
                  key={id}
                  className={cn(
                    "flex flex-col px-6 py-10 sm:px-9 xl:px-10 xl:py-12",
                    PLAN_FIELD[id],
                    // The plan most students pick: raised, ringed in lime, with a slow glow
                    id === "standard" &&
                      "relative z-10 rounded-3xl ring-4 ring-[var(--lime)] shadow-[0_28px_80px_rgb(8_4_70/0.55)] motion-safe:animate-[standard-glow_3.2s_ease-in-out_infinite] max-xl:rounded-none max-xl:ring-inset xl:-mb-7 xl:-mt-7 xl:pb-[4.5rem] xl:pt-[4.5rem]",
                  )}
                >
                  <div className="flex min-h-6 flex-wrap items-center gap-2">
                    {id === "standard" && (
                      <span className="inline-flex items-center rounded-full bg-[var(--lime)] px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-[0.12em] text-[#14132b]">★ Most popular</span>
                    )}
                    {(id === "standard" || id === "premium") && (
                      <span className="inline-flex items-center rounded-full bg-[var(--lime)] px-3 py-1 text-xs font-extrabold text-[#14132b]">Save {savingVsBasic(id)}%</span>
                    )}
                    {fits && (
                      <span className="inline-flex items-center rounded-md bg-[var(--bg-card)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--text-primary)]">Fits your month</span>
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-[1.625rem] font-extrabold tracking-[-0.02em]">{PLAN_INFO[id].label}</h3>
                  <p className="mt-0.5 text-[0.9375rem] opacity-80">{TAGLINE[id]}</p>
                  <p className="m-0 mt-7">
                    {id === "free" ? (
                      <span className="font-display text-[3.5rem] font-extrabold leading-none tracking-[-0.04em]">Free</span>
                    ) : (
                      <>
                        <span className="font-mono text-[clamp(2.75rem,4.2vw,3.5rem)] font-semibold leading-none tracking-[-0.05em] tabular-nums">{formatSum(PLAN_INFO[id].monthlyPriceUZS)}</span>
                        <span className="mt-2 block text-[0.8125rem] font-semibold opacity-80">UZS / month</span>
                      </>
                    )}
                  </p>
                  <p className="m-0 mt-3 text-sm font-semibold [&_span]:text-current">{priceLine(id)}</p>
                  <ul className="m-0 mt-6 mb-8 flex list-none flex-col gap-2.5 p-0 text-[0.9375rem]">
                    {FEATURES[id].map((f) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 size-4 shrink-0" strokeWidth={3} aria-hidden="true" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {!lifetime && (
                    <div className="mt-auto">
                      {planButton(
                        id,
                        "default",
                        cn(
                          "h-[52px] w-full rounded-xl border-0 text-base font-bold disabled:opacity-60",
                          lead
                            ? "bg-[var(--lime)] text-[#14132b] hover:bg-[var(--lime-hover)]"
                            : "bg-[var(--text-primary)] text-[var(--bg-card)] hover:opacity-90",
                        ),
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <p className="mt-5 max-w-[72ch] text-xs leading-relaxed text-[var(--text-secondary)]">
            Price per analysis is the monthly price divided by the analyses in the plan. Savings compare with Basic and assume you use the whole month. Payments are final; see <Link to="/terms" className="font-semibold underline underline-offset-2">Terms</Link>.
          </p>

          {/* The month first: mark the days, read the plan that covers them */}
          <section id="planner" aria-labelledby="planner-title" className="mt-16 scroll-mt-24 sm:mt-24">
            <h2 id="planner-title" className="font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-[var(--text-primary)]">
              Not sure which plan fits? Plan your writing month
            </h2>
            <p className="mt-2 max-w-[52ch] text-[1.0625rem] leading-relaxed text-[var(--text-secondary)]">
              Mark the days you&rsquo;ll write an essay in the next four weeks. The plan that covers them is shown beside the calendar and marked <strong className="font-semibold text-[var(--text-primary)]">Fits your month</strong> in the plans above.
            </p>
            <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-10">

            {/* The study month */}
            <section aria-labelledby="study-title" className="rounded-[20px] bg-tint p-5 sm:p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 id="study-title" className="font-display text-[1.375rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">Your next 4 weeks</h3>
                <p className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">{spanTitle(span)}</p>
              </div>

              <div role="group" aria-label="Writing patterns" className="mt-4 flex flex-wrap items-center gap-2">
                {PRESETS.map((preset) => {
                  const on = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => mark(presetDays(span, preset.weekdays))}
                      className={cn(
                        "h-9 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-tint)]",
                        on
                          ? "bg-[var(--accent)] text-[var(--accent-foreground)] shadow-[inset_0_0_0_1.5px_var(--ink-blue)]"
                          : "bg-[var(--bg-card)] text-[var(--text-secondary)] shadow-[inset_0_0_0_1px_var(--border-color)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                {selected.size > 0 && (
                  <button
                    type="button"
                    onClick={() => mark(new Set())}
                    className="ml-auto h-8 rounded-md px-2 text-[0.8125rem] font-medium text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--text-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="mt-6">
                <StudyCalendar span={span} selected={selected} onChange={mark} />
              </div>
              <p className="mt-4 text-xs text-[var(--text-secondary)]">
                Tap a day to mark it. With a mouse, drag across days to mark several at once.
              </p>
              {/* On phones the plan sits below the calendar, so the count and the
                  plan it lands on stay pinned to the bottom of the screen while the
                  calendar is in view, beside the chat button rather than under it. */}
              <div className="sticky bottom-0 -mx-5 -mb-5 mt-1 rounded-b-[20px] bg-[linear-gradient(to_bottom,transparent,var(--bg-tint)_20px)] px-5 pt-5 pb-[30px] sm:-mx-8 sm:-mb-8 sm:px-8 lg:hidden">
                <a
                  href="#month-plan"
                  className="mr-14 flex min-h-11 items-center justify-between gap-3 rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-2 text-sm text-[var(--text-primary)] no-underline shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-mono font-semibold tabular-nums">{rec.count}</span> {rec.count === 1 ? "essay" : "essays"}
                    {rec.plan ? <>: <span className="font-semibold">{recLabel}</span></> : ": mark a day"}
                  </span>
                  {rec.plan && <span className="shrink-0 text-xs font-medium text-[var(--ink-blue)]">See the plan</span>}
                </a>
              </div>
            </section>

            {/* What covers it: the result, on the brand field */}
            <aside id="month-plan" aria-label="The plan for your month" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
              <div className="flex flex-col rounded-[20px] bg-brand-600 p-6 text-white sm:p-9 dark:bg-brand-700">
                <p aria-live="polite" className="m-0">
                  <span className="font-mono text-[clamp(3.75rem,7vw,5.25rem)] font-semibold leading-none tracking-[-0.05em] tabular-nums">
                    {rec.count}
                  </span>
                  <span className="ml-3 text-lg font-medium text-white/85">
                    {rec.count === 1 ? "essay" : "essays"} in 4 weeks
                  </span>
                </p>
                <h3 className="mt-6 font-display text-[clamp(1.5rem,2.6vw,2.125rem)] font-extrabold leading-[1.1] tracking-[-0.03em] text-balance">{summary}</h3>

                <div className="mt-7">
                  <CapacityScale plan={rec.plan} over={rec.over} />
                </div>

                {rec.plan ? (
                  <div key={rec.plan} className="plan-sheet-in mt-8">
                    <p className="m-0 text-base text-white/85">
                      {rec.plan === "free" ? TAGLINE.free : `${recLabel}: ${TAGLINE[rec.plan].charAt(0).toLowerCase()}${TAGLINE[rec.plan].slice(1)}`}
                    </p>
                    <p className="m-0 mt-3">
                      {rec.plan === "free" ? (
                        <span className="font-display text-[2.75rem] font-extrabold leading-none tracking-[-0.03em]">Free</span>
                      ) : (
                        <>
                          <span className="font-mono text-[clamp(2.25rem,4vw,2.75rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums">
                            {formatSum(PLAN_INFO[rec.plan].monthlyPriceUZS)}
                          </span>
                          <span className="ml-2 text-sm font-medium text-white/85">UZS / month</span>
                        </>
                      )}
                    </p>
                    <p className="m-0 mt-2 text-sm text-white/85 [&_span]:text-[var(--lime)]">{priceLine(rec.plan)}</p>

                    <div className="mt-6">
                      {lifetime ? (
                        <p className="m-0 flex items-center gap-2 rounded-xl bg-white/15 px-3.5 py-3 text-sm">
                          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
                          You&rsquo;re on Lifetime: every month is covered.
                        </p>
                      ) : (
                        planButton(rec.plan, "default", "h-[52px] w-full rounded-xl border-0 bg-[var(--lime)] text-base font-bold text-[#14132b] hover:bg-[var(--lime-hover)] disabled:bg-white/20 disabled:text-white")
                      )}
                    </div>

                    {rec.exact && !lifetime && ownCustom !== rec.exact.analyses && (
                      <button
                        type="button"
                        onClick={() => setPaymentTarget({ kind: "custom", analyses: rec.exact!.analyses, price: rec.exact!.price })}
                        className="mt-3 w-full rounded-md text-center text-xs text-white/80 underline-offset-4 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        Or exactly {rec.exact.analyses} analyses for {formatUZS(rec.exact.price)} a month (Customizable)
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="m-0 mt-8 text-base text-white/85">The plan that fits appears here once you mark a day.</p>
                )}
              </div>
            </aside>
            </div>
          </section>


          {/* Customizable and report packs */}
          <div className="mt-14 grid gap-12 border-t border-[var(--border-color)] pt-10 md:grid-cols-2 md:gap-16">
            <section aria-labelledby="custom-title">
              <h2 id="custom-title" className="font-display text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">Customizable</h2>
              <p className="mt-1.5 max-w-[44ch] text-base text-[var(--text-secondary)]">
                {ownCustom ? `You're on ${ownCustom} analyses a month.` : "Pick the exact number you need."}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                <label htmlFor="custom-analyses" className="text-[var(--text-primary)]">AI analyses a month</label>
                <select
                  id="custom-analyses"
                  name="custom-analyses"
                  value={customAnalyses}
                  onChange={(e) => setCustomAnalyses(Number(e.target.value))}
                  className="h-10 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3 font-mono text-sm tabular-nums text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  {CUSTOM_PLAN_PRICES.map(({ analyses }) => (
                    <option key={analyses} value={analyses}>{analyses}</option>
                  ))}
                </select>
                <span className="text-xs text-[var(--text-secondary)]">
                  {customPerAnalysisText(customPrice, customAnalyses)} UZS per analysis
                </span>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-color)] pt-5">
                <p className="m-0">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{formatSum(customPrice)}</span>
                  <span className="ml-1.5 text-xs text-[var(--text-secondary)]">UZS / month</span>
                </p>
                {!lifetime && (
                  ownCustom === customAnalyses ? (
                    <Button variant="outline" className="h-11 rounded-xl px-6" disabled>Your current plan</Button>
                  ) : (
                    <Button variant="outline" className="h-11 rounded-xl px-6" onClick={openCustomPayment}>Get Customizable</Button>
                  )
                )}
              </div>
            </section>

            <section aria-labelledby="packs-title">
              <h2 id="packs-title" className="font-display text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">Just need a few reports?</h2>
              <p className="mt-1.5 max-w-[48ch] text-base text-[var(--text-secondary)]">
                Buy reports once and use them whenever you like. They never expire and nothing renews. Each one is a full report, the same as on a plan.
              </p>
              <ul className="m-0 mt-5 list-none p-0">
                {REPORT_PACKS.map((pack) => (
                  <li key={pack.analyses} className="flex items-center justify-between gap-4 border-t border-[var(--border-color)] py-4 first:mt-0">
                    <div className="min-w-0">
                      <p className="m-0 text-base font-bold text-[var(--text-primary)]">{pack.analyses} reports</p>
                      <p className="m-0 mt-0.5 text-xs text-[var(--text-secondary)]">
                        <span className="font-mono tabular-nums">{formatSum(pack.priceUZS)}</span> UZS · {formatSum(pack.priceUZS / pack.analyses)} per report
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      className="h-11 shrink-0 rounded-xl px-5"
                      onClick={() => setPaymentTarget({ kind: "pack", analyses: pack.analyses, price: pack.priceUZS })}
                    >
                      Buy {pack.analyses}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Balance */}
          {user && (
            <section
              aria-labelledby="balance-title"
              className="mt-14 grid gap-5 border-t border-[var(--border-color)] pt-10 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:items-end md:gap-10"
            >
              <div>
                <h2 id="balance-title" className="font-display text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">Account balance</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Used for pay-per-use features like Human Check.</p>
                <p className="m-0 mt-4 font-mono text-[1.875rem] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                  {formatSum(balance)}
                  <span className="ml-1.5 font-sans text-sm font-medium text-[var(--text-secondary)]">UZS</span>
                </p>
              </div>
              <form
                onSubmit={(e) => { e.preventDefault(); openBalanceTopUp(); }}
                className="min-w-0"
              >
                <label htmlFor="top-up-amount" className="text-sm font-medium text-[var(--text-primary)]">Top up</label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="top-up-amount"
                    autoComplete="off"
                    name="top-up-amount"
                    type="number"
                    inputMode="numeric"
                    min={MIN_TOPUP_UZS}
                    step="1000"
                    aria-describedby="top-up-hint"
                    aria-invalid={topUpTooLow}
                    placeholder={`e.g. ${formatSum(100000)}…`}
                    value={topUpAmount}
                    onChange={(e) => setTopUpAmount(e.target.value)}
                    className={cn(
                      "h-10 min-w-0 flex-1 rounded-md border bg-[var(--bg-card)] px-3 font-mono text-sm tabular-nums text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      topUpTooLow ? "border-red-400 dark:border-red-500" : "border-[var(--border-color)]",
                    )}
                  />
                  <Button type="submit" variant="outline" disabled={!topUpAmount || topUpValue < MIN_TOPUP_UZS}>
                    Top up
                  </Button>
                </div>
                <p id="top-up-hint" className={cn("mt-1.5 text-xs", topUpTooLow ? "text-red-600 dark:text-red-400" : "text-[var(--text-secondary)]")}>
                  The minimum is {formatUZS(MIN_TOPUP_UZS)}.
                </p>
              </form>
            </section>
          )}

          {user && <PromoCodeForm discount={discount} onUsed={refreshProfile} />}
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
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [won, setWon] = useState<PromoResult | null>(null);

  const apply = async () => {
    if (!user || !code.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<PromoResult> & { error?: string };
      if (!res.ok) {
        setMessage({ ok: false, text: data.error ?? "The code could not be used just now. Please try again." });
      } else {
        setWon(data as PromoResult);
        setCode("");
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
        await onUsed();
      }
    } catch {
      setMessage({ ok: false, text: "Could not reach the server. Check your connection and try again." });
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
    <section
      aria-labelledby="promo-title"
      className="mt-14 grid gap-5 border-t border-[var(--border-color)] pt-10 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:items-start md:gap-10"
    >
      <div>
        <h2 id="promo-title" className="font-display text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">Promo code</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Got a code from WriteReady? Enter it here.</p>
        {discount && (
          <p className="m-0 mt-4 flex max-w-[44ch] items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            <TicketPercent size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>
              <span className="font-semibold">{discount.percent}% off</span> your next plan or pack, from code{" "}
              <span className="font-mono font-semibold">{discount.code}</span>.
            </span>
          </p>
        )}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); apply(); }} className="min-w-0">
        <label htmlFor="promo-code" className="text-sm font-medium text-[var(--text-primary)]">Code</label>
        <div className="mt-1.5 flex gap-2">
          <input
            id="promo-code"
            name="promo-code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={24}
            placeholder="e.g. WRK7P2QX…"
            aria-describedby={message ? "promo-message" : undefined}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="h-10 min-w-0 flex-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-3 font-mono text-sm uppercase tracking-wide text-[var(--text-primary)] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          />
          <Button type="submit" variant="outline" loading={busy} disabled={!code.trim()}>Apply</Button>
        </div>
        <p
          id="promo-message"
          role="status"
          className={cn("mt-1.5 min-h-[1.25rem] text-xs", message?.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}
        >
          {message?.text ?? ""}
        </p>
      </form>
    </section>
    </>
  );
}
