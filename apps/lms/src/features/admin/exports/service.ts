import 'server-only';
import { getShellAccess } from '@/features/access/access-service';
import type { AccessResult } from '@/features/access/access-schema';
import { hasCapability } from '@/features/access/route-registry';
import { responseFailure, type Failure } from '@/features/shell/result';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { exportInputSchema, exportKindSchema, exportMetadata, exportTooLargeSchema, type ExportMetadata } from './schema';
import { collectExportBytes, validateExportStream } from './stream';
import { FILE_BYTE_CAP } from '@/features/media/private-file-service';

export type ExportResult = { status: 'available'; metadata: ExportMetadata; bytes: Uint8Array<ArrayBuffer> }
  | { status: 'invalid' | 'conflict' | 'too-large' | 'cancelled' } | Failure;

/** Bounded byte action: validate and finish the upstream stream server-side before returning a file. */
export function createExportService(options: LmsServerClientOptions, admission: () => Promise<AccessResult> = getShellAccess) {
  return {
    async download(kind: unknown, raw: unknown, signal?: AbortSignal): Promise<ExportResult> {
      const parsedKind = exportKindSchema.safeParse(kind), input = exportInputSchema.safeParse(raw);
      if (!parsedKind.success || !input.success) return { status: 'invalid' };
      if (signal?.aborted) return { status: 'cancelled' };
      const actor = await admission();
      if (signal?.aborted) return { status: 'cancelled' };
      if (actor.status !== 'available') return actor.status === 'unavailable' ? { status: 'unavailable', reason: 'service' } : actor;
      const path = {
        roster: '/v1/lms/admin/exports/roster',
        gradebook: '/v1/lms/admin/exports/gradebook',
        results: '/v1/lms/admin/exports/results',
      } as const;
      if (!hasCapability(actor.access, { menuPath: 'Admin:Data:Export', operation: `POST:/api${path[parsedKind.data]}` })) return { status: 'refused' };
      const upstream = new AbortController();
      const abort = () => upstream.abort();
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
      try {
        const sent = await createLmsServerClient(options).POST(path[parsedKind.data], {
          body: { data: input.data }, parseAs: 'stream', cache: 'no-store', signal: upstream.signal,
        });
        if (signal?.aborted) {
          void sent.response.body?.cancel().catch(() => {});
          return { status: 'cancelled' };
        }
        if (sent.response.status !== 200) {
          void sent.response.body?.cancel().catch(() => {});
          if (sent.response.status === 413 && exportTooLargeSchema.safeParse(sent.error?.error.details).success) return { status: 'too-large' };
          if (sent.response.status === 409) return { status: 'conflict' };
          return responseFailure(sent.response) ?? { status: 'unavailable', reason: 'malformed' };
        }
        const metadata = exportMetadata(sent.response.headers, parsedKind.data, input.data);
        if (!metadata || !sent.data || (metadata.contentLength !== undefined && metadata.contentLength > FILE_BYTE_CAP)) {
          void sent.response.body?.cancel().catch(() => {});
          upstream.abort();
          return { status: 'unavailable', reason: 'malformed' };
        }
        const bytes = await collectExportBytes(validateExportStream(sent.data, {
          contentLength: metadata.contentLength, byteCap: FILE_BYTE_CAP, signal, cancelUpstream: abort,
        }));
        return { status: 'available', metadata, bytes };
      } catch {
        upstream.abort();
        return signal?.aborted ? { status: 'cancelled' } : { status: 'unavailable', reason: 'network' };
      } finally { signal?.removeEventListener('abort', abort); }
    },
  };
}

/** Resolve every options page; never silently hide classes beyond the first page. */
export async function exportOptions(options: LmsServerClientOptions, classId?: string) {
  const { createClassService } = await import('../classes/service');
  const service = createClassService(options);
  const classes: import('../classes/schema').AdminClass[] = [];
  for (let page = 1; page <= 10000; page++) {
    const result = await service.list({ page, pageSize: 100 });
    if (result.status !== 'available') return result;
    classes.push(...result.data.data);
    if (!result.data.pagination.hasMore) {
      if (new Set(classes.map(row => row.documentId)).size !== classes.length) return { status: 'unavailable' as const, reason: 'malformed' as const };
      if (classId && !classes.some(row => row.documentId === classId)) return { status: 'not-found' as const };
      return { status: 'available' as const, data: classes };
    }
    if (!result.data.data.length) break;
  }
  return { status: 'unavailable' as const, reason: 'malformed' as const };
}
