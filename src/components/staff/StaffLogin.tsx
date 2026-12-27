import { useState, type FormEvent, type ReactNode } from "react";
import Logo from "/logo.svg";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Field, Notice } from "./parts";
import teacherArt from "@/assets/people/teacher.svg";

/** The staff panels' centered card: the sign-in form and the setup page (/setup/:token). */
export function StaffCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="staff-shell flex min-h-dvh items-center justify-center bg-[var(--bg-base)] px-4 py-10 text-[var(--text-primary)]">
      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex items-center gap-2.5">
          <img src={Logo} width={36} height={36} alt="" />
          <span className="text-base font-bold">WriteReady</span>
        </div>
        <div className="overflow-hidden rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)]">
          <div className="flex h-32 items-end justify-center bg-brand-600 pt-3">
            <img src={teacherArt} alt="" className="block h-28 w-auto" />
          </div>
          <div className="p-6 sm:p-8">
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em]">{title}</h1>
            <div className="mt-1 text-sm text-[var(--text-secondary)]">{description}</div>
            {children}
          </div>
        </div>
        {footer && <div className="mt-5 text-sm text-[var(--text-secondary)]">{footer}</div>}
      </div>
    </div>
  );
}

/** The login a setup link sent here with (`?login=`), to fill in the form. */
function loginFromAddress(): string {
  try {
    return new URLSearchParams(window.location.search).get("login")?.slice(0, 80) ?? "";
  } catch {
    return "";
  }
}

/**
 * Shared sign-in card for the staff panels. `onSubmit` resolves to an error
 * message to show, or null on success.
 */
export function StaffLogin({
  title,
  description,
  loginLabel = "Login",
  onSubmit,
  footer,
}: {
  title: string;
  description: string;
  loginLabel?: string;
  onSubmit: (login: string, password: string) => Promise<string | null>;
  footer?: ReactNode;
}) {
  const [login, setLogin] = useState(loginFromAddress);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handle = async (e: FormEvent) => {
    e.preventDefault();
    if (!login.trim() || !password) {
      setError(`Enter your ${loginLabel.toLowerCase()} and password.`);
      return;
    }
    setLoading(true);
    setError("");
    const message = await onSubmit(login.trim(), password);
    if (message) {
      setError(message);
      setLoading(false);
    }
  };

  return (
    <StaffCard title={title} description={description} footer={footer}>
          <form onSubmit={handle} className="mt-6 flex flex-col gap-4" noValidate>
            <Field label={loginLabel} htmlFor="staff-login">
              <Input
                id="staff-login"
                name="username"
                autoComplete="username"
                spellCheck={false}
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                autoFocus={!login}
              />
            </Field>
            <Field label="Password" htmlFor="staff-password">
              <PasswordInput
                id="staff-password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus={!!login}
              />
            </Field>
            {error && <Notice tone="error">{error}</Notice>}
            <Button type="submit" loading={loading} className="mt-1 w-full">
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
    </StaffCard>
  );
}
