import * as React from "react"
import { cn } from "@/lib/utils"

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "rounded-[var(--radius-lg,1rem)] border border-[var(--border-color)] bg-[var(--bg-card)] shadow-[var(--shadow-sm,0_1px_3px_rgba(0,0,0,0.06))]",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("p-6 pt-0", className)} {...props} />
}

export { Card, CardContent }
