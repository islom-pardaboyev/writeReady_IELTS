import { MaintenanceControl } from "@/components/admin/MaintenanceControl";
import { ScoreTestControl } from "@/components/admin/ScoreTestControl";
import { SiteStatsControl } from "@/components/admin/SiteStatsControl";
import { SeasonVibeControl } from "@/components/admin/SeasonVibeControl";
import { SectionHeading, SettingCard } from "@/components/staff/kit";

export function SettingsSection() {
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
