import { MaintenanceControl } from "@/components/admin/MaintenanceControl";
import { ScoreTestControl } from "@/components/admin/ScoreTestControl";
import { SiteStatsControl } from "@/components/admin/SiteStatsControl";
import { SeasonVibeControl } from "@/components/admin/SeasonVibeControl";
import { SectionHeading, SettingCard } from "@/components/staff/kit";

export function SettingsSection() {
  return (
    <div className="admin-page">
      <div>
        <h1 className="admin-title">Settings</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Site-wide switches. Changes apply to every visitor right away.</p>
      </div>

      <div className="flex max-w-[820px] flex-col gap-7">
        <div>
          <SectionHeading>Features</SectionHeading>
          <SettingCard>
            <ScoreTestControl />
            <SeasonVibeControl />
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
