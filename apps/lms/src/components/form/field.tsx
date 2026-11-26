import { useId, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { Label } from '@/components/ui/label';

export type FieldControlProps = { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true };

type FieldProps = {
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  /** Announce the error when it appears after a submit. */
  announceError?: boolean;
  id?: string;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
} & ({ label: ReactNode; legend?: never } | { legend: ReactNode; label?: never });

function describedBy(...ids: (string | false | undefined)[]) {
  const value = ids.filter(Boolean).join(' ');
  return value === '' ? undefined : value;
}

/**
 * One form control with its label, hint and error. The control receives its id, aria-describedby
 * (hint first, then error) and aria-invalid; a group renders as a fieldset with a legend.
 */
export function Field({ label, legend, hint, error, optional = false, announceError = false, id, className, children }: FieldProps) {
  const generated = useId();
  const controlId = id ?? `field-${generated}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const control: FieldControlProps = { id: controlId, 'aria-describedby': describedBy(hintId, errorId), ...(error ? { 'aria-invalid': true as const } : {}) };
  const suffix = optional ? <span className="lms-field-optional"> (optional)</span> : null;
  const messages = <>
    {hint && <p id={hintId} className="lms-metadata lms-field-hint">{hint}</p>}
    {error && <p id={errorId} className="lms-metadata lms-field-error" role={announceError ? 'alert' : undefined}>
      <CircleAlert className="lms-field-error-icon" aria-hidden="true" />{error}</p>}
  </>;
  if (legend !== undefined) {
    return <fieldset data-slot="field" className={className ? `lms-field ${className}` : 'lms-field'}
      aria-describedby={control['aria-describedby']} aria-invalid={control['aria-invalid']}>
      <legend className="lms-label">{legend}{suffix}</legend>
      {messages}
      {children(control)}
    </fieldset>;
  }
  return <div data-slot="field" className={className ? `lms-field ${className}` : 'lms-field'}>
    <Label htmlFor={controlId}>{label}{suffix}</Label>
    {children(control)}
    {messages}
  </div>;
}
