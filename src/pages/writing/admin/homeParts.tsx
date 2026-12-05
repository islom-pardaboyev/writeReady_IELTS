// Small pieces the Overview's cards share.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]", className)}>{children}</section>;
}

export function CardHead({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="font-display text-base font-extrabold tracking-[-0.01em]">{title}</h2>
        {sub && <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export const linkClass = "text-[13px] text-[var(--ink-blue)] hover:underline focus-visible:underline focus-visible:outline-none";

export function Skeleton({ rows, height = "h-9" }: { rows: number; height?: string }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 p-4">
      {Array.from({ length: rows }, (_, i) => <div key={i} className={cn(height, "animate-pulse rounded-lg bg-[var(--bg-subtle)] motion-reduce:animate-none")} />)}
    </div>
  );
}
