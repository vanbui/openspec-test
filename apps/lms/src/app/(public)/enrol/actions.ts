'use server';
import { createEnrolmentService } from '@/features/enrolment/enrolment-service';
import { familyStateForOutcome, readFamilyValues, validateFamily, type FamilyState } from '@/features/enrolment/family-state';
import { requestClientAddress } from '@/lib/api/client-address';

/** lms-phase-20-families-consent item 4: the family form posts to lms/create-family-enrolment. */
export async function submitEnrolment(_previous: FamilyState, formData: FormData): Promise<FamilyState> {
  const { values, count } = readFamilyValues(formData);
  const checked = validateFamily(values, count);
  if (!checked.ok) return { status: 'field-errors', values, count, errors: checked.errors };
  const outcome = await createEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL, clientAddress: await requestClientAddress() }).submitFamily(checked.form);
  return familyStateForOutcome(outcome, values, count, checked.form);
}
