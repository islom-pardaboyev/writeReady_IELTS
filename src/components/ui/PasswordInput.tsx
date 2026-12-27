import * as React from "react"
import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { cn } from "@/lib/utils"

interface PasswordInputProps extends Omit<React.ComponentProps<"input">, "type"> {
  /** Told when the eye button shows or hides the password. */
  onShowChange?: (shown: boolean) => void
}

function PasswordInput({ className, onShowChange, ...props }: PasswordInputProps) {
  const [show, setShow] = useState(false)

  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        data-slot="password-input"
        className={cn(
          "flex h-10 w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 pr-10 text-sm text-[var(--text-primary)] ring-offset-background placeholder:text-[var(--text-secondary)] focus-ring-exam focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50",
          className,
          // Last, so a field style with its own padding still leaves room for the eye button.
          "pr-11"
        )}
        {...props}
      />
      <button
        type="button"
        onClick={() => { setShow(!show); onShowChange?.(!show) }}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex size-8 items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-ring-exam"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  )
}

export { PasswordInput }
