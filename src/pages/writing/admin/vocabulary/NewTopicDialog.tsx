import { useEffect, useState, type FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/staff/parts";
import type { Topic } from "@shared/vocab/model";
import { useVocabApi } from "./api";
import { TINTS } from "./draft";
import { Code, Labeled, TextInput } from "./ui";

/** Same rule as the server (api/_lib/vocab/parse.ts slugify). */
const slugify = (name: string) =>
  name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");

/**
 * "+ New topic". A topic's id is its slug and never changes (students'
 * progress is kept under it), so it is asked for here, once, before the
 * editor opens. Made from the name unless the admin types one.
 */
export function NewTopicDialog({ open, onOpenChange, nextOrder, onCreated }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nextOrder: number;
  onCreated: (topic: Topic) => void;
}) {
  const api = useVocabApi();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName("");
    setSlug("");
    setSlugTouched(false);
    setError("");
  }, [open]);

  const shownSlug = slugTouched ? slug : slugify(name);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Give the topic a name.");
    setBusy(true);
    setError("");
    try {
      const topic = await api.createTopic({
        name: name.trim(),
        slug: shownSlug,
        order: nextOrder,
        tint: TINTS[(nextOrder - 1) % TINTS.length],
      });
      onOpenChange(false);
      onCreated(topic);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>New topic</DialogTitle>
            <DialogDescription>It starts as a draft. Students see it only after you publish it.</DialogDescription>
          </DialogHeader>
          <Labeled label="Topic name">
            <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Work & Careers" maxLength={60} />
          </Labeled>
          <Labeled
            label="Slug"
            hint={<>Used in the address and to keep students’ progress, so it cannot change later. Only <Code>a–z</Code>, <Code>0–9</Code> and <Code>-</Code>.</>}
          >
            <TextInput
              value={shownSlug}
              onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }}
              className="font-mono"
              maxLength={60}
              spellCheck={false}
            />
          </Labeled>
          {error && <Notice tone="error">{error}</Notice>}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" loading={busy} disabled={!name.trim() || !shownSlug}>Create topic</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
