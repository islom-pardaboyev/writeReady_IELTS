import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { encodeReport } from '@/lib/reportEncoding';
import { LogoLoader } from '@/components/ui/LogoLoader';
import Logo from '/logo.svg';
import { allowFeedbackStart } from '@/lib/feedbackIntent';
import { FREE_EVERY_DAYS } from '@/lib/freeAllowance';

type TaskType = 'Task 1' | 'Task 2';
type Essay = { kind: 'essay'; taskType: TaskType; question: string; essay: string; chart: string };
type Telegram = { name: string; username: string };
type Opened = Essay | { kind: 'connect' } | { kind: 'confirm'; telegram: Telegram } | { error: string };

/**
 * One request per link. The server hands a link out once (and deletes it),
 * so a second request, even React running this effect twice in development,
 * would only find it gone.
 */
const opening = new Map<string, Promise<Opened>>();

function openOnce(code: string, idToken: string, confirm: boolean): Promise<Opened> {
  const key = `${code}:${confirm}`;
  let request = opening.get(key);
  if (!request) {
    request = (async (): Promise<Opened> => {
      try {
        const res = await fetch('/api/bot-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ code, confirm }),
        });
        const data = (await res.json().catch(() => ({}))) as { kind?: string; telegram?: Telegram; taskType?: string; question?: string; essay?: string; chart?: string; error?: string };
        if (res.ok && data.kind === 'connect') return { kind: 'connect' };
        if (res.ok && data.kind === 'confirm' && data.telegram) return { kind: 'confirm', telegram: data.telegram };
        if (!res.ok || !data.question || !data.essay) return { error: data.error ?? 'Could not open the link. Please try again.' };
        const taskType: TaskType = data.taskType === 'Task 1' ? 'Task 1' : 'Task 2';
        return { kind: 'essay', taskType, question: data.question, essay: data.essay, chart: data.chart ?? '' };
      } catch {
        return { error: 'Could not open the link. Check your connection and try again.' };
      }
    })();
    opening.set(key, request);
  }
  return request;
}

/**
 * Where the Telegram bot's links land (/tg/<code>).
 *
 * The student signs in (the sign-in page comes back here) and the server
 * asks before it connects their Telegram to this account (the Telegram
 * account can then sign in to it) (api/_lib/routes/botLink.ts). A
 * "See full feedback" link also hands over its essay, which opens on the
 * feedback page like any other; a "Connect my account" link only connects.
 */
export function TelegramLinkPage() {
  const { code = '' } = useParams<{ code: string }>();
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  /** The Telegram account asking to be connected, until the student says yes. */
  const [asking, setAsking] = useState<Telegram | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    (async () => {
      const opened = await openOnce(code, await user.getIdToken(), confirmed);
      if (cancelled) return;
      if ('error' in opened) {
        setError(opened.error);
        return;
      }
      if (opened.kind === 'confirm') {
        setAsking(opened.telegram);
        return;
      }
      if (opened.kind === 'connect') {
        setConnected(true);
        return;
      }
      // The essay now travels in the report page's own address, so reloading
      // or coming back to that page never needs the link again.
      // A Task 1 chart travels with it, like a chart uploaded in Relax.
      const id = encodeReport(opened.taskType === 'Task 1'
        ? { task1: { report: opened.question, ...(opened.chart ? { image: opened.chart } : {}) }, task2: null, userText1: opened.essay, userText2: '' }
        : { task1: null, task2: { report: opened.question }, userText1: '', userText2: opened.essay });
      // The student's own essay from their own bot check: a start they asked for.
      allowFeedbackStart(id);
      navigate(`/feedback/${id}`, { replace: true });
    })();
    return () => { cancelled = true; };
  }, [code, user, loading, navigate, confirmed]);

  if (!loading && !user) return <Navigate to={`/auth?next=${encodeURIComponent(`/tg/${code}`)}`} replace />;

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-base)] text-[var(--text-primary)]">
      <header className="mx-auto flex w-full max-w-[1160px] items-center px-6 py-5">
        <Link to="/" className="flex items-center gap-2 no-underline text-[var(--text-primary)]">
          <img src={Logo} width={36} height={36} className="size-9" alt="" />
          <span className="text-lg font-bold">
            WriteReady <span className="text-[var(--ink-blue)]">IELTS</span>
          </span>
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center px-6 pb-20 text-center">
        {connected ? (
          <>
            <h1 className="text-2xl font-bold">Telegram connected</h1>
            <p role="status" className="mt-3 text-pretty leading-relaxed text-[var(--text-secondary)]">
              Your Telegram is now connected to this account.{' '}
              {profile?.plan && profile.plan !== 'free'
                ? "Checks in the bot use your plan's reports."
                : `You get 1 free report every ${FREE_EVERY_DAYS} days, shared between the bot and the site.`}{' '}
              The essays you check in the bot are saved in your history here.
            </p>
            <Link
              to="/dashboard"
              className="mt-8 inline-flex min-h-11 items-center rounded-full bg-[var(--ink-blue-solid)] px-6 font-semibold text-white no-underline transition-opacity hover:opacity-90 focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)]"
            >
              Go to your dashboard
            </Link>
          </>
        ) : error ? (
          <>
            <h1 className="text-2xl font-bold">We couldn't open this link</h1>
            <p role="alert" className="mt-3 text-pretty leading-relaxed text-[var(--text-secondary)]">{error}</p>
            <Link
              to="/dashboard"
              className="mt-8 inline-flex min-h-11 items-center rounded-full bg-[var(--ink-blue-solid)] px-6 font-semibold text-white no-underline transition-opacity hover:opacity-90 focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)]"
            >
              Go to your dashboard
            </Link>
          </>
        ) : asking && !confirmed ? (
          <>
            <h1 className="text-2xl font-bold">Connect this Telegram?</h1>
            <p className="mt-4 text-lg font-semibold [overflow-wrap:anywhere]">
              {asking.name || 'Telegram account'}
              {asking.username && <span className="font-normal text-[var(--text-secondary)]"> @{asking.username}</span>}
            </p>
            <p className="mt-3 text-pretty leading-relaxed text-[var(--text-secondary)]">
              It will be able to sign in to {user?.email || 'your account'} and see your essays and reports.
              Connect it only if this is your own Telegram. If someone sent you this link, press Cancel.
            </p>
            <button
              type="button"
              onClick={() => setConfirmed(true)}
              className="mt-8 inline-flex min-h-11 items-center rounded-full bg-[var(--ink-blue-solid)] px-6 font-semibold text-white transition-opacity hover:opacity-90 focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)]"
            >
              Connect my Telegram
            </button>
            <Link to="/dashboard" className="mt-2 inline-flex min-h-11 items-center px-4 font-medium text-[var(--text-secondary)]">
              Cancel
            </Link>
          </>
        ) : (
          <>
            <LogoLoader />
            <p role="status" className="mt-6 text-[var(--text-secondary)]">Just a moment…</p>
          </>
        )}
      </main>
    </div>
  );
}
