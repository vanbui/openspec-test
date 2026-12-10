'use client';

import type { LucideIcon } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { useId } from 'react';

import { selectAdjacentRadio } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';

export type SegmentedControlOption<TValue extends string> = {
  value: TValue;
  label: string;
  /** A decorative icon before the label (21-13: the register's `Show as`); the label alone names the segment. */
  icon?: LucideIcon;
};

export type SegmentedControlProps<TValue extends string> = {
  /** Visible label that names the group. */
  label: string;
  options: readonly SegmentedControlOption<TValue>[];
  /** The checked option. The control is always controlled, usually by URL state. */
  value: TValue;
  onValueChange: (value: TValue) => void;
  className?: string;
  /** The id of a line that describes the choice, such as a hint under it. */
  describedBy?: string;
  /** Read-only while a request runs: the segments keep focus and a press changes nothing. */
  readOnly?: boolean;
  /**
   * Long segments stack one per row below md, so the group never widens a phone page (17.1-14, ruling 31); from md they
   * sit in one row as usual.
   */
  stackBelowMd?: boolean;
};

/**
 * A short single choice drawn as a pill group (direction §4 Forms, segmented control). It is a
 * radio group: arrow keys move focus and check, and Tab enters and leaves the group once. The
 * boundary uses the strong border because it is the only cue that the segments belong together.
 */
export function SegmentedControl<TValue extends string>({
  className,
  describedBy,
  label,
  onValueChange,
  options,
  readOnly = false,
  stackBelowMd = false,
  value,
}: SegmentedControlProps<TValue>) {
  const labelId = useId();

  return (
    <div className={cn('flex w-full flex-col gap-1.5 md:w-auto md:flex-row md:items-center md:gap-3', className)}>
      <span className="text-sm font-medium text-foreground" id={labelId}>
        {label}
      </span>
      {/* Unchecked segments inherit the group's text colour. A colour utility beside `text-button`
          in one `cn()` call would make tailwind-merge drop the type token. */}
      <RadioGroupPrimitive.Root
        aria-describedby={describedBy}
        aria-labelledby={labelId}
        aria-readonly={readOnly || undefined}
        className={cn(
          'grid w-full auto-cols-fr border border-border-strong bg-surface p-1 text-foreground md:inline-grid md:w-auto',
          stackBelowMd ? 'grid-flow-row rounded-lg md:grid-flow-col md:rounded-full' : 'grid-flow-col rounded-full',
        )}
        onValueChange={(next) => {
          if (readOnly) return;
          const option = options.find((candidate) => candidate.value === next);
          if (option) onValueChange(option.value);
        }}
        value={value}
      >
        {options.map((option) => (
          <RadioGroupPrimitive.Item
            className={cn(
              'cursor-pointer rounded-full px-3 text-button md:h-8',
              /* WL-10 (17.2-11; ruling 8): a stacked segment grows with a wrapped label, from the touch-target height. */
              stackBelowMd ? 'min-h-11 whitespace-normal md:min-h-0 md:whitespace-nowrap' : 'h-11 whitespace-nowrap',
              'transition-colors duration-(--duration-micro) ease-standard',
              'data-[state=unchecked]:hover:bg-surface-hover data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground',
              option.icon && 'inline-flex items-center justify-center gap-1.5',
            )}
            key={option.value}
            onKeyDown={selectAdjacentRadio}
            value={option.value}
          >
            {option.icon ? <option.icon aria-hidden="true" className="size-4 shrink-0" /> : null}
            {option.label}
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroupPrimitive.Root>
    </div>
  );
}
