import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9]{24}$/);
const instant = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/);
const ref = z.object({ documentId: id, name: z.string() }).strict();

export const ENROLMENT_DECISIONS = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export const ENROLMENT_LIFECYCLES = ['APPLICANT', 'WAITLIST', 'TRIAL', 'PLACEMENT', 'ENROLLED', 'WITHDRAWN', 'TRANSFERRED', 'REJECTED'] as const;

/** One row of the approved list-enrolments read (operations record section 3). Unknown fields are malformed. */
export const adminEnrolmentSchema = z.object({
  documentId: id, firstName: z.string(), lastName: z.string(), campus: ref.nullable(),
  enrolmentStatus: z.enum(ENROLMENT_DECISIONS), lifecycleStatus: z.enum(ENROLMENT_LIFECYCLES).nullable(),
  academicPeriod: ref.nullable(), subjectLevel: ref.nullable(), lmsClass: ref.nullable(),
  provisionedUser: z.object({ documentId: id, displayName: z.string() }).strict().nullable(),
  lifecycleChangedAt: instant.nullable(), updatedAt: instant, contactPending: z.boolean(),
}).strict();
export type AdminEnrolment = z.infer<typeof adminEnrolmentSchema>;

export const paginationSchema = z.object({ page: z.number().int().min(1), pageSize: z.number().int().min(1).max(100), total: z.number().int().min(0), hasMore: z.boolean() }).strict();
export const adminEnrolmentPageSchema = z.object({ data: z.array(adminEnrolmentSchema), pagination: paginationSchema }).strict();
export type AdminEnrolmentPage = { rows: AdminEnrolment[]; page: number; pageSize: number; total: number; hasMore: boolean };

const nullableText = z.string().nullable();
/** The detail read adds admitted-Admin contact facts and the outstanding decision contacts, oldest first. */
export const pendingContactSchema = z.object({
  decisionEventId: id, action: z.string(), createdAt: instant, summary: z.string(), reason: z.string(),
  recipient: z.object({ name: z.string(), phone: nullableText, email: nullableText }).strict(),
}).strict();
export const adminEnrolmentDetailSchema = adminEnrolmentSchema.extend({
  contactEmail: z.string(), contactPhone: nullableText, guardianName: nullableText, guardianEmail: nullableText, guardianPhone: nullableText,
  familyEnrolmentId: id.nullable(), dateOfBirth: nullableText, yearLevel: nullableText, daySchool: nullableText,
  requestedConsents: z.object({ AI_MARKING: z.boolean(), MEDIA: z.boolean(), COMMUNICATION: z.boolean() }).strict().nullable(),
  childHasOwnEmail: z.boolean().nullable(), predecessorId: id.nullable(),
  trial: z.object({ sessionId: id, outcome: z.enum(['ATTENDED', 'NO_SHOW', 'CANCELLED']).nullable() }).strict().nullable(),
  placement: z.object({ assignmentId: id, attemptStatus: z.enum(['NONE', 'IN_PROGRESS', 'SUBMITTED']) }).strict().nullable(),
  pendingContacts: z.array(pendingContactSchema),
}).strict();
export type AdminEnrolmentDetail = z.infer<typeof adminEnrolmentDetailSchema>;
export type PendingContact = z.infer<typeof pendingContactSchema>;
export const adminEnrolmentActionSchema = z.object({
  enrolment: adminEnrolmentDetailSchema, successor: adminEnrolmentDetailSchema.nullable(), eventIds: z.array(id),
  passwordSetup: z.enum(['sent', 'failed', 'not-configured']).optional(),
}).strict();
export type AdminEnrolmentAction = z.infer<typeof adminEnrolmentActionSchema>;

/** Only the fields an approval destination needs; other class fields are dropped, never shown. */
export const classOptionSchema = z.object({ documentId: id, className: z.string(), campus: ref, academicPeriod: ref, subjectLevel: ref });
export type ClassOption = z.infer<typeof classOptionSchema>;
export const classOptionPageSchema = z.object({ data: z.array(classOptionSchema) });
/** Academic periods also carry their dates (21-14); the enrolment pages need only the name, so the dates are checked and dropped. */
const periodDate = z.iso.datetime({ offset: true }).nullable().optional();
const referenceRead = ref.extend({ startDate: periodDate, endDate: periodDate }).transform(({ documentId, name }) => ({ documentId, name }));
export const referencePageSchema = z.object({ data: z.array(referenceRead), pagination: paginationSchema }).strict();
export type Reference = z.infer<typeof ref>;
export type WaitlistReferences = { academicPeriods: Reference[]; subjectLevels: Reference[] };

const requestId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
const reason = z.string().trim().min(1, 'Enter a reason for the family.').max(500, 'Use 500 characters or fewer.');
const reviewed = { enrolmentId: id, expectedUpdatedAt: instant, requestId };
/** Form inputs as reviewed. The action re-validates them; the request identity travels with the exact body. */
/** A waitlist approval names the term and subject level, chosen from the approved references read. */
export const approveInputSchema = z.object({ ...reviewed, destination: z.enum(['CLASS', 'WAITLIST']), classId: id.optional(),
  academicPeriodId: id.optional(), subjectLevelId: id.optional(), reason })
  .strict().refine(value => value.destination !== 'CLASS' || value.classId, { path: ['classId'], message: 'Choose a class.' })
  .refine(value => value.destination !== 'WAITLIST' || (value.academicPeriodId && value.subjectLevelId), { path: ['destination'], message: 'Choose a destination.' });
export const rejectInputSchema = z.object({ ...reviewed, reason }).strict();
export const contactInputSchema = z.object({
  ...reviewed, decisionEventId: id, channel: z.enum(['PHONE', 'IN_PERSON', 'EMAIL']), contactedAt: instant,
  outcome: z.string().trim().min(1, 'Describe the successful contact.').max(200, 'Use 200 characters or fewer.'),
  sendReference: z.string().trim().min(1).max(120).optional(),
}).strict().refine(value => (value.channel === 'EMAIL') === (value.sendReference !== undefined), {
  path: ['sendReference'], message: 'A completed decision email is required. Record a successful phone or in-person contact instead.',
});
export type ApproveInput = z.infer<typeof approveInputSchema>;
export type RejectInput = z.infer<typeof rejectInputSchema>;
export type ContactInput = z.infer<typeof contactInputSchema>;

/** The approved query keys only (UI-SPEC "Enrolment query keys"); anything else is dropped, never forwarded. */
export const enrolmentQuerySchema = z.object({
  status: z.enum(ENROLMENT_DECISIONS).optional(), lifecycleStatus: z.enum(ENROLMENT_LIFECYCLES).optional(),
  campusId: id.optional(), classId: id.optional(), academicPeriodId: id.optional(), contactPending: z.boolean().optional(),
  q: z.string().trim().min(1).max(120).optional(), page: z.number().int().min(1).max(100000).optional(), pageSize: z.number().int().min(1).max(100).optional(),
}).strict();
export type EnrolmentQuery = z.infer<typeof enrolmentQuerySchema>;

export type EnrolmentFilterOptions = { campuses: Reference[] | 'unavailable'; classes: Reference[] | 'unavailable'; academicPeriods: Reference[] | 'unavailable' };

export const lifecycleKinds = ['place', 'bookTrial', 'completeTrial', 'withdraw', 'reenrol', 'transfer', 'passwordSetup'] as const;
export type LifecycleKind = typeof lifecycleKinds[number];
export const lifecycleSchemas = {
  place: z.object({ ...reviewed, classId: id, reason }).strict(),
  bookTrial: z.object({ ...reviewed, sessionId: id, reason }).strict(),
  completeTrial: z.object({ ...reviewed, outcome: z.enum(['ATTENDED', 'NO_SHOW', 'CANCELLED']), reason }).strict(),
  withdraw: z.object({ ...reviewed, reason }).strict(),
  reenrol: z.object({ ...reviewed, targetClassId: id, reason }).strict(),
  transfer: z.object({ ...reviewed, targetClassId: id, reason }).strict(),
  passwordSetup: z.object(reviewed).strict(),
};
export const passwordOutcomeSchema = z.object({ passwordSetup: z.enum(['sent', 'failed', 'not-configured']) }).strict();
export const sessionOptionSchema = z.object({ documentId: id, class: ref.extend({ subjectLevelName: nullableText }), startsAt: instant, endsAt: instant,
  status: z.enum(['SCHEDULED', 'CANCELLED']), campus: ref.nullable() });
export type SessionOption = z.infer<typeof sessionOptionSchema>;
export const sessionOptionsSchema = z.object({ data: z.object({ sessions: z.array(sessionOptionSchema) }) });
export type LifecycleOptions = { targets: ClassOption[] | 'unavailable'; sessions: SessionOption[] | 'unavailable' };
