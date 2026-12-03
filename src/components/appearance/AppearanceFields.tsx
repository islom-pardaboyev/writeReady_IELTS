import { useId } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import type { Theme } from "@/contexts/themeContextDef";
import { SegmentedControl } from "./SegmentedControl";

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/**
 * Light, dark or system, as a label-and-control row (the top of My Account's
 * Preferences card). It applies at once, so the page itself is the preview.
 */
export function AppearanceFields() {
  const { theme, setTheme } = useTheme();
  const id = useId();

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 pb-3.5">
        <p id={`${id}-theme`} className="text-sm font-medium text-[var(--text-primary)]">
          Theme
        </p>
        <SegmentedControl<Theme>
          labelledBy={`${id}-theme`}
          value={theme}
          onChange={setTheme}
          options={THEMES.map(({ value, label, icon: Icon }) => ({
            value,
            label: (
              <>
                <Icon aria-hidden="true" />
                {label}
              </>
            ),
          }))}
        />
      </div>
    </div>
  );
}
