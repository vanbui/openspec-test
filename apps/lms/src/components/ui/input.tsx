import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Shared control box: at least the theme control height, destructive border when aria-invalid. */
export const controlClassName = 'lms-control w-full min-w-0 rounded-md border border-input bg-background text-foreground aria-invalid:border-destructive disabled:opacity-50';

function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return <input data-slot="input" type={type} className={cn(controlClassName, className)} {...props} />;
}

export { Input };
