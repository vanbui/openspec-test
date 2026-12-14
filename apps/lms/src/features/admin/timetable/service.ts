import 'server-only';
import { getShellAccess } from '@/features/access/access-service';
import type { AccessResult } from '@/features/access/access-schema';
import { hasCapability } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { adminSessionSchema, type AdminSession, changeSchema, rangeSchema, sessionsSchema, generatedSchema, writeSchema, timetableCapability, type TimetableWrite } from './schema';
import { personIdSchema } from '../people/schema';
import { rollResponseSchema, type Roll } from '@/features/timetable/timetable-schema';
import { correctionSchema, rollCapability } from './schema';
export type CorrectionResult = { status: 'saved'; data: Roll } | Exclude<WriteResult, { status: 'saved' }>;
export type WriteResult = { status: 'saved'; data: AdminSession | { createdIds: string[]; skipped: number } } | { status: 'invalid'; fields: Record<string, string> } | { status: 'conflict'; code: string } | { status: 'uncertain' } | Exclude<Failure, { status: 'unavailable' }>;
export function createAdminTimetableService(options: LmsServerClientOptions, admission: () => Promise<AccessResult> = getShellAccess) {
  const client = () => createLmsServerClient(options);
  async function admitted(kind: 'read' | TimetableWrite | 'roll-read' | 'roll-correct'): Promise<Failure | undefined> {
    const actor = await admission();
    if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' ? { status: actor.status } : { status: 'unavailable', reason: 'service' };
    return hasCapability(actor.access, kind === 'roll-read' ? rollCapability('read') : kind === 'roll-correct' ? rollCapability('correct') : timetableCapability(kind)) ? undefined : { status: 'refused' };
  }
  const service = {
    async roll(sessionId: string): Promise<Result<Roll>> {
      if (!personIdSchema.safeParse(sessionId).success) return { status: 'not-found' };
      try {
        const denied = await admitted('roll-read'); if (denied) return denied;
        const sent = await client().GET('/v1/lms/admin/sessions/{sessionId}/roll', { params: { path: { sessionId } } });
        const failure = responseFailure(sent.response); if (failure) return failure;
        const body = rollResponseSchema.safeParse(sent.data);
        return body.success && body.data.data.session.documentId === sessionId && new Set(body.data.data.entries.map(entry => entry.student.documentId)).size === body.data.data.entries.length
          ? { status: 'available', data: body.data.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async correctRoll(input: unknown): Promise<CorrectionResult> {
      const parsed = correctionSchema.safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.') || 'form', issue.message])) };
      try {
        const denied = await admitted('roll-correct'); if (denied) return denied.status === 'unavailable' ? { status: 'uncertain' } : denied;
        const { sessionId, ...body } = parsed.data;
        const sent = await client().PUT('/v1/lms/admin/sessions/{sessionId}/roll', { params: { path: { sessionId } }, body: { data: body } });
        const code = (sent.error as { error?: { details?: { code?: string } } })?.error?.details?.code;
        if (code === 'SELF_ADMINISTRATION_REFUSED' || sent.response.status === 409) return { status: 'conflict', code: code ?? 'ROLL_CHANGED' };
        if (sent.response.status === 400 || sent.response.status === 422) return { status: 'invalid', fields: { form: 'Check every learner, absence reason, note and correction reason.' } };
        const failure = responseFailure(sent.response); if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
        const result = rollResponseSchema.safeParse(sent.data);
        if (!result.success || result.data.data.session.documentId !== sessionId || result.data.data.updatedAt === null || new Set(result.data.data.entries.map(entry => entry.student.documentId)).size !== result.data.data.entries.length) return { status: 'uncertain' };
        return { status: 'saved', data: result.data.data };
      } catch { return { status: 'uncertain' }; }
    },
    async sessions(input: unknown): Promise<Result<AdminSession[]>> {
      const query = rangeSchema.safeParse(input); if (!query.success) return { status: 'not-found' };
      try {
        const denied = await admitted('read'); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/sessions', { params: { query: query.data } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = sessionsSchema.safeParse(data);
        return body.success && new Set(body.data.data.sessions.map(row => row.documentId)).size === body.data.data.sessions.length && body.data.data.sessions.every(row => (!query.data.classId || row.class.documentId === query.data.classId) && (!query.data.campusId || row.campus?.documentId === query.data.campusId))
          ? { status: 'available', data: body.data.data.sessions } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    /** Bind a reviewed session snapshot to its own version; never substitute class/roll versions. */
    async change(kind: Exclude<TimetableWrite, 'generate'>, session: AdminSession, input: unknown): Promise<WriteResult> {
      const snapshot = adminSessionSchema.safeParse(session);
      if (!snapshot.success || !input || typeof input !== 'object' || Array.isArray(input)) return { status: 'invalid', fields: { form: 'Reload the session before reviewing this change.' } };
      return service.write(kind, { ...input, sessionId: snapshot.data.documentId, expectedUpdatedAt: snapshot.data.updatedAt });
    },
    async write(kind: TimetableWrite, input: unknown): Promise<WriteResult> {
      const parsed = writeSchema(kind).safeParse(input);
      if (!parsed.success) return { status: 'invalid', fields: Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.') || 'form', issue.message])) };
      try {
        const denied = await admitted(kind); if (denied) return denied.status === 'unavailable' ? { status: 'uncertain' } : denied;
        const value = parsed.data;
        const sent = 'classId' in value
          ? await client().POST('/v1/lms/admin/classes/{classId}/sessions/generate', { params: { path: { classId: value.classId } }, body: { data: (({ classId: _id, ...body }) => body)(value) } })
          : kind === 'cancel'
            ? await client().POST('/v1/lms/admin/sessions/{sessionId}/cancel', { params: { path: { sessionId: value.sessionId } }, body: { data: (({ sessionId: _id, ...body }) => body)(value) } })
            : 'startsAt' in value
              ? await client().POST(kind === 'move' ? '/v1/lms/admin/sessions/{sessionId}/move' : '/v1/lms/admin/sessions/{sessionId}/make_up', { params: { path: { sessionId: value.sessionId } }, body: { data: (({ sessionId: _id, ...body }) => body)(changeSchema.parse(value)) } })
              : undefined;
        if (!sent) return { status: 'invalid', fields: { form: 'Review the session dates.' } };
        if (sent.response.status === 409) return { status: 'conflict', code: (sent.error as { error?: { details?: { code?: string } } })?.error?.details?.code ?? 'STALE_WRITE' };
        if (sent.response.status === 400 || sent.response.status === 422) return { status: 'invalid', fields: { form: 'Check the dates, location, change note and reason.' } };
        const failure = responseFailure(sent.response); if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
        const body = kind === 'generate' ? generatedSchema.safeParse(sent.data?.data) : adminSessionSchema.safeParse(sent.data?.data);
        if (!body.success || ('sessionId' in value && 'documentId' in body.data && (kind !== 'make-up' ? body.data.documentId !== value.sessionId : body.data.documentId === value.sessionId))) return { status: 'uncertain' };
        return { status: 'saved', data: body.data };
      } catch { return { status: 'uncertain' }; }
    },
  };
  return service;
}
