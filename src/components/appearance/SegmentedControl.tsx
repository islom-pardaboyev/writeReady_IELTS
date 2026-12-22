import type { ReactNode } from "react";
import { RadioGroup } from "radix-ui";
import { cn } from "@/lib/utils";
import { useGlide } from "@/hooks/useMotion";

interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  /** What a screen reader says, when the visible label is only a glyph. */
  ariaLabel?: string;
  title?: string;
}

/**
 * A row of equal segments, one of which is chosen: a radio group underneath,
 * so Tab lands on the chosen segment and the arrow keys move the choice. The
 * chosen segment is raised, in the primary colour (the app redesign's segments).
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  labelledBy,
  describedBy,
  disabled,
  className,
}: {
  value: T;
  onChange: (next: T) => void;
  options: SegmentOption<T>[];
  labelledBy: string;
  describedBy?: string;
  disabled?: boolean;
  className?: string;
}) {
  const glide = useGlide<HTMLDivElement>();
  return (
    <RadioGroup.Root
      ref={glide}
      value={value}
      onValueChange={(v) => onChange(v as T)}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      orientation="horizontal"
      className={cn(
        "glide grid auto-cols-fr grid-flow-col gap-[4px] rounded-[10px] bg-ds-chip p-[3px] [--gl-bg:var(--ds-seg-on)] [--gl-shadow:var(--ds-shadow-seg)]",
        disabled && "opacity-60",
        className,
      )}
    >
      {options.map((o) => (
        <RadioGroup.Item
          key={o.value}
          value={o.value}
          aria-label={o.ariaLabel}
          title={o.title}
          className={cn(
            "inline-flex h-[32px] min-w-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] px-[12px] text-[13px] font-semibold",
            "text-ds-subtle transition-colors duration-150 motion-reduce:transition-none",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary",
            "data-[state=unchecked]:enabled:hover:text-ds-ink",
            "data-[state=checked]:bg-ds-seg-on data-[state=checked]:text-ds-primary-text data-[state=checked]:shadow-[var(--ds-shadow-seg)]",
            "disabled:cursor-not-allowed [&_svg]:size-4 [&_svg]:shrink-0",
          )}
        >
          {o.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
