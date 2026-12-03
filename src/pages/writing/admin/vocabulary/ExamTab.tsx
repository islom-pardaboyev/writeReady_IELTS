import { useState, type KeyboardEvent } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/staff/parts";
import type { ExamQuestion } from "@shared/vocab/model";
import { newId } from "./draft";
import type { TabProps } from "./TopicEditor";
import { AddButton, Card, DeleteLink, Labeled, Select, TextArea, TextInput, TINT, TINT_BORDER } from "./ui";
import { NumberInput } from "@/components/ui/number-input";

export function ExamTab({ draft, setDraft, confirm }: TabProps) {
  const set = (id: string, patch: Partial<ExamQuestion>) =>
    setDraft((d) => ({ ...d, exam: d.exam.map((q) => (q.id === id ? { ...q, ...patch } : q)) }));

  const add = () =>
    setDraft((d) => ({
      ...d,
      exam: [...d.exam, {
        id: newId(), task_type: "task2", prompt: "", mock_enabled: true, time_limit_min: 40,
        practice_enabled: true, hint: null, target_words: [], order: d.exam.length + 1,
      }],
    }));

  const remove = async (q: ExamQuestion, n: number) => {
    if (!(await confirm(`Exam question ${n} will be removed when you save.`, { title: "Delete this exam question?", confirmLabel: "Delete", destructive: true }))) return;
    setDraft((d) => ({ ...d, exam: d.exam.filter((x) => x.id !== q.id) }));
  };

  return (
    <div className="flex flex-col gap-3">
      {draft.exam.map((q, i) => (
        <Card key={q.id} className="gap-3.5 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-[15px] font-extrabold text-[var(--text-primary)]">Exam question {i + 1}</h2>
              <Select
                aria-label="Task type"
                value={q.task_type}
                onChange={(e) => {
                  const task_type = e.target.value as ExamQuestion["task_type"];
                  // The usual exam time comes along while the old one was the other task's default.
                  const usual = q.time_limit_min === (q.task_type === "task1" ? 20 : 40);
                  set(q.id, { task_type, ...(usual ? { time_limit_min: task_type === "task1" ? 20 : 40 } : {}) });
                }}
                className="h-[34px] w-auto rounded-[10px] px-2 text-[13px] font-semibold"
              >
                <option value="task2">Writing Task 2</option>
                <option value="task1">Writing Task 1</option>
              </Select>
            </div>
            <DeleteLink onClick={() => remove(q, i + 1)} />
          </div>
          <Labeled label="Prompt">
            <TextArea rows={2} value={q.prompt} onChange={(e) => set(q.id, { prompt: e.target.value })} maxLength={2000} />
          </Labeled>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2.5 rounded-[14px] border border-[var(--border-color)] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[var(--text-primary)]">Mock mode</span>
                <Switch checked={q.mock_enabled} onChange={(v) => set(q.id, { mock_enabled: v })} label={`Mock mode for exam question ${i + 1}`} />
              </div>
              <label className={cn("flex items-center gap-2.5 text-[13px] text-[var(--text-primary)]", !q.mock_enabled && "opacity-50")}>
                Time limit
                <NumberInput
                  component={TextInput}
                  min={0}
                  max={180}
                  disabled={!q.mock_enabled}
                  value={q.time_limit_min}
                  onValueChange={(n) => set(q.id, { time_limit_min: Math.min(180, n ?? 0) })}
                  className="h-9 w-16 rounded-[10px] px-2.5 font-semibold"
                />
                min
              </label>
            </div>
            <div className="flex flex-col gap-2.5 rounded-[14px] border border-[var(--border-color)] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[var(--text-primary)]">Practice mode</span>
                <Switch checked={q.practice_enabled} onChange={(v) => set(q.id, { practice_enabled: v })} label={`Practice mode for exam question ${i + 1}`} />
              </div>
              <TextInput
                aria-label="Hint shown in practice mode"
                disabled={!q.practice_enabled}
                value={q.hint ?? ""}
                onChange={(e) => set(q.id, { hint: e.target.value || null })}
                placeholder="Hint shown in practice mode"
                maxLength={300}
                className="h-9 rounded-[10px] px-2.5 text-[13px]"
              />
            </div>
          </div>
          <TargetWords
            words={q.target_words}
            onChange={(target_words) => set(q.id, { target_words })}
            suggestions={draft.words.map((w) => w.word).filter(Boolean)}
          />
        </Card>
      ))}
      <AddButton onClick={add}>Add exam question</AddButton>
    </div>
  );
}

/** Chips with × and a "+ add" that turns into a small input (Enter or comma adds). */
function TargetWords({ words, onChange, suggestions }: { words: string[]; onChange: (w: string[]) => void; suggestions: string[] }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const listId = `target-words-${suggestions.length}`;

  const commit = () => {
    const parts = text.split(",").map((s) => s.trim()).filter(Boolean);
    const have = new Set(words.map((w) => w.toLowerCase()));
    const next = [...words];
    for (const p of parts) if (!have.has(p.toLowerCase())) { next.push(p); have.add(p.toLowerCase()); }
    if (next.length !== words.length) onChange(next.slice(0, 20));
    setText("");
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); commit(); }
    if (e.key === "Escape") { setText(""); setAdding(false); }
    if (e.key === "Backspace" && !text && words.length) onChange(words.slice(0, -1));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-[var(--text-primary)]">
        Target words <span className="font-medium text-[var(--text-secondary)]">— the AI checks the answer for these</span>
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {words.map((w) => (
          <span key={w} className={cn("inline-flex items-center gap-1 rounded-full py-1.5 pl-2.5 pr-1.5 text-[13px] font-semibold text-[var(--ink-blue)]", TINT)}>
            {w}
            <button
              type="button"
              aria-label={`Remove ${w}`}
              onClick={() => onChange(words.filter((x) => x !== w))}
              className="rounded-full p-0.5 hover:bg-[color-mix(in_srgb,var(--ink-blue)_15%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        {adding ? (
          <>
            <input
              autoFocus
              list={listId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
              onBlur={() => { commit(); setAdding(false); }}
              placeholder="word, then Enter"
              aria-label="Add a target word"
              maxLength={60}
              className={cn("h-8 w-40 rounded-full border-[1.5px] bg-[var(--bg-card)] px-3 text-[13px] font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--ink-blue)]", TINT_BORDER)}
            />
            <datalist id={listId}>{suggestions.filter((s) => !words.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={cn("inline-flex items-center gap-1 rounded-full border-[1.5px] border-dashed px-2.5 py-[5px] text-[13px] font-semibold text-[var(--ink-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]", TINT_BORDER)}
          >
            <Plus size={12} aria-hidden="true" />
            add
          </button>
        )}
      </div>
    </div>
  );
}
