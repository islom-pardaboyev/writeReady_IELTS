import { cn } from "@/lib/utils";
import { foldAway } from "@/lib/foldAway";
import type { AbcQuestion } from "@shared/vocab/model";
import { newId } from "./draft";
import type { TabProps } from "./TopicEditor";
import { AddButton, Card, DeleteLink, Labeled, Select, TextInput } from "./ui";

const LETTERS = ["A", "B", "C"] as const;

export function AbcTab({ draft, setDraft, confirm }: TabProps) {
  const set = (id: string, patch: Partial<AbcQuestion>) =>
    setDraft((d) => ({ ...d, abc: d.abc.map((q) => (q.id === id ? { ...q, ...patch } : q)) }));

  const add = () =>
    setDraft((d) => ({
      ...d,
      abc: [...d.abc, { id: newId(), word_id: null, sentence: "", options: ["", "", ""], correct_index: 0, explanation: "", order: d.abc.length + 1 }],
    }));

  const remove = async (q: AbcQuestion, n: number) => {
    if (!(await confirm(`Question ${n} will be removed when you save.`, { title: "Delete this question?", confirmLabel: "Delete", destructive: true }))) return;
    await foldAway(q.id);
    setDraft((d) => ({ ...d, abc: d.abc.filter((x) => x.id !== q.id) }));
  };

  return (
    <div className="flex flex-col gap-3">
      {draft.abc.map((q, i) => (
        <Card key={q.id} data-fold={q.id} className="gap-3.5 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--text-primary)]">Question {i + 1}</h2>
            <div className="flex items-center gap-3.5 text-[13px]">
              <label className="flex items-center gap-2">
                <span className="text-[var(--text-secondary)]">Tests word</span>
                <Select
                  value={q.word_id ?? ""}
                  onChange={(e) => set(q.id, { word_id: e.target.value || null })}
                  className="h-[34px] w-auto rounded-[10px] px-2 text-[13px] font-semibold"
                >
                  <option value="">No word</option>
                  {draft.words.map((w) => <option key={w.id} value={w.id}>{w.word || "New word"}</option>)}
                </Select>
              </label>
              <DeleteLink onClick={() => remove(q, i + 1)} />
            </div>
          </div>
          <Labeled label="Sentence — use ___ for the blank">
            <TextInput value={q.sentence} onChange={(e) => set(q.id, { sentence: e.target.value })} placeholder="e.g. Solar power is a ___ source of energy." maxLength={400} />
          </Labeled>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-semibold text-[var(--text-primary)]">Options — tick the correct one</legend>
            <div className="grid grid-cols-3 gap-2.5">
              {q.options.map((text, j) => {
                const correct = q.correct_index === j;
                return (
                  <div
                    key={j}
                    className={cn(
                      "flex h-11 items-center gap-2.5 rounded-xl border-[1.5px] px-3 transition-colors",
                      "focus-within:ring-[3px] focus-within:ring-[color-mix(in_srgb,var(--ink-blue)_14%,transparent)]",
                      correct
                        ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40"
                        : "border-[var(--border-color)] bg-[var(--bg-card)]",
                    )}
                  >
                    <input
                      type="radio"
                      name={`correct-${q.id}`}
                      checked={correct}
                      onChange={() => set(q.id, { correct_index: j as 0 | 1 | 2 })}
                      aria-label={`Option ${LETTERS[j]} is correct`}
                      className="size-[18px] shrink-0 cursor-pointer accent-emerald-600"
                    />
                    <span className="font-mono text-xs font-semibold text-[var(--text-secondary)]">{LETTERS[j]}</span>
                    <input
                      value={text}
                      onChange={(e) => {
                        const options = q.options.slice() as AbcQuestion["options"];
                        options[j] = e.target.value;
                        set(q.id, { options });
                      }}
                      aria-label={`Option ${LETTERS[j]}`}
                      maxLength={80}
                      autoComplete="off"
                      className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-[var(--text-primary)] outline-none"
                    />
                  </div>
                );
              })}
            </div>
          </fieldset>
          <Labeled label="Explanation" note="— shown after answering">
            <TextInput value={q.explanation} onChange={(e) => set(q.id, { explanation: e.target.value })} maxLength={400} />
          </Labeled>
        </Card>
      ))}
      <AddButton onClick={add}>Add ABC question</AddButton>
    </div>
  );
}
