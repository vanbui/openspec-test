import 'server-only';
import { z } from 'zod';
import { getShellAccess } from '@/features/access/access-service';
import type { EffectiveAccess } from '@/features/access/access-schema';
import { adminClassesCapability, adminReferencesCapability, adminEnrolmentDetailCapability, adminEnrolmentsCapability, adminEnrolmentWriteCapability, hasCapability, type AdminEnrolmentWrite } from '@/features/access/route-registry';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import {
  adminEnrolmentActionSchema, adminEnrolmentDetailSchema, adminEnrolmentPageSchema, approveInputSchema, classOptionPageSchema, classOptionSchema, contactInputSchema,
  lifecycleSchemas, passwordOutcomeSchema, sessionOptionsSchema, paginationSchema, type SessionOption, enrolmentQuerySchema, referencePageSchema, rejectInputSchema, type Reference, type AdminEnrolmentAction, type AdminEnrolmentDetail, type AdminEnrolmentPage, type ClassOption, type EnrolmentQuery,
} from './schema';

type Admission = () => Promise<{ status: 'available'; access: EffectiveAccess } | { status: Exclude<Failure['status'], 'available'> }>;
const malformed = { status: 'unavailable', reason: 'malformed' } as const;
const failed = (error: unknown): Failure => ({ status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' });
const id = /^[a-z0-9]{24}$/;

/** UI-SPEC "Stale writes and refusals": the server's safe code selects the copy; nothing else from the error is shown. */
export const WRITE_CONFLICTS = ['STALE_WRITE', 'INVALID_TRANSITION', 'SELF_ADMINISTRATION_REFUSED', 'CONTACT_BACKLOG_FULL', 'LMS_ENROLMENT_SIGN_IN_REQUIRED',
  'LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED', 'CONTACT_RECIPIENT_CHANGED', 'CONTACT_RECIPIENT_UNAVAILABLE', 'CONTACT_TIME_INVALID', 'CONTACT_SEND_NOT_VERIFIED',
  'CONTACT_DECISION_INVALID', 'INVALID_DESTINATION', 'LIFECYCLE_REVIEW_REQUIRED', 'DUPLICATE_ENROLMENT', 'ALREADY_APPROVED', 'REQUEST_REPLAY_CONFLICT', 'TRIAL_NOT_FINISHED', 'INVALID_TRIAL_SESSION', 'TRIAL_SESSION_CHANGED', 'DUPLICATE_TRIAL', 'PASSWORD_SETUP_UNAVAILABLE', 'PASSWORD_SETUP_THROTTLED'] as const;
export type WriteConflict = typeof WRITE_CONFLICTS[number];
export type WriteResult =
  | { status: 'saved'; data: AdminEnrolmentAction }
  | { status: 'password-saved'; data: { passwordSetup: 'sent' | 'failed' | 'not-configured' } }
  | { status: 'conflict'; code: WriteConflict }
  | { status: 'invalid'; fields: Record<string, string> }
  /** The outcome is not known: the same request identity and body are retried, never a different decision. */
  | { status: 'uncertain' }
  | Exclude<Failure, { status: 'unavailable' }>;

function conflictCode(body: unknown): WriteConflict | undefined {
  const code = (body as { error?: { details?: { code?: unknown } } } | undefined)?.error?.details?.code;
  return WRITE_CONFLICTS.find(known => known === code);
}
function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) fields[String(issue.path[0] ?? 'form')] ??= issue.message;
  return fields;
}

/**
 * Typed Admin enrolment reads and decisions (operations record section 3). A capability check only avoids a doomed
 * request: Strapi rechecks the explicit Admin Role, grant, record and self-target on every call.
 */
export function createAdminEnrolmentService(options: LmsServerClientOptions, admission: Admission = getShellAccess) {
  const client = () => createLmsServerClient(options);
  async function admitted(capability: { menuPath: string; operation: string }): Promise<Failure | undefined> {
    const actor = await admission();
    if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' ? { status: actor.status } : { status: 'unavailable', reason: 'service' };
    return hasCapability(actor.access, capability) ? undefined : { status: 'refused' };
  }
  async function write(kind: AdminEnrolmentWrite, enrolmentId: string, send: () => Promise<{ data?: unknown; error?: unknown; response: Response }>): Promise<WriteResult> {
    const denied = await admitted(adminEnrolmentWriteCapability(kind));
    if (denied) return denied.status === 'unavailable' ? { status: 'uncertain' } : denied;
    let sent: { data?: unknown; error?: unknown; response: Response };
    try { sent = await send(); } catch { return { status: 'uncertain' }; }
    const { data, error, response } = sent;
    if (response.status === 409 || response.status === 400) {
      const code = conflictCode(error);
      return code ? { status: 'conflict', code } : response.status === 400 ? { status: 'invalid', fields: { form: 'Check the highlighted fields.' } } : { status: 'conflict', code: 'STALE_WRITE' };
    }
    const failure = responseFailure(response);
    if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
    if (kind === 'passwordSetup') {
      const body = passwordOutcomeSchema.safeParse((data as { data?: unknown } | undefined)?.data);
      return body.success ? { status: 'password-saved', data: body.data } : { status: 'uncertain' };
    }
    const body = adminEnrolmentActionSchema.safeParse((data as { data?: unknown } | undefined)?.data);
    // A 200 with an unreadable body was saved; reload rather than resend.
    return body.success && body.data.enrolment.documentId === enrolmentId ? { status: 'saved', data: body.data } : { status: 'conflict', code: 'STALE_WRITE' };
  }
  return {
    async place(input: unknown): Promise<WriteResult> {
      const parsed = lifecycleSchemas.place.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('place', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/place', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async bookTrial(input: unknown): Promise<WriteResult> {
      const parsed = lifecycleSchemas.bookTrial.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('bookTrial', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/trial', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async completeTrial(input: unknown): Promise<WriteResult> {
      const parsed = lifecycleSchemas.completeTrial.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('completeTrial', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/trial_outcome', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async withdraw(input: unknown): Promise<WriteResult> {
      const parsed = lifecycleSchemas.withdraw.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('withdraw', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/withdraw', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async reenrol(input: unknown): Promise<WriteResult> {
      const parsed = lifecycleSchemas.reenrol.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('reenrol', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/reenrol', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async transfer(input: unknown): Promise<WriteResult> {
      const parsed = lifecycleSchemas.transfer.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('transfer', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/transfer', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async passwordSetup(input: unknown): Promise<WriteResult> {
      const parsed = lifecycleSchemas.passwordSetup.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('passwordSetup', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/password_setup', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async targetClasses(): Promise<Result<ClassOption[]>> {
      try {
        const denied = await admitted(adminClassesCapability); if (denied) return denied;
        const rows: ClassOption[] = [];
        for (let page = 1; page <= 20; page++) {
          const { data, response } = await client().GET('/v1/lms/admin/classes', { params: { query: { page, pageSize: 100 } } });
          const failure = responseFailure(response); if (failure) return failure;
          const parsed = z.object({ data: z.array(classOptionSchema.extend({ campus: classOptionSchema.shape.campus.nullable(), academicPeriod: classOptionSchema.shape.academicPeriod.nullable(), subjectLevel: classOptionSchema.shape.subjectLevel.nullable() })), pagination: paginationSchema }).safeParse(data);
          if (!parsed.success || parsed.data.pagination.page !== page || (parsed.data.pagination.hasMore && !parsed.data.data.length)) return malformed;
          for (const cls of parsed.data.data) if (cls.campus && cls.academicPeriod && cls.subjectLevel) rows.push({ ...cls, campus: cls.campus, academicPeriod: cls.academicPeriod, subjectLevel: cls.subjectLevel });
          if (!parsed.data.pagination.hasMore) return { status: 'available', data: rows };
        }
        return malformed;
      } catch (error) { return failed(error); }
    },
    async sessions(anchor?: string): Promise<Result<SessionOption[]>> {
      if (anchor && (!/^\d{4}-\d{2}-\d{2}$/.test(anchor) || !Number.isFinite(Date.parse(anchor)) || new Date(anchor).toISOString().slice(0, 10) !== anchor)) return { status: 'not-found' };
      try {
        const denied = await admitted({ menuPath: 'Admin:Timetable', operation: 'GET:/api/v1/lms/admin/sessions' }); if (denied) return denied;
        const day = (offset: number) => new Date((anchor ? Date.parse(anchor) : Date.now()) + offset * 86400000).toISOString().slice(0, 10);
        const { data, response } = await client().GET('/v1/lms/admin/sessions', { params: { query: { from: day(-15), to: day(15) } } });
        const failure = responseFailure(response); if (failure) return failure;
        const parsed = sessionOptionsSchema.safeParse(data);
        return parsed.success ? { status: 'available', data: parsed.data.data.sessions } : malformed;
      } catch (error) { return failed(error); }
    },
    async list(input: EnrolmentQuery): Promise<Result<AdminEnrolmentPage>> {
      const query = enrolmentQuerySchema.safeParse(input);
      if (!query.success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminEnrolmentsCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/enrolments', { params: { query: query.data } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = adminEnrolmentPageSchema.safeParse(data);
        return body.success ? { status: 'available', data: { rows: body.data.data, ...body.data.pagination } } : malformed;
      } catch (error) { return failed(error); }
    },
    async detail(enrolmentId: string): Promise<Result<AdminEnrolmentDetail>> {
      if (!id.test(enrolmentId)) return { status: 'not-found' };
      try {
        const denied = await admitted(adminEnrolmentDetailCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/enrolments/{enrolmentId}', { params: { path: { enrolmentId } } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = adminEnrolmentDetailSchema.safeParse((data as { data?: unknown } | undefined)?.data);
        return body.success && body.data.documentId === enrolmentId ? { status: 'available', data: body.data } : malformed;
      } catch (error) { return failed(error); }
    },
    /**
     * Eligible classes at the stored campus, narrowed to the stored term and subject level when the application has them,
     * through the approved class read only; no directory fallback.
     */
    async classOptions(lead: Pick<AdminEnrolmentDetail, 'campus' | 'academicPeriod' | 'subjectLevel'>): Promise<Result<ClassOption[]>> {
      const campus = lead.campus;
      if (!campus) return { status: 'available', data: [] };
      try {
        const denied = await admitted(adminClassesCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/classes', { params: { query: {
          campusId: campus.documentId, ...(lead.academicPeriod ? { academicPeriodId: lead.academicPeriod.documentId } : {}),
          ...(lead.subjectLevel ? { subjectLevelId: lead.subjectLevel.documentId } : {}), page: 1, pageSize: 100,
        } } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = classOptionPageSchema.safeParse(data);
        if (!body.success) return malformed;
        return { status: 'available', data: body.data.data.filter(row => row.campus.documentId === campus.documentId
          && (!lead.academicPeriod || row.academicPeriod.documentId === lead.academicPeriod.documentId)
          && (!lead.subjectLevel || row.subjectLevel.documentId === lead.subjectLevel.documentId)) };
      } catch (error) { return failed(error); }
    },
    /** One bounded page of term or subject-level references for a waitlist approval. */
    async references(kind: 'campuses' | 'academicPeriods' | 'subjectLevels'): Promise<Result<Reference[]>> {
      try {
        const denied = await admitted(adminReferencesCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/references', { params: { query: { kind, page: 1, pageSize: 100 } } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = referencePageSchema.safeParse(data);
        return body.success ? { status: 'available', data: body.data.data } : malformed;
      } catch (error) { return failed(error); }
    },
    /** Queue options include all reference pages; classes use their own approved read, without imposing an applicant campus filter. */
    async filterOptions(kind: 'campuses' | 'classes' | 'academicPeriods'): Promise<Result<Reference[]>> {
      try {
        const denied = await admitted(kind === 'classes' ? adminClassesCapability : adminReferencesCapability); if (denied) return denied;
        const rows: Reference[] = [];
        for (let page = 1; page <= 20; page++) { // At most 2,000 options; beyond that the filter is unavailable rather than an unbounded render.
          const sent = kind === 'classes'
            ? await client().GET('/v1/lms/admin/classes', { params: { query: { page, pageSize: 100 } } })
            : await client().GET('/v1/lms/admin/references', { params: { query: { kind, page, pageSize: 100 } } });
          const failure = responseFailure(sent.response); if (failure) return failure;
          const raw = kind === 'classes' ? z.object({ data: z.array(z.object({ documentId: z.string(), className: z.string() })), pagination: z.unknown() }).safeParse(sent.data) : null;
          if (kind === 'classes' && !raw?.success) return malformed;
          const body = referencePageSchema.safeParse(raw?.success ? { data: raw.data.data.map(row => ({ documentId: row.documentId, name: row.className })), pagination: raw.data.pagination } : sent.data);
          if (!body.success || body.data.pagination.page !== page || (body.data.pagination.hasMore && body.data.data.length === 0)) return malformed;
          rows.push(...body.data.data);
          if (!body.data.pagination.hasMore) return { status: 'available', data: rows };
        }
        return malformed;
      } catch (error) { return failed(error); }
    },
    async approve(input: unknown): Promise<WriteResult> {
      const parsed = approveInputSchema.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...body } = parsed.data;
      const data = body.destination === 'CLASS' ? { ...body, academicPeriodId: undefined, subjectLevelId: undefined } : { ...body, classId: undefined };
      return write('approve', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/approve', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async reject(input: unknown): Promise<WriteResult> {
      const parsed = rejectInputSchema.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('reject', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/reject', { params: { path: { enrolmentId } }, body: { data } }));
    },
    async recordContact(input: unknown): Promise<WriteResult> {
      const parsed = contactInputSchema.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: fieldErrors(parsed.error.issues) };
      const { enrolmentId, ...data } = parsed.data;
      return write('contact', enrolmentId, () => client().POST('/v1/lms/admin/enrolments/{enrolmentId}/family_contact', { params: { path: { enrolmentId } }, body: { data } }));
    },
  };
}
