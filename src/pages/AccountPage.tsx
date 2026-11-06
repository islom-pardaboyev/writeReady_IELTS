import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useLocation, Link } from 'react-router';
import { Check, ChevronDown, LogOut } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useUsage } from '../hooks/useUsage';
import { AppShell } from '../components/layout/AppShell';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { PasswordInput } from '../components/ui/PasswordInput';
import { PasswordRequirements } from '../components/auth/PasswordRequirements';
import { unmetPasswordRules } from '../lib/passwordRules';
import { VerifiedCards } from '../components/ui/VerifiedCards';
import { PreferencesCard } from '../components/account/PreferencesCard';
import { Meter, ProfileAvatar } from '../components/profile/parts';
import { PHOTO_UPLOAD_ID, PhotoSection } from '../components/profile/PhotoEditor';
import { PLAN_INFO, isPaidPlan, planBadgeVariant } from '../lib/plans';
import { hasFreeReportThisWeek } from '../lib/weeklyFree';
import { joinedDate, profileName } from '../lib/profileInfo';
import { useConfirm } from '../hooks/useConfirm';
import { leaveCenter } from '../lib/centerInvite';

type AccountSection = 'appearance' | 'profile' | 'shortcuts' | 'password';
const SECTIONS: { id: AccountSection; label: string }[] = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'profile', label: 'Profile' },
  { id: 'shortcuts', label: 'Shortcuts' },
  { id: 'password', label: 'Password' },
];

// The links the rest of the site uses (#shortcuts from the shortcut list,
// #photo and #edit-profile from the dashboard) open the section they belong to.
function sectionFromHash(hash: string): AccountSection {
  const id = hash.slice(1);
  if (id === 'edit-profile' || id === 'photo') return 'profile';
  if (id === 'shortcuts') return 'shortcuts';
  if (id === 'password') return 'password';
  return 'appearance';
}

function friendlyAuthError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : fallback;
  const cleaned = msg.replace('Firebase: ', '').replace(/\(auth\/.*\)\.?/, '').trim();
  return cleaned || fallback;
}

const PRO_FEATURES = [
  'Real exam-style prompts',
  'Sentence-by-sentence feedback',
  'Priority fixes and a plan for the next band',
  'Full essay report (4 criteria)',
  'Up to 15 better words for your own essay',
  'High-level sample essays',
];

const longDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const monthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const whole = new Intl.NumberFormat();
// A plan's allowance renews at 00:00 UTC on its day (api/_lib/planCycle.ts).
const renewDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });

// My Account. Who you are, then what you have (plan, AI checks, balance) in
// three colour fields, then the things you change: Profile and Preferences.
// Verified score cards close the page.
export function AccountPage() {
  const { user, profile, logOut, updateDisplayName, changePassword, avatarUrl, refreshProfile, loading: authLoading } = useAuth();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const { usage } = useUsage(user?.uid ?? null);
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [section, setSection] = useState<AccountSection>(() => sectionFromHash(hash));
  useEffect(() => { if (hash) setSection(sectionFromHash(hash)); }, [hash]);
  const editCardRef = useRef<HTMLDivElement>(null);

  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSuccess, setNameSuccess] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [showUnmetRules, setShowUnmetRules] = useState(false);

  useEffect(() => {
    // Wait for Firebase Auth to finish rehydrating before deciding the visitor
    // is signed out — otherwise a hard refresh on /account bounces a signed-in
    // user to /auth before their session has a chance to load.
    if (!authLoading && !user) navigate('/auth');
  }, [user, authLoading, navigate]);

  // The dashboard's "Edit profile" button lands here, and its camera button
  // on #photo, ready to choose a file. The card only exists once the profile
  // has loaded, so wait for it.
  const hasProfile = !!profile;
  useEffect(() => {
    if (!hasProfile) return;
    if (hash === '#edit-profile') editCardRef.current?.scrollIntoView({ block: 'start' });
    if (hash === '#photo') {
      editCardRef.current?.scrollIntoView({ block: 'start' });
      document.getElementById(PHOTO_UPLOAD_ID)?.focus({ preventScroll: true });
    }
  }, [hash, hasProfile]);

  useEffect(() => {
    if (user) setNameInput(user.displayName ?? '');
  }, [user]);

  if (!user || !profile) return null;

  // A student who joined a learning center with its link can leave it any
  // time: they keep the account and its history, on the free plan.
  const handleLeaveCenter = async () => {
    if (!profile.centerName) return;
    const name = profile.centerName;
    const ok = await confirm(
      `You lose the plan ${name} gives you and go back to the free plan. Your essays and reports stay on your account. You can join again with a new link.`,
      { title: `Leave ${name}?`, confirmLabel: 'Leave center', destructive: true },
    );
    if (!ok) return;
    setLeaveError(null);
    setLeaving(true);
    const r = await leaveCenter(await user.getIdToken());
    if (r.ok) await refreshProfile().catch(() => undefined);
    else setLeaveError(r.error);
    setLeaving(false);
  };

  const plan = profile.plan ?? 'free';
  const isPro = isPaidPlan(plan);
  const isForever = profile.subscription === 'forever' || plan === 'forever';
  const displayName = profileName(user, profile);
  const joined = joinedDate(user, profile);
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');

  const usedCount = usage?.count ?? 0;
  const usageLimit = usage?.limit ?? 0;
  const freeCheckReady = hasFreeReportThisWeek(profile.freeUsage);
  const activeUntil =
    profile.subscriptionExpiresAt ??
    (profile.subscription && profile.subscription !== 'forever' && !isNaN(new Date(profile.subscription).getTime())
      ? new Date(profile.subscription)
      : null);

  const planTitle = isForever ? 'Lifetime access' : `${PLAN_INFO[plan].label} plan`;
  const planStatus = isForever
    ? 'Never expires'
    : isPro
      ? activeUntil
        ? `Active until ${longDate.format(activeUntil)}`
        : 'Active'
      : freeCheckReady
        ? "This week's free check is ready"
        : "This week's free check is used. It comes back on Monday.";

  const handleLogout = async () => {
    await logOut();
    navigate('/');
  };

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    setNameError(null);
    setNameSuccess(false);
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameError('Name cannot be empty.');
      return;
    }
    setSavingName(true);
    try {
      await updateDisplayName(trimmed);
      setNameSuccess(true);
    } catch (err) {
      setNameError(friendlyAuthError(err, 'Could not update your name.'));
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);
    if (unmetPasswordRules(newPassword).length > 0) {
      setShowUnmetRules(true);
      document.getElementById('newPassword')?.focus();
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowUnmetRules(false);
    } catch (err) {
      setPasswordError(friendlyAuthError(err, 'Could not update your password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  const left = Math.max(0, usageLimit - usedCount);
  const usedShare = usageLimit > 0 ? usedCount / usageLimit : 0;

  return (
    <AppShell>
      <div className="min-h-[calc(100vh-120px)] bg-[var(--bg-base)] py-8 sm:py-10">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          {/* Who you are */}
          <header className="gs-acc-aside flex flex-wrap items-center gap-x-5 gap-y-4">
            <ProfileAvatar src={avatarUrl} name={displayName} size="md" />
            <div className="min-w-0 flex-1">
              <h1 className="break-words font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2rem]">
                <span className="sr-only">My account: </span>
                {displayName}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Badge variant={planBadgeVariant(plan)}>{PLAN_INFO[plan].label}</Badge>
                {profile.centerName && <Badge variant="secondary">{profile.centerName}</Badge>}
                <p className="min-w-0 truncate text-sm text-[var(--text-secondary)]">
                  {profile.studentLogin ? `@${profile.studentLogin}` : user.email}
                  {joined && <> · member since {monthYear.format(joined)}</>}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              onClick={handleLogout}
              className="text-[var(--text-secondary)] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <LogOut aria-hidden="true" />
              Sign out
            </Button>
          </header>

          {/* What you have */}
          <section aria-label="Your plan, AI checks and balance" className="mt-7 grid gap-4 md:grid-cols-3">
            <Card className="gs-acc-section flex flex-col rounded-3xl border-transparent bg-brand-600 p-6 text-white shadow-none">
              <h2 className="text-sm font-semibold text-white/85">Plan</h2>
              <p className="mt-1.5 font-display text-2xl font-extrabold leading-tight tracking-[-0.02em]">{planTitle}</p>
              <p className="mt-0.5 text-sm text-white/85">{planStatus}</p>
              {profile.centerName && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={handleLeaveCenter}
                    disabled={leaving}
                    className="cursor-pointer rounded-md border-0 bg-transparent p-0 text-sm font-medium text-white/85 underline underline-offset-4 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {leaving ? 'Leaving…' : `Leave ${profile.centerName}`}
                  </button>
                  {leaveError && <p role="alert" className="mt-1.5 text-sm text-white">{leaveError}</p>}
                </div>
              )}

              <div className="mt-auto pt-5">
                {isPro ? (
                  <details className="group">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md text-sm font-semibold text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white [&::-webkit-details-marker]:hidden">
                      What's included
                      <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                    </summary>
                    <ul className="mt-3 flex flex-col gap-2">
                      {PRO_FEATURES.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-sm text-white">
                          <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : (
                  <>
                    <p className="mb-4 text-sm leading-relaxed text-white/85">
                      A paid plan adds the full report: sentence-by-sentence corrections, vocabulary, grammar points and
                      a model answer.
                    </p>
                    <Link
                      to="/pricing"
                      className="inline-flex h-10 items-center rounded-full bg-white px-5 text-sm font-bold text-brand-700 no-underline transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600 motion-reduce:hover:translate-y-0"
                    >
                      See paid plans
                    </Link>
                  </>
                )}
              </div>
            </Card>

            <Card className="gs-acc-section flex flex-col rounded-3xl border-transparent bg-field-mint p-6 text-field-ink shadow-none">
              <h2 className="text-sm font-semibold text-field-ink/80">{isPro ? 'AI checks this month' : 'Free weekly check'}</h2>
              {isPro && usageLimit > 0 ? (
                <>
                  <p className="mt-1.5 font-mono text-[2rem] font-semibold leading-tight tracking-[-0.03em] tabular-nums">
                    {whole.format(usedCount)}
                    <span className="ml-1.5 text-base font-medium text-field-ink/70">/ {whole.format(usageLimit)}</span>
                  </p>
                  <div className="mt-auto pt-5">
                    <Meter
                      value={usedShare}
                      label="AI checks used this month"
                      className={usedShare >= 0.85 ? 'bg-red-600' : 'bg-field-ink'}
                      trackClassName="bg-field-ink/15"
                    />
                    <p className="mt-2 text-xs text-field-ink/80">
                      {whole.format(left)} left{usage?.renewsAt && <> · renews {renewDay.format(usage.renewsAt)}</>}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-1.5 font-display text-2xl font-extrabold leading-tight tracking-[-0.02em]">
                    {freeCheckReady ? 'Ready' : 'Used'}
                  </p>
                  <p className="mt-auto pt-5 text-xs leading-relaxed text-field-ink/80">
                    One AI report a week, one essay each. It comes back on Monday.
                  </p>
                </>
              )}
            </Card>

            <Card className="gs-acc-section flex flex-col rounded-3xl border-transparent bg-field-amber p-6 text-field-ink shadow-none">
              <h2 className="text-sm font-semibold text-field-ink/80">Balance</h2>
              <p className="mt-1.5 font-mono text-[1.875rem] font-semibold leading-tight tracking-[-0.03em] tabular-nums">
                {whole.format(profile.balanceUZS ?? 0)}
                <span className="ml-1.5 text-base font-medium text-field-ink/75">UZS</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-field-ink/80">For Human Check and other pay-per-use features.</p>
              <div className="mt-auto pt-5">
                <Link
                  to="/pricing"
                  className="inline-flex h-10 items-center rounded-full bg-field-ink px-5 text-sm font-bold text-[var(--bg-card)] no-underline transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-field-ink focus-visible:ring-offset-2 focus-visible:ring-offset-field-amber"
                >
                  Top up
                </Link>
              </div>
            </Card>
          </section>

          {/* What you change: one section at a time, like the sections of the sidebar. */}
          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
            <nav aria-label="Account sections" className="flex gap-1 overflow-x-auto lg:sticky lg:top-6 lg:flex-col lg:overflow-visible">
              {SECTIONS.map((sec) => {
                const on = section === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSection(sec.id)}
                    aria-current={on ? 'page' : undefined}
                    className={`h-10 shrink-0 cursor-pointer rounded-[10px] border-0 px-3.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                      on ? 'bg-[var(--accent)] font-bold text-[var(--accent-foreground)]' : 'bg-transparent font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                    } ${sec.id === 'shortcuts' ? 'hidden pointer-fine:block' : ''}`}
                  >
                    {sec.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex min-w-0 flex-col gap-6">
              {section === 'appearance' && <PreferencesCard part="appearance" className="gs-acc-section" />}
              {section === 'profile' && (
                <>
            <Card id="edit-profile" ref={editCardRef} className="gs-acc-section scroll-mt-6 rounded-3xl p-6">
              <h2 className="font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">Profile</h2>
              <p className="mb-5 mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                Your photo and name appear on your dashboard. Your name also goes on your reports and score cards.
              </p>

              <PhotoSection name={displayName} />

              <form onSubmit={handleSaveName} className="mt-6 border-t border-[var(--border-color)] pt-5">
                <Label htmlFor="displayName">Display name</Label>
                <div className="mt-1.5 flex items-center gap-2">
                  <Input
                    id="displayName"
                    name="displayName"
                    autoComplete="name"
                    value={nameInput}
                    onChange={(e) => { setNameInput(e.target.value); setNameSuccess(false); setNameError(null); }}
                    placeholder="Your name…"
                    className="min-w-0 max-w-md"
                  />
                  <Button type="submit" disabled={savingName || nameInput.trim() === (user.displayName ?? '')}>
                    {savingName ? 'Saving…' : 'Save'}
                  </Button>
                </div>
                <div aria-live="polite">
                  {nameError && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{nameError}</p>}
                  {nameSuccess && <p className="mt-2 text-sm text-emerald-600 dark:text-emerald-400">Name updated.</p>}
                </div>
              </form>

            </Card>

                  <VerifiedCards className="gs-acc-section rounded-3xl" />
                </>
              )}
              {section === 'shortcuts' && <PreferencesCard part="shortcuts" className="gs-acc-section" />}
              {section === 'password' && (
                <Card id="password" className="gs-acc-section scroll-mt-6 rounded-3xl p-6">
              <div>
                <h2 className="font-display text-lg font-extrabold tracking-[-0.01em] text-[var(--text-primary)]">Password</h2>
                {hasPasswordProvider ? (
                  <form onSubmit={handleChangePassword} className="mt-3">
                    <div className="grid gap-3">
                      <div>
                        <Label htmlFor="currentPassword">Current password</Label>
                        <PasswordInput
                          id="currentPassword"
                          name="currentPassword"
                          className="mt-1.5"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          autoComplete="current-password"
                        />
                      </div>
                      <div>
                        <Label htmlFor="newPassword">New password</Label>
                        <PasswordInput
                          id="newPassword"
                          name="newPassword"
                          className="mt-1.5"
                          value={newPassword}
                          onChange={(e) => {
                            setNewPassword(e.target.value);
                            if (showUnmetRules && unmetPasswordRules(e.target.value).length === 0) setShowUnmetRules(false);
                          }}
                          autoComplete="new-password"
                          aria-describedby="new-password-rules"
                        />
                      </div>
                      <div>
                        <Label htmlFor="confirmPassword">Confirm new password</Label>
                        <PasswordInput
                          id="confirmPassword"
                          name="confirmPassword"
                          className="mt-1.5"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          autoComplete="new-password"
                        />
                      </div>
                    </div>
                    <PasswordRequirements id="new-password-rules" password={newPassword} showUnmet={showUnmetRules} className="mt-3" />
                    <div aria-live="polite">
                      {passwordError && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{passwordError}</p>}
                      {passwordSuccess && <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-400">Password updated.</p>}
                    </div>
                    <Button
                      type="submit"
                      variant="outline"
                      className="mt-4"
                      disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
                    >
                      {savingPassword ? 'Updating…' : 'Update password'}
                    </Button>
                  </form>
                ) : (
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Your account has no password. You sign in with Google or an email code.
                  </p>
                )}
              </div>

                </Card>
              )}
            </div>
          </div>
        </div>
      </div>
    {confirmDialog}
    </AppShell>
  );
}
