import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const tones = {
  error: 'border-destructive-border bg-destructive-subtle text-destructive',
  // 09-07 (05-UI-REVIEW Color): recoverable waits and retries must not look like hard failures.
  warning: 'border-warning-border bg-warning-subtle text-foreground',
} as const;
export function Alert({ className, tone = 'error', ...props }: ComponentProps<'section'> & { tone?: keyof typeof tones }) {
  return <section role="alert" data-slot="alert" data-tone={tone} className={cn('lms-state-panel', tones[tone], className)} {...props} />;
}
