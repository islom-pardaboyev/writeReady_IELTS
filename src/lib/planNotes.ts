// The notes a student writes in Practice Mode's planning box
// (src/components/writing/PlanNotes.tsx), and how a saved draft gives them back.

/** Three short lines a student jots down before writing. */
export type PlanLines = [string, string, string];
export type Plans = Record<1 | 2, PlanLines>;

export const emptyPlans = (): Plans => ({ 1: ["", "", ""], 2: ["", "", ""] });

/** Plans as a saved draft holds them. Storage can hold anything, so every line is checked. */
export function readPlans(raw: unknown): Plans {
  const from = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const lines = (v: unknown): PlanLines => {
    const a = Array.isArray(v) ? v : [];
    const line = (i: number) => (typeof a[i] === "string" ? (a[i] as string).slice(0, 300) : "");
    return [line(0), line(1), line(2)];
  };
  return { 1: lines(from[1]), 2: lines(from[2]) };
}

export const hasPlan = (plans: Plans) => [...plans[1], ...plans[2]].some((line) => line.trim() !== "");
