import { ArrowLeft } from 'lucide-react';

/** The top of a Mini App tool screen (band calculator, level test): a back arrow and the tool's name. */
export function ToolHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="-ml-2 flex size-10 items-center justify-center rounded-full text-[var(--ma-text)] transition-colors active:bg-[var(--ma-raised)] focus-ring-ma"
      >
        <ArrowLeft className="size-5" aria-hidden />
      </button>
      <h1 className="text-[20px] font-bold text-[var(--ma-text)]">{title}</h1>
    </div>
  );
}
