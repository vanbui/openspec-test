import { enrolmentFieldNames, enrolmentFormSchema, type EnrolmentFieldName, type EnrolmentForm } from './enrolment-schema';
import type { SubmitOutcome } from './enrolment-service';

export type EnrolmentValues = Partial<Record<EnrolmentFieldName, string>>;
export type EnrolmentState =
  | { status: 'idle' }
  | { status: 'submitted'; learner: string }
  | { status: 'field-errors' | 'invalid' | 'rate-limited' | 'unavailable'; values: EnrolmentValues; errors?: Partial<Record<EnrolmentFieldName, string>> };

/** Reads only the contract's fields from the posted form; other posted keys are ignored. */
export function readEnrolmentValues(formData: FormData): EnrolmentValues {
  const values: EnrolmentValues = {};
  for (const name of enrolmentFieldNames) {
    const value = formData.get(name);
    if (typeof value === 'string') values[name] = value.slice(0, 400);
  }
  return values;
}

export function validateEnrolment(values: EnrolmentValues):
  { ok: true; form: EnrolmentForm } | { ok: false; errors: Partial<Record<EnrolmentFieldName, string>> } {
  const parsed = enrolmentFormSchema.safeParse(values);
  if (parsed.success) return { ok: true, form: parsed.data };
  const errors: Partial<Record<EnrolmentFieldName, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && (enrolmentFieldNames as readonly string[]).includes(field)) {
      errors[field as EnrolmentFieldName] ??= issue.message;
    }
  }
  return { ok: false, errors };
}

/** A submission's contact details never come back in the confirmation (uniform for duplicates). */
export function stateForOutcome(outcome: SubmitOutcome, values: EnrolmentValues): EnrolmentState {
  // ENR-06: the confirmation names the learner who was stored; each child is now kept as their own lead.
  const learner = [values.firstName, values.lastName].map(part => part?.trim().replace(/\s+/g, ' ') ?? '').filter(Boolean).join(' ');
  return outcome.status === 'submitted' ? { status: 'submitted', learner } : { status: outcome.status, values };
}
