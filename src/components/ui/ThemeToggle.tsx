import { useRef } from 'react';
import { Sun, Moon, Monitor, Check } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { centerOf } from '@/contexts/themeContextDef';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const OPTIONS = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
] as const;

export function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  // The new theme spreads out from this button, not from the menu item.
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild className='relative z-[400]'>
        <button
          ref={trigger}
          className="w-9 h-9 flex items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)]"
          aria-label="Toggle theme"
        >
          {resolvedTheme === 'dark' ? (
            <Moon className="w-4 h-4" />
          ) : (
            <Sun className="w-4 h-4" />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-40 rounded-xl border-[var(--border-color)] bg-[var(--bg-card)] p-1 shadow-[var(--shadow-md)]"
      >
        {OPTIONS.map(({ value, label, Icon }) => (
          <DropdownMenuItem
            key={value}
            onClick={() => setTheme(value, trigger.current ? { from: centerOf(trigger.current) } : undefined)}
            className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-[var(--text-secondary)] focus:bg-[var(--bg-subtle)] focus:text-[var(--text-primary)] data-[highlighted]:bg-[var(--bg-subtle)] data-[highlighted]:text-[var(--text-primary)]"
          >
            <Icon className="size-4" />
            <span className={theme === value ? 'text-[var(--text-primary)]' : undefined}>{label}</span>
            {theme === value && <Check className="ml-auto size-4 text-[var(--ink-blue)]" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
