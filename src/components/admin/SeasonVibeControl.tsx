import { Figure } from "@/components/ui/Reveal";
import { useEffect, useState } from "react";
import { adminDb } from "@/firebase/adminConfig";
import { getMaintenanceStatus, setSeasonVibe, type SeasonVibe } from "@/hooks/useFeatureFlag";
import { Notice } from "@/components/staff/parts";
import { Segmented, SettingRow } from "@/components/staff/kit";

const OPTIONS: { value: SeasonVibe; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "autumn", label: "Autumn" },
  { value: "winter", label: "Winter" },
];

/**
 * Admin -> Settings -> Season decoration. One choice for the whole site:
 * nothing, falling leaves or falling snow. Stored as `seasonVibe` on
 * config/featureFlags; visitors get it with the maintenance status
 * (api/maintenance.ts) and SeasonEffect draws it.
 */
export function SeasonVibeControl() {
  const [vibe, setVibe] = useState<SeasonVibe | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getMaintenanceStatus({ fresh: true, strict: true })
      .then((s) => setVibe(s.seasonVibe ?? "off"))
      .catch(() => setError("Could not read the current season. Reload the page to try again."));
  }, []);

  const choose = async (next: SeasonVibe) => {
    const before = vibe;
    setVibe(next);
    setSaving(true);
    setError("");
    try {
      await setSeasonVibe(next, adminDb);
    } catch (e) {
      console.error(e);
      setVibe(before);
      setError("Could not change it. Try again.");
    }
    setSaving(false);
  };

  return (
    <div>
      <SettingRow
        title="Season decoration"
        description={
          <>
            Shown on every page except writing modes. Preview with{" "}
            <code className="rounded bg-[var(--ad-row)] px-1 py-px font-mono text-xs">?preview=winter</code>
          </>
        }
        meta={vibe === null && !error ? <Figure loading>{null}</Figure> : "Visitors see a change the next time they open the site. Never shown to visitors whose device asks for less motion."}
        // Locked until the current setting is known, so it is never changed blind.
        control={<Segmented<SeasonVibe> label="Season decoration" value={vibe ?? "off"} onChange={choose} disabled={vibe === null || saving} options={OPTIONS} />}
      />
      {error && (
        <div className="border-t border-[var(--ad-divider)] px-5 py-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </div>
  );
}
