import * as React from "react"
import { Slot as SlotPrimitive } from "radix-ui"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--btn-radius,0.75rem)] text-[length:var(--btn-fs,0.875rem)] font-semibold ring-offset-background transition-[color,background-color,border-color,opacity,box-shadow,transform] active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-[var(--ink-blue,#3b2fd0)] text-white dark:text-[var(--primary-foreground)] hover:opacity-90 hover:shadow-[0_8px_20px_-8px_color-mix(in_srgb,var(--ink-blue)_70%,transparent)]",
        primary: "bg-[var(--ink-blue,#3b2fd0)] text-white dark:text-[var(--primary-foreground)] hover:opacity-90 hover:shadow-[0_8px_20px_-8px_color-mix(in_srgb,var(--ink-blue)_70%,transparent)]",
        destructive: "bg-red-600 text-white hover:bg-red-700",
        dangerOutline: "border border-red-200 bg-[var(--bg-card)] text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40",
        danger: "bg-[var(--coral,#ef4444)] text-white hover:opacity-90",
        outline: "border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]",
        secondary: "bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-color)] hover:opacity-80",
        ghost: "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]",
        link: "text-[var(--ink-blue)] underline-offset-4 hover:underline",
        gold: "bg-[var(--gold,#F59E0B)] text-white hover:opacity-90",
      },
      size: {
        default: "h-[var(--btn-h,2.5rem)] px-[var(--btn-px,1rem)] py-2",
        sm: "h-[var(--btn-h-sm,2rem)] rounded-md px-3 text-xs",
        md: "px-5 py-2.5 text-sm",
        lg: "h-11 rounded-xl px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

interface ButtonProps
  extends React.ComponentProps<"button">,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  loading?: boolean
}

function Button({
  className,
  variant,
  size,
  asChild = false,
  loading,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? SlotPrimitive.Root : "button"
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      {...props}
    >
      {/* Slot takes exactly one element, so asChild gets no spinner slot. */}
      {asChild ? children : <>{loading ? <Spinner /> : null}{children}</>}
    </Comp>
  )
}

function Spinner() {
  return (
    <svg className="animate-spin w-3.5 h-3.5 motion-reduce:animate-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  )
}

export { Button }
