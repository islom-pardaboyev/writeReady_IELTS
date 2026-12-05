import { useState, useEffect } from "react"
import { ChevronLeft, Menu, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { SidebarContext, useSidebar } from "./sidebar-context"

export function SidebarProvider({
  children,
  defaultOpen = true,
}: {
  children: React.ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const [isMobile, setIsMobile] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const toggle = () => setOpen((v) => !v)

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)")
    setIsMobile(mq.matches)
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, [])

  return (
    <SidebarContext.Provider
      value={{ open, setOpen, toggle, isMobile, mobileOpen, setMobileOpen }}
    >
      {children}
    </SidebarContext.Provider>
  )
}

// ── Sidebar ───────────────────────────────────────────────────────────
export function Sidebar({
  children,
  className,
  variant = "dark",
}: {
  children: React.ReactNode
  className?: string
  variant?: "dark" | "light" | "ds"
}) {
  const { open, isMobile, mobileOpen, setMobileOpen } = useSidebar()

  const colors =
    variant === "dark"
      ? "bg-[var(--sidebar-bg-dark,#0f172a)]"
      : variant === "ds"
        ? "bg-ds-surface border-r border-ds-border text-ds-ink"
        : "bg-[var(--sidebar)] border-r border-[var(--sidebar-border)]"
  const hairlineStyle = {
    "--sidebar-hairline": variant === "dark" ? "rgba(255,255,255,0.1)" : "var(--sidebar-border)",
  } as React.CSSProperties

  if (isMobile) {
    return (
      <>
        {mobileOpen && (
          <button
            type="button"
            aria-label="Close sidebar"
            className="fixed inset-0 bg-black/40 z-30 border-none cursor-default"
            onClick={() => setMobileOpen(false)}
          />
        )}
        <aside
          style={hairlineStyle}
          className={cn(
            "flex flex-col fixed inset-y-0 left-0 z-40 h-screen w-[260px] shrink-0 overflow-hidden overscroll-contain transition-transform duration-300 ease-in-out motion-reduce:transition-none",
            colors,
            mobileOpen ? "translate-x-0" : "-translate-x-full",
            className
          )}
        >
          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
            className={cn(
              "absolute top-4 right-3 inline-flex items-center justify-center w-8 h-8 rounded-lg border-none cursor-pointer bg-transparent",
              variant === "dark" ? "text-white/60 hover:bg-white/10" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            )}
          >
            <X size={18} />
          </button>
          {children}
        </aside>
      </>
    )
  }

  return (
    <aside
      style={hairlineStyle}
      className={cn(
        "flex flex-col min-h-screen sticky top-0 z-40 h-screen shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out motion-reduce:transition-none",
        colors,
        open ? "w-[248px]" : "w-16",
        className
      )}
    >
      {children}
    </aside>
  )
}

// ── SidebarTrigger ────────────────────────────────────────────────────
export function SidebarTrigger({ className }: { className?: string }) {
  const { open, toggle, isMobile, mobileOpen, setMobileOpen } = useSidebar()

  if (isMobile) {
    return (
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className={cn(
          "inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors border-none cursor-pointer bg-transparent",
          className
        )}
        aria-label={mobileOpen ? "Close sidebar" : "Open sidebar"}
      >
        <Menu size={18} />
      </button>
    )
  }

  return (
    <button
      onClick={toggle}
      className={cn(
        "inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors border-none cursor-pointer bg-transparent",
        className
      )}
      aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
    >
      {open ? <ChevronLeft size={18} /> : <Menu size={18} />}
    </button>
  )
}

// ── SidebarInset ──────────────────────────────────────────────────────
export function SidebarInset({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex-1 min-w-0 flex flex-col overflow-y-auto", className)}>
      {children}
    </div>
  )
}
