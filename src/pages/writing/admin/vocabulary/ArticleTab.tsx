import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/staff/parts";
import { ARTICLE_LIMITS, ArticleError, articleWords, cleanArticle, grammarExample, pieces, type Article } from "@shared/vocab/article";
import { useVocabApi } from "./api";
import type { TopicEditorConfirm } from "./TopicEditor";
import { AddButton, Card, CardTitle, Code, DeleteLink, Labeled, PreviewLabel, Select, TextArea, TextInput, TINT } from "./ui";
import { CEFR, type Cefr } from "@shared/vocab/model";

/**
 * Admin -> Vocabulary -> a topic -> Article: the reading text that uses the
 * topic's words (api/_lib/vocab/article.ts). The AI writes it (Generate, one
 * paid call) and the admin can edit it here. It is saved on its own with
 * "Save article", not with the topic's "Save changes".
 */

const EMPTY: Article = { title: "", sections: [{ heading: "", text: "" }], grammar: [], collocations: [] };

/** Takes grammar note `k` out and renumbers the marks after it, so every {gN} keeps pointing at its own note. */
function dropGrammar(a: Article, k: number): Article {
  const text = (t: string) =>
    pieces(t).map((p) => {
      if (p.kind === "text") return p.text;
      if (p.kind === "word") return `{w:${p.text}}`;
      if (p.kind === "colloc") return `{c:${p.text}}`;
      if (p.n === k) return p.text;
      return `{g${p.n > k ? p.n - 1 : p.n}:${p.text}}`;
    }).join("");
  return { ...a, grammar: a.grammar.filter((_, i) => i !== k - 1), sections: a.sections.map((s) => ({ ...s, text: text(s.text) })) };
}

/** The article's text with its marks coloured, as the Mini App shows it. */
function Marked({ text }: { text: string }) {
  return (
    <>
      {pieces(text).map((p, i) => {
        if (p.kind === "text") return p.text;
        if (p.kind === "word") return <span key={i} className={cn("rounded px-1 font-bold text-[var(--ink-blue)]", TINT)}>{p.text}</span>;
        if (p.kind === "colloc") return <span key={i} className="underline decoration-emerald-600 decoration-2 underline-offset-[3px]">{p.text}</span>;
        return (
          <span key={i} className="rounded bg-amber-100 px-0.5 dark:bg-amber-900/40">
            {p.text}
            <sup className="ml-0.5 inline-flex size-3.5 items-center justify-center rounded-full bg-amber-500 align-super text-[9px] font-extrabold leading-none text-white">{p.n}</sup>
          </span>
        );
      })}
    </>
  );
}

export function ArticleTab({
  topicId, words, saved, draft, setDraft, onSaved, confirm,
}: {
  topicId: string;
  /** The topic's words, to say which the text does not use yet. */
  words: string[];
  saved: Article | null;
  draft: Article | null;
  setDraft: (a: Article | null) => void;
  /** After the server stored (or removed) the article: both copies become it. */
  onSaved: (a: Article | null) => void;
  confirm: TopicEditorConfirm;
}) {
  const api = useVocabApi();
  const [busy, setBusy] = useState<"generate" | "save" | "delete" | null>(null);
  const [notice, setNotice] = useState<{ tone: "error" | "success" | "warning"; text: string; notes?: string[] } | null>(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  // What the server will say about this text, worked out here as the admin types.
  const check = useMemo(() => {
    if (!draft) return null;
    try {
      const r = cleanArticle(draft, words);
      return { notes: r.notes, words: articleWords(r.article), error: null as string | null };
    } catch (e) {
      return { notes: [] as string[], words: 0, error: e instanceof ArticleError ? e.message : "This article cannot be saved." };
    }
  }, [draft, words]);

  const run = async (kind: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(kind);
    setNotice(null);
    try {
      await work();
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const generate = async () => {
    if (saved && !(await confirm("The current article, with any edits you made, is replaced by a new one. The AI call costs a few cents.", { title: "Write a new article?", confirmLabel: "Write new article", destructive: true }))) return;
    await run("generate", async () => {
      const r = await api.generateArticle(topicId);
      onSaved(r.article);
      setNotice({ tone: r.notes.length ? "warning" : "success", text: `The article is written and saved. AI cost: $${r.cost.toFixed(3)}.`, notes: r.notes });
    });
  };

  const save = () => run("save", async () => {
    if (!draft) return;
    const r = await api.saveArticle(topicId, draft);
    onSaved(r.article);
    setNotice({ tone: r.notes.length ? "warning" : "success", text: "Article saved.", notes: r.notes });
  });

  const remove = async () => {
    if (!(await confirm("The article is removed from this topic. Students will no longer see the Article tab. This cannot be undone.", { title: "Delete the article?", confirmLabel: "Delete article", destructive: true }))) return;
    await run("delete", async () => {
      await api.deleteArticle(topicId);
      onSaved(null);
    });
  };

  if (!draft) {
    return (
      <Card className="items-start gap-4 p-6">
        {notice && <Notice tone={notice.tone} className="w-full">{notice.text}</Notice>}
        <CardTitle>No article yet</CardTitle>
        <p className="max-w-[560px] text-sm leading-relaxed text-[var(--text-secondary)]">
          The AI writes a reading text of about 600 words on this topic. It uses all {words.length} topic words, marks useful collocations and
          grammar, and explains them. Students read it in the Mini App and can send it to themselves as a PDF. It costs a few cents and takes up to a minute.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={generate} loading={busy === "generate"} disabled={!words.length || !!busy}>
            <Sparkles size={16} aria-hidden="true" />
            {busy === "generate" ? "Writing the article…" : "Generate article"}
          </Button>
          <button type="button" onClick={() => setDraft(EMPTY)} disabled={!!busy} className="text-sm font-semibold text-[var(--ink-blue)] hover:underline disabled:opacity-60">
            Write it by hand
          </button>
        </div>
        {!words.length && <p className="text-xs text-[var(--text-secondary)]">Add the topic's words first: the article is written from them.</p>}
      </Card>
    );
  }

  const set = (fn: (a: Article) => Article) => { setDraft(fn(draft)); setNotice(null); };
  const setSection = (i: number, patch: Partial<Article["sections"][number]>) => set((a) => ({ ...a, sections: a.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const setGrammar = (i: number, patch: Partial<Article["grammar"][number]>) => set((a) => ({ ...a, grammar: a.grammar.map((g, j) => (j === i ? { ...g, ...patch } : g)) }));
  const setColloc = (i: number, patch: Partial<Article["collocations"][number]>) => set((a) => ({ ...a, collocations: a.collocations.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));

  return (
    <div className={cn("flex flex-col gap-4", busy && "pointer-events-none opacity-70")} aria-busy={busy ? true : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-[var(--text-secondary)]" aria-live="polite">
          {busy === "generate" ? "Writing the article… this takes up to a minute." : busy === "save" ? "Saving…" : busy === "delete" ? "Deleting…" : dirty ? "Unsaved changes" : "Saved"}
          {check && !check.error && ` · ${check.words} words`}
        </span>
        <div className="flex items-center gap-3">
          {saved && <DeleteLink label="Delete article" onClick={remove} busy={busy === "delete"} busyLabel="Deleting…" />}
          <Button variant="outline" onClick={generate} loading={busy === "generate"} disabled={!words.length || !!busy}>
            <Sparkles size={16} aria-hidden="true" />
            {saved ? "Regenerate" : "Generate"}
          </Button>
          <Button onClick={save} loading={busy === "save"} disabled={!dirty || !!busy || !!check?.error}>Save article</Button>
        </div>
      </div>

      {notice && (
        <Notice tone={notice.tone}>
          <div>
            {notice.text}
            {notice.notes && notice.notes.length > 0 && <ul className="mt-1 list-disc pl-5">{notice.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </div>
        </Notice>
      )}
      {!notice && check && (check.error || check.notes.length > 0) && (
        <Notice tone={check.error ? "error" : "warning"}>
          {check.error ?? <ul className="list-disc pl-5">{check.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </Notice>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-4">
        <div className="flex flex-col gap-4">
          <Card className="gap-4 p-[22px]">
            <CardTitle>Text</CardTitle>
            <Labeled label="Title">
              <TextInput value={draft.title} onChange={(e) => set((a) => ({ ...a, title: e.target.value }))} maxLength={120} className="font-semibold" />
            </Labeled>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Marks: <Code>{"{w:word}"}</Code> a topic word, <Code>{"{c:phrase}"}</Code> a collocation, <Code>{"{g1:clause}"}</Code> the part that shows grammar note 1.
              Marks do not nest and stay inside one sentence.
            </p>
            {draft.sections.map((s, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-[14px] border border-[var(--border-color)] p-3.5">
                <div className="flex items-end gap-3">
                  <Labeled label={`Section ${i + 1} heading`} note={i === 0 ? "(empty for the introduction)" : undefined} className="flex-1">
                    <TextInput value={s.heading} onChange={(e) => setSection(i, { heading: e.target.value })} maxLength={80} />
                  </Labeled>
                  {draft.sections.length > 1 && (
                    <div className="pb-3"><DeleteLink onClick={() => set((a) => ({ ...a, sections: a.sections.filter((_, j) => j !== i) }))} /></div>
                  )}
                </div>
                <TextArea aria-label={`Section ${i + 1} text`} rows={7} value={s.text} onChange={(e) => setSection(i, { text: e.target.value })} maxLength={ARTICLE_LIMITS.text} className="leading-[1.7]" />
              </div>
            ))}
            {draft.sections.length < ARTICLE_LIMITS.sections && (
              <AddButton onClick={() => set((a) => ({ ...a, sections: [...a.sections, { heading: "", text: "" }] }))}>Add section</AddButton>
            )}
          </Card>

          <Card className="gap-4 p-[22px]">
            <CardTitle>Grammar notes</CardTitle>
            <p className="text-xs text-[var(--text-secondary)]">Note 1 explains the part of the text marked <Code>{"{g1:…}"}</Code>, note 2 explains <Code>{"{g2:…}"}</Code>, and so on.</p>
            {draft.grammar.map((g, i) => (
              <div key={i} className="flex flex-col gap-2.5 rounded-[14px] border border-[var(--border-color)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex size-6 items-center justify-center rounded-full bg-amber-500 text-xs font-extrabold text-white">{i + 1}</span>
                  <DeleteLink onClick={() => set((a) => dropGrammar(a, i + 1))} />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Labeled label="Name"><TextInput value={g.name} onChange={(e) => setGrammar(i, { name: e.target.value })} maxLength={80} /></Labeled>
                  <Labeled label="Formula" hint="Put the parts the writer fills in [in brackets]"><TextInput value={g.formula} onChange={(e) => setGrammar(i, { formula: e.target.value })} maxLength={160} /></Labeled>
                </div>
                <Labeled label="In one line"><TextInput value={g.gist ?? ""} onChange={(e) => setGrammar(i, { gist: e.target.value })} maxLength={100} /></Labeled>
                <Labeled label="When to use it"><TextArea rows={2} value={g.explanation} onChange={(e) => setGrammar(i, { explanation: e.target.value })} maxLength={400} /></Labeled>
                <Labeled label="Another example" hint={grammarExample(draft, i + 1) ? <>In the article: “{grammarExample(draft, i + 1)}”</> : "This note is not marked in the text yet: it will be left out when you save."}>
                  <TextInput value={g.example} onChange={(e) => setGrammar(i, { example: e.target.value })} maxLength={300} />
                </Labeled>
                <div className="grid grid-cols-2 gap-2.5">
                  <Labeled label="Common mistake"><TextInput value={g.wrong ?? ""} onChange={(e) => setGrammar(i, { wrong: e.target.value })} maxLength={200} /></Labeled>
                  <Labeled label="Corrected"><TextInput value={g.right ?? ""} onChange={(e) => setGrammar(i, { right: e.target.value })} maxLength={200} /></Labeled>
                </div>
                <Labeled label="In your essay"><TextInput value={g.tip ?? ""} onChange={(e) => setGrammar(i, { tip: e.target.value })} maxLength={200} /></Labeled>
              </div>
            ))}
            {draft.grammar.length < ARTICLE_LIMITS.grammar && (
              <AddButton onClick={() => set((a) => ({ ...a, grammar: [...a.grammar, { name: "", formula: "", explanation: "", example: "" }] }))}>Add grammar note</AddButton>
            )}
          </Card>

          <Card className="gap-4 p-[22px]">
            <CardTitle>Collocations</CardTitle>
            {draft.collocations.map((c, i) => (
              <div key={i} className="flex flex-col gap-2.5 rounded-[14px] border border-[var(--border-color)] p-3.5">
                <div className="flex items-end gap-3">
                  <Labeled label="Phrase" className="flex-1"><TextInput value={c.phrase} onChange={(e) => setColloc(i, { phrase: e.target.value })} maxLength={80} /></Labeled>
                  <Labeled label="Level" className="w-[100px]">
                    <Select value={c.cefr ?? ""} onChange={(e) => setColloc(i, { cefr: (e.target.value || undefined) as Cefr | undefined })}>
                      <option value="">Auto</option>
                      {CEFR.map((l) => <option key={l} value={l}>{l}</option>)}
                    </Select>
                  </Labeled>
                  <div className="pb-3"><DeleteLink onClick={() => set((a) => ({ ...a, collocations: a.collocations.filter((_, j) => j !== i) }))} /></div>
                </div>
                <Labeled label="Meaning"><TextInput value={c.meaning} onChange={(e) => setColloc(i, { meaning: e.target.value })} maxLength={200} /></Labeled>
                <Labeled label="Uzbek translation" note="optional"><TextInput lang="uz" value={c.uz ?? ""} onChange={(e) => setColloc(i, { uz: e.target.value || undefined })} maxLength={200} /></Labeled>
                <Labeled label="Example"><TextInput value={c.example} onChange={(e) => setColloc(i, { example: e.target.value })} maxLength={300} /></Labeled>
              </div>
            ))}
            {draft.collocations.length < ARTICLE_LIMITS.collocations && (
              <AddButton onClick={() => set((a) => ({ ...a, collocations: [...a.collocations, { phrase: "", meaning: "", example: "" }] }))}>Add collocation</AddButton>
            )}
          </Card>
        </div>

        <div className="sticky top-5 flex flex-col gap-2.5">
          <PreviewLabel />
          <div className="rounded-[20px] border border-[var(--border-color)] bg-[var(--bg-card)] p-[18px] text-[14px] leading-[1.75] text-[var(--text-primary)]">
            <div className="mb-2 text-base font-extrabold leading-snug">{draft.title || <span className="font-medium text-[var(--text-secondary)]">Title</span>}</div>
            {draft.sections.map((s, i) => (
              <div key={i} className="mb-2.5">
                {s.heading && <div className="mt-2 text-[15px] font-bold">{s.heading}</div>}
                <p><Marked text={s.text} /></p>
              </div>
            ))}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--border-color)] pt-3 text-xs text-[var(--text-secondary)]">
              <span><span className={cn("rounded px-1 font-bold text-[var(--ink-blue)]", TINT)}>topic word</span></span>
              <span className="underline decoration-emerald-600 decoration-2 underline-offset-[3px]">collocation</span>
              <span className="rounded bg-amber-100 px-0.5 dark:bg-amber-900/40">grammar</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
