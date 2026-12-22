import { Fragment } from "react";
import { foldAway } from "@/lib/foldAway";
import { cn } from "@/lib/utils";
import { blankNumbers, newId, type BlankDraft, type StoryDraft } from "./draft";
import type { TabProps } from "./TopicEditor";
import { AddButton, Card, CardTitle, Code, DeleteLink, Labeled, PreviewLabel, TextArea, TextInput, TINT, TINT_SOFT } from "./ui";

/** The story text cut into plain text and {n} blanks, for the preview. */
function segments(text: string): ({ text: string } | { blank: number })[] {
  return text.split(/(\{\d{1,2}\})/).filter(Boolean).map((p) => {
    const m = /^\{(\d{1,2})\}$/.exec(p);
    return m ? { blank: Number(m[1]) } : { text: p };
  });
}

export function StoriesTab({ draft, setDraft, confirm }: TabProps) {
  const set = (id: string, fn: (s: StoryDraft) => StoryDraft) =>
    setDraft((d) => ({ ...d, stories: d.stories.map((s) => (s.id === id ? fn(s) : s)) }));

  const setBlank = (s: StoryDraft, index: number, patch: Partial<BlankDraft>) =>
    set(s.id, (x) => {
      const has = x.blanks.some((b) => b.index === index);
      const blanks = has
        ? x.blanks.map((b) => (b.index === index ? { ...b, ...patch } : b))
        : [...x.blanks, { index, correct_answer: "", wrong_text: "", ...patch }];
      return { ...x, blanks };
    });

  const add = () =>
    setDraft((d) => ({ ...d, stories: [...d.stories, { id: newId(), title: "", text: "", blanks: [], order: d.stories.length + 1 }] }));

  const remove = async (s: StoryDraft, n: number) => {
    if (!(await confirm(`Story ${n}${s.title ? ` (“${s.title}”)` : ""} will be removed when you save.`, { title: "Delete this story?", confirmLabel: "Delete", destructive: true }))) return;
    await foldAway(s.id);
    setDraft((d) => ({ ...d, stories: d.stories.filter((x) => x.id !== s.id) }));
  };

  return (
    <div className="flex flex-col gap-4">
      {draft.stories.map((s, i) => {
        const numbers = blankNumbers(s.text);
        const byIndex = new Map(s.blanks.map((b) => [b.index, b]));
        return (
          <div key={s.id} data-fold={s.id} className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-4">
            <Card className="gap-4 p-[22px]">
              <CardTitle action={<DeleteLink onClick={() => remove(s, i + 1)} />}>Story {i + 1}</CardTitle>
              <Labeled label="Title">
                <TextInput value={s.title} onChange={(e) => set(s.id, (x) => ({ ...x, title: e.target.value }))} maxLength={120} className="font-semibold" />
              </Labeled>
              <Labeled label="Story text" hint={<>Put <Code>{"{1}"}</Code>, <Code>{"{2}"}</Code>… where each dropdown should appear.</>}>
                <TextArea rows={6} value={s.text} onChange={(e) => set(s.id, (x) => ({ ...x, text: e.target.value }))} maxLength={4000} className="leading-[1.7]" />
              </Labeled>
              {numbers.length > 0 && (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5 px-1 text-xs font-semibold text-[var(--text-secondary)]">
                    <div>Blank</div><div>Correct answer</div><div>Wrong options (comma separated)</div>
                  </div>
                  {numbers.map((n) => {
                    const b = byIndex.get(n);
                    return (
                      <div key={n} className="grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1.6fr)] items-center gap-2.5">
                        <div className={cn("flex h-8 items-center justify-center rounded-lg font-mono text-[13px] font-semibold text-[var(--ink-blue)]", TINT)}>{`{${n}}`}</div>
                        <TextInput
                          aria-label={`Correct answer for blank ${n}`}
                          value={b?.correct_answer ?? ""}
                          onChange={(e) => setBlank(s, n, { correct_answer: e.target.value })}
                          maxLength={80}
                          className="h-10 rounded-[10px] border-emerald-200 bg-emerald-50/50 px-2.5 font-semibold dark:border-emerald-900/60 dark:bg-emerald-950/30"
                        />
                        <TextInput
                          aria-label={`Wrong options for blank ${n}`}
                          value={b?.wrong_text ?? ""}
                          onChange={(e) => setBlank(s, n, { wrong_text: e.target.value })}
                          placeholder="e.g. mitigated, sustained"
                          maxLength={400}
                          className="h-10 rounded-[10px] px-2.5"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
            <div className="sticky top-5 flex flex-col gap-2.5">
              <PreviewLabel />
              <div className="rounded-[20px] border border-[var(--border-color)] bg-[var(--bg-card)] p-[18px] text-[15px] leading-[2.1] text-[var(--text-primary)]">
                {s.title && <div className="mb-1 font-bold leading-normal">{s.title}</div>}
                {s.text ? segments(s.text).map((seg, k) => (
                  <Fragment key={k}>
                    {"text" in seg ? seg.text : (
                      <span className={cn("whitespace-nowrap rounded-lg border-[1.5px] border-dashed border-[var(--ink-blue)] px-2 py-0.5 font-bold text-[var(--ink-blue)]", TINT_SOFT)}>
                        {byIndex.get(seg.blank)?.correct_answer || `blank ${seg.blank}`} ▾
                      </span>
                    )}
                  </Fragment>
                )) : <span className="text-[var(--text-secondary)]">The story appears here as you type.</span>}
              </div>
            </div>
          </div>
        );
      })}
      <AddButton onClick={add}>Add story</AddButton>
    </div>
  );
}
