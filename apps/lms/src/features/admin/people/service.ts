import 'server-only';
import { familySchema, guardianInputSchema, revokeGuardianInputSchema, consentInputSchema, historyQuerySchema, historyPageSchema, type Family, type HistoryPage, type HistoryQuery } from './schema';
import { adminFamilyCapability, adminHistoryCapability, adminFamilyWriteCapability } from '@/features/access/route-registry';
import { getShellAccess } from '@/features/access/access-service';
import type { AccessResult } from '@/features/access/access-schema';
import { hasCapability, adminPeopleCapability, adminPersonCapability, adminPeopleWriteCapability } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { personIdSchema, peopleQuerySchema, peoplePageSchema, personSchema, personDetailSchema, profileInputSchema, tutorInputSchema, type PeoplePage, type Person, type PersonDetail, type PeopleQuery } from './schema';

export type PeopleWriteResult = { status: 'saved'; data: Person | PersonDetail | Family } | { status: 'invalid'; fields: Record<string, string> }
  | { status: 'conflict'; code: 'STALE_WRITE' | 'SELF_ADMINISTRATION_REFUSED' | 'PERSON_INELIGIBLE' | 'REQUEST_REPLAY_CONFLICT' | 'GUARDIAN_ALREADY_LINKED' | 'LINK_NOT_ACTIVE' }
  | { status: 'uncertain' } | Exclude<Failure, { status: 'unavailable' }>;
export function createPeopleService(options: LmsServerClientOptions, admission: () => Promise<AccessResult> = getShellAccess) {
  const client = () => createLmsServerClient(options);
  async function admitted(capability: { menuPath: string; operation: string }): Promise<Failure | undefined> {
    const actor = await admission();
    if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' ? { status: actor.status } : { status: 'unavailable', reason: 'service' };
    return hasCapability(actor.access, capability) ? undefined : { status: 'refused' };
  }
  async function write(kind: 'profile' | 'grant' | 'revoke', input: unknown): Promise<PeopleWriteResult> {
    const parsed = (kind === 'profile' ? profileInputSchema : tutorInputSchema).safeParse(input);
    if (!parsed.success) return { status: 'invalid', fields: Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.'), issue.code === 'too_big' ? `Use ${'maximum' in issue ? issue.maximum : 500} characters or fewer.` : 'Check this field.'])) };
    try {
      const denied = await admitted(adminPeopleWriteCapability(kind));
      if (denied) return denied.status === 'unavailable' ? { status: 'uncertain' } : denied;
      const { personId, ...data } = parsed.data;
      const params = { path: { personId } };
      const sent = kind === 'profile'
        ? await client().PUT('/v1/lms/admin/people/{personId}/learner_profile', { params, body: { data: data as Omit<import('zod').infer<typeof profileInputSchema>, 'personId'> } })
        : kind === 'grant' ? await client().POST('/v1/lms/admin/people/{personId}/tutor_role', { params, body: { data: data as Omit<import('zod').infer<typeof tutorInputSchema>, 'personId'> } })
          : await client().POST('/v1/lms/admin/people/{personId}/tutor_role/revoke', { params, body: { data: data as Omit<import('zod').infer<typeof tutorInputSchema>, 'personId'> } });
      if (sent.response.status === 409) {
        const code = (sent.error as { error?: { details?: { code?: string } } })?.error?.details?.code;
        return { status: 'conflict', code: code === 'SELF_ADMINISTRATION_REFUSED' || code === 'PERSON_INELIGIBLE' || code === 'REQUEST_REPLAY_CONFLICT' ? code : 'STALE_WRITE' };
      }
      if (sent.response.status === 400) return { status: 'invalid', fields: { form: 'Check the highlighted fields.' } };
      const failure = responseFailure(sent.response);
      if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
      const body = (kind === 'profile' ? personDetailSchema : personSchema).safeParse((sent.data as { data?: unknown })?.data);
      return body.success && body.data.documentId === personId ? { status: 'saved', data: body.data } : { status: 'conflict', code: 'STALE_WRITE' };
    } catch { return { status: 'uncertain' }; }
  }
  async function familyWrite(kind: 'link' | 'revoke' | 'consent', input: unknown): Promise<PeopleWriteResult> {
    const parsed = (kind === 'link' ? guardianInputSchema : kind === 'revoke' ? revokeGuardianInputSchema : consentInputSchema).safeParse(input);
    if (!parsed.success) return { status: 'invalid', fields: { form: 'Check the highlighted fields.' } };
    try {
      const denied = await admitted(adminFamilyWriteCapability(kind));
      if (denied) return denied.status === 'unavailable' ? { status: 'uncertain' } : denied;
      const value = parsed.data;
      const sent = 'linkId' in value
        ? await client().POST('/v1/lms/admin/guardian_links/{linkId}/revoke', { params: { path: { linkId: value.linkId } }, body: { data: { expectedUpdatedAt: value.expectedUpdatedAt, requestId: value.requestId, reason: value.reason } } })
        : 'guardianEmail' in value
          ? await client().POST('/v1/lms/admin/people/{personId}/guardians', { params: { path: { personId: value.personId } }, body: { data: { expectedUpdatedAt: value.expectedUpdatedAt, requestId: value.requestId, reason: value.reason, guardianEmail: value.guardianEmail, relationship: value.relationship } } })
          : await client().POST('/v1/lms/admin/people/{personId}/consents', { params: { path: { personId: value.personId } }, body: { data: { expectedUpdatedAt: value.expectedUpdatedAt, requestId: value.requestId, reason: value.reason, kind: value.kind, status: value.status } } });
      if (sent.response.status === 409) {
        const code = (sent.error as { error?: { details?: { code?: string } } })?.error?.details?.code;
        return { status: 'conflict', code: code === 'SELF_ADMINISTRATION_REFUSED' || code === 'PERSON_INELIGIBLE' || code === 'REQUEST_REPLAY_CONFLICT' || code === 'GUARDIAN_ALREADY_LINKED' || code === 'LINK_NOT_ACTIVE' ? code : 'STALE_WRITE' };
      }
      if (sent.response.status === 400) return { status: 'invalid', fields: { form: 'Check the highlighted fields.' } };
      const failure = responseFailure(sent.response); if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
      const body = familySchema.safeParse(sent.data?.data);
      return body.success && ('personId' in value ? body.data.student.documentId === value.personId : body.data.links.some(link => link.documentId === value.linkId && link.status === 'REVOKED')) ? { status: 'saved', data: body.data } : { status: 'uncertain' };
    } catch { return { status: 'uncertain' }; }
  }
  return {
    async family(personId: string): Promise<Result<Family>> {
      if (!personIdSchema.safeParse(personId).success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminFamilyCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/people/{personId}/family', { params: { path: { personId } } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = familySchema.safeParse(data?.data);
        return body.success && body.data.student.documentId === personId ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async history(personId: string, input: HistoryQuery): Promise<Result<HistoryPage>> {
      if (!personIdSchema.safeParse(personId).success) return { status: 'not-found' };
      const query = historyQuerySchema.safeParse(input); if (!query.success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminHistoryCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/people/{personId}/history', { params: { path: { personId }, query: query.data } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = historyPageSchema.safeParse(data);
        return body.success && body.data.pagination.page === query.data.page && body.data.pagination.pageSize === query.data.pageSize
          && body.data.data.every(row => !row.student || row.student.documentId === personId) ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    linkGuardian: (input: unknown) => familyWrite('link', input), revokeGuardian: (input: unknown) => familyWrite('revoke', input), recordConsent: (input: unknown) => familyWrite('consent', input),
    async list(input: PeopleQuery): Promise<Result<PeoplePage>> {
      const query = peopleQuerySchema.safeParse(input); if (!query.success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminPeopleCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/people', { params: { query: query.data } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = peoplePageSchema.safeParse(data);
        return body.success && body.data.pagination.page === query.data.page && body.data.pagination.pageSize === query.data.pageSize ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async detail(personId: string): Promise<Result<PersonDetail>> {
      if (!personIdSchema.safeParse(personId).success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminPersonCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/people/{personId}', { params: { path: { personId } } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = personDetailSchema.safeParse(data?.data);
        return body.success && body.data.documentId === personId ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    profile: (input: unknown) => write('profile', input), grant: (input: unknown) => write('grant', input), revoke: (input: unknown) => write('revoke', input),
  };
}
