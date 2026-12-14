import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';
import { paginationSchema } from '../enrolments/schema';
export const placementId = z.string().regex(/^[a-z0-9]{24}$/);
const instant = z.iso.datetime();
const ref = z.object({ documentId: placementId, name: z.string() }).strict();
export const placementTestSchema = z.object({ documentId: placementId, title: z.string(), subjectLevel: ref }).strict();
export const assignmentSchema = z.object({ documentId: placementId, enrolmentId: placementId.nullable(),
  student: z.object({ documentId: placementId, displayName: z.string() }).strict(), test: placementTestSchema,
  purpose: z.enum(['ENTRANCE', 'PLACEMENT']), assignedAt: instant, sentAt: instant.nullable(), sendCount: z.number().int().min(0),
  result: z.object({ score: z.number().int().min(0).max(100), maxScore: z.literal(100), submittedAt: instant }).strict().nullable(),
  revokedAt: instant.nullable(), attempt: z.enum(['NONE', 'IN_PROGRESS', 'SUBMITTED']), updatedAt: instant,
}).strict() satisfies z.ZodType<components['schemas']['LmsAdminPlacementAssignment']>;
export const assignmentPageSchema = z.object({ data: z.array(assignmentSchema), pagination: paginationSchema }).strict();
export const testPageSchema = z.object({ data: z.array(placementTestSchema), pagination: paginationSchema }).strict();
const paging = { page: z.number().int().min(1).max(100000).default(1), pageSize: z.number().int().min(1).max(100).default(25) };
export const assignmentQuerySchema = z.object({ enrolmentId: placementId.optional(), testId: placementId.optional(), ...paging }).strict();
export const testQuerySchema = z.object({ subjectLevelId: placementId.optional(), ...paging }).strict();
const reviewed = { expectedUpdatedAt: instant, requestId: z.uuid() };
const reason = z.string().trim().min(1, 'Enter a reason.').max(500, 'Use 500 characters or fewer.');
export const assignSchema = z.object({ enrolmentId: placementId, testId: placementId, reason, ...reviewed }).strict();
export const sendSchema = z.object({ assignmentId: placementId, ...reviewed }).strict();
export const revokeSchema = sendSchema.extend({ reason });
export const completeSchema = assignSchema.omit({ testId: true }).extend({ assignmentId: placementId });
export const deliverySchema = z.object({ assignmentId: placementId, delivery: z.enum(['sent', 'failed', 'not-configured']) }).strict();
export type Assignment = z.infer<typeof assignmentSchema>;
export type AssignmentPage = z.infer<typeof assignmentPageSchema>;
export type TestPage = z.infer<typeof testPageSchema>;
export type AssignmentQuery = z.infer<typeof assignmentQuerySchema>;
export type TestQuery = z.infer<typeof testQuerySchema>;
export const placementCapabilities = {
  list: { menuPath: 'Admin:Placement', operation: 'GET:/api/v1/lms/admin/placement_assignments' },
  tests: { menuPath: 'Admin:Placement', operation: 'GET:/api/v1/lms/admin/placement_tests' },
  assign: { menuPath: 'Admin:Placement', operation: 'POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments' },
  send: { menuPath: 'Admin:Placement', operation: 'POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/exam_link' },
  revoke: { menuPath: 'Admin:Placement', operation: 'POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/revoke' },
  complete: { menuPath: 'Admin:Placement', operation: 'POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete' },
} as const;
export type PlacementPermissions = Record<'assign' | 'send' | 'revoke' | 'tests' | 'enrolments' | 'detail', boolean>;
export const attemptLabels = { NONE: 'Not started', IN_PROGRESS: 'In progress', SUBMITTED: 'Submitted' };
export const STALE_PLACEMENT = 'This placement changed while you were reviewing it. Reload the assignments before trying again.';
// The approved response intentionally conflates stub and absent provider; never infer real delivery from it.
export function deliveryMessage(delivery: z.infer<typeof deliverySchema>['delivery']) {
  return delivery === 'sent' ? 'Exam link sent.' : delivery === 'not-configured'
    ? 'Simulated send — no email was delivered.' : 'The exam link was not sent. Check delivery, then try again.';
}
export function placementHref(query: Partial<AssignmentQuery>, testPage = 1) {
  const params = new URLSearchParams();
  if (query.enrolmentId) params.set('enrolmentId', query.enrolmentId);
  if (query.testId) params.set('testId', query.testId);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  if (query.pageSize && query.pageSize !== 25) params.set('pageSize', String(query.pageSize));
  if (testPage > 1) params.set('testPage', String(testPage));
  return `/admin/placement${params.size ? `?${params}` : ''}`;
}
export function parsePlacementSearch(search: Record<string, string | string[] | undefined>) {
  if (Object.entries(search).some(([key, value]) => !['enrolmentId', 'testId', 'page', 'pageSize', 'testPage'].includes(key) || Array.isArray(value))) return;
  const { testPage, ...rest } = search;
  const converted = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined && value !== '').map(([key, value]) => [key, ['page', 'pageSize'].includes(key) ? Number(value) : value]));
  const query = assignmentQuerySchema.safeParse(converted), picker = z.coerce.number().int().min(1).max(100000).safeParse(testPage ?? 1);
  return query.success && picker.success ? { query: query.data, testPage: picker.data } : undefined;
}
