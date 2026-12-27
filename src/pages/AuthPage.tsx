import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams, Link, Navigate } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import Logo from '/logo.svg';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { FloatField } from '../components/ui/FloatField';
import { SegmentedControl } from '../components/appearance/SegmentedControl';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
// The server's own check (api/_lib/emailShape.ts): the browser lets "name@gmail" through.
import { emailProblem } from '@shared/emailShape';
import { AuthAside, DeskStrip } from '../components/auth/AuthAside';
import { deskMood } from '../lib/deskMood';
import { AuthNotice } from '../components/auth/AuthNotice';
import { EmailCodeSignIn, isAddressRefused, sendEmailCode } from '../components/auth/EmailCodeSignIn';
import { TelegramSignIn } from '../components/auth/TelegramSignIn';
import { inTelegram } from '../lib/telegramWebApp';
import { warmGooglePopup } from '../firebase/config';
import { PasswordRequirements } from '../components/auth/PasswordRequirements';
import { unmetPasswordRules } from '../lib/passwordRules';
import { peekInvite, tokenFromPath } from '../lib/centerInvite';

type Mode = 'login' | 'signup' | 'student';

/**
 * What went wrong, in words a student can act on. Firebase's own messages are
 * just "Firebase: Error (auth/invalid-credential)." and cleaned of the code
 * they used to read "Error" and nothing else. Null: nothing to say (the
 * student closed Google's window themselves).
 */
function authErrorMessage(err: unknown, fallback: string): string | null {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return WRONG_PASSWORD;
    case 'auth/invalid-email':
      return 'That email address does not look right. Check it for a typo.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, or sign in with an emailed code instead.';
    case 'auth/network-request-failed':
      return 'No connection to the server. Check your internet and try again.';
    case 'auth/user-disabled':
      return 'This account is switched off. Write to support if you think that is a mistake.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google window. Allow pop-ups for this site and try again.';
  }
  const msg = err instanceof Error ? err.message : '';
  const clean = msg.replace('Firebase: ', '').replace(/\(auth\/.*\)\.?/, '').trim();
  return clean && clean !== 'Error' ? clean : fallback;
}

const WRONG_PASSWORD = 'That email and password do not match. Check them and try again, or use "Forgot password?".';



export function AuthPage() {
  const [params, setParams] = useSearchParams();
  // Where to go once signed in: the page that sent the student here (the
  // Telegram bot's essay link, /tg/...), else the dashboard. Only a path on
  // this site, never another address.
  const nextParam = params.get('next') ?? '';
  const next = /^\/(?![/\\])/.test(nextParam) ? nextParam : '/dashboard';
  const initialMode: Mode = params.get('mode') === 'signup' ? 'signup' : params.get('mode') === 'student' ? 'student' : 'login';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studentLogin, setStudentLogin] = useState('');
  const [studentPassword, setStudentPassword] = useState('');
  const [error, setError] = useState('');
  // The email on the sign-up form is not a full address: that field is marked.
  const [badEmail, setBadEmail] = useState(false);
  const [loading, setLoading] = useState(false);
  // For the student at the desk beside the form (AuthAside).
  const [focus, setFocus] = useState<'email' | 'password' | null>(null);
  const [passwordShown, setPasswordShown] = useState(false);
  // One sign-in at a time. `loading` disables the buttons, but only after the
  // next paint; a quick double tap (or Enter twice) lands before that.
  const inFlight = useRef(false);
  const once = <A extends unknown[]>(job: (...args: A) => Promise<void>) => async (...args: A) => {
    if (inFlight.current) {
      (args[0] as { preventDefault?: () => void } | undefined)?.preventDefault?.();
      return;
    }
    inFlight.current = true;
    try {
      await job(...args);
    } finally {
      inFlight.current = false;
    }
  };
  // Sign-up was tried with a password that misses some rules: those turn red.
  const [showUnmetRules, setShowUnmetRules] = useState(false);
  // Sign in with a code emailed to the student, instead of a password or Google.
  const [useCode, setUseCode] = useState(false);
  // Waits here while the student confirms their email with a code: a new
  // password account, or an old one whose email was never confirmed.
  const [pending, setPending] = useState<{ email: string; password: string; isNew: boolean; sent?: boolean } | null>(null);
  const { signIn, signInWithGoogle, user, loading: authLoading, refreshProfile } = useAuth();
  const navigate = useNavigate();
  // Sent here from a learning center's invite link: say which center, so the
  // student does not lose track of why they are making an account.
  const joinToken = tokenFromPath(next);
  const [joinCenterName, setJoinCenterName] = useState('');
  useEffect(() => {
    if (!joinToken) return;
    let live = true;
    void peekInvite(joinToken).then((r) => {
      if (live && r.ok && r.state !== 'unknown') setJoinCenterName(r.center.name);
    });
    return () => { live = false; };
  }, [joinToken]);
  // The Google button's popup must open straight from the click (phones and Safari block a late one).
  useEffect(() => warmGooglePopup(), []);
  // While auth state is loading, show nothing (avoids a flash of the form before the redirect)
  // While the session is being checked: a quiet spinner, never the form (a
  // signed-in visitor would see it flash before the redirect) and never a
  // blank page that looks broken on a slow phone.
  if (authLoading) {
    return (
      <div role="status" aria-label="Checking whether you are signed in" className="flex min-h-dvh items-center justify-center">
        <span aria-hidden="true" className="size-6 animate-spin rounded-full border-2 border-current border-t-transparent text-ds-muted motion-reduce:animate-none" />
      </div>
    );
  }
  // Already logged in — redirect immediately without rendering the form
  if (user) return <Navigate to={next} replace />;

  const handleSubmit = once(async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBadEmail(false);
    if (mode === 'signup') {
      // Before the code screen, so a typo is fixed here, on the form.
      const bad = emailProblem(email);
      if (bad) {
        setError(bad);
        setBadEmail(true);
        document.getElementById('auth-email')?.focus();
        return;
      }
      if (unmetPasswordRules(password).length > 0) {
        // Said under the field (PasswordRequirements), not in the notice above the form.
        setShowUnmetRules(true);
        document.getElementById('auth-password')?.focus();
        return;
      }
      // The account is created only after the emailed code proves the address
      // is theirs (api/_lib/emailCode.ts), not straight from this form. The
      // code is sent from here, so an address the server refuses (no mail
      // server, a throwaway inbox) is said on this form and the code screen
      // opens only once a code has really gone out.
      setLoading(true);
      try {
        await sendEmailCode(email.trim());
        setPending({ email: email.trim(), password, isNew: true, sent: true });
      } catch (err: unknown) {
        setError((err as Error).message);
        if (isAddressRefused(err)) {
          setBadEmail(true);
          document.getElementById('auth-email')?.focus();
        }
      } finally {
        setLoading(false);
      }
      return;
    }
    // Signing in checks only the shape of the address, so one that worked
    // before is never refused here; a blank or half-typed one is caught
    // without a round trip.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter the email address you signed up with, like name@gmail.com.');
      setBadEmail(true);
      document.getElementById('auth-email')?.focus();
      return;
    }
    setLoading(true);
    try {
      if ((await signIn(email.trim(), password)) === 'confirm-email') {
        // Right password, but nobody ever confirmed the email: no way in until they do.
        setPending({ email: email.trim(), password, isNew: false });
        return;
      }
      navigate(next, { replace: true });
    } catch (err: unknown) {
      setError(authErrorMessage(err, 'Sign-in failed. Try again in a minute.') ?? '');
    } finally {
      setLoading(false);
    }
  });

  const handleStudentLogin = once(async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const loginKey = studentLogin.trim().toLowerCase();
    const fakeEmail = `${loginKey}@writeready.student`;
    const firebaseAuth = getAuth();
    try {
      // Sign in with Firebase Auth (password set when the student was created)
      try {
        await signInWithEmailAndPassword(firebaseAuth, fakeEmail, studentPassword);
      } catch {
        setError('Incorrect login or password. Please check with your learning centre.');
        setLoading(false);
        return;
      }

      // Center students keep free premium access even after the center's
      // own subscription expires, so there's no active-center gate here.
      await refreshProfile();
      navigate(next, { replace: true });
    } catch (err: unknown) {
      setError(authErrorMessage(err, 'Something went wrong. Try again in a minute.') ?? '');
    } finally {
      setLoading(false);
    }
  });

  const handleGoogle = once(async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      navigate(next, { replace: true });
    } catch (err: unknown) {
      setError(authErrorMessage(err, 'Google sign-in failed. Try again in a minute.') ?? '');
    } finally {
      setLoading(false);
    }
  });

  const switchTo = (m: Mode) => {
    // Kept in the address too, so the tab title and a reload match the form.
    setParams((prev) => {
      const q = new URLSearchParams(prev);
      q.set('mode', m);
      return q;
    }, { replace: true });
    setMode(m);
    setError('');
    setBadEmail(false);
    setShowUnmetRules(false);
    setUseCode(false);
    setPending(null);
  };

  // The rules a new password needs, under the field while signing up.
  const showRules = mode === 'signup';

  const title =
    mode === 'student'
      ? 'Learning centre sign-in'
      : pending
      ? 'Confirm your email'
      : useCode
      ? 'Sign in with a code'
      : mode === 'login'
      ? 'Welcome back'
      : 'Create your free account';

  const subtitle =
    mode === 'student'
      ? 'Use the login and password your centre gave you.'
      : pending
      ? pending.isNew
        ? 'One last step: enter the code we emailed you.'
        : 'Your email was never confirmed. This is needed once.'
      : useCode
      ? 'We will email you a 6-digit code. No password needed.'
      : joinCenterName
      ? mode === 'login'
        ? `Sign in, then you come back to finish joining ${joinCenterName}.`
        : `You're joining ${joinCenterName}. Its plan is added when you finish.`
      : mode === 'login'
      ? 'Sign in to pick up where you left off.'
      : 'Your first mock exam is free. No card needed.';

  // A wrong email or password: both fields are marked, and typing clears it.
  const badCredentials = error === WRONG_PASSWORD;

  // The Sign in / Create account switch, on the two main forms only.
  const showSwitch = mode !== 'student' && !pending && !useCode;

  const desk = deskMood({
    signingUp: mode === 'signup',
    view: pending ? 'code' : useCode ? 'forgot' : mode === 'student' ? 'centre' : 'form',
    focus,
    passwordShown,
    problem: !!error || showUnmetRules,
    busy: loading,
  });
  // The nameplate takes the first word of the email, as it is typed.
  const name = (mode === 'student' ? studentLogin : email).match(/^\p{L}+/u)?.[0].slice(0, 12);
  const plate = name ? `${name[0].toUpperCase()}${name.slice(1)}’s desk` : 'Your desk';

  return (
    // The gaps and the field height shrink with the screen's height (--auth-gap,
    // --auth-field), so the whole form shows without scrolling on a laptop or a
    // phone. The aside is one screen tall and never adds to the page.
    <div className="grid min-h-dvh bg-[var(--bg-card)] font-sans [--auth-field:clamp(2.5rem,6dvh,3rem)] [--auth-gap:clamp(0.5rem,1.75dvh,1.25rem)] dark:bg-[var(--bg-base)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <AuthAside {...desk} plate={plate} />

      <main id="main-content" tabIndex={-1} className="flex min-w-0 flex-col outline-none">
        <div className="flex h-[clamp(2.75rem,7dvh,4rem)] shrink-0 items-center px-4 sm:px-8">
          {/* The margin carries the logo from 1024px; below that it is here. */}
          <Link
            to="/"
            className="flex items-center gap-2 rounded-lg font-display font-extrabold text-[var(--text-primary)] no-underline focus-ring focus-visible:ring-offset-2 lg:hidden"
          >
            <img src={Logo} width={32} height={32} className="size-8" alt="" />
            <span>
              WriteReady <span className="text-[var(--ink-blue)]">IELTS</span>
            </span>
          </Link>
          <Link
            to="/"
            className="hidden items-center gap-1.5 rounded-md text-sm font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)] focus-ring focus-visible:ring-offset-2 lg:inline-flex"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to home
          </Link>
        </div>

        {/* Anchored near the top, not centred: switching between Sign in and
            Create account changes the form's height, and a centred form would
            jump. */}
        <div className="flex flex-1 justify-center px-4 pb-2 pt-[clamp(0.25rem,4dvh,4.5rem)] sm:px-8 sm:pb-[var(--auth-gap)]">
          <div
            className="w-full max-w-[420px]"
            onFocus={(e) => {
              const { id } = e.target;
              // The eye button keeps the password in view.
              if (id === 'auth-password' || id === 's-pass' || e.target.hasAttribute('aria-pressed')) setFocus('password');
              else if (id === 'auth-email' || id === 's-login' || id === 'code-email') setFocus('email');
              else setFocus(null);
            }}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(null); }}
          >
            {/* Phones taller than the form needs; shorter ones get the form alone. */}
            <DeskStrip {...desk} className="mb-4 hidden [@media(min-height:860px)]:flex lg:!hidden" />

            {showSwitch && (
              <>
                <span id="auth-switch-label" className="sr-only">Sign in or create an account</span>
                <SegmentedControl<'login' | 'signup'>
                  value={mode === 'signup' ? 'signup' : 'login'}
                  onChange={switchTo}
                  labelledBy="auth-switch-label"
                  options={[
                    { value: 'login', label: 'Sign in' },
                    { value: 'signup', label: 'Create account' },
                  ]}
                  className="mb-[calc(var(--auth-gap)*1.5)] rounded-full [&>button]:rounded-full"
                />
              </>
            )}

            <h1 className="font-display text-[1.75rem] font-extrabold leading-[1.15] tracking-[-0.03em] text-balance text-[var(--text-primary)]">{title}</h1>
            <p className="mt-1 text-[0.9375rem] leading-relaxed text-[var(--text-secondary)]">{subtitle}</p>

            <div className="mt-[calc(var(--auth-gap)*1.5)]">
              {error && !useCode && !pending && <AuthNotice id="auth-error" className="mb-4">{error}</AuthNotice>}

              {mode === 'student' ? (
                <form onSubmit={handleStudentLogin} className="flex flex-col gap-[var(--auth-gap)]">
                  <FloatField id="s-login" label="Login from your centre">
                    <Input
                      id="s-login"
                      name="username"
                      type="text"
                      spellCheck={false}
                      value={studentLogin}
                      onChange={(e) => setStudentLogin(e.target.value)}
                      required
                      placeholder=" "
                      autoComplete="username"
                      className={FIELD}
                    />
                  </FloatField>
                  <FloatField id="s-pass" label="Password from your centre">
                    <PasswordInput
                      onShowChange={setPasswordShown}
                      id="s-pass"
                      name="password"
                      autoComplete="current-password"
                      value={studentPassword}
                      onChange={(e) => setStudentPassword(e.target.value)}
                      required
                      placeholder=" "
                      className={FIELD}
                    />
                  </FloatField>
                  <Button type="submit" loading={loading} className={`mt-1 ${BIG_BUTTON}`}>
                    {loading ? 'Signing in…' : 'Sign in'}
                  </Button>
                </form>
              ) : pending ? (
                <EmailCodeSignIn
                  initialEmail={pending.email}
                  password={pending.password}
                  codeSent={pending.sent}
                  submitLabel={pending.isNew ? 'Create account' : 'Confirm and sign in'}
                  onSignedIn={() => navigate(next, { replace: true })}
                  onBack={() => setPending(null)}
                  onBadEmail={(message) => {
                    // A throwaway inbox or a domain that takes no mail: back to the form, where the address can be changed.
                    setPending(null);
                    setError(message);
                    setBadEmail(true);
                  }}
                />
              ) : useCode ? (
                <EmailCodeSignIn
                  initialEmail={email}
                  onSignedIn={() => navigate(next, { replace: true })}
                  onBack={() => { setUseCode(false); setError(''); }}
                />
              ) : (
                <>
                  <div className="flex flex-col gap-2.5">
                    {/* First: in Uzbekistan Telegram is the easiest way in. On both
                        tabs, since it makes an account when there is none
                        (api/_lib/routes/tgApp.ts, 'login'). Not inside Telegram,
                        where /app signs in by itself. */}
                    {!inTelegram() && (
                      <TelegramSignIn
                        className={BIG_BUTTON}
                        disabled={loading}
                        onBusy={setLoading}
                        onError={setError}
                        onSignedIn={() => navigate(next, { replace: true })}
                      />
                    )}
                    <Button type="button" variant="outline" onClick={handleGoogle} disabled={loading} className={BIG_BUTTON}>
                      <GoogleIcon />
                      Continue with Google
                    </Button>
                  </div>

                  <div className="my-[var(--auth-gap)] flex items-center gap-3" aria-hidden="true">
                    <div className="h-px flex-1 bg-[var(--border-color)]" />
                    <span className="text-xs font-medium text-[var(--text-secondary)]">or with email</span>
                    <div className="h-px flex-1 bg-[var(--border-color)]" />
                  </div>

                  <form onSubmit={handleSubmit} className="flex flex-col gap-[var(--auth-gap)]">
                    <FloatField id="auth-email" label="Email">
                      <Input
                        id="auth-email"
                        name="email"
                        type="email"
                        spellCheck={false}
                        value={email}
                        onChange={(e) => { setEmail(e.target.value); if (badCredentials || badEmail) { setError(''); setBadEmail(false); } }}
                        required
                        placeholder=" "
                        autoComplete="email"
                        aria-invalid={badCredentials || badEmail || undefined}
                        aria-describedby={badCredentials || badEmail ? 'auth-error' : undefined}
                        className={`${FIELD} ${badCredentials || badEmail ? INVALID : ''}`}
                      />
                    </FloatField>
                    <div className="flex flex-col gap-1.5">
                      <FloatField id="auth-password" label={mode === 'signup' ? 'Choose a password' : 'Password'}>
                      <PasswordInput
                        onShowChange={setPasswordShown}
                        id="auth-password"
                        name="password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (badCredentials) setError('');
                          // Every rule met now: the red marks are done with.
                          if (showUnmetRules && unmetPasswordRules(e.target.value).length === 0) setShowUnmetRules(false);
                        }}
                        required
                        placeholder=" "
                        // Sign-up checks the rules below itself; the browser's own
                        // "too short" bubble would get in first with a different message.
                        minLength={mode === 'signup' ? undefined : 6}
                        aria-describedby={showRules ? 'password-rules' : badCredentials ? 'auth-error' : undefined}
                        aria-invalid={badCredentials || (showRules && showUnmetRules && unmetPasswordRules(password).length > 0) ? true : undefined}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        className={`${FIELD} ${badCredentials ? INVALID : ''}`}
                      />
                      </FloatField>
                      {mode === 'login' && (
                        // There is no password reset, so this is the way back in for
                        // a forgotten password. Also handy on a shared computer.
                        <button
                          type="button"
                          onClick={() => { setUseCode(true); setError(''); }}
                          disabled={loading}
                          className={`self-end text-sm ${LINK_BUTTON}`}
                        >
                          Forgot password?
                        </button>
                      )}
                      {showRules && <PasswordRequirements id="password-rules" password={password} showUnmet={showUnmetRules} />}
                    </div>
                    <Button type="submit" loading={loading} className={`mt-1 ${BIG_BUTTON}`}>
                      {mode === 'login' ? (loading ? 'Signing in…' : 'Sign in') : loading ? 'Checking your email…' : 'Create account'}
                    </Button>
                  </form>

                  {mode === 'signup' && (
                    <p className="mt-2 text-center text-xs leading-relaxed text-[var(--text-secondary)]">
                      With email, we send a 6-digit code to confirm the address is yours. By creating an account in any of these ways, you confirm you are 13 or older and agree to our{' '}
                      <Link to="/terms" className="font-medium text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--ink-blue)]">
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link to="/privacy" className="font-medium text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--ink-blue)]">
                        Privacy Policy
                      </Link>
                      . Under 18? Ask a parent, guardian or teacher to agree with you.
                    </p>
                  )}
                </>
              )}
            </div>

            {/* There are no learning centres yet, so the form does not offer their
                sign-in; an old ?mode=student link still opens it, with a way out. */}
            {mode === 'student' && (
              <div className="mt-[var(--auth-gap)] border-t border-[var(--border-color)] pt-[var(--auth-gap)] text-center text-sm text-[var(--text-secondary)]">
                <p>
                  Not from a learning centre?{' '}
                  <button type="button" onClick={() => switchTo('login')} className={LINK_BUTTON}>
                    Sign in here
                  </button>
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

/**
 * Fields on the sign-in page run up to 48px tall with 16px text: bigger to
 * hit, and a phone does not zoom into them. The height comes from
 * --auth-field, which shrinks to 40px on a short screen.
 */
const FIELD = 'h-[var(--auth-field,3rem)] rounded-xl px-4 text-base focus-visible:ring-[var(--ring)]';
const INVALID = 'border-red-500 focus-visible:ring-red-500/40 dark:border-red-400';
const BIG_BUTTON = 'h-[var(--auth-field,3rem)] w-full rounded-full text-[0.9375rem] font-bold';

const LINK_BUTTON =
  'cursor-pointer rounded border-0 bg-transparent p-0 font-semibold text-[var(--ink-blue)] underline-offset-4 hover:underline focus-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853" />
      <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05" />
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335" />
    </svg>
  );
}
