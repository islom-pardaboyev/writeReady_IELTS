import { cn } from '@/lib/utils';
import type { JoinChannel } from '@/components/miniapp/api';
import Logo from '/logo.svg';

/**
 * "Join the channel to start" (handoff "design_handoff_channel_gate"). Home
 * shows behind it until the student is in the channel, and every tap there
 * brings this screen back, so there is still no way past it.
 * The checking itself is TelegramAppPage's; the rule is the server's
 * (api/_lib/channelGate.ts).
 */

/** The channels' own names, as Telegram shows them; one not listed here goes by its @name. */
const TITLES: Record<string, string> = { '@writeready_ielts': 'WriteReady | IELTS Writing' };

const STEPS = ['Tap Join channel', 'Press Join in Telegram', "Come back and tap I've joined"];

const BUTTON = 'h-[52px] w-full rounded-[14px] text-[16px] font-semibold transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-btn)] focus-visible:ring-offset-2 disabled:opacity-60';

export type GateNotice = { tone: 'warn' | 'ok'; text: string } | null;

export function ChannelGate({
  channels,
  checking,
  tried,
  notice,
  onJoin,
  onCheck,
  onClose,
}: {
  channels: JoinChannel[];
  checking: boolean;
  /** A check has already come back "not in the channel". */
  tried: boolean;
  notice: GateNotice;
  onJoin: (url: string) => void;
  onCheck: () => void;
  /** Back to Home, which shows behind until they join. */
  onClose?: () => void;
}) {
  return (
    <div data-miniapp className="min-h-dvh">
      <main className="mx-screen mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-5 px-4 pb-5 pt-4">
        {channels.map((c) => (
          <section key={c.name} className="flex flex-col items-center gap-3 rounded-[22px] bg-[#4f46e5] px-5 py-6 text-center text-white">
            <img src={Logo} width={72} height={72} alt="" className="size-[72px] rounded-full ring-[3px] ring-white" />
            <div className="flex flex-col gap-1">
              <span className="text-balance font-display text-[22px] font-extrabold">{TITLES[c.name] ?? c.name}</span>
              <span className="mx-mono !font-normal text-[14px] text-[#eef2ff]">{c.name}</span>
            </div>
            <span className="rounded-full bg-white/15 px-3 py-[5px] text-[13px] font-semibold">Telegram channel</span>
          </section>
        ))}

        <section className="flex flex-col gap-2 px-1">
          <h1 className="text-[26px] font-extrabold leading-[1.2]">Join the channel to start</h1>
          <p className="text-pretty text-[15px] leading-normal text-[var(--ma-muted)]">
            You need to be a member of our Telegram channel to use WriteReady.
          </p>
        </section>

        <ol className="flex flex-col gap-0.5 rounded-[22px] border border-[var(--ma-line)] bg-[var(--ma-surface)] p-2">
          {STEPS.map((step, i) => (
            <li key={step} className="flex items-center gap-3 rounded-[10px] p-2.5 text-[15px] font-medium">
              <span aria-hidden className="mx-mono !font-semibold flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ma-soft)] text-[13px] text-[var(--ma-lilac)]">
                {String(i + 1).padStart(2, '0')}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="mt-auto flex flex-col gap-2.5">
          {notice && (
            <p
              role="alert"
              className={cn(
                'rounded-[14px] px-3.5 py-3 text-[14px] font-medium leading-[1.45]',
                notice.tone === 'ok'
                  ? 'bg-[#d0fae5] text-[#007a55] dark:bg-[var(--ma-ok-bg)] dark:text-[var(--ma-ok-text)]'
                  : 'bg-[#fef3c6] text-[#bb4d00] dark:bg-[var(--ma-warn-bg)] dark:text-[var(--ma-warn-text)]',
              )}
            >
              {notice.text}
            </p>
          )}
          {channels.map((c) => (
            <button key={c.name} type="button" onClick={() => onJoin(c.url)} className={cn(BUTTON, 'bg-[#4f46e5] text-white hover:opacity-90')}>
              {channels.length > 1 ? `Join ${c.name}` : 'Join channel'}
            </button>
          ))}
          <button
            type="button"
            onClick={onCheck}
            disabled={checking || notice?.tone === 'ok'}
            aria-busy={checking || undefined}
            className={cn(BUTTON, 'bg-[var(--ma-surface)] text-[var(--ma-text)] ring-1 ring-inset ring-[var(--ma-line)] hover:bg-[var(--ma-raised)]')}
          >
            {checking ? 'Checking…' : tried ? 'Check again' : "I've joined"}
          </button>
          <p className="mt-0.5 text-center text-[13px] text-[var(--ma-muted)]">You can mute the channel any time.</p>
          {onClose && (
            <button type="button" onClick={onClose} className="mx-auto h-10 px-4 text-[14px] font-semibold text-[var(--ma-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ma-btn)]">
              Back to home
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
