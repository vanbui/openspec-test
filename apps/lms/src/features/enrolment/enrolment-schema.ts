import { z } from 'zod';
import { documentIdSchema } from '@/features/classes/classes-schema';

const optionalText = (max: number) => z.preprocess(value => typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().trim().max(max).optional());
const requiredText = (max: number, message: string) => z.string().trim().min(1, message).max(max, `Use ${max} characters or fewer.`);
const email = (message: string) => z.string().trim().max(254, 'Use 254 characters or fewer.').pipe(z.email(message));

/** Exactly the fields of LmsCreateEnrolmentRequest; anything else is refused before the call. */
export const enrolmentFormSchema = z.strictObject({
  firstName: requiredText(120, 'Enter a first name.'),
  lastName: requiredText(120, 'Enter a last name.'),
  contactEmail: email('Enter a valid email address.'),
  contactPhone: optionalText(40),
  guardianName: optionalText(120),
  guardianEmail: z.preprocess(value => typeof value === 'string' && value.trim() === '' ? undefined : value,
    email('Enter a valid guardian email address.').optional()),
  guardianPhone: optionalText(40),
  campus: z.string({ error: 'Choose a campus.' }).pipe(documentIdSchema.or(z.literal('')))
    .refine(value => value !== '', 'Choose a campus.'),
});
export type EnrolmentForm = z.infer<typeof enrolmentFormSchema>;
export const enrolmentFieldNames = ['firstName', 'lastName', 'contactEmail', 'contactPhone', 'guardianName', 'guardianEmail', 'guardianPhone', 'campus'] as const;
export type EnrolmentFieldName = (typeof enrolmentFieldNames)[number];

export const publicCampusesSchema = z.strictObject({
  data: z.array(z.strictObject({ documentId: documentIdSchema, name: z.string().optional() })).max(100),
  meta: z.strictObject({ pagination: z.strictObject({
    page: z.number().int().nonnegative(), pageSize: z.number().int().nonnegative(),
    pageCount: z.number().int().nonnegative(), total: z.number().int().nonnegative(),
  }) }).optional(),
});
export const publicClassesSchema = z.strictObject({
  data: z.array(z.strictObject({ documentId: documentIdSchema, className: z.string().optional(), campus: z.string().optional() })).max(1000),
  meta: z.unknown().optional(),
});
export const enrolmentAcceptedSchema = z.strictObject({ accepted: z.literal(true) });
