import { useCallback, useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, updateDoc } from "firebase/firestore";
import { ExternalLink, ImagePlus, Pencil, Plus, Trash2, Trophy } from "lucide-react";
import { adminDb as db } from "@/firebase/adminConfig";
import {
  BANDS, RESULTS_ON_HOME, RESULT_TESTS, RESULTS_COLLECTION, byNewest, formatTestDate, resultFromDoc,
  type ResultSkill, type ResultTest, type StudentResult,
} from "@/lib/studentResults";
import { coverIdOf, formatBytes, makeCover, removeCover, uploadCover, type Cover } from "@/lib/blogImage";
import { useConfirm } from "@/hooks/useConfirm";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ResultCard } from "@/components/results/ResultCard";
import { ListDetail, ListPane, RowList, ListRow, DetailView, DetailHeader, DetailSection } from "@/components/staff/ListDetail";
import { EmptyState, Field, LoadError, Notice, RowSkeletons, Switch, selectClass } from "@/components/staff/parts";
import type { SectionProps } from "./types";


/** A certificate is read up close, so it keeps more pixels than a blog cover (server limit 450 KB). */
const CERT_SIZE = { maxSide: 1600, targetBytes: 380_000 };

interface Draft {
  id?: string;
  name: string;
  band: string;
  skill: ResultSkill;
  test: ResultTest;
  testDate: string;
  badge: string;
  /** The picture already saved, for an existing result. */
  imageUrl: string;
  /** A newly chosen picture, not yet uploaded. */
  newImage: Cover | null;
  /** Ticked: details hidden and the student (and a parent, under 18) agreed. */
  consent: boolean;
}

const EMPTY_DRAFT: Draft = {
  name: "", band: "6.0", skill: "Writing", test: "IELTS Academic", testDate: "", badge: "", imageUrl: "", newImage: null, consent: false,
};

const draftOf = (r: StudentResult): Draft => ({
  id: r.id, name: r.name, band: r.band, skill: r.skill, test: r.test, testDate: r.testDate, badge: r.badge,
  imageUrl: r.imageUrl, newImage: null, consent: true,
});

const sameDraft = (a: Draft, b: Draft) =>
  a.name.trim() === b.name.trim() && a.band === b.band && a.skill === b.skill && a.test === b.test &&
  a.testDate === b.testDate && a.badge.trim() === b.badge.trim() && !a.newImage && !b.newImage;

export function ResultsSection({ intent, clearIntent }: SectionProps) {
  const { confirm, dialog } = useConfirm();
  const [items, setItems] = useState<StudentResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [shrinking, setShrinking] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, RESULTS_COLLECTION));
      setItems(snap.docs.map((d) => resultFromDoc(d.id, d.data())).sort(byNewest));
      setLoadFailed(false);
    } catch (e) {
      console.error(e);
      setLoadFailed(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const original = draft?.id ? items.find((r) => r.id === draft.id) : undefined;
  const dirty = draft !== null && !sameDraft(draft, original ? draftOf(original) : EMPTY_DRAFT);

  const leaveForm = async () =>
    !dirty ||
    confirm("Your changes to this result haven't been saved.", { title: "Discard changes?", confirmLabel: "Discard", destructive: true });

  const select = async (id: string | null) => {
    if (!(await leaveForm())) return;
    setSelectedId(id);
    setDraft(id === "new" ? { ...EMPTY_DRAFT } : null);
    setFormError("");
  };

  useEffect(() => {
    if (!intent) return;
    if (intent.action === "new") {
      setSelectedId("new");
      setDraft({ ...EMPTY_DRAFT });
    }
    clearIntent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const choosePicture = async (file: File | undefined) => {
    if (!file) return;
    setShrinking(true);
    setFormError("");
    try {
      // A new picture has to be checked again for hidden details.
      set({ newImage: await makeCover(file, CERT_SIZE), consent: false });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "That picture could not be used.");
    }
    setShrinking(false);
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return setFormError("Add the student's name.");
    if (!draft.newImage && !draft.imageUrl) return setFormError("Upload the certificate.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.testDate)) return setFormError("Add the test date.");
    if (!draft.consent) return setFormError("Tick the box to confirm the personal details are hidden and the student agreed.");

    setSaving(true);
    setFormError("");
    let uploadedId: string | null = null;
    try {
      let imageUrl = draft.imageUrl;
      if (draft.newImage) {
        const kept = await uploadCover(draft.newImage.dataUrl);
        uploadedId = kept.id;
        imageUrl = kept.url;
      }
      const fields = {
        name: draft.name.trim(),
        band: draft.band,
        // Only Writing scores are shown on the site.
        skill: "Writing" as const,
        test: draft.test,
        testDate: draft.testDate,
        badge: draft.badge.trim(),
        imageUrl,
      };
      if (draft.id) {
        const id = draft.id;
        await updateDoc(doc(db, RESULTS_COLLECTION, id), { ...fields, updatedAt: new Date() });
        // The old picture is no longer used by anything.
        const oldId = draft.newImage ? coverIdOf(draft.imageUrl) : null;
        if (oldId) await removeCover(oldId);
        setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...fields } : x)).sort(byNewest));
        setDraft(null);
      } else {
        const ref = await addDoc(collection(db, RESULTS_COLLECTION), { ...fields, visible: true, createdAt: new Date() });
        await load();
        setDraft(null);
        setSelectedId(ref.id);
      }
    } catch (e) {
      console.error(e);
      if (uploadedId) await removeCover(uploadedId);
      setFormError(e instanceof Error && e.message ? e.message : "Could not save the result. Try again.");
    }
    setSaving(false);
  };

  const setVisible = async (r: StudentResult, visible: boolean) => {
    await updateDoc(doc(db, RESULTS_COLLECTION, r.id), { visible });
    setItems((prev) => prev.map((x) => (x.id === r.id ? { ...x, visible } : x)));
  };

  const remove = async (r: StudentResult) => {
    if (!(await confirm(`Delete ${r.name}'s result and certificate? It goes off the site straight away.`, { title: "Delete result?", destructive: true, confirmLabel: "Delete" }))) return;
    await deleteDoc(doc(db, RESULTS_COLLECTION, r.id));
    const picture = coverIdOf(r.imageUrl);
    if (picture) await removeCover(picture);
    setItems((prev) => prev.filter((x) => x.id !== r.id));
    setSelectedId(null);
    setDraft(null);
  };

  const shownOnSite = items.filter((r) => r.visible);
  const onHome = new Set(shownOnSite.slice(0, RESULTS_ON_HOME).map((r) => r.id));
  const selected = items.find((r) => r.id === selectedId) ?? null;

  const listPane = (
    <ListPane
      title="Results"
      count={items.length}
      action={<Button size="sm" onClick={() => select("new")}><Plus aria-hidden="true" /> New</Button>}
      toolbar={
        <p className="text-sm text-[var(--text-secondary)]">
          {shownOnSite.length === 0
            ? "None on the site yet."
            : shownOnSite.length <= RESULTS_ON_HOME
              ? `${shownOnSite.length} on the home page.`
              : `Newest ${RESULTS_ON_HOME} on the home page, all ${shownOnSite.length} on /results.`}
        </p>
      }
    >
      {loading && items.length === 0 ? (
        <RowSkeletons />
      ) : loadFailed && items.length === 0 ? (
        <LoadError what="results" onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState icon={Trophy} title="No results yet">Upload a student's certificate to show it on the home page.</EmptyState>
      ) : (
        <RowList label="Results">
          {items.map((r) => (
            <ListRow key={r.id} selected={r.id === selectedId} onSelect={() => { if (r.id !== selectedId) select(r.id); }}>
              <img src={r.imageUrl} alt="" className="h-10 w-8 shrink-0 rounded border border-[var(--border-color)] bg-white object-cover object-top" />
              <div className="min-w-0 flex-1">
                <p className={cn("truncate text-sm font-medium", r.visible ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]")}>{r.name}</p>
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                  {r.band} {r.skill} · {!r.visible ? "Hidden" : onHome.has(r.id) ? "Home page" : "/results only"}
                </p>
              </div>
            </ListRow>
          ))}
        </RowList>
      )}
    </ListPane>
  );

  let detail;
  if (draft) {
    const isNew = !draft.id;
    const preview = draft.newImage?.dataUrl ?? draft.imageUrl;
    detail = (
      <DetailView
        footer={
          <>
            <Button variant="ghost" onClick={() => (isNew ? select(null) : setDraft(null))}>Cancel</Button>
            <Button onClick={save} loading={saving} disabled={shrinking || (!isNew && !dirty)}>
              {saving ? "Saving…" : isNew ? "Add to the site" : "Save changes"}
            </Button>
          </>
        }
      >
        <DetailHeader
          title={isNew ? "New result" : "Edit result"}
          meta={isNew ? "It shows on the home page as soon as you add it. You can hide it again at any time." : "Changes show the next time someone opens the page."}
        />
        <div className="mt-6 flex flex-col gap-5">
          <Field
            label="Certificate"
            htmlFor="res-file"
            hint="A JPG, PNG or WebP. It is shrunk and turned into WebP here before it is saved. Blur the date of birth, candidate number and anything else private before you upload it."
          >
            <div className="flex flex-wrap items-start gap-4">
              {preview && (
                <img src={preview} alt="The certificate you chose" className="w-28 rounded-md border border-[var(--border-color)] bg-white" />
              )}
              <div className="flex flex-col gap-2">
                <Button variant="outline" size="sm" loading={shrinking} onClick={() => document.getElementById("res-file")?.click()}>
                  <ImagePlus aria-hidden="true" /> {shrinking ? "Shrinking…" : preview ? "Choose another" : "Upload certificate"}
                </Button>
                {draft.newImage && (
                  <p className="text-xs text-[var(--text-secondary)]">
                    {formatBytes(draft.newImage.before)} → {formatBytes(draft.newImage.after)}, {draft.newImage.width}×{draft.newImage.height}
                  </p>
                )}
              </div>
              <input
                id="res-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => { choosePicture(e.target.files?.[0]); e.target.value = ""; }}
              />
            </div>
          </Field>

          <Field label="Student's name" htmlFor="res-name" hint="As it should read on the site, e.g. Nurmuxammad Xusanov.">
            <Input id="res-name" name="res-name" autoComplete="off" value={draft.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Score shown" htmlFor="res-band">
              <select id="res-band" className={selectClass} value={draft.band} onChange={(e) => set({ band: e.target.value })}>
                {BANDS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </Field>
            <Field label="Test" htmlFor="res-test">
              <select id="res-test" className={selectClass} value={draft.test} onChange={(e) => set({ test: e.target.value as ResultTest })}>
                {RESULT_TESTS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Test date" htmlFor="res-date">
              <Input id="res-date" name="res-date" type="date" value={draft.testDate} onChange={(e) => set({ testDate: e.target.value })} />
            </Field>
          </div>

          <Field label="Label" htmlFor="res-badge" optional hint="A small yellow tag above the name, e.g. First user.">
            <Input id="res-badge" name="res-badge" autoComplete="off" maxLength={24} value={draft.badge} onChange={(e) => set({ badge: e.target.value })} />
          </Field>

          <label className="flex items-start gap-3 rounded-lg border border-[var(--border-color)] px-4 py-3 text-sm text-[var(--text-primary)]">
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-[var(--ink-blue)]"
              checked={draft.consent}
              onChange={(e) => set({ consent: e.target.checked })}
            />
            <span>
              The date of birth and candidate number are hidden on the certificate, and the student agreed to be shown
              (a parent too, if the student is under 18).
            </span>
          </label>

          {formError && <Notice tone="error">{formError}</Notice>}
        </div>
      </DetailView>
    );
  } else if (selected) {
    detail = (
      <DetailView>
        <DetailHeader
          title={selected.name}
          badges={<Badge variant={selected.visible ? "success" : "secondary"}>{!selected.visible ? "Hidden" : onHome.has(selected.id) ? "On the home page" : "On /results"}</Badge>}
          meta={`${selected.band} in ${selected.skill} · ${selected.test}${selected.testDate ? `, ${formatTestDate(selected.testDate)}` : ""}`}
          actions={
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => { setDraft(draftOf(selected)); setFormError(""); }}>
                <Pencil aria-hidden="true" /> Edit
              </Button>
              <Button variant="dangerOutline" size="sm" onClick={() => remove(selected)}><Trash2 aria-hidden="true" /> Delete</Button>
            </div>
          }
        />
        <DetailSection title="How it looks on the site">
          <ResultCard result={selected} />
        </DetailSection>
        <DetailSection title="Visibility">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border-color)] px-4 py-3">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Show on the site</p>
              <p className="text-sm text-[var(--text-secondary)]">
                The newest {RESULTS_ON_HOME} go on the home page; all of them are on{" "}
                <a href="/results" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--ink-blue)] underline underline-offset-2">
                  /results <ExternalLink size={12} aria-hidden="true" />
                </a>
                .
              </p>
            </div>
            <Switch checked={selected.visible} onChange={(v) => setVisible(selected, v)} label="Show on the site" />
          </div>
        </DetailSection>
      </DetailView>
    );
  } else {
    detail = (
      <EmptyState
        icon={Trophy}
        title="Select a result"
        className="py-24"
        action={<Button variant="outline" onClick={() => select("new")}><Plus aria-hidden="true" /> New result</Button>}
      >
        Choose one on the left to see, edit, hide or delete it, or add a new one.
      </EmptyState>
    );
  }

  return (
    <>
      <ListDetail
        label="Results"
        list={listPane}
        detail={detail}
        detailOpen={selectedId !== null}
        onBack={() => select(null)}
        backLabel="All results"
        detailKey={draft ? `${selectedId ?? "none"}:form` : selectedId ?? "none"}
      />
      {dialog}
    </>
  );
}
