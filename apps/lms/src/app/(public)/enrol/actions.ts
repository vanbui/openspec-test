'use server';
import { createEnrolmentService } from '@/features/enrolment/enrolment-service';
import { requestClientAddress } from '@/lib/api/client-address';
import { readEnrolmentValues, stateForOutcome, validateEnrolment, type EnrolmentState } from '@/features/enrolment/enrolment-state';

export async function submitEnrolment(_previous: EnrolmentState, formData: FormData): Promise<EnrolmentState> {
  const values = readEnrolmentValues(formData);
  const checked = validateEnrolment(values);
  if (!checked.ok) return { status: 'field-errors', values, errors: checked.errors };
  const outcome = await createEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL, clientAddress: await requestClientAddress() }).submit(checked.form);
  return stateForOutcome(outcome, values);
}
