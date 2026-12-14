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
  data: z.array(z.strictObject({ documentId: documentIdSchema, className: z.string().optional(), campus: z.string().optional() })),
  meta: z.unknown().optional(),
});
export const enrolmentAcceptedSchema = z.strictObject({ accepted: z.literal(true) });

/* lms-phase-20-families-consent item 4: the family form (UI20-11). One guardian, one to six children. */
export const PRIVACY_NOTICE_VERSION = '2026-11-28';
export const MAX_CHILDREN = 6;
export const childFieldNames = ['firstName', 'lastName', 'email', 'dateOfBirth', 'yearLevel', 'daySchool'] as const;
export const consentFieldNames = ['AI_MARKING', 'MEDIA', 'COMMUNICATION'] as const;
export const familyYearLevels = ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7', 'Y8', 'Y9', 'Y10', 'Y11', 'Y12'] as const;
const pastDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date of birth.')
  .refine(value => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && value < new Date().toISOString().slice(0, 10), 'Enter a date of birth in the past.');
export const familyChildSchema = z.strictObject({
  firstName: requiredText(120, 'Enter the child’s first name.'),
  lastName: requiredText(120, 'Enter the child’s last name.'),
  email: z.preprocess(value => typeof value === 'string' && value.trim() === '' ? undefined : value, email('Enter a valid email address, or leave it blank.').optional()),
  dateOfBirth: pastDate,
  yearLevel: z.enum(familyYearLevels, { error: 'Choose a year level.' }),
  daySchool: optionalText(120),
  consents: z.strictObject({ AI_MARKING: z.boolean(), MEDIA: z.boolean(), COMMUNICATION: z.boolean() }),
});
export const familyFormSchema = z.strictObject({
  guardian: z.strictObject({
    firstName: requiredText(120, 'Enter your first name.'), lastName: requiredText(120, 'Enter your last name.'),
    email: email('Enter a valid email address.'), phone: optionalText(40),
    relationship: z.enum(['PARENT', 'GUARDIAN', 'CARER'], { error: 'Choose how you are related.' }),
  }),
  campus: z.string({ error: 'Choose a campus.' }).pipe(documentIdSchema.or(z.literal(''))).refine(value => value !== '', 'Choose a campus.'),
  children: z.array(familyChildSchema).min(1).max(MAX_CHILDREN),
  privacyAccepted: z.literal(true, { error: 'Confirm that you have read the privacy notice.' }),
});
export type FamilyForm = z.infer<typeof familyFormSchema>;
