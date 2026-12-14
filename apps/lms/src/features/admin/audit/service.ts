import 'server-only';
import { getShellAccess } from '@/features/access/access-service';
import type { AccessResult } from '@/features/access/access-schema';
import { adminAuditCapability, hasCapability } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { createPeopleService } from '../people/service';
import type { Person } from '../people/schema';
import { auditPageSchema, parseAuditFilters, type AuditPage } from './schema';

export function createAuditService(options: LmsServerClientOptions, admission: () => Promise<AccessResult> = getShellAccess) {
  return {
    async choices(): Promise<Result<Person[]>> {
      const people = createPeopleService(options, admission);
      const choices: Person[] = [];
      for (let page = 1; page <= 10000; page++) {
        const result = await people.list({ page, pageSize: 100 });
        if (result.status !== 'available') return result;
        choices.push(...result.data.data);
        if (!result.data.pagination.hasMore) return { status: 'available', data: choices };
        if (!result.data.data.length) break;
      }
      return { status: 'unavailable', reason: 'malformed' };
    },
    async list(input: Record<string, unknown>, now?: Date): Promise<Result<AuditPage>> {
      const parsed = parseAuditFilters(input, now);
      if (!parsed.query) return { status: 'not-found' };
      try {
        const actor = await admission();
        if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' || actor.status === 'rate-limited' ? actor : { status: 'unavailable', reason: 'service' };
        if (!hasCapability(actor.access, adminAuditCapability)) return { status: 'refused' };
        const { data, response } = await createLmsServerClient(options).GET('/v1/lms/admin/audit_events', { params: { query: parsed.query } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = auditPageSchema.safeParse(data);
        if (!body.success) return { status: 'unavailable', reason: 'malformed' };
        const page = body.data;
        const ids = new Set(page.data.map(row => row.documentId));
        const valid = page.pagination.page === parsed.query.page && page.pagination.pageSize === parsed.query.pageSize
          && page.data.length <= parsed.query.pageSize && ids.size === page.data.length
          && page.data.every((row, index) => {
            const previous = page.data[index - 1];
            return row.occurredAt >= parsed.query!.from && row.occurredAt <= parsed.query!.to
              && (!parsed.query!.action || row.action === parsed.query!.action)
              && (!parsed.query!.actorId || row.actor.documentId === parsed.query!.actorId)
              && (!parsed.query!.studentId || row.student?.documentId === parsed.query!.studentId)
              && (!parsed.query!.targetId || row.target.documentId === parsed.query!.targetId)
              && (!parsed.query!.targetType || row.target.type === parsed.query!.targetType)
              && (!previous || previous.occurredAt > row.occurredAt || previous.occurredAt === row.occurredAt && previous.documentId > row.documentId);
          });
        return valid ? { status: 'available', data: page } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
  };
}
