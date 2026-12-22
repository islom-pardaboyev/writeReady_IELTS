import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { DrawCheck } from '@/components/motion/DrawCheck';
import { Link, useNavigate, useParams } from 'react-router';
import { Ban, CircleStop, Clock, School, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import Logo from '/logo.svg';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { Notice } from '@/components/staff/parts';
import { planBadgeVariant } from '@/lib/plans';
import type { Plan } from '@/types';
import {
  forgetClaim, joinCenter, peekInvite, saveClaim, savedClaim,
  type Joined, type OwnPlan, type Peek, type PlanFacts,
} from '@/lib/centerInvite';

/**
 * Where a learning center's invite link lands (/join/<token>).
 *
 * A student who opens it sees which center it is and what they get. Signed
 * out, they create an account or sign in (the sign-in page comes back here).
 * Signed in, they confirm their name and join: the server gives them the
 * center's plan and a place (api/_lib/routes/centerInvite.ts). The link works
 * for 10 minutes; a student who opened it in time keeps 15 more to finish.
 *
 * One colour card in a 560px column, the way the Human Check review page is:
 * an indigo field while the link is an invitation, mint once they are in
 * (the dashboard's learning-center card), and the tinted ground when they
 * cannot join.
 */

const BIG = 'h-12 w-full rounded-full text-base font-bold';
const SHEET_SHADOW = 'shadow-[0_8px_24px_rgba(20,19,43,0.22)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)]';

function niceDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "9 more minutes", with only the number in mono. */
function minutesText(sec: number): ReactNode {
  const m = Math.max(1, Math.ceil(sec / 60));
  return <><span className="font-mono">{m}</span> more {m === 1 ? 'minute' : 'minutes'}</>;
}

type Tone = 'indigo' | 'mint' | 'tint';

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-card)] text-[var(--text-primary)] dark:bg-[var(--bg-base)]">
      <header className="mx-auto flex w-full max-w-[1160px] items-center px-5 py-4">
        <Link to="/" className="flex items-center gap-2 text-[var(--text-primary)] no-underline">
          <img src={Logo} width={32} height={32} className="size-8" alt="" />
          <span className="font-display text-lg font-extrabold">
            WriteReady <span className="text-[var(--ink-blue)]">IELTS</span>
          </span>
        </Link>
      </header>
      <main className="mx-auto w-full max-w-[560px] flex-1 px-4 pb-44 pt-2 sm:pb-24 sm:pt-8">{children}</main>
    </div>
  );
}

function CardTop({ tone, children }: { tone: Tone; children: ReactNode }) {
  const cls = {
    indigo: 'bg-brand-600 text-white',
    mint: 'bg-field-mint text-field-ink',
    tint: 'border-b border-[var(--border-color)] bg-tint text-[var(--text-primary)]',
  }[tone];
  return <div className={`p-4 sm:p-5 ${cls}`}>{children}</div>;
}

type WellTone = 'lilac' | 'amber' | 'red';
const WELL: Record<WellTone, string> = {
  lilac: 'bg-field-lilac text-field-ink',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
};

function CenterSheet({ icon: Icon, tone, caption, name }: { icon: LucideIcon; tone: WellTone; caption: string; name: string }) {
  return (
    <div className={`flex items-center gap-3.5 rounded-2xl bg-[var(--bg-card)] p-3.5 text-[var(--text-primary)] ${SHEET_SHADOW}`}>
      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${WELL[tone]}`}>
        <Icon size={24} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-[var(--text-secondary)]">{caption}</p>
        <p className="line-clamp-2 break-words font-display text-xl font-extrabold leading-tight tracking-[-0.015em]">{name}</p>
      </div>
    </div>
  );
}

function Facts({ plan, accessUntil, lifetime }: { plan: PlanFacts; accessUntil: string; lifetime?: boolean }) {
  const until = niceDate(accessUntil);
  return (
    <dl className="mt-5 border-t border-[var(--border-color)] text-sm">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-color)] py-3">
        <dt className="text-[var(--text-secondary)]">Plan</dt>
        <dd><Badge variant={planBadgeVariant(plan.id as Plan)}>{plan.label}</Badge></dd>
      </div>
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-color)] py-3">
        <dt className="text-[var(--text-secondary)]">AI reports</dt>
        <dd className="font-semibold">
          {lifetime ? 'No limit' : <><span className="font-mono">{plan.monthlyAnalyses}</span> a month</>}
        </dd>
      </div>
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-color)] py-3">
        <dt className="text-[var(--text-secondary)]">Access until</dt>
        <dd className="font-semibold">
          {lifetime ? 'No end' : until ? <span className="font-mono">{until}</span> : 'No end date'}
        </dd>
      </div>
    </dl>
  );
}

function Body({ title, lead, children }: { title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="px-[18px] pb-[18px] pt-[22px] sm:px-6 sm:pb-6">
      <h1 id="join-title" tabIndex={-1} className="text-balance font-display text-2xl font-extrabold leading-[1.15] tracking-[-0.025em] outline-none">
        {title}
      </h1>
      {lead && <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">{lead}</p>}
      {children}
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-[var(--shadow-sm)]">
      {children}
    </div>
  );
}

export function JoinPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { user, loading: authLoading, refreshProfile, logOut, updateDisplayName } = useAuth();
  const navigate = useNavigate();
  const userRef = useRef(user);
  userRef.current = user;
  const uid = user?.uid ?? null;

  const [peek, setPeek] = useState<Peek | null>(null);
  const [failedToLoad, setFailedToLoad] = useState(false);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [fullName, setFullName] = useState('');
  const [nameError, setNameError] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [needsConfirm, setNeedsConfirm] = useState<OwnPlan | null>(null);
  const [joined, setJoined] = useState<Joined | null>(null);
  const nameSeeded = useRef(false);

  const load = useCallback(async () => {
    setFailedToLoad(false);
    const idToken = await userRef.current?.getIdToken().catch(() => undefined);
    const r = await peekInvite(token, { idToken, claim: savedClaim(token) });
    if (!r.ok) { setFailedToLoad(true); return; }
    if (r.state === 'valid' && r.claim) saveClaim(token, r.claim);
    setPeek(r);
    setLoadedAt(Date.now());
    setNow(Date.now());
  }, [token]);

  // Once auth has settled, and again when the student signs in or out here.
  useEffect(() => {
    if (authLoading || joined) return;
    void load();
  }, [authLoading, uid, load, joined]);

  // A name to start from: what the account already carries.
  useEffect(() => {
    if (nameSeeded.current || !user) return;
    const start = user.displayName?.trim() || (peek && peek.state !== 'unknown' ? peek.me?.name : '') || '';
    if (start) { setFullName(start); nameSeeded.current = true; }
  }, [user, peek]);

  const valid = peek?.state === 'valid';
  const secondsLeft = valid && peek.secondsLeft !== undefined ? Math.max(0, peek.secondsLeft - Math.floor((now - loadedAt) / 1000)) : 0;
  useEffect(() => {
    if (!valid || joined) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [valid, joined]);
  // The moment it runs out, ask again: a claim may still carry the student through.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && valid && secondsLeft === 0) void load();
    wasOpen.current = valid && secondsLeft > 0;
  }, [valid, secondsLeft, load]);

  const next = `/join/${token}`;
  const goAuth = (mode?: 'signup' | 'student') => {
    const q = new URLSearchParams();
    if (mode) q.set('mode', mode);
    q.set('next', next);
    navigate(`/auth?${q.toString()}`);
  };

  const submit = async () => {
    const current = userRef.current;
    if (!current || !valid || busy) return;
    const name = fullName.trim().replace(/\s+/g, ' ');
    if (name.length < 2) { setNameError('Enter your full name, so your teacher knows who you are.'); return; }
    setNameError('');
    setError('');
    setBusy(true);
    const r = await joinCenter(token, { fullName: name, claim: savedClaim(token), replacePlan: agreed }, await current.getIdToken());
    if (r.ok) {
      forgetClaim();
      // The name shows across the site; keep a Google name if there is one.
      if (!current.displayName) await updateDisplayName(name).catch(() => undefined);
      await refreshProfile().catch(() => undefined);
      setJoined(r);
    } else if (r.code === 'needs_confirm') {
      setNeedsConfirm((r.extra.own as OwnPlan | undefined) ?? null);
    } else if (['ended', 'stopped', 'full', 'contract', 'other_center', 'unknown', 'signin'].includes(r.code)) {
      await load();
    } else if (r.code === 'name') {
      setNameError(r.error);
    } else {
      setError(r.error);
    }
    setBusy(false);
  };

  // Which screen this is: when it changes (joined, the link ended, a block)
  // the heading takes focus, so a screen reader reads it out.
  const view =
    authLoading || (!peek && !failedToLoad) ? 'loading'
    : failedToLoad && !peek ? 'error'
    : joined && peek && peek.state !== 'unknown' ? 'joined'
    : !peek || peek.state === 'unknown' ? 'unknown'
    : peek.state === 'member' || (peek.me?.alreadyHere && peek.state !== 'valid') ? 'member'
    : peek.state !== 'valid' ? peek.state
    : peek.me?.otherCenterName ? 'other'
    : 'invite';
  useEffect(() => {
    if (view === 'loading') return;
    document.getElementById('join-title')?.focus({ preventScroll: true });
  }, [view]);

  // ── what to show ───────────────────────────────────────────────────────

  if (authLoading || (!peek && !failedToLoad)) {
    return (
      <Shell>
        <div className="flex flex-col items-center py-24">
          <LogoLoader />
          <p role="status" className="mt-6 text-[var(--text-secondary)]">Opening your invite…</p>
        </div>
      </Shell>
    );
  }

  if (failedToLoad && !peek) {
    return (
      <Shell>
        <Card>
          <Body title="We couldn't open this link" lead="Check your connection, then try again.">
            <div className="mt-6"><Button className={BIG} onClick={() => void load()}>Try again</Button></div>
          </Body>
        </Card>
      </Shell>
    );
  }

  // The student has just joined: the dashboard's own card, as they will see it.
  if (joined && peek && peek.state !== 'unknown') {
    const lifetime = joined.keptOwnPlan;
    return (
      <Shell>
        <Card>
          <CardTop tone="mint">
            <div className={`flex items-center gap-3.5 rounded-2xl bg-[var(--bg-card)] p-3.5 text-[var(--text-primary)] ${SHEET_SHADOW}`}>
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-field-lilac text-field-ink">
                <School size={22} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">Learning center student</p>
                <p className="line-clamp-2 break-words font-display text-lg font-extrabold leading-tight">{joined.centerName}</p>
              </div>
              {!lifetime && (
                <div className="shrink-0 text-right">
                  <p className="font-mono text-xl font-semibold leading-none tabular-nums">0/{joined.plan.monthlyAnalyses}</p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">used</p>
                </div>
              )}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-field-ink/85">
              {lifetime ? (
                <>Your <b>Lifetime</b> plan stays as it is.</>
              ) : (
                <>
                  <b>{joined.plan.label}</b> plan · <b className="font-mono">{joined.plan.monthlyAnalyses}</b> AI reports left this month
                  {joined.accessUntil && <> · access until <span className="font-mono">{niceDate(joined.accessUntil)}</span></>}
                </>
              )}
            </p>
            {!lifetime && <div className="mt-3 h-2 rounded-full bg-field-ink/15" />}
          </CardTop>
          <Body
            title={
              <span className="flex items-center gap-2.5">
                <DrawCheck className="text-emerald-600 dark:text-emerald-400" />
                {joined.alreadyHere ? "You're already in this center" : "You're in"}
              </span>
            }
            lead="Your plan is active. The card above is what you will see on your dashboard."
          >
            <div className="mt-6">
              <Button className={BIG} onClick={() => navigate('/dashboard', { replace: true })}>Go to dashboard</Button>
            </div>
          </Body>
        </Card>
      </Shell>
    );
  }

  if (!peek || peek.state === 'unknown') {
    return (
      <Shell>
        <Card>
          <CardTop tone="tint">
            <CenterSheet icon={Ban} tone="amber" caption="Learning center" name="Invite link" />
          </CardTop>
          <Body title="This link doesn't work" lead="Check that you copied all of it, or ask your teacher for a new one.">
            <div className="mt-6"><Button asChild variant="outline" className={BIG}><Link to="/">Go to WriteReady</Link></Button></div>
          </Body>
        </Card>
      </Shell>
    );
  }

  const center = peek.center.name;
  const me = peek.me;
  const signedIn = !!user;
  const home = signedIn ? '/dashboard' : '/';

  if (peek.state === 'member' || (me?.alreadyHere && peek.state !== 'valid')) {
    return (
      <Shell>
        <Card>
          <CardTop tone="mint">
            <CenterSheet icon={School} tone="lilac" caption="Learning center student" name={center} />
          </CardTop>
          <Body title={`You're already in ${center}`} lead="Your plan is active. There is nothing more to do.">
            <div className="mt-6"><Button className={BIG} onClick={() => navigate('/dashboard', { replace: true })}>Go to dashboard</Button></div>
          </Body>
        </Card>
      </Shell>
    );
  }

  const blocked: Record<'ended' | 'stopped' | 'full' | 'contract', { icon: LucideIcon; tone: WellTone; title: string; lead: string; extra?: ReactNode }> = {
    ended: {
      icon: Clock, tone: 'amber', title: 'This link has ended',
      lead: `Invite links work for 10 minutes. Ask your teacher at ${center} to send you a new one.`,
    },
    stopped: {
      icon: CircleStop, tone: 'amber', title: 'This link was stopped',
      lead: `Your teacher at ${center} ended it early. Ask them to send you a new one.`,
    },
    full: {
      icon: Users, tone: 'amber', title: `${center} has no free places`,
      lead: 'All of its student places are taken. Ask your teacher to free one, then open the link again.',
      extra: <Notice tone="info" className="mt-4">Until then WriteReady stays free: <span className="font-mono">1</span> full AI report every <span className="font-mono">30</span> days.</Notice>,
    },
    contract: {
      icon: Ban, tone: 'red', title: `${center}'s contract has ended`,
      lead: 'Joining would give you nothing right now. Ask your center to renew it, then open a new link.',
    },
  };
  if (peek.state !== 'valid') {
    const b = blocked[peek.state];
    return (
      <Shell>
        <Card>
          <CardTop tone="tint"><CenterSheet icon={b.icon} tone={b.tone} caption="Invite link" name={center} /></CardTop>
          <Body title={b.title} lead={b.lead}>
            {b.extra}
            <div className="mt-6">
              <Button asChild variant="outline" className={BIG}>
                <Link to={home}>{signedIn ? 'Go to dashboard' : 'Go to WriteReady'}</Link>
              </Button>
            </div>
          </Body>
        </Card>
      </Shell>
    );
  }

  // Signed in, but already in a different center.
  if (me?.otherCenterName) {
    return (
      <Shell>
        <Card>
          <CardTop tone="tint"><CenterSheet icon={School} tone="lilac" caption="Your account belongs to" name={me.otherCenterName} /></CardTop>
          <Body
            title="You can only be in one center"
            lead={`To join ${center}, leave ${me.otherCenterName} first in My Account, then open this link again.`}
          >
            <div className="mt-6"><Button asChild variant="outline" className={BIG}><Link to="/account">Open My Account</Link></Button></div>
          </Body>
        </Card>
      </Shell>
    );
  }

  // The invitation itself.
  const own = needsConfirm ?? (me?.own?.replaces ? me.own : null);
  const lifetime = me?.own?.lifetime === true;
  const centerUntil = niceDate(peek.accessUntil);
  const ownUntil = own ? niceDate(own.until) : '';

  return (
    <Shell>
      <Card>
        <CardTop tone="indigo">
          <CenterSheet icon={School} tone="lilac" caption="Invited by your learning center" name={center} />
          <p className="mt-3 flex items-center gap-2 text-sm text-white/90">
            <Clock size={16} aria-hidden="true" />
            <span>
              {peek.grace ? 'You have ' : 'This link is open for '}
              {secondsLeft > 0 ? minutesText(secondsLeft) : 'a moment'}
              {peek.grace && ' to finish joining'}
            </span>
          </p>
        </CardTop>
        <Body
          title={`Join ${center}`}
          lead={signedIn
            ? `${center} bought a plan for its students. You get that plan.`
            : `Create a free account, or sign in. ${center} gives you its plan.`}
        >
          {own && (
            <Notice tone="warning" className="mt-4">
              <p>
                You have <b>{own.label}</b>{ownUntil && <> until <span className="font-mono">{ownUntil}</span></>}, with{' '}
                <span className="font-mono">{own.monthlyAnalyses}</span> AI reports a month.
              </p>
              <p className="mt-1.5">
                If you join, you get the <b>{peek.plan.label}</b> plan from {center} instead
                {centerUntil && <>, until <span className="font-mono">{centerUntil}</span></>}.
              </p>
              <p className="mt-1.5">You do not get money back for the days you paid for.</p>
            </Notice>
          )}
          {lifetime && (
            <Notice tone="info" className="mt-4">
              You have the Lifetime plan. It stays as it is, and {center} will still see your scores.
            </Notice>
          )}

          <Facts plan={lifetime && me?.own ? me.own : peek.plan} accessUntil={peek.accessUntil} lifetime={lifetime} />

          {signedIn ? (
            <>
              <div className="mt-5">
                <label htmlFor="join-name" className="text-sm font-semibold">Your full name</label>
                <Input
                  id="join-name"
                  value={fullName}
                  onChange={(e) => { setFullName(e.target.value); if (nameError) setNameError(''); }}
                  autoComplete="name"
                  maxLength={100}
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby="join-name-hint"
                  className="mt-1.5 h-12 rounded-xl px-4 text-base"
                  onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
                />
                {nameError ? (
                  <p id="join-name-hint" role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">{nameError}</p>
                ) : (
                  <p id="join-name-hint" className="mt-1.5 text-xs text-[var(--text-secondary)]">Your teacher sees this name in their list.</p>
                )}
              </div>

              <p className="mt-3.5 flex gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                <ShieldCheck size={16} className="mt-px shrink-0" aria-hidden="true" />
                <span>{center} sees your name, email and report scores. You can leave any time in My Account.</span>
              </p>

              {own && (
                <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--ink-blue-solid)]"
                  />
                  <span>I understand my {own.label} plan will be replaced.</span>
                </label>
              )}

              {error && <Notice tone="error" className="mt-4">{error}</Notice>}

              <div className="mt-5 flex flex-col gap-2.5">
                {/* A long center name wraps inside the button instead of running out of it. */}
                <Button
                  className={`${BIG} h-auto min-h-12 whitespace-normal py-2.5 text-center leading-tight`}
                  onClick={() => void submit()}
                  loading={busy}
                  disabled={busy || (!!own && !agreed)}
                >
                  {busy ? 'Joining…' : `Join ${center}`}
                </Button>
                {own && (
                  <Button asChild variant="outline" className={BIG}>
                    <Link to="/dashboard">Keep my {own.label} plan</Link>
                  </Button>
                )}
              </div>
              <p className="mt-3.5 text-center text-xs text-[var(--text-secondary)]">
                Signed in as <span className="font-medium text-[var(--text-primary)]">{me?.email || user?.email}</span>
                {' · '}
                <button
                  type="button"
                  onClick={() => { nameSeeded.current = false; setFullName(''); void logOut(); }}
                  className="cursor-pointer border-0 bg-transparent p-0 text-[var(--ink-blue)] underline underline-offset-2"
                >
                  Not you?
                </button>
              </p>
            </>
          ) : (
            <>
              <div className="mt-5 flex flex-col gap-2.5">
                <Button className={BIG} onClick={() => goAuth('signup')}>Create account</Button>
                <Button variant="outline" className={BIG} onClick={() => goAuth()}>I already have an account</Button>
              </div>
              <p className="mt-3.5 text-center text-xs leading-relaxed text-[var(--text-secondary)]">
                You come back here to finish joining.
                <br />
                Got a login from your center?{' '}
                <button
                  type="button"
                  onClick={() => goAuth('student')}
                  className="cursor-pointer border-0 bg-transparent p-0 font-medium text-[var(--ink-blue)] underline underline-offset-2"
                >
                  Sign in with that login
                </button>
              </p>
            </>
          )}
        </Body>
      </Card>
    </Shell>
  );
}
