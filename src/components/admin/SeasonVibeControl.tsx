import { useEffect, useState } from "react";
import { Ban, Leaf, Snowflake } from "lucide-react";
import { adminDb } from "@/firebase/adminConfig";
import { getMaintenanceStatus, setSeasonVibe, type SeasonVibe } from "@/hooks/useFeatureFlag";
import { SegmentedControl } from "@/components/appearance/SegmentedControl";
import { Notice } from "@/components/staff/parts";

const OPTIONS: { value: SeasonVibe; label: string; icon: typeof Leaf }[] = [
  { value: "off", label: "Off", icon: Ban },
  { value: "autumn", label: "Autumn", icon: Leaf },
  { value: "winter", label: "Winter", icon: Snowflake },
];

const SAYS: Record<SeasonVibe, string> = {
  off: "Off: no decoration anywhere.",
  autumn: "Autumn mode: leaves fall gently across the site.",
  winter: "Winter mode: snow falls gently across the site.",
};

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
    <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
      <header className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
            {vibe === "winter" ? <Snowflake size={18} aria-hidden="true" /> : <Leaf size={18} aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <h2 id="season-vibe-title" className="text-sm font-semibold text-[var(--text-primary)]">Season decoration</h2>
            <p id="season-vibe-desc" className="mt-0.5 max-w-[62ch] text-sm text-[var(--text-secondary)]">
              {vibe === null ? "Checking the current setting…" : SAYS[vibe]}{" "}
              Shown on every page except the four writing modes, and never to visitors whose device asks for less motion.
              Visitors see a change the next time they open the site. To look first, add{" "}
              <code className="font-mono text-xs">?preview=autumn</code> or <code className="font-mono text-xs">?preview=winter</code>{" "}
              to the site's address.
            </p>
          </div>
        </div>
        {/* Locked until the current setting is known, so it is never changed blind. */}
        <SegmentedControl<SeasonVibe>
          labelledBy="season-vibe-title"
          describedBy="season-vibe-desc"
          value={vibe ?? "off"}
          onChange={choose}
          disabled={vibe === null || saving}
          className="w-full sm:w-[300px]"
          options={OPTIONS.map(({ value, label, icon: Icon }) => ({
            value,
            label: (
              <>
                <Icon aria-hidden="true" />
                {label}
              </>
            ),
          }))}
        />
      </header>
      {error && (
        <div className="border-t border-[var(--border-color)] px-5 py-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </section>
  );
}
