import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';

/** Exactly the shared LmsMeMembershipResponse contract, including refusal of extra fields. */
export const membershipSchema = z.strictObject({
  data: z.strictObject({ hasStudentEnrolment: z.boolean() }),
}) satisfies z.ZodType<components['schemas']['LmsMeMembershipResponse']>;

export type MembershipResult =
  | { readonly status: 'available'; readonly hasStudentEnrolment: boolean }
  | { readonly status: 'refused' }
  | { readonly status: 'expired' }
  | { readonly status: 'unavailable' };

export function hasStudentNavigation(result: MembershipResult): boolean {
  return result.status === 'available' && result.hasStudentEnrolment === true;
}
