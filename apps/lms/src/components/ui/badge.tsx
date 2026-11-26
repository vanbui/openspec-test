import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// shadcn new-york Badge on semantic tokens (P13-09). Every tone keeps foreground text on a subtle fill, so contrast
// holds in both themes; a Badge always carries its text, so status is never colour-only.
const tones = {
  neutral: 'border-border bg-surface-muted text-foreground',
  info: 'border-info-border bg-info-subtle text-foreground',
  success: 'border-success-border bg-success-subtle text-foreground',
  warning: 'border-warning-border bg-warning-subtle text-foreground',
  destructive: 'border-destructive-border bg-destructive-subtle text-foreground',
} as const;
export type BadgeTone = keyof typeof tones;

export function Badge({ className, tone = 'neutral', ...props }: ComponentProps<'span'> & { tone?: BadgeTone }) {
  return <span data-slot="badge" data-tone={tone}
    className={cn('lms-metadata inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-medium', tones[tone], className)}
    {...props} />;
}
