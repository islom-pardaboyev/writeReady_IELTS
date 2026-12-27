import wordsArt from "@/assets/people/words.svg";
import { Reveal, Figure } from "@/components/ui/Reveal";
import { foldAway } from '@/lib/foldAway';
import { useEffect, useMemo, useRef, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, query, updateDoc, where } from "firebase/firestore";
import { Archive, ArchiveRestore, FileText, ImagePlus, Loader2, Lock, LockOpen, Plus, Trash2, Upload } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import { compressChartFile, deleteTask1Chart, forgetTask1Chart, loadTask1Chart, saveTask1Chart } from "@/lib/task1Chart";
import { bumpPromptsVersion } from "@/lib/promptCache";

// Students keep the prompt list in their browser (src/lib/promptCache.ts);
// this tells their next visit to fetch it again. Failing it only delays the
// change for them, so it never fails the admin's save.
const markPromptsChanged = () =>
  bumpPromptsVersion(db).catch((e) => console.error("Could not mark the prompts as changed:", e));
import { isPdfSrc } from "@/lib/loadImageForPdf";
import { useConfirm } from "@/hooks/useConfirm";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ListDetail, ListPane, RowList, ListRow, DetailView, DetailHeader } from "@/components/staff/ListDetail";
import { EmptyState, Field, FileButton, LoadError, Notice, RowSkeletons, SearchField } from "@/components/staff/parts";
import type { SectionProps, SetState } from "./types";
import { Segmented, Tag } from "@/components/staff/kit";
import { isNewQuestion } from "@/lib/questionPool";
import { layoutTask2 } from "@shared/questionLayout";
import { sameKey } from "@shared/questionPoolRules";
import { applyActiveLimit, loadActiveLimit, recordRepeat, saveActiveLimit, setArchived, setLocked, type PoolFields } from "./promptPool";

export interface Prompt extends PoolFields { id: string; report: string; thumb?: string; /** Full chart, fetched when the prompt is opened. Not stored here. */ chart?: string }

// A chart may be uploaded as a PDF, which an <img> cannot render.
function ChartPreview({ src, className, pdfHeight }: { src: string; className: string; pdfHeight: string }) {
  if (isPdfSrc(src)) {
    return <object data={src} type="application/pdf" className={`w-full ${pdfHeight}`} aria-label="Task 1 chart" />;
  }
  return <img src={src} alt="Task 1 chart" width={1200} height={800} loading="lazy" decoding="async" className={className} />;
}

const COPY = {
  1: {
    title: "Task 1 prompts",
    singular: "Task 1 prompt",
    collection: "task1_reports",
    empty: "Add the first chart or diagram question for Task 1 practice.",
  },
  2: {
    title: "Task 2 prompts",
    singular: "Task 2 prompt",
    collection: "task2_reports",
    empty: "Add the first essay question for Task 2 practice.",
  },
} as const;

const dateText = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function PromptsSection({
  task,
  list,
  setList,
  loading,
  failed,
  reload,
  intent,
  clearIntent,
}: SectionProps & {
  task: 1 | 2;
  list: Prompt[];
  setList: SetState<Prompt[]>;
  loading: boolean;
  failed: boolean;
  reload: () => void;
}) {
  const copy = COPY[task];
  const hasImage = task === 1;
  const { confirm, dialog } = useConfirm();
  const searchRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftImage, setDraftImage] = useState("");
  const [draftThumb, setDraftThumb] = useState("");
  const [draftReport, setDraftReport] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [newImage, setNewImage] = useState("");
  const [newThumb, setNewThumb] = useState("");
  const [newReport, setNewReport] = useState("");
  const [adding, setAdding] = useState(false);
  const [newError, setNewError] = useState("");
  // Task 1 only: the pasted question was checked against the bank and is new, so the image can be added.
  const [checked, setChecked] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  // Active questions are the ones students get; archived ones stay for sample pages and old reports.
  const [view, setView] = useState<"active" | "archived">("active");
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState<number | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitDraft, setLimitDraft] = useState("");
  const [limitSaving, setLimitSaving] = useState(false);
  const [limitError, setLimitError] = useState("");

  useEffect(() => {
    loadActiveLimit(db).then(setLimit, () => setLimit(0));
  }, []);

  const activeCount = list.filter((p) => !p.archived).length;
  const archivedCount = list.length - activeCount;

  /** After a question joins the active pool, archive the oldest if a limit is set, and say so. */
  const keepToLimit = async (next: Prompt[]): Promise<string> => {
    const archivedIds = await applyActiveLimit(db, task, next, limit ?? undefined);
    if (archivedIds.length === 0) return "";
    setList((prev) => prev.map((p) => (archivedIds.includes(p.id) ? { ...p, archived: true } : p)));
    return ` The active limit is ${limit}, so the ${archivedIds.length === 1 ? "oldest question was" : `${archivedIds.length} oldest questions were`} archived.`;
  };

  const selected = list.find((p) => p.id === selectedId) ?? null;

  /** The question as it is saved: a Task 2 one with the statement and the question in separate paragraphs. */
  const wordingOf = (text: string) => (task === 2 ? layoutTask2(text) : text);

  // The list carries only thumbnails, so the full chart is fetched when a
  // prompt is opened and cached back onto the list entry. The token guards
  // against a slow fetch landing after the admin has moved on.
  const chartLoad = useRef(0);

  const select = (id: string | null) => {
    setSelectedId(id);
    setNotice(null);
    const p = list.find((x) => x.id === id);
    const known = p?.chart ?? "";
    setDraftImage(known);
    setDraftThumb(p?.thumb ?? "");
    setDraftReport(p?.report ?? "");
    if (!hasImage || !p || known) return;
    const token = ++chartLoad.current;
    loadTask1Chart(db, p).then((full) => {
      if (token !== chartLoad.current || !full) return;
      setList((prev) => prev.map((x) => (x.id === p.id ? { ...x, chart: full } : x)));
      // Leave it alone if the admin picked a new file while this was loading.
      setDraftImage((cur) => (cur === known ? full : cur));
    });
  };

  const startNew = () => {
    setSelectedId("new");
    setNewError("");
    setChecked(false);
  };

  const guard = async (next: () => void) => {
    if (dirty && !(await confirm("You changed this prompt but did not save. Discard the changes?", { title: "Discard changes?", confirmLabel: "Discard" }))) return;
    next();
  };

  useEffect(() => {
    if (!intent) return;
    if (intent.action === "new") startNew();
    if (intent.action === "search") searchRef.current?.focus();
    clearIntent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  const filtered = useMemo(
    () => list.filter((p) => (view === "archived") === !!p.archived && p.report.toLowerCase().includes(search.toLowerCase())),
    [list, search, view],
  );

  const dirty = !!selected && (draftReport !== selected.report || (hasImage && draftImage !== (selected.chart ?? "")));

  /** Adding a question that is already there: offer to record that it appeared again. */
  const markRepeat = async (id: string) => {
    const existing = list.find((p) => p.id === id)?.report ?? "";
    const shown = existing.length > 240 ? `${existing.slice(0, 240)}…` : existing;
    // Task 1: show the stored chart too, so the admin can tell it is the same one.
    const stored = hasImage ? list.find((p) => p.id === id) : undefined;
    const full = stored ? stored.chart || (await loadTask1Chart(db, stored).catch(() => "")) || stored.thumb || "" : "";
    const picture = full ? (
      <ChartPreview src={full} pdfHeight="h-72" className="max-h-72 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] object-contain" />
    ) : undefined;
    if (!(await confirm(`This question is already in the list${shown ? `:\n\n“${shown}”` : "."}\n\nMark it as appeared again today? Students get it as a recent question.`, { title: "Already in the list", confirmLabel: "Mark it", content: picture }))) return;
    const patch = await recordRepeat(db, task, id);
    const next = list.map((p) => (p.id === id ? { ...p, ...patch } : p));
    setList(next);
    setView("active");
    const limited = await keepToLimit(next).catch((e) => {
      console.error("Could not apply the active limit:", e);
      return "";
    });
    setNewImage("");
    setNewThumb("");
    setNewReport("");
    setChecked(false);
    const known = next.find((p) => p.id === id);
    setSelectedId(id);
    setDraftImage(known?.chart ?? "");
    setDraftThumb(known?.thumb ?? "");
    setDraftReport(known?.report ?? "");
    setNotice({ tone: "success", text: `Marked as appeared again.${limited}` });
    if (hasImage && known && !known.chart) {
      const full = await loadTask1Chart(db, known);
      if (full) {
        setList((prev) => prev.map((x) => (x.id === id ? { ...x, chart: full } : x)));
        setDraftImage(full);
      }
    }
  };

  const add = async () => {
    if (!newReport.trim()) {
      setNewError("Paste the question first.");
      return;
    }
    // Task 1: the question is checked first; only a new one asks for the image.
    const imageStep = hasImage && checked;
    if (imageStep && !newImage) {
      setNewError("Add the image of the chart or diagram.");
      return;
    }
    setAdding(true);
    setNewError("");
    const report = wordingOf(newReport.trim());
    try {
      if (!imageStep) {
        // The list catches a different spacing or punctuation, as the Telegram bot
        // does; the query catches one added since the list was loaded.
        const key = sameKey(report);
        const listed = key ? list.find((p) => sameKey(p.report) === key)?.id : undefined;
        const repeat = listed ?? (await getDocs(query(collection(db, copy.collection), where("report", "==", report)))).docs[0]?.id;
        if (repeat) {
          await markRepeat(repeat);
          return;
        }
        if (hasImage) {
          setChecked(true);
          return;
        }
      }
      const data = hasImage
        ? { thumb: newThumb, report, createdAt: new Date(), archived: false }
        : { report, createdAt: new Date(), archived: false };
      const ref = await addDoc(collection(db, copy.collection), data);
      if (hasImage) await saveTask1Chart(db, ref.id, newImage);
      await markPromptsChanged();
      const created: Prompt = hasImage
        ? { id: ref.id, chart: newImage, thumb: newThumb, report, createdAt: Date.now(), archived: false, written: 0 }
        : { id: ref.id, report, createdAt: Date.now(), archived: false, written: 0 };
      setList((p) => [created, ...p]);
      setView("active");
      const limited = await keepToLimit([created, ...list]).catch((e) => {
        console.error("Could not apply the active limit:", e);
        return "";
      });
      setNewImage("");
      setNewThumb("");
      setNewReport("");
      setChecked(false);
      setSelectedId(created.id);
      setDraftImage(created.chart ?? "");
      setDraftThumb(created.thumb ?? "");
      setDraftReport(created.report);
      setNotice({ tone: "success", text: `Prompt added. Students can get it from now on.${limited}` });
    } catch (e) {
      console.error(e);
      setNewError("Could not add the prompt. Try again.");
    } finally {
      setAdding(false);
    }
  };

  const save = async () => {
    if (!selected || !draftReport.trim() || (hasImage && !draftImage)) return;
    setSaving(true);
    setNotice(null);
    try {
      const chartChanged = hasImage && draftImage !== (selected.chart ?? "");
      const report = wordingOf(draftReport);
      const updates = hasImage ? { thumb: draftThumb, report } : { report };
      await updateDoc(doc(db, copy.collection, selected.id), updates);
      await markPromptsChanged();
      if (chartChanged) {
        await saveTask1Chart(db, selected.id, draftImage);
        forgetTask1Chart(selected.id);
      }
      const patch = hasImage ? { ...updates, chart: draftImage } : updates;
      setList((p) => p.map((t) => (t.id === selected.id ? { ...t, ...patch } : t)));
      setDraftReport(report);
      setNotice({ tone: "success", text: "Changes saved." });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not save the changes. Try again." });
    }
    setSaving(false);
  };

  const remove = async () => {
    if (!selected) return;
    if (!(await confirm(`Delete this ${copy.singular}? This cannot be undone. Sample answer pages and reports that use it lose their question. To only stop giving it to students, archive it instead.`, { title: "Delete prompt?", destructive: true, confirmLabel: "Delete" }))) return;
    await deleteDoc(doc(db, copy.collection, selected.id));
    await markPromptsChanged();
    if (hasImage) {
      await deleteTask1Chart(db, selected.id);
      forgetTask1Chart(selected.id);
    }
    await foldAway(selected.id);
    setList((p) => p.filter((t) => t.id !== selected.id));
    setSelectedId(null);
  };

  const toggleArchived = async () => {
    if (!selected) return;
    const archive = !selected.archived;
    setBusy(true);
    setNotice(null);
    try {
      const patch = await setArchived(db, task, selected.id, archive);
      const next = list.map((p) => (p.id === selected.id ? { ...p, ...patch } : p));
      setList(next);
      setView(archive ? "archived" : "active");
      const limited = archive ? "" : await keepToLimit(next);
      setNotice({
        tone: "success",
        text: archive
          ? "Archived. Students no longer get it; sample pages and old reports still show it."
          : `Back in the active list. Students get it again, shown as a new question for two weeks.${limited}`,
      });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not change it. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const toggleLocked = async () => {
    if (!selected) return;
    const lock = !selected.locked;
    setBusy(true);
    setNotice(null);
    try {
      await setLocked(db, task, selected.id, lock);
      setList((prev) => prev.map((p) => (p.id === selected.id ? { ...p, locked: lock } : p)));
      setNotice({ tone: "success", text: lock ? "Locked. The active limit never archives it." : "Unlocked. The active limit may archive it when it is among the oldest." });
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not change it. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const openLimit = () => {
    setLimitDraft(limit ? String(limit) : "");
    setLimitError("");
    setLimitOpen(true);
  };

  const saveLimit = async () => {
    const text = limitDraft.trim();
    const value = text === "" ? 0 : Number(text);
    if (!Number.isInteger(value) || value < 0 || (value > 0 && value < 20)) {
      setLimitError("Write a whole number of at least 20, or leave it empty for no limit.");
      return;
    }
    setLimitSaving(true);
    setLimitError("");
    try {
      await saveActiveLimit(db, value);
      setLimit(value);
      setLimitOpen(false);
      if (value > 0) {
        const extra = activeCount - value;
        if (extra > 0) {
          const ok = await confirm(
            `There are ${activeCount} active ${copy.title.toLowerCase()}. Archive the ${extra} oldest unlocked ones now? From now on, adding a question archives the oldest one.`,
            { title: "Archive the oldest now?", confirmLabel: `Archive ${extra}` },
          );
          if (ok) {
            const archivedIds = await applyActiveLimit(db, task, list, value);
            setList((prev) => prev.map((p) => (archivedIds.includes(p.id) ? { ...p, archived: true } : p)));
          }
        }
      }
    } catch (e) {
      console.error(e);
      setLimitError("Could not save the limit. Try again.");
    } finally {
      setLimitSaving(false);
    }
  };

  const uploadTo = async (file: File, set: (full: string, thumb: string) => void) => {
    setUploading(true);
    try {
      const { full, thumb } = await compressChartFile(file);
      set(full, thumb);
    } catch (e) {
      console.error(e);
      const text = e instanceof Error ? e.message : "Could not read that file. Try another one.";
      if (selectedId === "new") setNewError(text);
      else setNotice({ tone: "error", text });
    } finally {
      setUploading(false);
    }
  };

  const listPane = (
    <ListPane
      title={copy.title}
      count={activeCount}
      action={
        <Button size="sm" onClick={() => guard(startNew)}>
          <Plus aria-hidden="true" /> New
        </Button>
      }
      toolbar={
        <>
          <Segmented
            label="Which questions"
            size="sm"
            value={view}
            onChange={setView}
            className="self-start"
            options={[
              { value: "active", label: `Active ${activeCount}` },
              { value: "archived", label: `Archived ${archivedCount}` },
            ]}
          />
          <SearchField value={search} onChange={setSearch} placeholder="Search questions…" label={`Search ${copy.title}`} inputRef={searchRef} />
        </>
      }
      footer={
        <div className="flex items-center justify-between gap-3 text-[12.5px] text-[var(--text-secondary)]">
          <span>
            Active limit:{" "}
            <span className="font-medium text-[var(--text-primary)]"><Figure loading={limit === null}>{limit !== null && limit > 0 ? `${limit}, oldest archived first` : "Off"}</Figure></span>
          </span>
          <Button variant="ghost" size="sm" onClick={openLimit} disabled={limit === null}>Change</Button>
        </div>
      }
    >
      <Reveal loading={loading && list.length === 0}>{loading && list.length === 0 ? (
        <RowSkeletons />
      ) : failed && list.length === 0 ? (
        <LoadError what="the prompts" onRetry={reload} />
      ) : filtered.length === 0 ? (
        search ? (
          <EmptyState icon={FileText} title="No matching prompts" action={<Button variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button>}>
            Nothing contains “{search}”.
          </EmptyState>
        ) : view === "archived" ? (
          <EmptyState icon={Archive} title="Nothing archived">Archived questions stay here. Students do not get them, but sample pages and old reports still show them.</EmptyState>
        ) : (
          <EmptyState icon={FileText} title="No prompts yet">{copy.empty}</EmptyState>
        )
      ) : (
        <RowList label={copy.title}>
          {filtered.map((p) => (
            <ListRow key={p.id} foldId={p.id} selected={p.id === selectedId} onSelect={() => { if (p.id !== selectedId) guard(() => select(p.id)); }}>
              {hasImage && (
                p.thumb ? (
                  <img src={p.thumb} alt="" width={56} height={40} loading="lazy" decoding="async" className="h-10 w-14 shrink-0 rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] object-cover" />
                ) : (
                  <span className="h-10 w-14 shrink-0 rounded-md bg-[var(--bg-subtle)]" />
                )
              )}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm text-[var(--text-primary)]">{p.report}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--ad-faint)]">
                  {!p.archived && isNewQuestion(p) && <Tag tone="plan">New</Tag>}
                  {p.locked && (
                    <span className="inline-flex items-center gap-0.5" title="Locked: the active limit never archives it">
                      <Lock size={11} aria-hidden="true" /> Locked
                    </span>
                  )}
                  <span className="tabular-nums">Written {p.written ?? 0}×</span>
                </span>
              </span>
            </ListRow>
          ))}
        </RowList>
      )}</Reveal>
    </ListPane>
  );

  let detail;
  if (selectedId === "new") {
    detail = (
      <DetailView
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelectedId(null)}>Cancel</Button>
            <Button onClick={add} loading={adding} disabled={uploading}>
              {hasImage && !checked ? (adding ? "Checking…" : "Check question") : adding ? "Adding…" : "Add prompt"}
            </Button>
          </>
        }
      >
        <DetailHeader title={`New ${copy.singular}`} meta={hasImage ? "Students describe this chart or diagram." : "Students write an essay answering this question."} />
        <div className="mt-6 flex flex-col gap-5">
          <Field label="Question" htmlFor="new-prompt-text">
            <Textarea name="new-prompt-text" autoComplete="off" id="new-prompt-text" rows={hasImage ? 5 : 8} value={newReport} onChange={(e) => { setNewReport(e.target.value); if (checked) setChecked(false); }} />
          </Field>
          {hasImage && checked && <Notice tone="success">This question is not in the list yet. Add its image to finish.</Notice>}
          {hasImage && checked && (
            <Field label="Chart or diagram" hint="Use a chart you made yourself. A scan from a Cambridge IELTS book or another publisher is their copyright, and publishing it here is an infringement.">
              {newImage ? (
                <div className="flex flex-col items-start gap-3">
                  <ChartPreview src={newImage} pdfHeight="h-72" className="max-h-72 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] object-contain" />
                  <FileButton accept="image/*,application/pdf" onFile={(f) => uploadTo(f, (full, thumb) => { setNewImage(full); setNewThumb(thumb); })} disabled={uploading}>
                    {uploading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
                    {uploading ? "Preparing…" : "Choose another image"}
                  </FileButton>
                </div>
              ) : (
                <div className="flex flex-col items-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-6 py-10 text-center">
                  <ImagePlus size={24} className="mb-3 text-[var(--text-secondary)]" aria-hidden="true" />
                  <p className="text-sm text-[var(--text-secondary)]">PNG, JPG or PDF of the chart students will describe.</p>
                  <FileButton accept="image/*,application/pdf" onFile={(f) => uploadTo(f, (full, thumb) => { setNewImage(full); setNewThumb(thumb); })} disabled={uploading} className="mt-4">
                    {uploading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
                    {uploading ? "Preparing…" : "Choose image"}
                  </FileButton>
                </div>
              )}
            </Field>
          )}
          {newError && <Notice tone="error">{newError}</Notice>}
        </div>
      </DetailView>
    );
  } else if (selected) {
    const index = list.findIndex((p) => p.id === selected.id);
    detail = (
      <DetailView
        footer={
          dirty ? (
            <>
              <Button variant="ghost" onClick={() => select(selected.id)}>Discard changes</Button>
              <Button onClick={save} loading={saving} disabled={uploading || !draftReport.trim()}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </>
          ) : undefined
        }
      >
        <DetailHeader
          title={copy.singular}
          badges={
            <>
              {selected.archived ? <Tag>Archived</Tag> : <Tag tone="success">Active</Tag>}
              {!selected.archived && isNewQuestion(selected) && <Tag tone="plan">New</Tag>}
              {selected.locked && <Tag tone="warning">Locked</Tag>}
            </>
          }
          meta={[
            selected.createdAt ? `Added ${dateText(selected.createdAt)}` : `Number ${index + 1} of ${list.length}, newest first`,
            selected.activatedAt ? `back from the archive ${dateText(selected.activatedAt)}` : "",
            selected.appearedAt ? `appeared again ${dateText(selected.appearedAt)}` : "",
            `written ${selected.written ?? 0} ${selected.written === 1 ? "time" : "times"}`,
          ].filter(Boolean).join(" · ")}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={toggleLocked} disabled={busy}>
                {selected.locked ? <LockOpen aria-hidden="true" /> : <Lock aria-hidden="true" />} {selected.locked ? "Unlock" : "Lock"}
              </Button>
              <Button variant="outline" size="sm" onClick={toggleArchived} disabled={busy}>
                {selected.archived ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />} {selected.archived ? "Bring back" : "Archive"}
              </Button>
              <Button variant="dangerOutline" size="sm" onClick={remove} disabled={busy}>
                <Trash2 aria-hidden="true" /> Delete
              </Button>
            </>
          }
        />
        {notice && <Notice tone={notice.tone} className="mt-5">{notice.text}</Notice>}
        <div className="mt-6 flex flex-col gap-5">
          {hasImage && (
            <Field label="Chart or diagram" hint="Use a chart you made yourself. A scan from a Cambridge IELTS book or another publisher is their copyright, and publishing it here is an infringement.">
              <div className="flex flex-col items-start gap-3">
                {draftImage && (
                  <button
                    type="button"
                    onClick={() => setPreview(draftImage)}
                    className="w-full overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] focus-ring"
                    aria-label="Open the image at full size"
                  >
                    <ChartPreview src={draftImage} pdfHeight="h-80" className="max-h-80 w-full object-contain" />
                  </button>
                )}
                <FileButton accept="image/*,application/pdf" onFile={(f) => uploadTo(f, (full, thumb) => { setDraftImage(full); setDraftThumb(thumb); })} disabled={uploading}>
                  {uploading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
                  {uploading ? "Preparing…" : "Replace image"}
                </FileButton>
              </div>
            </Field>
          )}
          <Field label="Question" htmlFor="prompt-text">
            <Textarea name="prompt-text" autoComplete="off" id="prompt-text" rows={hasImage ? 5 : 9} value={draftReport} onChange={(e) => setDraftReport(e.target.value)} />
          </Field>
        </div>
      </DetailView>
    );
  } else {
    detail = (
      <EmptyState art={wordsArt}
        icon={FileText}
        title="Select a prompt"
        className="py-24"
        action={<Button variant="outline" onClick={startNew}><Plus aria-hidden="true" /> New {copy.singular}</Button>}
      >
        Choose a question on the left to read or edit it, or add a new one.
      </EmptyState>
    );
  }

  return (
    <>
      <ListDetail
        label={copy.title}
        list={listPane}
        detail={detail}
        detailOpen={selectedId !== null}
        onBack={() => guard(() => setSelectedId(null))}
        backLabel={copy.title}
        detailKey={selectedId ?? "none"}
      />
      <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}>
        <DialogContent className="max-w-5xl p-3">
          <DialogTitle className="sr-only">Task 1 image</DialogTitle>
          {preview && <ChartPreview src={preview} pdfHeight="h-[82vh]" className="max-h-[82vh] w-full rounded-lg object-contain" />}
        </DialogContent>
      </Dialog>
      <Dialog open={limitOpen} onOpenChange={(open) => { if (!open && !limitSaving) setLimitOpen(false); }}>
        <DialogContent className="max-w-md">
          <DialogTitle>Active limit</DialogTitle>
          <p className="text-sm text-[var(--text-secondary)]">
            The most questions students get, for Task 1 and for Task 2 each. When adding a question goes over it, the oldest unlocked one is archived. Leave it empty for no limit.
          </p>
          <Field label="Most active questions" htmlFor="active-limit">
            <input
              id="active-limit"
              inputMode="numeric"
              autoComplete="off"
              placeholder="No limit"
              value={limitDraft}
              onChange={(e) => setLimitDraft(e.target.value)}
              className="h-9 w-40 rounded-lg border border-[var(--ad-input)] bg-[var(--bg-card)] px-3 text-sm tabular-nums text-[var(--text-primary)] focus-ring"
            />
          </Field>
          {limitError && <Notice tone="error">{limitError}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setLimitOpen(false)} disabled={limitSaving}>Cancel</Button>
            <Button onClick={saveLimit} loading={limitSaving}>Save</Button>
          </div>
        </DialogContent>
      </Dialog>
      {dialog}
    </>
  );
}
