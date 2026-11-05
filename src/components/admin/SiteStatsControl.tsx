import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Field, Notice } from "@/components/staff/parts";
import { loadSiteStatsAdmin, saveSiteStats, type SiteStatsAdmin } from "@/lib/siteStats";

/**
 * Admin -> Settings -> Home page numbers. The two figures on the home page's
 * first screen are the real counts (students signed up, real exam questions in
 * the writing modes). Type a number to show your own instead; leave a box empty
 * to go back to the real count. See api/_lib/routes/siteStats.ts.
 */
export function SiteStatsControl() {
  const [data, setData] = useState<SiteStatsAdmin | null>(null);
  const [students, setStudents] = useState("");
  const [questions, setQuestions] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const apply = (d: SiteStatsAdmin) => {
    setData(d);
    setStudents(d.set.students === null ? "" : String(d.set.students));
    setQuestions(d.set.questions === null ? "" : String(d.set.questions));
  };

  useEffect(() => {
    loadSiteStatsAdmin().then(apply).catch((e) => setNotice({ tone: "error", text: e instanceof Error ? e.message : "Could not load the numbers." }));
  }, []);

  const parse = (v: string): number | null | undefined => {
    const t = v.trim().replace(/[\s,]/g, "");
    if (t === "") return null;
    return /^\d+$/.test(t) ? Number(t) : undefined;
  };

  const save = async () => {
    const s = parse(students);
    const q = parse(questions);
    if (s === undefined || q === undefined) {
      setNotice({ tone: "error", text: "Use whole numbers only, or leave a box empty." });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      apply(await saveSiteStats(s, q));
      setNotice({ tone: "success", text: "Saved. The home page shows the new numbers within about five minutes." });
    } catch (e) {
      setNotice({ tone: "error", text: e instanceof Error ? e.message : "Could not save. Try again." });
    }
    setSaving(false);
  };

  return (
    <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
      <header className="px-5 pt-4 pb-4">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Home page numbers</h2>
        <p className="mt-0.5 max-w-[62ch] text-sm text-[var(--text-secondary)]">
          The figures on the home page's first screen. They are the real counts. Type a number to show your own instead, or leave
          the box empty to show the real count.
        </p>
      </header>
      <div className="grid gap-4 border-t border-[var(--border-color)] px-5 py-4 sm:grid-cols-2">
        <Field label="Students signed up" htmlFor="stat-students" hint={data ? `Real count now: ${data.real.students.toLocaleString("en-US")}` : "Loading…"}>
          <Input id="stat-students" name="stat-students" inputMode="numeric" autoComplete="off" placeholder={data ? String(data.real.students) : ""} value={students} onChange={(e) => setStudents(e.target.value)} />
        </Field>
        <Field label="Real exam questions" htmlFor="stat-questions" hint={data ? `Real count now: ${data.real.questions.toLocaleString("en-US")}` : "Loading…"}>
          <Input id="stat-questions" name="stat-questions" inputMode="numeric" autoComplete="off" placeholder={data ? String(data.real.questions) : ""} value={questions} onChange={(e) => setQuestions(e.target.value)} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-color)] px-5 py-3">
        <Button size="sm" onClick={save} loading={saving} disabled={!data}>Save</Button>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      </div>
    </section>
  );
}
