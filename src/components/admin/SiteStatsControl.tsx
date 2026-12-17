import { Figure } from "@/components/ui/Reveal";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Notice } from "@/components/staff/parts";
import { loadSiteStatsAdmin, saveSiteStats, type SiteStatsAdmin } from "@/lib/siteStats";
import { NumberInput } from '@/components/ui/number-input';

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
    <section className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4 px-5 py-4">
        <Field label="Students signed up" htmlFor="stat-students" hint={<Figure loading={!data}>{data && `Leave empty to show the real count (${data.real.students.toLocaleString("en-US")})`}</Figure>}>
          <NumberInput id="stat-students" name="stat-students" autoComplete="off" placeholder={data ? String(data.real.students) : ""} value={students} onValueChange={(n) => setStudents(n === null ? "" : String(n))} />
        </Field>
        <Field label="Real exam questions" htmlFor="stat-questions" hint={<Figure loading={!data}>{data && `Leave empty to show the real count (${data.real.questions.toLocaleString("en-US")})`}</Figure>}>
          <NumberInput id="stat-questions" name="stat-questions" autoComplete="off" placeholder={data ? String(data.real.questions) : ""} value={questions} onValueChange={(n) => setQuestions(n === null ? "" : String(n))} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--ad-divider)] bg-[var(--ad-surface)] px-5 py-3">
        {notice && <div className="mr-auto min-w-0 flex-1"><Notice tone={notice.tone}>{notice.text}</Notice></div>}
        <Button onClick={save} loading={saving} disabled={!data}>Save</Button>
      </div>
    </section>
  );
}
