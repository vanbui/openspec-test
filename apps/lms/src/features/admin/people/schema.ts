import { z } from 'zod';
import { profileResponseSchema } from '@/features/profile/profile-schema';
import { paginationSchema } from '../enrolments/schema';

export const personIdSchema = z.string().regex(/^[a-z0-9]{24}$/);
export const LMS_ROLES = ['Student', 'Tutor', 'Parent', 'LMS Administrator'] as const;
export const profileFields = z.strictObject({
  contactPhone: z.string().max(40).optional(), guardianName: z.string().max(120).optional(),
  guardianEmail: z.email().max(254).optional(), guardianPhone: z.string().max(40).optional(),
  gender: profileResponseSchema.shape.data.shape.gender.unwrap().unwrap().optional(),
  dateOfBirth: z.iso.date().optional(), homeAddress: z.string().max(500).optional(), daySchool: z.string().max(120).optional(),
  daySchoolLevel: profileResponseSchema.shape.data.shape.daySchoolLevel.unwrap().unwrap().optional(), campusId: personIdSchema.optional(),
});
export const personSchema = z.strictObject({ documentId: personIdSchema, displayName: z.string(), email: z.email(), accountStatus: z.enum(['active', 'inactive']),
  lmsRoles: z.array(z.enum(LMS_ROLES)), updatedAt: z.iso.datetime() });
export const personDetailSchema = personSchema.extend({ learnerProfile: profileFields.extend({ updatedAt: z.iso.datetime() }).nullable() });
export const peoplePageSchema = z.strictObject({ data: z.array(personSchema), pagination: paginationSchema });
export const peopleQuerySchema = z.strictObject({ q: z.string().trim().min(1).max(120).optional(), role: z.enum(LMS_ROLES).optional(), campusId: personIdSchema.optional(),
  page: z.number().int().min(1).max(10000).default(1), pageSize: z.union([z.literal(25), z.literal(50), z.literal(100)]).default(25) });
const reviewed = { personId: personIdSchema, expectedUpdatedAt: z.iso.datetime(), requestId: z.uuid() };
export const profileInputSchema = z.strictObject({ ...reviewed, profile: profileFields.refine(value => Object.keys(value).length > 0, 'Enter a learner profile field.') });
export const tutorInputSchema = z.strictObject({ ...reviewed, reason: z.string().trim().min(1, 'Enter a reason.').max(500, 'Use 500 characters or fewer.') });
export type Person = z.infer<typeof personSchema>;
export type PersonDetail = z.infer<typeof personDetailSchema>;
export type PeoplePage = z.infer<typeof peoplePageSchema>;
export type PeopleQuery = z.infer<typeof peopleQuerySchema>;
export type ProfileFields = z.infer<typeof profileFields>;
export type PeoplePermissions = { profile: boolean; grant: boolean; revoke: boolean; self: boolean };

export const consentKinds = ['AI_MARKING', 'MEDIA', 'COMMUNICATION'] as const;
export const guardianLinkSchema = z.strictObject({ documentId: personIdSchema, guardian: personSchema,
  relationship: z.enum(['PARENT', 'GUARDIAN', 'CARER']), status: z.enum(['ACTIVE', 'REVOKED']), source: z.string(),
  linkedAt: z.iso.datetime(), revokedAt: z.iso.datetime().nullable(), updatedAt: z.iso.datetime() });
export const familySchema = z.strictObject({ student: personSchema, links: z.array(guardianLinkSchema), consents: z.array(z.strictObject({
  kind: z.enum(consentKinds), status: z.enum(['GIVEN', 'WITHDRAWN', 'NOT_GIVEN']), recordedAt: z.iso.datetime().nullable(), recordedVia: z.enum(['PARENT', 'ENROLMENT', 'CENTRE']).nullable(),
})).length(3).refine(rows => new Set(rows.map(row => row.kind)).size === 3) });
const reason = z.string().trim().min(1).max(500);
export const guardianInputSchema = z.strictObject({ ...reviewed, guardianEmail: z.email().max(254), relationship: z.enum(['PARENT', 'GUARDIAN', 'CARER']), reason });
export const revokeGuardianInputSchema = z.strictObject({ linkId: personIdSchema, expectedUpdatedAt: z.iso.datetime(), requestId: z.uuid(), reason });
export const consentInputSchema = z.strictObject({ ...reviewed, kind: z.enum(consentKinds), status: z.enum(['GIVEN', 'WITHDRAWN']), reason });
export const historyEventTypes = [
  'ENROLMENT_APPROVED', 'ENROLMENT_REJECTED', 'ENROLMENT_PLACED', 'ENROLMENT_TRIAL_BOOKED', 'ENROLMENT_TRIAL_COMPLETED', 'ENROLMENT_WITHDRAWN', 'ENROLMENT_REENROLMENT_CREATED', 'ENROLMENT_TRANSFERRED', 'ENROLMENT_TRANSFER_RECEIVED',
  'FAMILY_CONTACT_RECORDED', 'FAMILY_CONTACT_CANCELLED', 'PASSWORD_SETUP_REQUESTED',
  'LEARNER_PROFILE_UPDATED', 'GUARDIAN_LINKED', 'GUARDIAN_UNLINKED', 'CONSENT_RECORDED', 'TUTOR_ROLE_GRANTED', 'TUTOR_ROLE_REVOKED',
  'CLASS_CREATED', 'CLASS_UPDATED', 'CLASS_TUTORS_CHANGED', 'SESSIONS_GENERATED', 'SESSION_CANCELLED', 'SESSION_MOVED', 'SESSION_MAKE_UP', 'ATTENDANCE_CORRECTED',
  'PLACEMENT_ASSIGNED', 'PLACEMENT_LINK_REQUESTED', 'PLACEMENT_LINK_SENT', 'PLACEMENT_LINK_FAILED', 'PLACEMENT_REVOKED', 'PLACEMENT_COMPLETED',
  'IMPORT_PREVIEWED', 'IMPORT_COMMITTED', 'DATA_EXPORTED', 'LEARNER_RECORD_OPENED',
] as const;
export const historyQuerySchema = z.strictObject({ eventType: z.enum(historyEventTypes).optional(), from: z.iso.datetime().optional(), to: z.iso.datetime().optional(),
  page: z.number().int().min(1).max(100000).default(1), pageSize: z.number().int().min(1).max(100).default(25) }).refine(q => !q.from || !q.to || (Date.parse(q.from) <= Date.parse(q.to) && Date.parse(q.to) - Date.parse(q.from) <= 366 * 86400000));
export const auditEventSchema = z.strictObject({ documentId: personIdSchema, occurredAt: z.iso.datetime(),
  actor: z.strictObject({ documentId: personIdSchema.nullable(), displayName: z.string(), role: z.string() }), action: z.string(),
  target: z.strictObject({ type: z.enum(['enrolment', 'learner-profile', 'class', 'session', 'placement', 'import-preview', 'export', 'event-log']), documentId: personIdSchema, label: z.string().max(200) }),
  student: z.strictObject({ documentId: personIdSchema, displayName: z.string() }).nullable(), reason: z.string().max(500).nullable(), summary: z.string(),
  changes: z.array(z.strictObject({ field: z.string(), before: z.string().nullable(), after: z.string().nullable() })), correlationId: z.uuid().nullable() });
export const historyPageSchema = z.strictObject({ data: z.array(auditEventSchema), pagination: paginationSchema });
export type Family = z.infer<typeof familySchema>;
export type GuardianLink = z.infer<typeof guardianLinkSchema>;
export type HistoryQuery = z.infer<typeof historyQuerySchema>;
export type HistoryPage = z.infer<typeof historyPageSchema>;
export type AuditEvent = z.infer<typeof auditEventSchema>;
export type FamilyPermissions = { link: boolean; revoke: boolean; consent: boolean; selfEmail?: string };
