import { MAX_CHILDREN, childFieldNames, consentFieldNames, familyFormSchema, type FamilyForm } from './enrolment-schema';
import type { SubmitOutcome } from './enrolment-service';

/* UI20-11: the posted family form, its field errors keyed by input name, and the confirmation. */
export type FamilyValues = Record<string, string>;
export type FamilyErrors = Record<string, string>;
export type FamilyState =
  | { status: 'idle' }
  | { status: 'submitted'; learners: string[]; email: string }
  | { status: 'field-errors' | 'invalid' | 'rate-limited' | 'unavailable'; values: FamilyValues; count: number; errors?: FamilyErrors };

const GUARDIAN = ['guardianFirstName', 'guardianLastName', 'guardianEmail', 'guardianPhone', 'guardianRelationship', 'campus', 'privacy'] as const;
export const childInput = (index: number, field: string) => `child-${index}-${field}`;

/** Reads only the form's own fields; other posted keys are ignored. */
export function readFamilyValues(formData: FormData): { values: FamilyValues; count: number } {
  const raw = Number(formData.get('childCount'));
  const count = Number.isInteger(raw) && raw >= 1 && raw <= MAX_CHILDREN ? raw : 1;
  const values: FamilyValues = {};
  const take = (name: string) => { const value = formData.get(name); if (typeof value === 'string') values[name] = value.slice(0, 400); };
  GUARDIAN.forEach(take);
  for (let index = 0; index < count; index += 1) {
    for (const field of childFieldNames) take(childInput(index, field));
    for (const kind of consentFieldNames) take(childInput(index, kind));
  }
  return { values, count };
}

export function familyFromValues(values: FamilyValues, count: number) {
  return {
    guardian: { firstName: values.guardianFirstName ?? '', lastName: values.guardianLastName ?? '', email: values.guardianEmail ?? '',
      phone: values.guardianPhone, relationship: values.guardianRelationship },
    campus: values.campus ?? '',
    children: Array.from({ length: count }, (_, index) => ({
      ...Object.fromEntries(childFieldNames.map(field => [field, values[childInput(index, field)] ?? ''])),
      consents: Object.fromEntries(consentFieldNames.map(kind => [kind, values[childInput(index, kind)] === 'on'])),
    })),
    privacyAccepted: values.privacy === 'on',
  };
}

export function validateFamily(values: FamilyValues, count: number): { ok: true; form: FamilyForm } | { ok: false; errors: FamilyErrors } {
  const parsed = familyFormSchema.safeParse(familyFromValues(values, count));
  if (parsed.success) return { ok: true, form: parsed.data };
  const errors: FamilyErrors = {};
  for (const issue of parsed.error.issues) {
    const [head, second, third] = issue.path;
    const name = head === 'guardian' && typeof second === 'string' ? `guardian${second.charAt(0).toUpperCase()}${second.slice(1)}`
      : head === 'children' && typeof second === 'number' && typeof third === 'string' ? childInput(second, third)
        : head === 'privacyAccepted' ? 'privacy' : typeof head === 'string' ? head : undefined;
    if (name) errors[name] ??= issue.message;
  }
  return { ok: false, errors };
}

/** ENR-06: the confirmation names only the children that were sent, never contact details beyond the reply address. */
export function familyStateForOutcome(outcome: SubmitOutcome, values: FamilyValues, count: number, form?: FamilyForm): FamilyState {
  if (outcome.status === 'submitted' && form) return { status: 'submitted', learners: form.children.map(child => `${child.firstName} ${child.lastName}`.replace(/\s+/g, ' ').trim()), email: form.guardian.email };
  return { status: outcome.status === 'submitted' ? 'unavailable' : outcome.status, values, count };
}

/** "Pip Ngata", "Pip Ngata and Ari Ngata", "A, B and C". */
export function namesText(names: readonly string[]): string {
  return names.length <= 1 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
