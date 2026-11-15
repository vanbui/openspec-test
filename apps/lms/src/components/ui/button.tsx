import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'lms-button inline-flex items-center justify-center gap-2 rounded-full disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-button hover:bg-primary-hover',
        outline: 'border border-border bg-surface text-foreground hover:bg-surface-hover',
        ghost: 'text-foreground hover:bg-surface-hover',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

function Button({ className, variant, type = 'button', ...props }:
  ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button data-slot="button" type={type} className={cn(buttonVariants({ variant, className }))} {...props} />;
}

export { Button, buttonVariants };
