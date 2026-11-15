import { createPrivateFileService } from '@/features/media/private-file-service';
import 'server-only';
import { createHash } from 'node:crypto';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, studentCapabilityEligible } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { actionReloadPath, readPrivateToken } from '@/lib/auth/session-adapter';
import { createWritingService, homeworkCapability } from './writing-service';
import { documentIdSchema } from './writing-schema';
import { ownWritingResponseSchema, releasedFeedback, type ReleasedFeedback } from './released-feedback';
import { draftInputSchema, type DraftInput, type OwnWriting, type WritingOutcome } from './editor-state';

const responseSchema = ownWritingResponseSchema;
const fail = (message = 'Draft not saved. Your writing is still on this page. Try saving again before leaving.'): WritingOutcome => ({ status: 'failed', message });
const refused = (): WritingOutcome => ({ status: 'refused', message: 'This writing is not available to you. Reload to check your access.' });
function editorFields(row: OwnWriting): OwnWriting {
  return { documentId: row.documentId, submissionText: row.submissionText, submissionStatus: row.submissionStatus, homeworkId: row.homeworkId, submittedAt: row.submittedAt };
}
const ops = {
  read: 'GET:/api/v1/lms/writing_submissions/{submissionId}',
  create: 'POST:/api/v1/lms/writing_submissions',
  update: 'PUT:/api/v1/lms/writing_submissions/{submissionId}',
  submit: 'POST:/api/v1/lms/writing_submissions/{submissionId}/submit',
} as const;
export async function writingIdentity() {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasCapability(shell.access, homeworkCapability)
    || !studentCapabilityEligible(shell.access, shell.membership, homeworkCapability)) return undefined;
  const token = await readPrivateToken();
  // Bind in-memory text to the authenticated subject and this session-cookie generation.
  // Development sessions use their required unique email; a display name cannot prove identity.
  const binding = token && typeof token.sub === 'string' && typeof token.jti === 'string'
    ? [token.sub, token.jti] : !token && shell.session.email ? [shell.session.email, shell.session.expires] : undefined;
  if (!binding) return undefined;
  const scope = createHash('sha256').update(JSON.stringify(binding)).digest('hex');
  return { scope, operations: shell.access.operations };
}
export type WritingIdentity = NonNullable<Awaited<ReturnType<typeof writingIdentity>>>;

/** The homework projection contains only own submission links, including for combined roles. */
export function createSubmissionService(options: LmsServerClientOptions, identity: () => Promise<WritingIdentity | undefined> = writingIdentity) {
  const homework = (id: string) => createWritingService(options).detail(id);
  const client = () => createLmsServerClient(options);
  async function expired(): Promise<WritingOutcome> {
    const reload = await actionReloadPath();
    return { status: 'expired', reload: reload ?? '/sign-in?reason=session-ended', message: 'Your session has ended. Sign in again to continue. Unsaved changes may be lost.' };
  }
  function project(value: unknown, homeworkId?: string, id?: string): OwnWriting | undefined {
    const parsed = responseSchema.safeParse(value);
    if (!parsed.success || (id && parsed.data.data.documentId !== id)
      || (homeworkId && parsed.data.data.writingHomework.documentId !== homeworkId)) return undefined;
    const row = parsed.data.data;
    return { documentId: row.documentId, submissionText: row.submissionText, submissionStatus: row.submissionStatus,
      homeworkId: row.writingHomework.documentId, submittedAt: row.submittedAt };
  }
  async function own(id: string): Promise<(OwnWriting & { feedback: ReleasedFeedback }) | undefined> {
    const result = await client().GET('/v1/lms/writing_submissions/{submissionId}', { params: { path: { submissionId: id } } });
    if (result.response.status === 401) throw new Error('SESSION_EXPIRED');
    if (!result.response.ok) return undefined;
    const row = project(result.data, undefined, id);
    if (!row) return undefined;
    const parent = await homework(row.homeworkId);
    if (parent.status === 'expired') throw new Error('SESSION_EXPIRED');
    if (parent.status !== 'available' || !parent.data.submissions.some(link => link.documentId === id)) return undefined;
    const parsed = responseSchema.safeParse(result.data);
    return parsed.success ? { ...row, feedback: releasedFeedback(parsed.data.data) } : undefined;
  }
  return {
    async load(id: string): Promise<{ scope: string; writing: OwnWriting; feedback: ReleasedFeedback } | undefined> {
      if (!documentIdSchema.safeParse(id).success) return undefined;
      const actor = await identity();
      if (!actor || !actor.operations.includes(ops.read) || !actor.operations.includes('GET:/api/v1/lms/writing_homeworks/{homeworkId}')) return undefined;
      try { const writing = await own(id); if (!writing) return undefined; const { feedback, ...editor } = writing; return { scope: actor.scope, writing: editor, feedback }; } catch { return undefined; }
    },
    async mutate(raw: DraftInput, transition: 'save' | 'submit'): Promise<WritingOutcome> {
      const parsed = draftInputSchema.safeParse(raw);
      if (!parsed.success) return fail('Writing must be 100,000 characters or fewer, with valid homework and submission details.');
      const input = parsed.data;
      const actor = await identity();
      if (actor && actor.scope !== input.scope) return { status: 'replaced', message: 'Your session changed. Reload before continuing.' };
      if (!actor || !actor.operations.includes(ops.read)
        || !actor.operations.includes('GET:/api/v1/lms/writing_homeworks/{homeworkId}')) return refused();
      const required = transition === 'submit' ? ops.submit : input.submissionId ? ops.update : ops.create;
      if (!actor.operations.includes(required)) return refused();
      try {
        const parent = await homework(input.homeworkId);
        if (parent.status === 'expired') return expired();
        if (parent.status !== 'available') return refused();
        if (!parent.data.promptText?.trim() || (parent.data.promptImage && !parent.data.promptImage.documentId)) return fail('Required prompt content is unavailable; writing submission is blocked.');
        if (parent.data.promptImage?.documentId) {
          const image = await createPrivateFileService(options, identity)({ fileId: parent.data.promptImage.documentId, scope: input.scope });
          if (image.status === 'expired') return expired();
          if (image.status !== 'available') return refused();
        }
        if (input.recover && !input.submissionId) return { status: 'recovery', candidates: parent.data.submissions.map(({ documentId, submissionStatus }) => ({ documentId, submissionStatus: submissionStatus ?? 'DRAFT' })) };
        let current: OwnWriting | undefined;
        if (input.submissionId) {
          if (!parent.data.submissions.some(link => link.documentId === input.submissionId)) return refused();
          current = await own(input.submissionId);
          if (!current || current.homeworkId !== input.homeworkId) return refused();
        }
        if (transition === 'submit') {
          if (!current || !input.text.trim() || current.submissionText !== input.text) return fail('Save the latest writing before submitting.');
          if (current.submissionStatus === 'SUBMITTED') return { status: 'submitted', writing: editorFields(current) };
        } else if (current?.submissionStatus === 'SUBMITTED') return current.submissionText === input.text ? { status: 'submitted', writing: editorFields(current) } : refused();
        let response: { data?: unknown; response: Response };
        try {
          response = transition === 'submit'
            ? await client().POST('/v1/lms/writing_submissions/{submissionId}/submit', { params: { path: { submissionId: input.submissionId! } }, body: { data: {} } })
            : input.submissionId
              ? await client().PUT('/v1/lms/writing_submissions/{submissionId}', { params: { path: { submissionId: input.submissionId } }, body: { data: { submissionText: input.text } } })
              : await client().POST('/v1/lms/writing_submissions', { body: { data: { homeworkId: input.homeworkId, submissionText: input.text } } });
        } catch { response = { response: new Response(null, { status: 503 }) }; }
        if (response.response.status === 401) return expired();
        if ([403, 404].includes(response.response.status)) return refused();
        const row = response.response.ok ? project(response.data, input.homeworkId, input.submissionId) : undefined;
        const expected = transition === 'submit' ? 'SUBMITTED' : 'DRAFT';
        if (row?.submissionText === input.text && row.submissionStatus === expected) return { status: transition === 'submit' ? 'submitted' : 'saved', writing: row };
        // A lost response never authorizes another create. Recovery requires an explicit choice.
        if (!input.submissionId) {
          const refreshed = await homework(input.homeworkId);
          return { status: 'recovery', candidates: refreshed.status === 'available' ? refreshed.data.submissions.map(link => ({ documentId: link.documentId, submissionStatus: link.submissionStatus ?? 'DRAFT' })) : [] };
        }
        const reconciled = await own(input.submissionId);
        if (reconciled?.submissionText === input.text && reconciled.submissionStatus === expected) return { status: transition === 'submit' ? 'submitted' : 'saved', writing: editorFields(reconciled) };
        return fail(transition === 'submit' ? 'We could not confirm submission. Check your writing before trying again.' : undefined);
      } catch (error) { if (error instanceof Error && error.message === 'SESSION_EXPIRED') return expired(); return fail(transition === 'submit' ? 'We could not confirm submission. Check your writing before trying again.' : undefined); }
    },
  };
}
