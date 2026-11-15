import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Alert({ className, ...props }: ComponentProps<'section'>) {
  return <section role="alert" data-slot="alert" className={cn('lms-state-panel border-destructive-border bg-destructive-subtle text-destructive', className)} {...props} />;
}
