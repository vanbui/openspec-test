import { z } from 'zod';
import { documentIdSchema } from '@/features/classes/classes-schema';

// UI missing-value semantics accept null only for optional fields; the data envelope remains required.
export const profileResponseSchema = z.strictObject({
  data: z.strictObject({
    documentId: documentIdSchema.nullish(), contactPhone: z.string().nullish(),
    guardianName: z.string().nullish(), guardianEmail: z.string().nullish(), guardianPhone: z.string().nullish(),
    gender: z.enum(['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY']).nullish(),
    dateOfBirth: z.iso.date().nullish(), homeAddress: z.string().nullish(), daySchool: z.string().nullish(),
    daySchoolLevel: z.enum(['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7', 'Y8', 'Y9', 'Y10', 'Y11', 'Y12']).nullish(),
    points: z.number().int().nullish(), enrolmentSource: z.enum(['ENROL', 'MANUAL']).nullish(),
    campus: z.strictObject({ documentId: documentIdSchema.nullish(), name: z.string().nullish() }).nullish(),
  }),
});
