import { foldAway } from "@/lib/foldAway";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { CEFR, PARTS_OF_SPEECH, WORD_LIST_MAX, type Word } from "@shared/vocab/model";
import { newId } from "./draft";
import type { TabProps } from "./TopicEditor";
import { AddButton, Card, CardTitle, Code, DeleteLink, Labeled, ListInput, PreviewLabel, Select, TextArea, TextInput, TINT, TINT_BORDER, TINT_SOFT, WarnDot } from "./ui";

/** The example around its *word*: "Overfishing has *depleted* stocks." -> before, word, after. */
function splitExample(example: string): [string, string, string] {
  const m = /^(.*?)\*(.+?)\*(.*)$/s.exec(example);
  return m ? [m[1], m[2], m[3]] : [example, "", ""];
}

export function WordsTab({ draft, setDraft, confirm }: TabProps) {
  const words = draft.words;
  const [selId, setSelId] = useState<string | null>(words[0]?.id ?? null);
  const sel = words.find((w) => w.id === selId) ?? words[0] ?? null;

  const setWord = <K extends keyof Word>(key: K, value: Word[K]) => {
    if (!sel) return;
    setDraft((d) => ({ ...d, words: d.words.map((w) => (w.id === sel.id ? { ...w, [key]: value } : w)) }));
  };

  const add = () => {
    const id = newId();
    setDraft((d) => ({ ...d, words: [...d.words, { id, word: "", part_of_speech: "verb", meaning: "", example: "", pattern: null, cefr: null, warning: null, order: d.words.length + 1 }] }));
    setSelId(id);
  };

  const remove = async () => {
    if (!sel) return;
    const tested = draft.abc.filter((q) => q.word_id === sel.id).length;
    const ok = await confirm(
      `“${sel.word || "This word"}” will be removed when you save.${tested ? ` ${tested} ABC question${tested === 1 ? "" : "s"} test${tested === 1 ? "s" : ""} it; ${tested === 1 ? "it stays" : "they stay"}, linked to no word.` : ""}`,
      { title: "Delete this word?", confirmLabel: "Delete", destructive: true },
    );
    if (!ok) return;
    await foldAway(sel.id);
    const i = words.findIndex((w) => w.id === sel.id);
    setDraft((d) => ({
      ...d,
      words: d.words.filter((w) => w.id !== sel.id),
      abc: d.abc.map((q) => (q.word_id === sel.id ? { ...q, word_id: null } : q)),
    }));
    setSelId(words[i + 1]?.id ?? words[i - 1]?.id ?? null);
  };

  const [before, target, after] = splitExample(sel?.example ?? "");

  return (
    <div className="grid grid-cols-[220px_minmax(0,1fr)] items-start gap-4">
      <Card className="gap-0.5 p-2.5">
        <ul aria-label="Words" className="flex flex-col gap-0.5">
          {words.map((w) => {
            const active = w.id === sel?.id;
            return (
              <li key={w.id} data-fold={w.id}>
                <button
                  type="button"
                  aria-current={active ? "true" : undefined}
                  onClick={() => setSelId(w.id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors focus-ring",
                    active ? TINT : "hover:bg-[var(--bg-subtle)]",
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className={cn("truncate text-sm font-bold", active ? "text-[var(--ink-blue)]" : "text-[var(--text-primary)]", !w.word && "italic opacity-70")}>{w.word || "New word"}</span>
                    <span className="font-mono text-[11px] font-medium text-[var(--text-secondary)]">{w.part_of_speech}{w.cefr ? ` · ${w.cefr}` : ""}</span>
                  </span>
                  {w.warning && <span title="Has a warning"><WarnDot /></span>}
                </button>
              </li>
            );
          })}
        </ul>
        <AddButton onClick={add} className={cn("mt-1.5 h-10 rounded-xl", words.length === 0 && "mt-0")}>Add word</AddButton>
      </Card>

      {sel ? (
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="gap-4 p-[22px]">
            <CardTitle action={<DeleteLink onClick={remove} />}>Edit word</CardTitle>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(110px,160px)_110px] gap-3">
              <Labeled label="Word *">
                <TextInput value={sel.word} onChange={(e) => setWord("word", e.target.value)} placeholder="e.g. mitigate" maxLength={60} className="font-semibold" />
              </Labeled>
              <Labeled label="Part of speech">
                <Select value={sel.part_of_speech} onChange={(e) => setWord("part_of_speech", e.target.value as Word["part_of_speech"])}>
                  {PARTS_OF_SPEECH.map((p) => <option key={p} value={p}>{p}</option>)}
                </Select>
              </Labeled>
              <Labeled label="Level">
                <Select value={sel.cefr ?? ""} onChange={(e) => setWord("cefr", (e.target.value || null) as Word["cefr"])}>
                  <option value="">Auto</option>
                  {CEFR.map((l) => <option key={l} value={l}>{l}</option>)}
                </Select>
              </Labeled>
            </div>
            <Labeled label="Meaning *">
              <TextArea rows={2} value={sel.meaning} onChange={(e) => setWord("meaning", e.target.value)} placeholder="Simple English definition" maxLength={400} />
            </Labeled>
            <Labeled label="Uzbek translation" note="optional">
              <TextInput lang="uz" value={sel.uz ?? ""} onChange={(e) => setWord("uz", e.target.value || null)} placeholder="e.g. himoyasiz, zaif" maxLength={200} />
            </Labeled>
            <Labeled label="Grammar pattern">
              <TextInput value={sel.pattern ?? ""} onChange={(e) => setWord("pattern", e.target.value || null)} placeholder="e.g. contribute to + noun / -ing" maxLength={200} />
            </Labeled>
            <div className="grid grid-cols-2 gap-3">
              <Labeled label="Synonyms" note="optional, comma-separated">
                <ListInput key={`syn-${sel.id}`} value={sel.synonyms ?? []} onChange={(v) => setWord("synonyms", v)} max={WORD_LIST_MAX} itemMax={60} placeholder="at risk, exposed" />
              </Labeled>
              <Labeled label="Antonyms" note="optional, comma-separated">
                <ListInput key={`ant-${sel.id}`} value={sel.antonyms ?? []} onChange={(v) => setWord("antonyms", v)} max={WORD_LIST_MAX} itemMax={60} placeholder="protected, secure" />
              </Labeled>
              <Labeled label="Word family" note="optional, comma-separated">
                <ListInput key={`fam-${sel.id}`} value={sel.family ?? []} onChange={(v) => setWord("family", v)} max={WORD_LIST_MAX} itemMax={60} placeholder="vulnerability (noun)" />
              </Labeled>
              <Labeled label="Collocations" note="optional, comma-separated" hint="The first word is the one students must pick.">
                <ListInput key={`col-${sel.id}`} value={sel.collocations ?? []} onChange={(v) => setWord("collocations", v)} max={WORD_LIST_MAX} itemMax={80} placeholder="highly vulnerable, pose a threat to" />
              </Labeled>
            </div>
            <Labeled label="Example sentence *" hint={<>Wrap the target word in <Code>*asterisks*</Code> to highlight it in the app.</>}>
              <TextArea rows={2} value={sel.example} onChange={(e) => setWord("example", e.target.value)} maxLength={400} />
            </Labeled>
            <label className="flex flex-col gap-1.5 rounded-[14px] border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
              <span className="flex items-center gap-2 text-[13px] font-bold text-amber-900 dark:text-amber-200">
                <WarnDot solid />
                Warning / common mistake
                <span className="font-medium text-amber-700 dark:text-amber-400">optional</span>
              </span>
              <TextArea
                rows={2}
                value={sel.warning ?? ""}
                onChange={(e) => setWord("warning", e.target.value || null)}
                placeholder="e.g. Always followed by “to”"
                maxLength={400}
                className="rounded-[10px] border-amber-200 dark:border-amber-900/60"
              />
            </label>
          </Card>

          <div className="flex max-w-[380px] flex-col gap-2.5">
            <PreviewLabel />
            <div className="rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-base)] p-3.5">
              <div className={cn("rounded-2xl border-[1.5px] bg-[var(--bg-card)]", TINT_BORDER)}>
                <div className="flex items-baseline gap-2 p-3.5">
                  <span className="text-base font-extrabold text-[var(--text-primary)]">{sel.word || "New word"}</span>
                  <span className="font-mono text-[11px] font-medium text-[var(--text-secondary)]">{sel.part_of_speech}{sel.cefr ? ` · ${sel.cefr}` : ""}</span>
                </div>
                <div className="flex flex-col gap-3 px-3.5 pb-3.5">
                  <div className="flex flex-col gap-1">
                    <div className="text-[11px] font-bold tracking-[0.06em] text-[var(--text-secondary)]">MEANING</div>
                    <div className={cn("text-sm leading-normal text-[var(--text-primary)]", !sel.meaning && "text-[var(--text-secondary)]")}>{sel.meaning || "Meaning appears here"}</div>
                  </div>
                  {sel.uz && (
                    <div className="flex flex-col gap-1">
                      <div className="text-[11px] font-bold tracking-[0.06em] text-[var(--text-secondary)]">UZBEK</div>
                      <div lang="uz" className="text-sm font-semibold text-[var(--ink-blue)]">{sel.uz}</div>
                    </div>
                  )}
                  {sel.pattern && (
                    <div className="flex flex-col gap-1">
                      <div className="text-[11px] font-bold tracking-[0.06em] text-[var(--text-secondary)]">PATTERN</div>
                      <div className="font-mono text-[13px] leading-normal text-[var(--text-primary)]">{sel.pattern}</div>
                    </div>
                  )}
                  <div className={cn("flex flex-col gap-1 rounded-xl px-3 py-2.5", TINT_SOFT)}>
                    <div className="text-[11px] font-bold tracking-[0.06em] text-[var(--ink-blue)]">EXAMPLE</div>
                    <div className="text-sm italic leading-normal text-[var(--text-primary)]">
                      “{before}<strong className="not-italic text-[var(--ink-blue)]">{target}</strong>{after}”
                    </div>
                  </div>
                  {([["SYNONYMS", sel.synonyms], ["ANTONYMS", sel.antonyms], ["WORD FAMILY", sel.family], ["COLLOCATIONS", sel.collocations]] as const).map(([label, items]) =>
                    items?.length ? (
                      <div key={label} className="flex flex-col gap-1">
                        <div className="text-[11px] font-bold tracking-[0.06em] text-[var(--text-secondary)]">{label}</div>
                        <div className="text-[13px] leading-normal text-[var(--text-primary)]">{items.join(" · ")}</div>
                      </div>
                    ) : null,
                  )}
                  {sel.warning && (
                    <div className="flex gap-2.5 rounded-xl bg-amber-50 px-3 py-2.5 dark:bg-amber-950/40">
                      <WarnDot size={20} solid />
                      <div className="text-[13px] leading-normal text-amber-900 dark:text-amber-200">{sel.warning}</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <Card className="items-center justify-center p-10 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">No words yet</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Add the first word with “Add word”.</p>
        </Card>
      )}
    </div>
  );
}
