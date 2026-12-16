'use client';

import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { Checkbox as RCheckbox, RadioGroup as RRadio, Switch as RSwitch, Select as RSelect } from 'radix-ui';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/* Fields are rectangles with a 3:1 boundary; focus draws the accent ring. */
const controlBase =
  'w-full rounded-lg border border-field bg-card px-3 text-sm text-ink placeholder:text-muted transition-[border-color] duration-150 hover:border-ink-2 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger-fg';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input ref={ref} className={cn(controlBase, 'h-9', className)} {...props} />
  ),
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, rows = 4, ...props }, ref) => (
  <textarea ref={ref} rows={rows} className={cn(controlBase, 'min-h-20 py-2 leading-relaxed', className)} {...props} />
));
Textarea.displayName = 'Textarea';

type FieldCtx = { id: string; hintId?: string; errorId?: string; invalid: boolean };
const FieldContext = React.createContext<FieldCtx | null>(null);
export const useField = () => React.useContext(FieldContext);

/*
  Field: label above, optional hint, error below with an icon.
  Validation runs on blur or submit, never per keystroke.
*/
export function Field({
  label,
  hint,
  error,
  optional,
  children,
  className,
  id: idProp,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  optional?: boolean;
  children: (props: {
    id: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
  }) => React.ReactNode;
  className?: string;
  id?: string;
}) {
  const auto = React.useId();
  const id = idProp ?? auto;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
        {optional ? <span className="ml-1.5 font-normal text-muted">Optional</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className="-mt-0.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
      <div className={error ? 'nudge' : undefined}>
        {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      </div>
      {error ? (
        <p id={errorId} className="flex items-start gap-1.5 text-xs font-medium text-danger-fg">
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* Group of radios/checkboxes named by a legend */
export function Fieldset({
  legend,
  hint,
  error,
  children,
  className,
}: {
  legend: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  const id = React.useId();
  return (
    <fieldset
      className={cn('flex min-w-0 flex-col gap-2', className)}
      aria-describedby={[hint ? `${id}-h` : '', error ? `${id}-e` : ''].join(' ').trim() || undefined}
    >
      <legend className="mb-1.5 text-sm font-medium text-ink">{legend}</legend>
      {hint ? (
        <p id={`${id}-h`} className="-mt-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-e`} className="flex items-start gap-1.5 text-xs font-medium text-danger-fg">
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function Checkbox({
  checked,
  onCheckedChange,
  label,
  description,
  id: idProp,
  disabled,
  'aria-label': ariaLabel,
}: {
  checked: boolean | 'indeterminate';
  onCheckedChange: (v: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  id?: string;
  disabled?: boolean;
  'aria-label'?: string;
}) {
  const auto = React.useId();
  const id = idProp ?? auto;
  const box = (
    <RCheckbox.Root
      id={id}
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onCheckedChange={(v) => onCheckedChange(v === true)}
      className="peer grid size-4 shrink-0 place-items-center rounded-[4px] border border-field bg-card transition-[background-color,border-color] duration-150 data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=indeterminate]:border-accent data-[state=indeterminate]:bg-accent"
    >
      <RCheckbox.Indicator className="text-accent-ink">
        {checked === 'indeterminate' ? (
          <span className="block h-0.5 w-2 rounded bg-current" />
        ) : (
          <Check className="size-3" strokeWidth={3} aria-hidden="true" />
        )}
      </RCheckbox.Indicator>
    </RCheckbox.Root>
  );
  if (!label) return box;
  return (
    <div className="flex items-start gap-2.5">
      <div className="pt-0.5">{box}</div>
      <label htmlFor={id} className="text-sm text-ink">
        {label}
        {description ? <span className="block text-xs text-muted">{description}</span> : null}
      </label>
    </div>
  );
}

export function RadioCards<T extends string>({
  value,
  onValueChange,
  options,
  name,
  columns = 1,
  ariaLabel,
}: {
  value: T | '';
  onValueChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; description?: React.ReactNode }[];
  name?: string;
  columns?: 1 | 2 | 3;
  ariaLabel?: string;
}) {
  return (
    <RRadio.Root
      value={value}
      name={name}
      aria-label={ariaLabel}
      onValueChange={(v) => onValueChange(v as T)}
      className={cn(
        'grid gap-2',
        columns === 2 && 'sm:grid-cols-2',
        columns === 3 && 'sm:grid-cols-3',
      )}
    >
      {options.map((o) => (
        <RRadio.Item
          key={o.value}
          value={o.value}
          className="group flex items-start gap-3 rounded-xl border border-line-strong bg-card p-3 text-left transition-[border-color,background-color] duration-150 hover:border-field data-[state=checked]:border-accent data-[state=checked]:bg-accent-soft"
        >
          <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-field bg-card group-data-[state=checked]:border-accent">
            <RRadio.Indicator className="block size-2 rounded-full bg-accent" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-ink">{o.label}</span>
            {o.description ? <span className="mt-0.5 block text-xs text-muted group-data-[state=checked]:text-ink-2">{o.description}</span> : null}
          </span>
        </RRadio.Item>
      ))}
    </RRadio.Root>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  id: idProp,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: React.ReactNode;
  id?: string;
}) {
  const auto = React.useId();
  const id = idProp ?? auto;
  return (
    <div className="flex items-center gap-2.5">
      <RSwitch.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="relative h-5 w-9 shrink-0 rounded-full border border-field bg-inset transition-[background-color,border-color] duration-150 data-[state=checked]:border-accent data-[state=checked]:bg-accent"
      >
        <RSwitch.Thumb className="block size-3.5 translate-x-[3px] rounded-full bg-field transition-[translate,background-color] duration-[250ms] ease-[var(--ease-out)] data-[state=checked]:translate-x-[17px] data-[state=checked]:bg-accent-ink" />
      </RSwitch.Root>
      <label htmlFor={id} className="text-sm text-ink">
        {label}
      </label>
    </div>
  );
}

/* Select: Radix listbox styled as a field */
export function Select<T extends string>({
  value,
  onValueChange,
  options,
  placeholder = 'Choose…',
  id,
  className,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-label': ariaLabel,
  size = 'md',
}: {
  value: T | '';
  onValueChange: (v: T) => void;
  options: { value: T; label: string }[];
  placeholder?: string;
  id?: string;
  className?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-label'?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <RSelect.Root value={value ?? ''} onValueChange={(v) => onValueChange(v as T)}>
      <RSelect.Trigger
        id={id}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        aria-label={ariaLabel}
        className={cn(
          controlBase,
          'flex items-center justify-between gap-2 text-left data-[placeholder]:text-muted',
          size === 'sm' ? 'h-8 text-[0.8125rem]' : 'h-9',
          className,
        )}
      >
        <RSelect.Value placeholder={placeholder} />
        <RSelect.Icon>
          <ChevronDown className="size-4 text-muted" aria-hidden="true" />
        </RSelect.Icon>
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content
          position="popper"
          sideOffset={6}
          className="anim-pop z-[70] origin-[var(--radix-select-content-transform-origin)] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-line bg-card p-1 shadow-pop"
        >
          <RSelect.Viewport>
            {options.map((o) => (
              <RSelect.Item
                key={o.value}
                value={o.value}
                className="relative flex cursor-pointer select-none items-center rounded-lg py-1.5 pl-7 pr-3 text-sm text-ink outline-none data-[highlighted]:bg-accent-soft data-[highlighted]:text-ink"
              >
                <RSelect.ItemIndicator className="absolute left-2">
                  <Check className="size-3.5 text-accent" aria-hidden="true" />
                </RSelect.ItemIndicator>
                <RSelect.ItemText>{o.label}</RSelect.ItemText>
              </RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

/* Segmented control: a radio group drawn as a pill group with a sliding marker */
export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  ariaLabel,
  size = 'md',
}: {
  value: T;
  onValueChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; count?: number }[];
  ariaLabel: string;
  size?: 'sm' | 'md';
}) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const [marker, setMarker] = React.useState<{ left: number; width: number } | null>(null);
  const idx = options.findIndex((o) => o.value === value);

  React.useLayoutEffect(() => {
    const el = refs.current[idx];
    if (!el) return;
    const measure = () => setMarker({ left: el.offsetLeft, width: el.offsetWidth });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [idx, options.length]);

  return (
    <RRadio.Root
      value={value}
      onValueChange={(v) => onValueChange(v as T)}
      aria-label={ariaLabel}
      orientation="horizontal"
      className={cn(
        'relative inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-line-strong bg-card p-0.5 scroll-quiet',
      )}
    >
      {marker ? (
        <span
          aria-hidden="true"
          className="slide-marker absolute left-0 top-0.5 bottom-0.5 rounded-full bg-accent-soft"
          style={{ width: marker.width, transform: `translateX(${marker.left}px)` }}
        />
      ) : null}
      {options.map((o, i) => (
        <RRadio.Item
          key={o.value}
          value={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={cn(
            'relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 font-medium text-muted transition-colors duration-150 hover:text-ink data-[state=checked]:text-accent',
            size === 'sm' ? 'h-7 text-xs' : 'h-8 text-[0.8125rem]',
            !marker && 'data-[state=checked]:bg-accent-soft',
          )}
        >
          {o.label}
          {typeof o.count === 'number' ? (
            <span className="tabular font-mono text-[0.6875rem]">{o.count}</span>
          ) : null}
        </RRadio.Item>
      ))}
    </RRadio.Root>
  );
}
