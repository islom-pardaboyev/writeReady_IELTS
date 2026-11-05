import { useEffect, useRef, useState } from "react";
import { Monitor, Moon, Smartphone, Sun, X } from "lucide-react";
import { ArticleBody, type ArticleFields } from "@/components/blog/ArticleBody";
import { cn } from "@/lib/utils";

/**
 * Preview of a post, shown over the editor: the reader's page (the same
 * ArticleBody the blog uses) from the text as it is now, saved or not, on a
 * desktop or a phone width, in the light or the dark theme. Nothing is saved
 * and the links do nothing.
 */
export function BlogPreview({ post, onClose }: { post: ArticleFields; onClose: () => void }) {
  const [phone, setPhone] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const seg = (on: boolean) =>
    cn(
      "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
      on ? "bg-[var(--accent)] text-[var(--accent-foreground)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
    );

  return (
    <div role="dialog" aria-modal="true" aria-label="Post preview" className="fixed inset-0 z-[1000] flex flex-col bg-black/60 p-3 sm:p-6">
      <div className="mx-auto flex min-h-0 w-full max-w-[1100px] flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-[var(--shadow-lg)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border-color)] px-4 py-3">
          <div className="mr-auto min-w-0">
            <p className="m-0 text-sm font-bold text-[var(--text-primary)]">Preview</p>
            <p className="m-0 text-xs text-[var(--text-secondary)]">How a reader sees this post. Nothing is saved.</p>
          </div>
          <div role="group" aria-label="Screen size" className="flex gap-1">
            <button type="button" aria-pressed={!phone} onClick={() => setPhone(false)} className={seg(!phone)}><Monitor className="size-4" aria-hidden="true" /> Desktop</button>
            <button type="button" aria-pressed={phone} onClick={() => setPhone(true)} className={seg(phone)}><Smartphone className="size-4" aria-hidden="true" /> Phone</button>
          </div>
          <div role="group" aria-label="Theme" className="flex gap-1">
            <button type="button" aria-pressed={!dark} onClick={() => setDark(false)} className={seg(!dark)}><Sun className="size-4" aria-hidden="true" /> Light</button>
            <button type="button" aria-pressed={dark} onClick={() => setDark(true)} className={seg(dark)}><Moon className="size-4" aria-hidden="true" /> Dark</button>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="inline-flex size-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {/* The reader's page: its own theme, on its own background */}
        <div className={cn("min-h-0 flex-1 overflow-y-auto bg-slate-200 p-3 sm:p-6", dark && "dark !bg-neutral-900")}>
          <div
            className={cn(
              "mx-auto overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-base)] text-[var(--text-primary)]",
              phone ? "w-[390px] max-w-full" : "w-full",
            )}
          >
            <div className="mx-auto max-w-[680px] px-4 py-10">
              <ArticleBody post={post} preview />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
