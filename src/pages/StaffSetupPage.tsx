import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { StaffCard } from "@/components/staff/StaffLogin";
import { Field, Notice } from "@/components/staff/parts";
import { peekSetupLink, setStaffPassword, type LinkState, type StaffKind } from "@/lib/staffSetup";

/**
 * /setup/:token — a teacher or learning center chooses their own password
 * with the one-time link the admin sent them (api/_lib/routes/staffSetup.ts).
 */

const MIN_PASSWORD = 8;

const DEAD: Record<Exclude<LinkState, "ok">, { title: string; text: string }> = {
  expired: { title: "This link has ended", text: "Setup links work for 48 hours. Ask WriteReady for a new one." },
  used: { title: "This link was already used", text: "If you forgot your password, ask WriteReady for a new link." },
  stopped: { title: "This link was replaced", text: "A newer link was made, so this one no longer works. Use the latest link you got." },
  unknown: { title: "This link does not work", text: "Check that you copied all of it, or ask WriteReady for a new one." },
};

const KIND_LABEL: Record<StaffKind, string> = { center: "Learning center", teacher: "Teacher" };

type View =
  | { step: "loading" }
  | { step: "error"; message: string }
  | { step: "dead"; state: Exclude<LinkState, "ok"> }
  | { step: "form"; kind: StaffKind; name: string; login: string };

export function StaffSetupPage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const [view, setView] = useState<View>({ step: "loading" });
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setView({ step: "loading" });
    const r = await peekSetupLink(token);
    if (!r.ok) return setView({ step: "error", message: r.error });
    if (r.state !== "ok" || !r.kind) return setView({ step: "dead", state: r.state === "ok" ? "unknown" : r.state });
    setView({ step: "form", kind: r.kind, name: r.name ?? "", login: r.login ?? "" });
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== repeat) return setError("The two passwords are not the same.");
    setError("");
    setSaving(true);
    const r = await setStaffPassword(token, password);
    if (r.ok) {
      navigate(`${r.portal}?login=${encodeURIComponent(r.login)}`, { replace: true });
      return;
    }
    setSaving(false);
    if (r.state && r.state !== "ok") return setView({ step: "dead", state: r.state });
    setError(r.error);
  };

  if (view.step === "loading") {
    return (
      <StaffCard title="Choose your password" description="Checking your link…">
        <div aria-hidden="true" className="mt-6 flex flex-col gap-3">
          <div className="h-10 animate-pulse rounded-lg bg-[var(--bg-subtle)] motion-reduce:animate-none" />
          <div className="h-10 animate-pulse rounded-lg bg-[var(--bg-subtle)] motion-reduce:animate-none" />
        </div>
      </StaffCard>
    );
  }

  if (view.step === "error") {
    return (
      <StaffCard title="Choose your password" description="Your link could not be checked.">
        <Notice tone="error" className="mt-6">{view.message}</Notice>
        <Button type="button" variant="outline" className="mt-4 w-full" onClick={() => void load()}>
          Try again
        </Button>
      </StaffCard>
    );
  }

  if (view.step === "dead") {
    const d = DEAD[view.state];
    return <StaffCard title={d.title} description={d.text}>{null}</StaffCard>;
  }

  return (
    <StaffCard
      title="Choose your password"
      description={
        <>
          For <span className="font-semibold text-[var(--text-primary)]">{view.name}</span> · {KIND_LABEL[view.kind]} · login{" "}
          <span className="font-mono text-[var(--text-primary)]">{view.login}</span>
        </>
      }
      footer="Only you will know this password. WriteReady cannot see it."
    >
      <form onSubmit={save} className="mt-6 flex flex-col gap-4" noValidate>
        {/* Lets password managers save the login together with the new password. */}
        <input type="text" name="username" autoComplete="username" value={view.login} readOnly hidden />
        <Field label="New password" htmlFor="setup-password" hint={`At least ${MIN_PASSWORD} characters.`}>
          <PasswordInput
            id="setup-password"
            name="new-password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
        </Field>
        <Field label="Repeat it" htmlFor="setup-repeat">
          <PasswordInput
            id="setup-repeat"
            name="repeat-password"
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
          />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" loading={saving} className="mt-1 w-full">
          {saving ? "Saving…" : "Save password"}
        </Button>
      </form>
    </StaffCard>
  );
}
