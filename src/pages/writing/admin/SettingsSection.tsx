import { useEffect, useState } from "react";
import {
  getFeatureFlag,
  getHumanCheckPlatformFee,
  getHumanCheckPrice,
  setFeatureFlag,
  setHumanCheckPlatformFee,
  setHumanCheckPrice,
} from "@/hooks/useFeatureFlag";
import { MaintenanceControl } from "@/components/admin/MaintenanceControl";
import { ScoreTestControl } from "@/components/admin/ScoreTestControl";
import { SiteStatsControl } from "@/components/admin/SiteStatsControl";
import { SeasonVibeControl } from "@/components/admin/SeasonVibeControl";
import { adminDb as db } from "@/firebase/adminConfig";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Field, Notice, Switch } from "@/components/staff/parts";
import { LinkButton, SectionHeading, SettingCard, SettingRow } from "@/components/staff/kit";
import { uzs } from "./format";
import { logAdminAction } from "./adminLog";

export function SettingsSection() {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [price, setPrice] = useState("");
  const [fee, setFee] = useState("");
  const [savedPrice, setSavedPrice] = useState(0);
  const [savedFee, setSavedFee] = useState(0);
  const [saving, setSaving] = useState<"price" | "fee" | null>(null);
  const [editingPrices, setEditingPrices] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [flag, p, f] = await Promise.all([getFeatureFlag("humanCheck", db), getHumanCheckPrice(db), getHumanCheckPlatformFee(db)]);
        setEnabled(flag);
        setPrice(String(p));
        setFee(String(f));
        setSavedPrice(p);
        setSavedFee(f);
      } catch (e) {
        console.error(e);
        setNotice({ tone: "error", text: "Could not load the Human Check settings." });
      }
      setLoading(false);
    })();
  }, []);

  const toggle = async (next: boolean) => {
    setEnabled(next);
    try {
      await setFeatureFlag("humanCheck", next, db);
      await logAdminAction(db, { kind: "settings", summary: `Human Check turned ${next ? "on" : "off"} for students` });
    } catch (e) {
      console.error(e);
      setEnabled(!next);
      setNotice({ tone: "error", text: "Could not change Human Check. Try again." });
    }
  };

  const savePrice = async () => {
    const n = Number(price);
    if (!n || n <= 0) { setNotice({ tone: "error", text: "The price must be more than 0." }); return; }
    if (n <= savedFee) { setNotice({ tone: "error", text: `The price must be higher than your fee (${uzs(savedFee)}), or teachers would earn nothing.` }); return; }
    setSaving("price");
    setNotice(null);
    try {
      await setHumanCheckPrice(n, db);
      await logAdminAction(db, { kind: "settings", summary: `Human Check price ${uzs(savedPrice)} → ${uzs(n)}` });
      setSavedPrice(n);
      setNotice({ tone: "success", text: `Price saved: ${uzs(n)} per review.` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not save the price. Try again." });
    }
    setSaving(null);
  };

  const saveFee = async () => {
    const n = Number(fee);
    if (Number.isNaN(n) || n < 0) { setNotice({ tone: "error", text: "The fee cannot be negative." }); return; }
    if (n >= savedPrice) { setNotice({ tone: "error", text: `The fee must be lower than the price (${uzs(savedPrice)}), or teachers would earn nothing.` }); return; }
    setSaving("fee");
    setNotice(null);
    try {
      await setHumanCheckPlatformFee(n, db);
      await logAdminAction(db, { kind: "settings", summary: `Human Check fee ${uzs(savedFee)} → ${uzs(n)}` });
      setSavedFee(n);
      setNotice({ tone: "success", text: `Platform fee saved: ${uzs(n)} per review.` });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not save the fee. Try again." });
    }
    setSaving(null);
  };

  const teacherGets = Math.max(0, (Number(price) || 0) - (Number(fee) || 0));

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-4 py-7 min-[900px]:p-7">
      <div>
        <h1 className="font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em]">Settings</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Site-wide switches. Changes apply to every visitor right away.</p>
      </div>

      <div className="flex max-w-[820px] flex-col gap-7">
        <div>
          <SectionHeading>Features</SectionHeading>
          <SettingCard>
            <ScoreTestControl />
            <SeasonVibeControl />
            <div>
              <SettingRow
                title="Human Check"
                description="Students pay from their balance for a teacher review. Turn on once you have active teachers."
                meta={
                  loading ? "Checking the current setting…" : (
                    <>
                      {uzs(savedPrice)} per review · your fee {uzs(savedFee).replace(" UZS", "")} · teacher earns{" "}
                      <b className="font-medium text-[var(--text-primary)]">{uzs(Math.max(0, savedPrice - savedFee)).replace(" UZS", "")}</b> ·{" "}
                      <LinkButton onClick={() => setEditingPrices((v) => !v)}>{editingPrices ? "Close" : "Edit prices"}</LinkButton>
                    </>
                  )
                }
                control={<Switch checked={enabled} onChange={toggle} disabled={loading} label="Show Human Check to students" />}
              />
              {(editingPrices || notice) && (
                <div className="grid gap-4 border-t border-[var(--ad-divider)] bg-[var(--ad-surface)] px-5 py-4 sm:grid-cols-2">
                  {editingPrices && (
                    <>
                      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); savePrice(); }}>
                        <Field label="Price per review (UZS)" htmlFor="hc-price" hint="Taken from the student's balance." className="flex-1">
                          <Input name="hc-price" autoComplete="off" id="hc-price" type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} disabled={loading} className="font-mono" />
                        </Field>
                        <Button type="submit" variant="outline" loading={saving === "price"} disabled={loading || Number(price) === savedPrice} className="mb-5">Save</Button>
                      </form>
                      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); saveFee(); }}>
                        <Field label="Your fee per review (UZS)" htmlFor="hc-fee" hint="You keep this part of each checked review." className="flex-1">
                          <Input name="hc-fee" autoComplete="off" id="hc-fee" type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} disabled={loading} className="font-mono" />
                        </Field>
                        <Button type="submit" variant="outline" loading={saving === "fee"} disabled={loading || fee === "" || Number(fee) === savedFee} className="mb-5">Save</Button>
                      </form>
                      <p className="text-[13px] text-[var(--text-secondary)] sm:col-span-2">
                        With these numbers a teacher earns <span className="font-mono font-medium tabular-nums text-[var(--text-primary)]">{uzs(teacherGets)}</span> per review.
                      </p>
                    </>
                  )}
                  {notice && <Notice tone={notice.tone} className="sm:col-span-2">{notice.text}</Notice>}
                </div>
              )}
            </div>
          </SettingCard>
        </div>

        <div>
          <SectionHeading>Home page numbers</SectionHeading>
          <SiteStatsControl />
        </div>

        <div>
          <SectionHeading danger>Danger zone</SectionHeading>
          <SettingCard danger>
            <MaintenanceControl />
          </SettingCard>
        </div>
      </div>
    </div>
  );
}
