import { useState, type FormEvent, type ReactNode } from "react";
import Logo from "/logo.svg";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Field, Notice } from "./parts";
import teacherArt from "@/assets/people/teacher.svg";

/** Each portal has its own colour and drawing, so nobody signs in at the wrong one. */
const TONES = {
  lilac: "bg-[#dcd0ff] dark:bg-[#2c2662]",
  mint: "bg-[#bdeedb] dark:bg-[#123b2e]",
  amber: "bg-[#ffdf8a] dark:bg-[#3d3214]",
} as const;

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
  tone,
  art,
  points,
}: {
  title: string;
  description: string;
  loginLabel?: string;
  tone: keyof typeof TONES;
  /** A drawing from src/assets/people. */
  art: string;
  /** What this portal is for, in three short lines. */
  points: readonly string[];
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
    <div className="staff-shell flex min-h-dvh items-center justify-center bg-[var(--bg-base)] px-4 py-8 text-[var(--text-primary)]">
      <div className="grid w-full max-w-[420px] overflow-hidden rounded-[22px] border border-[var(--border-color)] bg-[var(--bg-card)] md:max-w-[880px] md:grid-cols-2">
        <div className={`${TONES[tone]} relative flex flex-col p-6 text-[#14132b] md:p-9 dark:text-[var(--text-primary)]`}>
          <div className="flex items-center gap-2.5">
            <img src={Logo} width={36} height={36} alt="" />
            <span className="font-display text-base font-extrabold">WriteReady</span>
          </div>
          <ul className="mt-9 hidden flex-col gap-3 md:flex">
            {points.map((point) => (
              <li key={point} className="rounded-[14px] bg-white/70 px-4 py-3 text-[15px] font-semibold dark:bg-black/25">
                {point}
              </li>
            ))}
          </ul>
          <img
            src={art}
            alt=""
            className="absolute bottom-0 right-4 h-[76px] w-auto md:static md:-mb-9 md:mt-auto md:h-[190px] md:self-center md:pt-6"
          />
        </div>
        <div className="flex flex-col justify-center p-6 sm:p-9">
          <h1 className="font-display text-[28px] font-extrabold leading-[1.15] tracking-[-0.025em]">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{description}</p>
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
            <Button type="submit" loading={loading} className="mt-1 h-11 w-full">
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          {footer && <div className="mt-5 text-sm leading-6 text-[var(--text-secondary)]">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
