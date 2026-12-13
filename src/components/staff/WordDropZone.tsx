import { useEffect, useState, type DragEvent } from "react";
import { Loader2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

// The file is stored inside the review's Firestore document, which holds 1 MB
// with the essay; base64 makes the file a third larger.
const MAX_BYTES = 700_000;

/** Why a file cannot be sent as feedback, or null for a Word file that can. */
export async function wordFileProblem(file: File): Promise<string | null> {
  const ext = /\.(docx?)$/i.exec(file.name)?.[1].toLowerCase();
  const onlyWord = `“${file.name}” is not a Word file. Send a .doc or .docx file.`;
  if (!ext) return onlyWord;
  if (file.size > MAX_BYTES) return `“${file.name}” is too big (${Math.ceil(file.size / 1000)} KB). The limit is 700 KB: remove or shrink pictures in it and try again.`;
  // A renamed PDF or picture has the right name and the wrong first bytes.
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const magic = ext === "docx" ? [0x50, 0x4b, 0x03, 0x04] : [0xd0, 0xcf, 0x11, 0xe0];
  return magic.every((b, i) => head[i] === b) ? null : onlyWord;
}

interface WordDropZoneProps {
  onFile: (file: File) => void;
  onError: (message: string) => void;
  busy: boolean;
  disabled?: boolean;
  label: string;
}

/** Drop a Word file here and it is sent; a click opens the file window instead. */
export function WordDropZone({ onFile, onError, busy, disabled, label }: WordDropZoneProps) {
  const [over, setOver] = useState(false);

  // A file that misses the box would otherwise be opened by the browser,
  // which leaves the portal.
  useEffect(() => {
    const stop = (e: globalThis.DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  const take = (files: FileList | null) => {
    if (disabled || !files?.length) return;
    if (files.length > 1) return onError("Drop one file at a time: each essay gets its own feedback file.");
    onFile(files[0]);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files);
  };

  return (
    <label
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={onDrop}
      className={cn(
        "flex min-h-[132px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]",
        over ? "border-[var(--ring)] bg-[var(--bg-subtle)]" : "border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]",
        disabled && "pointer-events-none opacity-60",
      )}
    >
      <input
        type="file"
        accept=".doc,.docx"
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
      {busy
        ? <Loader2 size={22} className="animate-spin text-[var(--text-secondary)] motion-reduce:animate-none" aria-hidden="true" />
        : <Upload size={22} className="text-[var(--text-secondary)]" aria-hidden="true" />}
      <span className="text-sm font-semibold text-[var(--text-primary)]">{busy ? "Uploading…" : over ? "Drop to send" : label}</span>
      <span className="text-xs text-[var(--text-secondary)]">or click to choose · Word only (.doc, .docx), up to 700 KB</span>
    </label>
  );
}
