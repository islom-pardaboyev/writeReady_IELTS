import { useId, type CSSProperties } from "react";
import { RadioGroup } from "radix-ui";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import type { Theme } from "@/contexts/themeContextDef";
import { ACCENTS, setAccent, setCalm, useAccent, useCalm, type AccentId } from "@/lib/appearance";
import { SegmentedControl } from "./SegmentedControl";

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/**
 * Light or dark, and the accent colour, as two label-and-control rows (the top
 * of My Account's Preferences card). Both apply at once, so the page itself is
 * the preview.
 */
export function AppearanceFields() {
  const { theme, setTheme } = useTheme();
  const accent = useAccent();
  const calm = useCalm();
  const id = useId();
  const current = ACCENTS.find((a) => a.id === accent) ?? ACCENTS[0];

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

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-t border-[var(--border-color)] py-3.5">
        <div className="min-w-0">
          <p id={`${id}-calm`} className="text-sm font-medium text-[var(--text-primary)]">
            Calm colors
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            Softer, muted colors if bright ones tire your eyes.
          </p>
        </div>
        <SegmentedControl<"off" | "on">
          labelledBy={`${id}-calm`}
          value={calm ? "on" : "off"}
          onChange={(v) => setCalm(v === "on")}
          options={[
            { value: "off", label: "Off" },
            { value: "on", label: "On" },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-t border-[var(--border-color)] pt-3.5">
        <div className="min-w-0">
          <p id={`${id}-accent`} className="text-sm font-medium text-[var(--text-primary)]">
            Accent color
          </p>
          <p id={`${id}-accent-hint`} className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {calm ? "Calm colors are on, so the accent is paused." : `${current.label}. Colors buttons, links and highlights.`}
          </p>
        </div>
        <RadioGroup.Root
          value={accent}
          onValueChange={(v) => setAccent(v as AccentId)}
          aria-labelledby={`${id}-accent`}
          aria-describedby={`${id}-accent-hint`}
          orientation="horizontal"
          disabled={calm}
          // 10px gaps keep all six in one row on a 375px phone.
          className={`flex shrink-0 flex-wrap gap-2.5 px-1 py-1 ${calm ? "opacity-40" : ""}`}
        >
          {ACCENTS.map((a) => (
            <RadioGroup.Item
              key={a.id}
              value={a.id}
              aria-label={a.label}
              title={a.label}
              style={{ "--sw": a.swatch, "--sw-dark": a.swatchDark } as CSSProperties}
              className={[
                "grid size-9 shrink-0 place-items-center rounded-full bg-[var(--sw)] dark:bg-[var(--sw-dark)]",
                "transition-shadow duration-150 motion-reduce:transition-none",
                // The chosen swatch wears a ring of its own colour, set off by
                // a gap of card colour; the focus outline sits outside both.
                "data-[state=checked]:shadow-[0_0_0_2px_var(--bg-card),0_0_0_4px_var(--sw)]",
                "dark:data-[state=checked]:shadow-[0_0_0_2px_var(--bg-card),0_0_0_4px_var(--sw-dark)]",
                "data-[state=unchecked]:hover:shadow-[0_0_0_2px_var(--bg-card),0_0_0_4px_var(--border-strong)]",
                "focus-visible:outline-offset-[6px]",
              ].join(" ")}
            >
              <RadioGroup.Indicator className="grid place-items-center">
                <Check aria-hidden="true" strokeWidth={3} className="size-4 text-[var(--primary-foreground)]" />
              </RadioGroup.Indicator>
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      </div>
    </div>
  );
}
