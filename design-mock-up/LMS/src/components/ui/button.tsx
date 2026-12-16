import * as React from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

/*
  Pill buttons with a hairline border (portfolio actionLink), app-scaled.
  Hover changes border and text colour quickly; press scales to 0.95.
  Labels stay short: one or two words.
*/
export const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium',
    'transition-[scale,translate,background-color,border-color,color,opacity] duration-150 ease-[var(--ease-out)]',
    'active:scale-95 disabled:pointer-events-none disabled:opacity-50',
    '[&_svg]:size-4 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
          'border border-transparent bg-accent text-accent-ink hover:opacity-90',
        outline:
          'border border-line-strong bg-card text-ink-2 hover:border-accent hover:text-accent',
        ghost: 'border border-transparent text-ink-2 hover:bg-hover hover:text-ink',
        quiet: 'border border-transparent text-muted hover:text-accent',
        danger:
          'border border-transparent bg-danger-solid text-white hover:opacity-90',
        'danger-outline':
          'border border-danger-line bg-card text-danger-fg hover:border-danger-fg',
      },
      size: {
        sm: 'h-8 px-3 text-[0.8125rem] pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:inset-x-0 pointer-coarse:after:content-[""]',
        md: 'h-9 px-4 text-sm',
        lg: 'h-10 px-5 text-sm',
        icon: 'size-9',
        'icon-sm': 'size-8 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 pointer-coarse:after:content-[""]',
      },
    },
    defaultVariants: { variant: 'outline', size: 'md' },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, type, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? 'button')}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
