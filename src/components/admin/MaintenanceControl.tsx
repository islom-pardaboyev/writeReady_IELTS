import { useEffect, useState } from 'react';
import { useConfirm } from '@/hooks/useConfirm';
import { adminAuth } from '@/firebase/adminConfig';
import {
  getMaintenanceStatus,
  updateMaintenance,
  type MaintenanceStatus,
  type MaintenanceUnit,
  type MaintenanceUpdate,
} from '@/hooks/useFeatureFlag';
import { formatDateTime, formatDuration } from '@/lib/duration';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/Button';
import { Notice, selectClass } from '@/components/staff/parts';
import { SettingRow, Tag } from '@/components/staff/kit';

const UNITS: MaintenanceUnit[] = ['hours', 'days', 'months'];

function unitLabel(amount: number, unit: MaintenanceUnit) {
  return amount === 1 ? unit.slice(0, -1) : unit;
}

export function MaintenanceControl() {
  const { confirm, dialog } = useConfirm();
  const [status, setStatus] = useState<MaintenanceStatus>({ enabled: false, startedAt: null, endsAt: null });
  const [amount, setAmount] = useState('2');
  const [unit, setUnit] = useState<MaintenanceUnit>('hours');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    getMaintenanceStatus({ fresh: true, strict: true })
      .then(setStatus)
      .catch(() => setError('Could not check whether maintenance mode is on. Reload the page to try again.'));
  }, []);

  useEffect(() => {
    if (!status.enabled) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [status.enabled]);

  const send = async (update: MaintenanceUpdate) => {
    setBusy(true);
    setError('');
    try {
      const idToken = await adminAuth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Your admin session has expired. Log out and log in again.');
      setStatus(await updateMaintenance(update, idToken));
      setNow(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update maintenance mode.');
    }
    setBusy(false);
  };

  const submitDuration = async () => {
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1) {
      setError('Enter a whole number, 1 or more.');
      return;
    }
    if (!status.enabled && !(await confirm(
      `Every visitor except you will see the maintenance page, with a countdown of ${n} ${unitLabel(n, unit)}. ` +
        'The site stays closed after the countdown ends, until you turn maintenance off here.',
      { title: 'Start maintenance?', confirmLabel: 'Start maintenance', destructive: true },
    ))) return;
    await send({ enabled: true, amount: n, unit });
  };

  const on = status.enabled;
  const remaining = status.endsAt !== null ? status.endsAt - now : null;

  const description = !on
    ? 'Closes the site for everyone except you. Visitors see a countdown.'
    : remaining === null
      ? `Everyone except you sees the maintenance page${status.startedAt ? ` (closed for ${formatDuration(now - status.startedAt)})` : ''}. No end time is set. Set one to show a countdown.`
      : remaining > 0
        ? `Reopens in ${formatDuration(remaining)}, on ${formatDateTime(status.endsAt!)}. You still have full access.`
        : `The planned end (${formatDateTime(status.endsAt!)}) passed ${formatDuration(-remaining)} ago. The site stays closed until you reopen it.`;

  return (
    <div>
      <SettingRow
        title="Maintenance mode"
        badge={on ? <Tag tone="danger">On</Tag> : undefined}
        description={description}
        control={
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submitDuration();
            }}
          >
            <Input
              name="maintenance-amount"
              autoComplete="off"
              aria-label={on ? 'New end, counted from now' : 'Close the site for'}
              id="maintenance-amount"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-14 px-2.5 font-mono"
            />
            <select name="unit" autoComplete="off" aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as MaintenanceUnit)} className={cn(selectClass, 'w-auto px-2')}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <Button type="submit" variant="dangerOutline" loading={busy}>
              {busy ? 'Saving…' : on ? 'Update end time' : 'Close the site'}
            </Button>
            {on && (
              <Button type="button" onClick={() => send({ enabled: false })} loading={busy}>
                Reopen now
              </Button>
            )}
          </form>
        }
      />
      {error && (
        <div className="border-t border-[var(--ad-danger-border)] px-5 py-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {dialog}
    </div>
  );
}
