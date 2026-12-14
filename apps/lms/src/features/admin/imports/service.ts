import 'server-only';
import { getShellAccess } from '@/features/access/access-service';
import type { AccessResult } from '@/features/access/access-schema';
import { adminImportCapability, adminEnrolmentsCapability, adminClassesCapability, hasCapability } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { commitCapability, commitInputSchema, importCommitSchema, commitReady, type ImportCommit, type CommitReview, fileError, importInputSchema, importPreviewSchema, importIdSchema, previewQuerySchema, importPreviewPageSchema, type PreviewQuery, type ImportPreviewPage } from './schema';
import { retryReviewSchema } from './recovery';
export type UploadResult = { status: 'created'; previewId: string } | { status: 'invalid'; message: string }
  | { status: 'conflict' } | { status: 'uncertain' } | Exclude<Failure, { status: 'unavailable' }>;
const unreadable = "We couldn't read this CSV. Check its encoding, headers and quoted cells, then choose it again.";
export function createImportService(options: LmsServerClientOptions, admission: () => Promise<AccessResult> = getShellAccess) {
  const api = {
    async preview(id: string, query: PreviewQuery): Promise<Result<ImportPreviewPage>> {
      if (!importIdSchema.safeParse(id).success) return { status: 'not-found' };
      const parsed = previewQuerySchema.safeParse(query);
      if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
      const access = await admission();
      if (access.status !== 'available') return access.status === 'unavailable' ? { status: 'unavailable', reason: 'service' } : access;
      if (!hasCapability(access.access, { menuPath: adminImportCapability.menuPath, operation: 'GET:/api/v1/lms/admin/imports/{previewId}' })) return { status: 'refused' };
      try {
        const { data, response } = await createLmsServerClient(options).GET('/v1/lms/admin/imports/{previewId}', {
          params: { path: { previewId: id }, query: parsed.data },
        });
        const failure = responseFailure(response); if (failure) return failure;
        const body = importPreviewPageSchema.safeParse(data?.data);
        return body.success && body.data.documentId === id && body.data.pagination.page === parsed.data.page
          && body.data.pagination.pageSize === parsed.data.pageSize
          ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async commitReview(preview: ImportPreviewPage): Promise<CommitReview> {
      const actor = await admission();
      if (actor.status !== 'available' || !hasCapability(actor.access, commitCapability) || !commitReady(preview)) return { canCommit: false, creates: 0 };
      if (preview.kind !== 'FAMILIES') return { canCommit: true, creates: preview.counts.creates };
      // Preview counts describe child rows; the commit also creates one submission per family.
      // Read every page through the owner-scoped API rather than guessing from the displayed page.
      const families = new Set<string>();
      for (let page = 1; page <= Math.ceil(preview.counts.rows / 100); page++) {
        const result = await api.preview(preview.documentId, { page, pageSize: 100 });
        if (result.status !== 'available' || !commitReady(result.data) || result.data.digest !== preview.digest || result.data.updatedAt !== preview.updatedAt) return { canCommit: false, creates: 0 };
        for (const row of result.data.rows) {
          if (!row.values.familyKey) return { canCommit: false, creates: 0 };
          families.add(row.values.familyKey);
        }
      }
      return { canCommit: true, creates: preview.counts.creates + families.size };
    },
    async commit(input: unknown, retryReview?: unknown): Promise<CommitResult> {
      const parsed = commitInputSchema.safeParse(input);
      if (!parsed.success) return { status: 'invalid' };
      const actor = await admission();
      if (actor.status !== 'available') return actor.status === 'unavailable' ? { status: 'uncertain' } : actor;
      if (!hasCapability(actor.access, commitCapability)) return { status: 'refused' };
      const { previewId, confirmed, consentEvidence, ...data } = parsed.data;
      void confirmed;
      let expected: { kind: ImportCommit['kind']; creates: number };
      if (retryReview !== undefined) {
        const retry = retryReviewSchema.safeParse(retryReview);
        if (!retry.success || (retry.data.kind === 'FAMILIES' && !consentEvidence)) return { status: 'invalid' };
        // Committed previews are deliberately hidden by GET. Only the atomic endpoint can
        // resolve an unknown outcome, including replay after expiry or private-row cleanup.
        expected = retry.data;
      } else {
        const read = await api.preview(previewId, { page: 1, pageSize: 25 });
        if (read.status !== 'available') return read.status === 'unavailable' ? { status: 'uncertain' } : read;
        if (Date.parse(read.data.expiresAt) <= Date.now()) return { status: 'preview-expired' };
        if (!commitReady(read.data) || read.data.updatedAt !== data.expectedUpdatedAt || read.data.digest !== data.digest) return { status: 'stale' };
        if (read.data.kind === 'FAMILIES' && !consentEvidence) return { status: 'invalid' };
        const review = await api.commitReview(read.data);
        if (!review.canCommit) return { status: 'stale' };
        expected = { kind: read.data.kind, creates: review.creates };
      }
      try {
        const sent = await createLmsServerClient(options).POST('/v1/lms/admin/imports/{previewId}/commit', { params: { path: { previewId } }, body: { data } });
        const code = (sent.error as { error?: { details?: { code?: string } } })?.error?.details?.code;
        if (code === 'SELF_ADMINISTRATION_REFUSED') return { status: 'self-refused' };
        if (sent.response.status === 409 && code === 'IMPORT_PREVIEW_STALE') return { status: 'stale' };
        if (sent.response.status === 409 && code === 'REQUEST_REPLAY_CONFLICT') return { status: 'conflict' };
        if ([400, 409].includes(sent.response.status)) return { status: 'blocked' };
        const failure = responseFailure(sent.response);
        if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
        const body = importCommitSchema.safeParse(sent.data?.data);
        if (!body.success || body.data.previewId !== previewId || body.data.kind !== expected.kind || body.data.created !== expected.creates) return { status: 'uncertain', reason: 'malformed' };
        return { status: 'created', data: body.data, canEnrolments: hasCapability(actor.access, adminEnrolmentsCapability), canClasses: hasCapability(actor.access, adminClassesCapability) };
      } catch { return { status: 'uncertain' }; }
    },
    async upload(form: FormData): Promise<UploadResult> {
      if (!(form instanceof FormData) || [...form.keys()].sort().join(',') !== 'file,kind,requestId') return { status: 'invalid', message: 'Choose an import kind and a CSV file to review.' };
      const input = importInputSchema.safeParse({ kind: form.get('kind'), requestId: form.get('requestId') });
      if (!input.success) return { status: 'invalid', message: 'Choose an import kind and a CSV file to review.' };
      const file = form.get('file'), message = fileError(file);
      if (message || !(file instanceof File)) return { status: 'invalid', message: message ?? unreadable };
      // Session recovery may redirect; keep that control flow outside the transport catch.
      const access = await admission();
      if (access.status !== 'available') return access.status === 'unavailable' ? { status: 'uncertain' } : access;
      if (!hasCapability(access.access, adminImportCapability)) return { status: 'refused' };
      try {
        const multipart = new FormData(); multipart.set('file', file); multipart.set('data', JSON.stringify(input.data));
        const { data, response } = await createLmsServerClient(options).POST('/v1/lms/admin/imports/preview', {
          body: { file: file.name, data: input.data }, bodySerializer: () => multipart,
        });
        if (response.status === 413) return { status: 'invalid', message: 'The file is too large. Choose a CSV file up to 2 MiB.' };
        if (response.status === 400) {
          return { status: 'invalid', message: unreadable };
        }
        if (response.status === 409) return { status: 'conflict' };
        const failure = response.status === 201 ? undefined : responseFailure(response); if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
        const body = importPreviewSchema.safeParse(data?.data);
        return response.status === 201 && body.success && body.data.kind === input.data.kind
          ? { status: 'created', previewId: body.data.documentId } : { status: 'uncertain' };
      } catch { return { status: 'uncertain' }; }
    },
  };
  return api;
}

export type CommitResult = { status: 'created'; data: ImportCommit; canEnrolments: boolean; canClasses: boolean } | { status: 'invalid' | 'blocked' | 'self-refused' | 'stale' | 'preview-expired' | 'conflict' } | { status: 'uncertain'; reason?: 'malformed' } | Exclude<Failure, { status: 'unavailable' }>;
