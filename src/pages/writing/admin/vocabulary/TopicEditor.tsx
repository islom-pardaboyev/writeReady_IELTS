import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { ImagePlus, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { LoadError, Notice } from "@/components/staff/parts";
import { useConfirm } from "@/hooks/useConfirm";
import { coverIdOf, makeCover, removeCover, uploadCover } from "@/lib/blogImage";
import type { Article } from "@shared/vocab/article";
import { LEVELS, PUBLISH_MINIMUMS } from "@shared/vocab/model";
import { timeAgo } from "../format";
import { useVocabApi, type ItemKind } from "./api";
import { draftOf, pendingChanges, saveDraft, type Draft, type TopicFields } from "./draft";
import { TopicThumb } from "./TopicList";
import { WordsTab } from "./WordsTab";
import { ArticleTab } from "./ArticleTab";
import { AbcTab } from "./AbcTab";
import { StoriesTab } from "./StoriesTab";
import { ExamTab } from "./ExamTab";
import { Card, CardTitle, DeleteLink, Labeled, Select, TextInput } from "./ui";
import { NumberInput } from "@/components/ui/number-input";

type TabId = ItemKind | "article";

const TABS: { id: TabId; label: string }[] = [
  { id: "words", label: "Words" },
  { id: "article", label: "Article" },
  { id: "abc", label: "ABC questions" },
  { id: "stories", label: "Stories" },
  { id: "exam", label: "Exam questions" },
];

const CHECKLIST: { kind: ItemKind; label: string }[] = [
  { kind: "words", label: `At least ${PUBLISH_MINIMUMS.words} words` },
  { kind: "abc", label: `At least ${PUBLISH_MINIMUMS.abc} ABC questions` },
  { kind: "stories", label: `At least ${PUBLISH_MINIMUMS.stories} story` },
  { kind: "exam", label: `At least ${PUBLISH_MINIMUMS.exam} exam question` },
];

/** "B2–C1" is shown with spaces, as in the design. */
const levelLabel = (l: string) => l.replace("–", " – ");

/** Draft and base are kept as one value, so a save step updates both at once. */
interface Copies { base: Draft; draft: Draft }

export function TopicEditor({ topicId }: { topicId: string }) {
  const api = useVocabApi();
  const navigate = useNavigate();
  const { confirm, dialog } = useConfirm();
  const [copies, setCopies] = useState<Copies | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("words");
  // The article is saved on its own (Save article in its tab), so it has its own saved and edited copies.
  const [article, setArticle] = useState<{ saved: Article | null; draft: Article | null }>({ saved: null, draft: null });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // While the server is saving or deleting, nothing on the page can be changed or pressed twice.
  const busy = saving || deleting;

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const full = await api.getTopic(topicId);
      const d = draftOf(full);
      setCopies({ base: d, draft: d });
      setArticle({ saved: full.article, draft: full.article });
      setUpdatedAt(full.topic.updated_at);
    } catch (e) {
      setFailed((e as Error).message);
    }
  }, [api, topicId]);
  useEffect(() => { void load(); }, [load]);

  // "Saved 2 min ago" moves on by itself.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const pending = copies ? pendingChanges(copies.draft, copies.base) : 0;
  const articleDirty = JSON.stringify(article.draft) !== JSON.stringify(article.saved);

  // Closing the tab or reloading with unsaved changes asks first.
  useEffect(() => {
    if (!pending && !articleDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending, articleDirty]);

  const setDraft = useCallback((fn: (d: Draft) => Draft) => {
    setCopies((c) => (c ? { ...c, draft: fn(c.draft) } : c));
    setNotice(null);
  }, []);
  const setTopic = <K extends keyof TopicFields>(key: K, value: TopicFields[K]) =>
    setDraft((d) => ({ ...d, topic: { ...d.topic, [key]: value } }));

  const backToList = async () => {
    if ((pending || articleDirty) && !(await confirm("Your changes to this topic are not saved yet. Leave without saving?", { title: "Leave this topic?", confirmLabel: "Leave", destructive: true }))) return;
    navigate("/admin/vocabulary");
  };

  const save = async () => {
    if (!copies || busy) return;
    setSaving(true);
    setNotice(null);
    const oldCover = copies.base.topic.cover_image_url;
    try {
      const topic = await saveDraft(api, topicId, copies, (p) => setCopies(p));
      if (topic) setUpdatedAt(topic.updated_at);
      else setUpdatedAt(new Date().toISOString());
      // An uploaded cover that was replaced or removed is no longer used anywhere.
      const oldId = coverIdOf(oldCover ?? undefined);
      if (oldId && topic && topic.cover_image_url !== oldCover) void removeCover(oldId);
      setNotice({ tone: "success", text: "Saved." });
    } catch (e) {
      setNotice({ tone: "error", text: `Not everything was saved: ${(e as Error).message} What was saved before this stays saved; fix it and press Save changes again.` });
    } finally {
      setSaving(false);
    }
  };

  // Ctrl/Cmd+S saves, while this editor is the section on screen (hidden sections stay mounted).
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && rootRef.current?.offsetParent) {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const deleteTopic = async () => {
    if (!copies) return;
    const ok = await confirm(
      `“${copies.base.topic.name}” and everything in it (${copies.base.words.length} words, ${copies.base.abc.length} ABC questions, ${copies.base.stories.length} stories, ${copies.base.exam.length} exam questions) will be deleted. This cannot be undone.`,
      { title: "Delete this topic?", confirmLabel: "Delete topic", destructive: true },
    );
    if (!ok) return;
    setDeleting(true);
    try {
      await api.deleteTopic(topicId);
      const coverId = coverIdOf(copies.base.topic.cover_image_url ?? undefined);
      if (coverId) void removeCover(coverId);
      navigate("/admin/vocabulary", { replace: true });
    } catch (e) {
      setNotice({ tone: "error", text: `The topic was not deleted: ${(e as Error).message}` });
      setDeleting(false);
    }
  };

  const chooseCover = async (file: File) => {
    setCoverBusy(true);
    try {
      const cover = await makeCover(file);
      const { url } = await uploadCover(cover.dataUrl);
      setTopic("cover_image_url", url);
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setCoverBusy(false);
    }
  };

  const counts = useMemo(() => (copies ? {
    words: copies.draft.words.length, abc: copies.draft.abc.length, stories: copies.draft.stories.length, exam: copies.draft.exam.length,
  } : null), [copies]);

  if (failed) {
    return (
      <div className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:px-11">
        <Breadcrumb name={topicId} onBack={() => navigate("/admin/vocabulary")} />
        <LoadError what="this topic" onRetry={load} className="mt-6" />
        <p className="text-center text-sm text-[var(--text-secondary)]">{failed}</p>
      </div>
    );
  }
  if (!copies || !counts) {
    return (
      <div className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:px-11" aria-busy="true">
        <div className="h-4 w-40 animate-pulse rounded bg-[var(--bg-subtle)] motion-reduce:animate-none" />
        <div className="mt-3 h-9 w-72 animate-pulse rounded bg-[var(--bg-subtle)] motion-reduce:animate-none" />
        <div className="mt-6 grid grid-cols-[320px_minmax(0,1fr)] gap-5">
          <div className="h-[520px] animate-pulse rounded-[20px] bg-[var(--bg-subtle)] motion-reduce:animate-none" />
          <div className="h-[520px] animate-pulse rounded-[20px] bg-[var(--bg-subtle)] motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  const { draft } = copies;
  const t = draft.topic;
  const published = t.status === "published";
  const ready = CHECKLIST.filter((c) => counts[c.kind] >= PUBLISH_MINIMUMS[c.kind]).length;

  return (
    <div ref={rootRef} className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:px-11">
      {dialog}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <Breadcrumb name={t.name || "Untitled"} onBack={backToList} />
          <h1 className="truncate font-display text-[2.125rem] font-extrabold leading-tight tracking-[-0.02em] text-[var(--text-primary)]">{t.name || "Untitled"}</h1>
        </div>
        <div className="flex items-center gap-2.5">
          <span className={cn("text-[13px]", pending ? "font-semibold text-amber-700 dark:text-amber-300" : "text-[var(--text-secondary)]")} aria-live="polite">
            {deleting ? "Deleting topic…" : saving ? "Saving…" : pending ? `Unsaved changes (${pending})` : updatedAt ? `Saved ${timeAgo(updatedAt)}` : "Saved"}
          </span>
          <Button
            variant="outline"
            onClick={() => setTopic("status", published ? "draft" : "published")}
            disabled={busy}
            aria-pressed={published}
            title={published ? "Students see this topic. Click to make it a draft (then Save changes)." : "Only you see this topic. Click to publish it (then Save changes)."}
          >
            <span aria-hidden="true" className={cn("size-2 rounded-full", published ? "bg-emerald-600" : "bg-[var(--border-strong)]")} />
            {published ? "Published" : "Draft"}
          </Button>
          <Button onClick={save} loading={saving} disabled={!pending || deleting}>{saving ? "Saving…" : "Save changes"}</Button>
        </div>
      </div>

      {notice && <Notice tone={notice.tone} className="mb-4">{notice.text}</Notice>}

      <div
        className={cn("grid grid-cols-[320px_minmax(0,1fr)] items-start gap-5 transition-opacity", busy && "pointer-events-none opacity-60")}
        inert={busy || undefined}
        aria-busy={busy || undefined}
      >
        <div className="sticky top-5 flex flex-col gap-4">
          <Card className="gap-4 p-5">
            <CardTitle>Topic details</CardTitle>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-[var(--text-primary)]">Cover image</span>
              <label
                className={cn(
                  "group relative flex h-[150px] cursor-pointer items-center justify-center overflow-hidden rounded-[14px]",
                  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[var(--bg-card)]",
                  coverBusy && "pointer-events-none opacity-70",
                )}
              >
                <TopicThumb topic={t} className="absolute inset-0 rounded-[14px]" />
                <span className={cn(
                  "relative flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-[#14132b]",
                  t.cover_image_url ? "bg-white/85 opacity-0 transition-opacity group-hover:opacity-100 group-has-[:focus-visible]:opacity-100" : "bg-white/60",
                )}>
                  {coverBusy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ImagePlus size={16} aria-hidden="true" />}
                  {coverBusy ? "Uploading…" : t.cover_image_url ? "Replace image" : "Drop topic image (16:9)"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={coverBusy}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void chooseCover(f); e.target.value = ""; }}
                />
              </label>
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                <span>Used on the topic card and page header.</span>
                {t.cover_image_url && <DeleteLink label="Remove" onClick={() => setTopic("cover_image_url", null)} />}
              </div>
            </div>
            <Labeled label="Topic name">
              <TextInput value={t.name} onChange={(e) => setTopic("name", e.target.value)} maxLength={60} />
            </Labeled>
            <Labeled label="Short description">
              <TextInput value={t.description} onChange={(e) => setTopic("description", e.target.value)} maxLength={160} placeholder="e.g. Climate, pollution and resources" />
            </Labeled>
            <div className="grid grid-cols-2 gap-2.5">
              <Labeled label="Level">
                <Select value={t.level} onChange={(e) => setTopic("level", e.target.value as TopicFields["level"])}>
                  {LEVELS.map((l) => <option key={l} value={l}>{levelLabel(l)}</option>)}
                </Select>
              </Labeled>
              <Labeled label="Order">
                <NumberInput
                  component={TextInput}
                  min={0}
                  max={9999}
                  value={t.order}
                  onValueChange={(n) => setTopic("order", Math.min(9999, n ?? 0))}
                />
              </Labeled>
            </div>
            <div className="border-t border-[var(--border-color)] pt-3 text-xs text-[var(--text-secondary)]">
              Slug <code className="font-mono text-[var(--text-primary)]">{topicId}</code> · <DeleteLink label="Delete topic" onClick={deleteTopic} busy={deleting} busyLabel="Deleting topic…" />
            </div>
          </Card>

          <Card className="gap-3 p-5">
            <CardTitle action={<span className="text-xs font-bold text-[var(--text-secondary)]">{ready}/{CHECKLIST.length}</span>}>Ready to publish</CardTitle>
            <ul className="flex flex-col gap-3">
              {CHECKLIST.map((c) => {
                const n = counts[c.kind];
                const min = PUBLISH_MINIMUMS[c.kind];
                const ok = n >= min;
                return (
                  <li key={c.kind} className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={cn("flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white", ok ? "bg-emerald-600" : "bg-[var(--border-color)]")}
                    >
                      {ok ? "✓" : ""}
                    </span>
                    <span className="flex-1 text-sm text-[var(--text-primary)]">{c.label}<span className="sr-only">{ok ? " (done)" : " (not yet)"}</span></span>
                    <span className="font-mono text-xs font-semibold text-[var(--text-secondary)]">{n}/{min}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div role="tablist" aria-label="Topic content" className="flex max-w-full gap-1 self-start overflow-x-auto rounded-[14px] bg-[var(--border-color)] p-1">
            {TABS.map((x) => {
              const active = tab === x.id;
              return (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(x.id)}
                  className={cn(
                    "flex items-center gap-2 whitespace-nowrap rounded-[10px] px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                    active ? "bg-[var(--bg-card)] font-bold text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,.08)]" : "font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {x.label}
                  <span className="font-mono text-[11px] font-semibold text-[var(--text-secondary)]">{x.id === "article" ? (article.saved ? "✓" : "–") : counts[x.id]}</span>
                </button>
              );
            })}
          </div>

          <div role="tabpanel" aria-label={TABS.find((x) => x.id === tab)?.label}>
            {tab === "words" && <WordsTab draft={draft} setDraft={setDraft} confirm={confirm} />}
            {tab === "article" && (
              <ArticleTab
                topicId={topicId}
                words={draft.words.map((w) => w.word)}
                saved={article.saved}
                draft={article.draft}
                setDraft={(a) => setArticle((x) => ({ ...x, draft: a }))}
                onSaved={(a) => setArticle({ saved: a, draft: a })}
                confirm={confirm}
              />
            )}
            {tab === "abc" && <AbcTab draft={draft} setDraft={setDraft} confirm={confirm} />}
            {tab === "stories" && <StoriesTab draft={draft} setDraft={setDraft} confirm={confirm} />}
            {tab === "exam" && <ExamTab draft={draft} setDraft={setDraft} confirm={confirm} />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Breadcrumb({ name, onBack }: { name: string; onBack: () => void }) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 gap-1.5 text-sm text-[var(--text-secondary)]">
      <button type="button" onClick={onBack} className="rounded font-semibold text-[var(--ink-blue)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
        Vocabulary
      </button>
      <span aria-hidden="true">/</span>
      <span className="truncate">{name}</span>
    </nav>
  );
}

/** The panel's confirm dialog, handed to every tab. */
export type TopicEditorConfirm = ReturnType<typeof useConfirm>["confirm"];

/** What each tab gets: the draft, a way to change it, and the panel's confirm dialog. */
export interface TabProps {
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  confirm: TopicEditorConfirm;
}
