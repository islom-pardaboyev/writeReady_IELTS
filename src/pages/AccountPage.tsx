import writeArt from '@/assets/people/write.svg';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router';
import { Keyboard, Lock, LogOut, Palette, UserRound, type LucideIcon, Pencil } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useUsage } from '../hooks/useUsage';
import { AppShell } from '../components/layout/AppShell';
import { Label } from '../components/ui/label';
import { PasswordInput } from '../components/ui/PasswordInput';
import { PasswordRequirements } from '../components/auth/PasswordRequirements';
import { unmetPasswordRules } from '../lib/passwordRules';
import { VerifiedCards } from '../components/ui/VerifiedCards';
import { PreferencesCard } from '../components/account/PreferencesCard';
import { LoadingImg } from '../components/avatar/LoadingImg';
import WrAvatar from '../components/avatar/WrAvatar';
import { ProfileAvatar } from '../components/profile/parts';
import { useAvatarPicker } from '../contexts/avatarPickerContext';
import { forgetLatestReports } from '../lib/latestReports';
import { TelegramCard } from '../components/profile/TelegramCard';
import { PLAN_INFO, isPaidPlan } from '../lib/plans';
import { FREE_EVERY_DAYS, freeReportBackOn, hasFreeReport } from '../lib/freeAllowance';
import { joinedDate, profileName } from '../lib/profileInfo';
import { useConfirm } from '../hooks/useConfirm';
import { leaveCenter } from '../lib/centerInvite';

type AccountSection = 'appearance' | 'profile' | 'shortcuts' | 'password';
const SECTIONS: { id: AccountSection; label: string; Icon: LucideIcon }[] = [
  { id: 'profile', label: 'Profile', Icon: UserRound },
  { id: 'appearance', label: 'Appearance', Icon: Palette },
  { id: 'shortcuts', label: 'Shortcuts', Icon: Keyboard },
  { id: 'password', label: 'Password & security', Icon: Lock },
];

// The links the rest of the site uses (#shortcuts from the shortcut list,
// #edit-profile from the dashboard, ?tab=shortcuts from Help, the
// old #appearance) open the section they belong to.
function sectionFrom(hash: string, tab: string | null): AccountSection {
  const id = tab ?? hash.slice(1);
  if (id === 'shortcuts') return 'shortcuts';
  if (id === 'password') return 'password';
  if (id === 'appearance' || id === 'preferences' || id === 'writing') return 'appearance';
  return 'profile';
}

function friendlyAuthError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : fallback;
  const cleaned = msg.replace('Firebase: ', '').replace(/\(auth\/.*\)\.?/, '').trim();
  return cleaned || fallback;
}

const longDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const monthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const whole = new Intl.NumberFormat();
// A plan's allowance renews at 00:00 UTC on its day (api/_lib/planCycle.ts).
const renewDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });

// My Account (design_handoff_writeready_app, Account.dc.html): who you are
// and Sign out, then plan and AI analyses, then one section at a
// time: Profile (with verified score cards), Appearance, Shortcuts, Password.
export function AccountPage() {
  const { user, profile, logOut, updateDisplayName, changePassword, avatarUrl, refreshProfile, loading: authLoading } = useAuth();
  const openAvatarPicker = useAvatarPicker();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const { usage } = useUsage(user?.uid ?? null);
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const tab = params.get('tab');
  const [section, setSection] = useState<AccountSection>(() => sectionFrom(hash, tab));
  useEffect(() => { if (hash || tab) setSection(sectionFrom(hash, tab)); }, [hash, tab]);
  const editCardRef = useRef<HTMLDivElement>(null);

  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSuccess, setNameSuccess] = useState(false);
  // "Saved" is a moment's confirmation, not a lasting state.
  useEffect(() => {
    if (!nameSuccess) return;
    const id = window.setTimeout(() => setNameSuccess(false), 3000);
    return () => window.clearTimeout(id);
  }, [nameSuccess]);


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

  // The dashboard's "Edit profile" button lands here. The card only exists
  // once the profile has loaded, so wait for it.
  const hasProfile = !!profile;
  useEffect(() => {
    if (!hasProfile) return;
    if (hash === '#edit-profile') editCardRef.current?.scrollIntoView({ block: 'start' });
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
  const freeCheckReady = hasFreeReport(profile.freeUsage);
  const freeBackOn = freeReportBackOn(profile.freeUsage);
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
        ? 'Your free report is ready'
        : `Your free report is used. The next one is ready on ${freeBackOn}.`;

  const handleLogout = async () => {
    forgetLatestReports();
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

  const chip = isForever
    ? 'bg-ds-warning-bg text-ds-warning-text'
    : isPro ? 'bg-ds-primary-soft text-ds-primary-text' : 'bg-ds-chip text-ds-subtle';

  return (
    <AppShell>
      <div className="min-h-screen bg-ds-bg px-4 pb-[56px] pt-[24px] leading-[normal] text-ds-ink sm:px-[32px] sm:pt-[32px]">
        <div className="mx-auto flex max-w-[1100px] flex-col gap-[20px]">
          <header className="relative flex flex-wrap items-center gap-[16px] rounded-[28px] bg-field-lilac p-[20px] text-field-ink sm:p-[28px] lg:pr-[230px]">
            <img src={writeArt} alt="" aria-hidden="true" className="absolute bottom-0 right-[36px] hidden h-[128px] w-auto lg:block dark:drop-shadow-[0_0_2px_rgb(255_255_255/0.85)]" />
            <button
              type="button"
              onClick={openAvatarPicker}
              aria-label="Change avatar"
              className="relative shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0 font-[inherit] focus-ring-ds focus-visible:ring-offset-2"
            >
              {avatarUrl && profile.borderId ? (
                <WrAvatar src={avatarUrl} size={72} border={profile.borderId} />
              ) : (
                <ProfileAvatar src={avatarUrl} name={displayName} size="md" />
              )}
              <span className="absolute bottom-[-2px] right-[-2px] grid size-[30px] place-items-center rounded-full border-[3px] border-field-lilac bg-ds-primary text-white">
                <Pencil className="size-[13px]" aria-hidden="true" />
              </span>
            </button>
            <div className="min-w-0 flex-1 basis-[calc(100%-96px)] sm:basis-0">
              <h1 className="m-0 break-words font-display text-[28px] font-extrabold tracking-[-0.03em]">
                <span className="sr-only">My account: </span>
                {displayName}
              </h1>
              <div className="mt-[4px] flex flex-wrap items-center gap-[8px] text-[13px] text-field-ink/80">
                <span className={`rounded-full px-[8px] py-[2px] text-[11px] font-bold uppercase tracking-[0.04em] ${chip}`}>{PLAN_INFO[plan].label}</span>
                {profile.centerName && <span className="rounded-full bg-ds-chip px-[8px] py-[2px] text-[11px] font-bold text-ds-subtle">{profile.centerName}</span>}
                <span className="min-w-0 truncate">{profile.studentLogin ? `@${profile.studentLogin}` : user.email}</span>
                {joined && <span className="sm:before:mr-[8px] sm:before:content-['·']">Member since {monthYear.format(joined)}</span>}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex h-[38px] cursor-pointer items-center gap-[6px] rounded-[10px] border border-ds-border bg-ds-surface px-[14px] font-[inherit] text-[13px] font-semibold text-ds-danger-text transition-colors hover:border-ds-danger focus-ring-ds"
            >
              <LogOut className="size-[18px]" aria-hidden="true" />
              Sign out
            </button>
          </header>

          <section aria-label="Your plan and reports" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-[14px]">
            <div className="flex flex-col rounded-[14px] border border-ds-border bg-ds-surface p-[18px]">
              <h2 className="m-0 text-[13px] font-semibold text-ds-subtle">Plan</h2>
              <p className="m-0 mt-[4px] text-[20px] font-extrabold">{planTitle}</p>
              <p className="m-0 mt-[2px] text-[13px] text-ds-subtle">
                {planStatus} · <Link to="/pricing" className="text-ds-primary-text">{isPro || isForever ? "What's included" : 'See paid plans'}</Link>
              </p>
              {profile.centerName && (
                <div className="mt-[8px]">
                  <button
                    type="button"
                    onClick={handleLeaveCenter}
                    disabled={leaving}
                    className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-[13px] font-semibold text-ds-danger-text underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {leaving ? 'Leaving…' : `Leave ${profile.centerName}`}
                  </button>
                  {leaveError && <p role="alert" className="m-0 mt-[4px] text-[12px] text-ds-danger-text">{leaveError}</p>}
                </div>
              )}
            </div>

            <div className="flex flex-col rounded-[14px] border border-ds-border bg-ds-surface p-[18px]">
              <h2 className="m-0 text-[13px] font-semibold text-ds-subtle">{isPro || isForever ? 'Reports this month' : 'Free report'}</h2>
              {(isPro || isForever) && usageLimit > 0 ? (
                <>
                  <p className="m-0 mt-[4px]">
                    <span className="font-mono text-[22px] font-semibold tabular-nums">{whole.format(usedCount)}</span>{' '}
                    <span className="font-mono text-[14px] text-ds-faint">/ {whole.format(usageLimit)}</span>
                  </p>
                  <div
                    className="mb-[6px] mt-[10px] h-[6px] overflow-hidden rounded-full bg-ds-track"
                    role="meter"
                    aria-label="Reports used this month"
                    aria-valuemin={0}
                    aria-valuemax={usageLimit}
                    aria-valuenow={usedCount}
                  >
                    <div className={`h-full rounded-full ${usedShare >= 0.85 ? 'bg-ds-danger' : 'bg-ds-primary'}`} style={{ width: `${Math.min(100, usedShare * 100)}%` }} />
                  </div>
                  <p className="m-0 text-[12px] text-ds-subtle">
                    {whole.format(left)} left{usage?.renewsAt && <> · refills {renewDay.format(usage.renewsAt)}</>}
                    {(profile.bonusAnalyses ?? 0) > 0 && <> · +{profile.bonusAnalyses} bonus {profile.bonusAnalyses === 1 ? 'report' : 'reports'}</>}
                  </p>
                </>
              ) : (
                <>
                  <p className="m-0 mt-[4px] text-[20px] font-extrabold">{freeCheckReady ? 'Ready' : 'Used'}</p>
                  <p className="m-0 mt-auto pt-[8px] text-[12px] text-ds-subtle">
                    One full report every {FREE_EVERY_DAYS} days.{freeBackOn && <> The next one is ready on {freeBackOn}.</>}
                    {(profile.bonusAnalyses ?? 0) > 0 && <> +{profile.bonusAnalyses} bonus {profile.bonusAnalyses === 1 ? 'report' : 'reports'}.</>}
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-col rounded-[14px] border border-ds-border bg-ds-surface p-[18px]">
              <h2 className="m-0 text-[13px] font-semibold text-ds-subtle">Balance</h2>
              <p className="m-0 mt-[4px] font-mono text-[20px] font-semibold tabular-nums">{whole.format(profile.balanceUZS ?? 0)} UZS</p>
              <p className="m-0 mt-[2px] text-[13px] text-ds-subtle">
                For Human Check · <Link to="/pricing" className="text-ds-primary-text">Top up</Link>
              </p>
            </div>
          </section>

          <div className="flex flex-wrap items-start gap-[20px]">
            <nav aria-label="Account sections" className="flex flex-[0_0_200px] flex-col gap-[2px] max-md:flex-[1_1_100%] max-md:flex-row max-md:overflow-x-auto md:sticky md:top-[24px]">
              {SECTIONS.map(({ id, label, Icon }) => {
                const on = section === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSection(id)}
                    aria-current={on ? 'page' : undefined}
                    className={`flex h-[40px] shrink-0 cursor-pointer items-center gap-[10px] rounded-[9px] border-0 px-[12px] text-left font-[inherit] text-[14px] transition-colors focus-ring-ds ${
                      on ? 'bg-ds-primary-soft font-bold text-ds-primary-text' : 'bg-transparent font-medium text-ds-ink-2 hover:bg-ds-nav-hover'
                    } ${id === 'shortcuts' ? 'hidden pointer-fine:flex' : ''}`}
                  >
                    <Icon className="size-[19px] shrink-0" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </nav>

            <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-[16px]">
              {section === 'appearance' && <PreferencesCard part="appearance" />}
              {section === 'profile' && (
                <>
                  <section id="edit-profile" ref={editCardRef} className="rounded-[16px] border border-ds-border bg-ds-surface p-[24px] max-sm:p-[18px] flex scroll-mt-6 flex-col gap-[18px]">
                    <div>
                      <h2 className="m-0 text-[18px] font-extrabold">Profile</h2>
                      <p className="m-0 mt-[4px] text-[13px] text-ds-subtle">Your name appears on reports and score cards.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-[16px] border-b border-ds-border pb-[18px]">
                      {avatarUrl && profile?.borderId ? (
                        <WrAvatar src={avatarUrl} size={72} border={profile.borderId} alt="Your avatar" />
                      ) : avatarUrl ? (
                        <LoadingImg src={avatarUrl} alt="Your avatar" width={64} height={64} referrerPolicy="no-referrer" className="size-[64px] shrink-0 rounded-full object-cover" />
                      ) : (
                        <ProfileAvatar src={null} name={displayName} size="sm" />
                      )}
                      <div className="min-w-0 flex-[1_1_180px]">
                        <p className="m-0 text-[13px] font-semibold">Avatar</p>
                        <p className="m-0 text-[13px] text-ds-subtle">Pick one of our characters.</p>
                      </div>
                      <button
                        type="button"
                        onClick={openAvatarPicker}
                        className="h-[40px] cursor-pointer rounded-[10px] border border-ds-input-border bg-ds-surface px-[16px] font-[inherit] text-[14px] font-semibold text-ds-ink transition-colors hover:bg-ds-nav-hover focus-ring-ds"
                      >
                        Change avatar
                      </button>
                    </div>
                    <form onSubmit={handleSaveName} className="flex flex-col gap-[14px]">
                      <label htmlFor="displayName" className="flex max-w-[420px] flex-col gap-[6px] text-[13px] font-semibold">
                        Display name
                        <input
                          id="displayName"
                          name="displayName"
                          autoComplete="name"
                          value={nameInput}
                          onChange={(e) => { setNameInput(e.target.value); setNameSuccess(false); setNameError(null); }}
                          placeholder="Your name"
                          className="h-[42px] rounded-[9px] border border-ds-input-border bg-ds-surface px-[12px] font-[inherit] text-[14px] font-medium text-ds-ink outline-none placeholder:text-ds-faint focus:border-ds-primary"
                        />
                      </label>
                      <div className="flex items-center gap-[12px]" aria-live="polite">
                        <button
                          type="submit"
                          disabled={savingName || nameInput.trim() === (user.displayName ?? '')}
                          className="h-[40px] cursor-pointer rounded-[10px] border-0 bg-ds-primary px-[18px] font-[inherit] text-[14px] font-bold text-white transition-colors hover:bg-ds-primary-hover disabled:cursor-default disabled:bg-ds-send-off focus-ring-ds focus-visible:ring-offset-2"
                        >
                          {savingName ? 'Saving…' : 'Save changes'}
                        </button>
                        {nameSuccess && <span className="text-[13px] font-semibold text-ds-success-text">Saved</span>}
                        {nameError && <span className="text-[13px] font-semibold text-ds-danger-text">{nameError}</span>}
                      </div>
                    </form>
                  </section>
                  <TelegramCard
                    user={user}
                    confirm={confirm}
                    onDisconnected={async () => {
                      forgetLatestReports();
                      await logOut();
                      navigate('/auth?next=%2Faccount');
                    }}
                  />
                  <VerifiedCards className="rounded-[16px]" />
                </>
              )}
              {section === 'shortcuts' && <PreferencesCard part="shortcuts" />}
              {section === 'password' && (
                <section id="password" className="rounded-[16px] border border-ds-border bg-ds-surface p-[24px] max-sm:p-[18px] flex max-w-[520px] scroll-mt-6 flex-col gap-[14px]">
                  <h2 className="m-0 text-[18px] font-extrabold">Password</h2>
                  {hasPasswordProvider ? (
                    <form onSubmit={handleChangePassword} className="flex flex-col gap-[14px]">
                      <div>
                        <Label htmlFor="currentPassword" className="text-[13px] font-semibold">Current password</Label>
                        <PasswordInput id="currentPassword" name="currentPassword" className="mt-[6px]" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
                      </div>
                      <div>
                        <Label htmlFor="newPassword" className="text-[13px] font-semibold">New password</Label>
                        <PasswordInput
                          id="newPassword"
                          name="newPassword"
                          className="mt-[6px]"
                          value={newPassword}
                          onChange={(e) => {
                            setNewPassword(e.target.value);
                            if (showUnmetRules && unmetPasswordRules(e.target.value).length === 0) setShowUnmetRules(false);
                          }}
                          autoComplete="new-password"
                          aria-describedby="new-password-rules"
                        />
                        {/* Right under the field it measures: its bar fills as they type. */}
                        <PasswordRequirements id="new-password-rules" password={newPassword} showUnmet={showUnmetRules} />
                      </div>
                      <div>
                        <Label htmlFor="confirmPassword" className="text-[13px] font-semibold">Repeat password</Label>
                        <PasswordInput id="confirmPassword" name="confirmPassword" className="mt-[6px]" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
                      </div>
                      <div aria-live="polite">
                        {passwordError && <p className="m-0 text-[13px] text-ds-danger-text">{passwordError}</p>}
                        {passwordSuccess && <p className="m-0 text-[13px] text-ds-success-text">Password updated.</p>}
                      </div>
                      <button
                        type="submit"
                        disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
                        className="h-[40px] self-start cursor-pointer rounded-[10px] border-0 bg-ds-primary px-[18px] font-[inherit] text-[14px] font-bold text-white transition-colors hover:bg-ds-primary-hover disabled:cursor-default disabled:bg-ds-send-off focus-ring-ds focus-visible:ring-offset-2"
                      >
                        {savingPassword ? 'Updating…' : 'Update password'}
                      </button>
                    </form>
                  ) : (
                    <p className="m-0 text-[13px] text-ds-subtle">Your account has no password. You sign in with Google or an email code.</p>
                  )}
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    {confirmDialog}
    </AppShell>
  );
}
