'use client';

import type { ComponentProps, ReactNode } from 'react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

function RadioGroup({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root data-slot="radio-group" className={cn('lms-choice-group', className)} {...props} />;
}

/** A whole-row choice: the label is the hit area, at least the control height; checked shows the dot and the primary border. */
function RadioGroupItem({ className, children, id, ...props }: ComponentProps<typeof RadioGroupPrimitive.Item> & { children: ReactNode; id: string }) {
  return <label htmlFor={id} data-slot="radio-row" className={cn('lms-choice-row', className)}>
    <RadioGroupPrimitive.Item id={id} data-slot="radio-group-item" className="lms-radio" {...props}>
      <RadioGroupPrimitive.Indicator className="lms-radio-indicator" />
    </RadioGroupPrimitive.Item>
    <span className="min-w-0">{children}</span>
  </label>;
}

export { RadioGroup, RadioGroupItem };
