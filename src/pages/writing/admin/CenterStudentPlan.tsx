import { useRevealAfterLoading } from "@/hooks/useRevealAfterLoading";
import { useCallback, useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { Notice, RowSkeletons } from "@/components/staff/parts";
import { PLAN_INFO } from "@/lib/plans";
import { setCenterStudentTier } from "@/lib/centerStudent";
import { CENTER_PLAN_IDS, centerPlanOf, seatPlansOf, type CenterPlanId, type SeatPlans } from "@/lib/centerPricing";
import { daysUntil, formatDate } from "./format";
import type { UserRow } from "./types";

/**
 * The plan of a learning-center student, in the admin's Users panel.
 *
 * A center student's plan is not a month the admin grants: it is one of the
 * places their center bought, held until the center's contract ends. So the
 * choices here are the center's own plans, each with its free places, and a
 * change goes through api/center-student.ts (setTier), which keeps the
 * student's record, their profile and the center's seat count in step. The
 * ordinary "switch plan for a month" would have broken all three: the center's
 * next save would have put the old plan back.
 */

interface Info {
  centerName: string;
  expiresAt: string;
  seatPlans: SeatPlans;
  used: SeatPlans;
  /** The plan the student's record in the center's list holds, or null when it has no record. */
  recorded: CenterPlanId | null;
}

interface Props {
  user: UserRow;
  /** Called with the new plan once it is saved, so the panel's row shows it at once. */
  onChanged: (tier: CenterPlanId) => void;
  /** Gives the student a lifetime plan of their own. They keep their place in the center. */
  onLifetime: () => void;
  busy: boolean;
}

export function CenterStudentPlan({ user, onChanged, onLifetime, busy }: Props) {
  const centerId = user.centerId ?? "";
  const [info, setInfo] = useState<Info | "missing" | "failed" | null>(null);
  const [choice, setChoice] = useState<CenterPlanId | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!centerId) { setInfo("missing"); return; }
    setInfo(null);
    try {
      const [centerSnap, records] = await Promise.all([
        getDoc(doc(db, "learningCenters", centerId)),
        getDocs(collection(db, "learningCenters", centerId, "students")),
      ]);
      if (!centerSnap.exists()) { setInfo("missing"); return; }
      const c = centerSnap.data();
      const used: SeatPlans = { basic: 0, standard: 0, premium: 0 };
      let recorded: CenterPlanId | null = null;
      records.docs.forEach((r) => {
        const data = r.data();
        // Records from before plans per student sit on the center's plan.
        const tier = centerPlanOf(data.plan ?? c.plan);
        used[tier]++;
        const recUid = typeof data.uid === "string" && data.uid ? data.uid : r.id;
        if (recUid === user.id) recorded = tier;
      });
      setInfo({
        centerName: typeof c.name === "string" ? c.name : "their center",
        expiresAt: typeof c.expiresAt === "string" ? c.expiresAt : "",
        seatPlans: seatPlansOf({ seatPlans: c.seatPlans, plan: c.plan, studentLimit: c.studentLimit }),
        used,
        recorded,
      });
    } catch (e) {
      console.error(e);
      setInfo("failed");
    }
  }, [centerId, user.id]);

  useEffect(() => {
    setChoice(null);
    setNotice(null);
    void load();
  }, [load]);

  const sweep = useRevealAfterLoading(info === null);

  if (info === null) return <RowSkeletons rows={2} />;
  if (info === "failed") {
    return (
      <Notice tone="error">
        Could not load this student's center.{" "}
        <button type="button" onClick={() => void load()} className="font-semibold underline underline-offset-2">Try again</button>
      </Notice>
    );
  }
  if (info === "missing") {
    return (
      <Notice tone="warning">
        This account names a learning center that no longer exists, so there are no places to move it between. Its plan stays as it is.
      </Notice>
    );
  }

  // What the student holds now: their record's plan, else the plan on their profile.
  const current: CenterPlanId = info.recorded ?? centerPlanOf(user.plan);
  const lifetime = user.plan === "forever" || user.subscription === "forever";
  const ended = (daysUntil(info.expiresAt) ?? 0) < 0 && !!info.expiresAt;
  const free = (id: CenterPlanId) => info.seatPlans[id] - info.used[id] + (id === current && info.recorded ? 1 : 0);
  const bought = CENTER_PLAN_IDS.filter((id) => info.seatPlans[id] > 0);
  const target = choice ?? current;
  const changed = choice !== null && choice !== current;

  const save = async () => {
    if (!choice) return;
    setSaving(true);
    setNotice(null);
    const r = await setCenterStudentTier(centerId, user.id, choice);
    if (r.ok) {
      onChanged(choice);
      setNotice({ tone: "success", text: `Now on the ${PLAN_INFO[choice].label} plan${info.expiresAt ? ` until ${formatDate(info.expiresAt)}` : ""}. It takes effect at once.` });
      setChoice(null);
      await load();
    } else {
      setNotice({ tone: "error", text: r.error });
    }
    setSaving(false);
  };

  return (
    <div className={sweep || undefined}>
      <p className="text-sm text-[var(--text-secondary)]">
        Belongs to <span className="font-medium text-[var(--text-primary)]">{info.centerName}</span>
        {info.expiresAt && <>, contract until {formatDate(info.expiresAt)}</>}. Their plan is one of the places the center bought.
      </p>

      {lifetime && (
        <Notice tone="info" className="mt-3">
          This student has a lifetime plan of their own, so the plan below only decides which of the center's places they take.
        </Notice>
      )}
      {ended && !lifetime && (
        <Notice tone="warning" className="mt-3">
          The center's contract ended on {formatDate(info.expiresAt)}, so this student is on the free plan until the contract is extended in Learning centers.
        </Notice>
      )}
      {info.recorded === null && (
        <Notice tone="warning" className="mt-3">
          This student is not in the center's list. Saving a plan adds them to it and takes a place.
        </Notice>
      )}

      {bought.length === 0 ? (
        <Notice tone="warning" className="mt-3">This center has no places on any plan. Add places in Learning centers first.</Notice>
      ) : (
        <>
          <div role="radiogroup" aria-label="Center plan" className="mt-4 grid gap-2 sm:grid-cols-3">
            {bought.map((id) => {
              const isCurrent = id === current;
              const left = free(id);
              const full = !isCurrent && left <= 0;
              const chosen = target === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  disabled={busy || saving || full}
                  onClick={() => setChoice(isCurrent ? null : id)}
                  className={
                    "rounded-lg border px-3.5 py-3 text-left transition-colors focus-ring disabled:cursor-not-allowed disabled:opacity-50 " +
                    (chosen
                      ? "border-[var(--ink-blue)] bg-[var(--accent)]"
                      : "border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]")
                  }
                >
                  <span className="block text-sm font-semibold text-[var(--text-primary)]">{PLAN_INFO[id].label}</span>
                  <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">{PLAN_INFO[id].monthlyAnalyses} reports a month</span>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    {isCurrent ? "Current plan" : full ? "No free place" : `${left} free of ${info.seatPlans[id]}`}
                  </span>
                </button>
              );
            })}
          </div>
          {bought.some((id) => id !== current && free(id) <= 0) && (
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              A plan with no free place needs more places first: add them to the center in Learning centers, then come back.
            </p>
          )}
          {changed && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button onClick={() => void save()} loading={saving} disabled={busy}>
                Move to {PLAN_INFO[choice!].label}
              </Button>
              <Button variant="ghost" onClick={() => setChoice(null)} disabled={saving}>Cancel</Button>
              <p className="w-full text-xs text-[var(--text-secondary)]">
                Reports already written this month still count. The end date stays the center's.
              </p>
            </div>
          )}
        </>
      )}

      {notice && <Notice tone={notice.tone} className="mt-4">{notice.text}</Notice>}

      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--border-color)] pt-4">
        {!lifetime && (
          <Button variant="outline" size="sm" onClick={onLifetime} disabled={busy || saving}>Grant lifetime access</Button>
        )}
        <p className="text-xs text-[var(--text-secondary)]">
          To put this student on Free or move them to another center, remove them from {info.centerName} in Learning centers.
        </p>
      </div>
    </div>
  );
}

