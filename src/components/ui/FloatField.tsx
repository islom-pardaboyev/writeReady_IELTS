import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Floating label: wraps one input (or PasswordInput) and draws its label inside
 * the box; the label shrinks up as soon as the field has focus or text
 * (.float-field in index.css). The input needs `placeholder=" "`, so the CSS can
 * tell empty from filled, and an `id` matching `id` here.
 */
export function FloatField({ id, label, className, children }: { id: string; label: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn('float-field', className)}>
      {children}
      <label htmlFor={id} className="float-label">{label}</label>
    </div>
  );
}
