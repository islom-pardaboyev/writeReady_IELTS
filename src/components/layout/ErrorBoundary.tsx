import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { StateScreen } from '@/components/layout/StateScreen';
import concerned from '@/assets/people/concerned.svg';
import calm from '@/assets/people/calm.svg';
import { sendReport } from '@/lib/report';
import { reportClientError } from '@/lib/errorTracking';
import { isReloadingForNewBuild, isStaleBuildError, reloadToNewestBuild } from '@/lib/staleBuild';

/**
 * Catches a render crash and offers to report it, instead of leaving the user
 * on a blank white page that nobody ever hears about.
 *
 * The technical detail is attached automatically — a student cannot describe a
 * JavaScript error, but the browser can. All they have to type is what they
 * were doing, and even that is optional.
 *
 * A boundary only catches errors thrown while rendering. Errors inside event
 * handlers and rejected promises do not reach it; src/lib/errorTracking.ts
 * sends those to the admin.
 */

interface Props { children: ReactNode }
interface State { error: Error | null; stack: string; updating: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, stack: '', updating: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    // A page file from the previous deploy (src/lib/staleBuild.ts): the page
    // is about to move to the new build, so it says that, not "crashed".
    return { error, updating: isReloadingForNewBuild() || isStaleBuildError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isStaleBuildError(error) || isReloadingForNewBuild()) {
      // Already on its way, or tried within the last minute: in that case this
      // is a real outage, and the crash card below lets it be reported.
      if (isReloadingForNewBuild() || reloadToNewestBuild()) return;
      this.setState({ updating: false });
    }
    // Keep it in the console too, so it is still visible in Vercel's logs.
    console.error('Unhandled render error:', error, info.componentStack);
    this.setState({ stack: info.componentStack ?? '' });
    reportClientError(error, 'while rendering');
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.state.updating) return <UpdatingCard />;
    return <CrashCard error={this.state.error} stack={this.state.stack} />;
  }
}

function UpdatingCard() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-[var(--bg-base)] p-6">
      <LogoLoader />
      <p role="status" className="text-sm text-[var(--text-secondary)]">
        Updating WriteReady to the newest version…
      </p>
    </div>
  );
}

function CrashCard({ error, stack }: { error: Error; stack: string }) {
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [failure, setFailure] = useState('');

  const send = async () => {
    setStatus('sending');
    const res = await sendReport({
      type: 'crash',
      message: note.trim(),
      error: `${error.name}: ${error.message}`,
      stack: stack || error.stack || '',
    });
    if (res.ok) {
      setStatus('sent');
    } else {
      setStatus('failed');
      setFailure(res.error ?? '');
    }
  };

  const goHome = () => window.location.assign('/');

  if (status === 'sent') {
    return (
      <StateScreen key="sent" art={calm} field="bg-field-mint" title="Report" marked="sent." lead="Thank you. We will look at it.">
        <Button onClick={goHome} className="mt-7 h-12 w-full rounded-full px-8 sm:w-auto">
          Back to home
        </Button>
      </StateScreen>
    );
  }

  return (
    <StateScreen
      key="crash"
      art={concerned}
      title="Something went"
      marked="wrong."
      lead="Sorry about that. Telling us what you were doing helps us fix it. The technical details are added for you."
    >
      <div className="mt-6 text-left">
        <label htmlFor="crash-note" className="mb-1.5 block text-sm font-semibold text-[var(--text-primary)]">
          What were you doing? <span className="font-normal text-[var(--text-secondary)]">(optional)</span>
        </label>
        <textarea
          id="crash-note"
          name="crash-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="I clicked Finish and the page went blank…"
          className="w-full resize-none rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3.5 py-2.5 text-base text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--ink-blue)] focus:ring-1 focus:ring-[var(--ink-blue)] sm:text-sm"
        />

        {status === 'failed' && (
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            {failure || 'Could not send the report.'}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <Button onClick={send} loading={status === 'sending'} className="h-12 rounded-full px-7">
            {status === 'failed' ? 'Try sending again' : 'Send report'}
          </Button>
          <Button variant="outline" onClick={goHome} className="h-12 rounded-full px-7">
            Back to home without sending
          </Button>
        </div>
      </div>
    </StateScreen>
  );
}
