import { useEffect, useId, useState } from "react";
import { ImagePlus, Send, X } from "lucide-react";
import { adminAuth } from "@/firebase/adminConfig";
import { useConfirm } from "@/hooks/useConfirm";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FileButton, Notice } from "@/components/staff/parts";
import { CAPTION_LIMIT, NAME_TAG, TEXT_LIMIT, postLength, postProblem } from "@shared/telegramText";
import { actorName } from "./adminLog";

/**
 * A Telegram message from the bot to one student (sendDirect in
 * api/_lib/broadcast.ts). Used on the user card, where `to` is their site
 * account, and in the bot's student list, where it is their Telegram id.
 * Sent straight away, with no test first: it reaches one person.
 */

export type DirectTo = { uid: string } | { telegramId: string };

interface Sent { name: string; announcementsOff: boolean }

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The request carries the picture as base64 (a third bigger), and Vercel takes 4.5 MB a request. */
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Could not read the picture."));
    reader.readAsDataURL(file);
  });

export function DirectMessageForm({ to, who, onSent }: { to: DirectTo; who: string; onSent?: () => void }) {
  const { confirm, dialog } = useConfirm();
  const id = useId();
  const [text, setText] = useState("");
  const [button, setButton] = useState({ text: "", url: "" });
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(null);

  const hasButton = Boolean(button.text.trim() || button.url.trim());
  const problem = postProblem({ text, button: hasButton ? button : null, hasPhoto: photo !== null });

  const choosePhoto = (file: File) => {
    if (!PHOTO_TYPES.includes(file.type)) return setNotice({ tone: "error", text: "Choose a JPG, PNG or WebP picture." });
    if (file.size > MAX_PHOTO_BYTES) return setNotice({ tone: "error", text: "The picture is over 3 MB. Choose a smaller one." });
    setNotice(null);
    setPhoto({ file, url: URL.createObjectURL(file) });
  };
  const length = postLength(text.trim());

  const send = async () => {
    if (problem) return;
    if (!(await confirm(`Send this message to ${who} on Telegram now? A sent message can't be taken back.`, { title: "Send message?", confirmLabel: "Send" }))) return;
    setBusy(true);
    setNotice(null);
    try {
      const idToken = await adminAuth.currentUser?.getIdToken();
      if (!idToken) throw new Error("Please sign in to the admin panel again.");
      const res = await fetch("/api/bot-broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          action: "direct", to, text, button: hasButton ? button : null, actor: actorName(),
          photo: photo ? { name: photo.file.name, type: photo.file.type, base64: await toBase64(photo.file) } : null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<Sent> & { error?: string };
      if (!res.ok) {
        setNotice({ tone: "error", text: data.error ?? `Something went wrong (${res.status}).` });
      } else {
        setText("");
        setButton({ text: "", url: "" });
        setPhoto(null);
        setNotice({
          tone: "success",
          text: `Sent to ${data.name || who}.${data.announcementsOff ? " They turned your posts off, but a message to them alone still reaches them." : ""}`,
        });
        onSent?.();
      }
    } catch (e) {
      setNotice({ tone: "error", text: e instanceof Error ? e.message : "Could not send. Try again." });
    }
    setBusy(false);
  };

  return (
    <>
    {dialog}
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <Field
        label="Message"
        htmlFor={`${id}-text`}
        hint={<>{length.toLocaleString("en-US")} of {(photo ? CAPTION_LIMIT : TEXT_LIMIT).toLocaleString("en-US")} characters{photo ? " (with a picture)" : ""}. <code className="font-mono">{NAME_TAG}</code> becomes their first name; <code className="font-mono">**bold**</code> and <code className="font-mono">_italic_</code> work.</>}
      >
        <Textarea
          id={`${id}-text`}
          name="direct-text"
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          placeholder={`Salom ${NAME_TAG}! …`}
        />
      </Field>
      <Field label="Picture" optional hint="JPG, PNG or WebP, up to 3 MB. It goes above the text, which can then be up to 1,024 characters.">
        <div className="flex flex-wrap items-center gap-3">
          {photo && (
            <img src={photo.url} alt="Chosen picture" width={96} height={54} className="h-[54px] w-24 rounded-md border border-[var(--border-color)] object-cover" />
          )}
          <FileButton accept={PHOTO_TYPES.join(",")} onFile={choosePhoto} disabled={busy}>
            <ImagePlus size={16} aria-hidden="true" />
            {photo ? "Change picture" : "Add picture"}
          </FileButton>
          {photo && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setPhoto(null)} disabled={busy}>
              <X aria-hidden="true" />
              Remove
            </Button>
          )}
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Button text" htmlFor={`${id}-btn`} optional>
          <Input id={`${id}-btn`} name="direct-button" autoComplete="off" value={button.text} onChange={(e) => setButton((b) => ({ ...b, text: e.target.value }))} disabled={busy} placeholder="Open Pricing…" />
        </Field>
        <Field label="Button link" htmlFor={`${id}-url`} optional>
          <Input id={`${id}-url`} name="direct-link" type="url" inputMode="url" autoComplete="off" spellCheck={false} value={button.url} onChange={(e) => setButton((b) => ({ ...b, url: e.target.value }))} disabled={busy} placeholder="https://www.writeready.uz/pricing…" />
        </Field>
      </div>
      {(text.trim() || hasButton || photo) && problem && <Notice tone="warning">{problem}</Notice>}
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div>
        <Button type="submit" loading={busy} disabled={problem !== null}>
          <Send aria-hidden="true" />
          Send on Telegram
        </Button>
      </div>
    </form>
    </>
  );
}
