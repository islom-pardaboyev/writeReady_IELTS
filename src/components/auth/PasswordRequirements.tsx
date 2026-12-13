import { Check, X } from 'lucide-react';
import { PASSWORD_MIN_LENGTH, PASSWORD_RULES } from '@/lib/passwordRules';
import { cn } from '@/lib/utils';

/**
 * What a new password needs, as a checklist that ticks itself while the
 * student types: an empty circle, then a green ✓ once the rule is met, with
 * a thin bar above that fills towards the minimum length.
 *
 * `showUnmet` is set after the form was sent too early: a missing rule turns
 * red with an ✕, and a line says what to do. Give the field
 * aria-describedby={id} so a screen reader reads the list.
 */
export function PasswordRequirements({
  id,
  password,
  showUnmet = false,
  className,
}: {
  id: string;
  password: string;
  showUnmet?: boolean;
  className?: string;
}) {
  const missed = PASSWORD_RULES.some((rule) => !rule.pattern.test(password));
  // The only rule is the length, so the bar fills towards it as they type.
  const filled = Math.min(1, password.length / PASSWORD_MIN_LENGTH);
  return (
    <div id={id} className={cn('text-xs', className)}>
      <div aria-hidden="true" className="mb-2 mt-1.5 h-[3px] overflow-hidden rounded-full bg-[var(--border-color)]">
        <div
          className={cn(
            'h-full rounded-full transition-[width,background-color] duration-300 ease-out motion-reduce:transition-none',
            !missed ? 'bg-emerald-600 dark:bg-emerald-400' : showUnmet ? 'bg-red-500 dark:bg-red-400' : 'bg-[var(--text-secondary)]',
          )}
          style={{ width: `${filled * 100}%` }}
        />
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0">
        {PASSWORD_RULES.map((rule) => {
          const ok = rule.pattern.test(password);
          const bad = !ok && showUnmet;
          return (
            <li
              key={rule.id}
              className={cn(
                'flex items-center gap-1.5 font-medium transition-colors duration-150 motion-reduce:transition-none',
                ok ? 'text-emerald-700 dark:text-emerald-400' : bad ? 'text-red-600 dark:text-red-400' : 'text-[var(--text-secondary)]',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-4 shrink-0 place-items-center rounded-full border transition-colors duration-150 motion-reduce:transition-none',
                  ok
                    ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-[var(--bg-base)]'
                    : bad
                    ? 'border-red-500 text-red-600 dark:border-red-400 dark:text-red-400'
                    : 'border-[var(--border-strong)]',
                )}
              >
                {ok ? <Check className="tick-pop size-2.5" strokeWidth={3.5} /> : bad ? <X className="size-2.5" strokeWidth={3.5} /> : null}
              </span>
              <span>
                {rule.label}
                <span className="sr-only">{ok ? ' (done)' : ' (still needed)'}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {showUnmet && missed && (
        <p role="alert" className="mt-1.5 font-medium text-red-600 dark:text-red-400">
          Make the password a little longer to continue.
        </p>
      )}
    </div>
  );
}
