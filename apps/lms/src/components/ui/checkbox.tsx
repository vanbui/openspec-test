'use client';

import type { ComponentProps, ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

function Checkbox({ className, children, id, ...props }: ComponentProps<typeof CheckboxPrimitive.Root> & { children: ReactNode; id: string }) {
  return <label htmlFor={id} data-slot="checkbox-row" className={cn('lms-choice-row', className)}>
    <CheckboxPrimitive.Root id={id} data-slot="checkbox" className="lms-checkbox" {...props}>
      <CheckboxPrimitive.Indicator><Check className="lms-checkbox-icon" aria-hidden="true" /></CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
    <span className="min-w-0">{children}</span>
  </label>;
}

export { Checkbox };
