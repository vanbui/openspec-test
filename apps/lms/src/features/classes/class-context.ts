import 'server-only';
import { cache } from 'react';
import { z } from 'zod';
import { classTrail, type Crumb } from '@/components/ui/breadcrumb';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { classResponseSchema, documentIdSchema, paginationSchema } from './classes-schema';
import { createModuleCollection } from './classes-service';
import { announcementSchema } from '@/features/announcements/announcement-service';

export type ClassContext = { classId?: string; moduleId?: string; resourceId: string; resource: 'materials' | 'classRecordings' | 'homeworkVideos' | 'announcement' };
const safeTrail = (): Crumb[] => classTrail();
const announcementList = z.strictObject({ data: z.array(announcementSchema).max(25), meta: z.strictObject({ pagination: paginationSchema }) });

/** Call after resource admission. Relationship evidence and class names never come from URL labels. */
export function createClassContextService(options: LmsServerClientOptions) {
  const modules = createModuleCollection(options);
  const names = new Map<string, Promise<Crumb[]>>();
  const readName = (classId: string) => {
    let pending = names.get(classId);
    if (!pending) {
      pending = (async () => {
        try {
          const result = await createLmsServerClient(options).GET('/v1/lms/classes/{classId}', { params: { path: { classId } } });
          if (!result.response.ok) return safeTrail();
          const parsed = classResponseSchema.safeParse(result.data);
          if (!parsed.success || parsed.data.data.documentId !== classId || !parsed.data.data.className?.trim()) return safeTrail();
          return classTrail({ id: classId, name: parsed.data.data.className.trim() });
        } catch { return safeTrail(); }
      })();
      names.set(classId, pending);
    }
    return pending;
  };
  return async ({ classId, moduleId, resourceId, resource }: ClassContext): Promise<Crumb[]> => {
    if (!documentIdSchema.safeParse(classId).success || !documentIdSchema.safeParse(resourceId).success || (moduleId !== undefined && !documentIdSchema.safeParse(moduleId).success)) return safeTrail();
    const admittedClassId = classId!;
    if (resource === 'announcement') {
      const ids = new Set<string>();
      let total: number | undefined, matched = false;
      try {
        for (let page = 1; page <= 40; page++) {
          const result = await createLmsServerClient(options).GET('/v1/lms/announcements', { params: { query: { classId: admittedClassId, page, pageSize: 25 } } });
          if (!result.response.ok) return safeTrail();
          const parsed = announcementList.safeParse(result.data);
          if (!parsed.success) return safeTrail();
          const { data, meta: { pagination: p } } = parsed.data;
          if (p.page !== page || p.pageSize !== 25 || p.total > 1000 || p.pageCount !== Math.ceil(p.total / 25)
            || (total !== undefined && p.total !== total) || data.length !== Math.min(25, Math.max(0, p.total - (page - 1) * 25))) return safeTrail();
          total = p.total;
          for (const row of data) {
            if (ids.has(row.documentId)) return safeTrail();
            ids.add(row.documentId); matched ||= row.documentId === resourceId;
          }
          if (page >= p.pageCount) return matched && ids.size === total ? readName(admittedClassId) : safeTrail();
        }
      } catch { return safeTrail(); }
      return safeTrail();
    }
    const result = await modules(admittedClassId);
    if (result.status !== 'available') return safeTrail();
    const owners = result.data.filter(row => row[resource]?.some(item => item.documentId === resourceId));
    if (!owners.length || (moduleId !== undefined && !owners.some(row => row.documentId === moduleId))) return safeTrail();
    return readName(admittedClassId);
  };
}

// React cache shares the resolver (and its name reads) within the current server request only.
const requestContext = cache(() => createClassContextService({ baseUrl: process.env.LMS_API_BASE_URL }));
export const getClassContext = (context: ClassContext) => requestContext()(context);
