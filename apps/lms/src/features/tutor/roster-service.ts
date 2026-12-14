import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { hasTutorDirectory } from '@/features/access/route-registry';
import { getClasses } from '@/features/classes/classes-service';
import { createTutorService } from './tutor-service';
import type { ClassRoster } from './roster-model';

export const ROSTER_CLASS_LIMIT = 25;
const ROSTER_PAGE_LIMIT = 20;
export type Rosters = {
  applicable: boolean; rosters: ClassRoster[];
  /** Current classes whose gradebook could not be read to completion; never counted as "no one to follow up". */
  failedClasses: number;
  /** True when the Tutor has more classes than Home reads (P18-20). */
  truncated: boolean;
};
const classIdOf = (href: string | undefined) => {
  const id = href?.startsWith('/classes/') ? href.slice('/classes/'.length) : undefined;
  return id && /^[a-z0-9]{24}$/.test(id) ? id : undefined;
};

/**
 * Every current class the caller tutors, each gradebook read to completion (P18-19 to P18-22). A class the caller only
 * studies in answers not-found and is left out; Strapi decides, the capability check only avoids a doomed request.
 */
export const getTutorRosters = cache(async (returnTo = '/dashboard'): Promise<Rosters> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasTutorDirectory(shell.access)) return { applicable: false, rosters: [], failedClasses: 0, truncated: false };
  const expired = () => redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(returnTo)}`);
  const classes = await getClasses(1, ROSTER_CLASS_LIMIT);
  if (classes.status === 'expired') expired();
  if (classes.status !== 'available') return { applicable: true, rosters: [], failedClasses: 1, truncated: false };
  const service = createTutorService({ baseUrl: process.env.LMS_API_BASE_URL });
  const current = classes.data.classes.filter(item => !item.past).flatMap(item => { const id = classIdOf(item.href); return id ? [id] : []; });
  const read = async (classId: string): Promise<ClassRoster | 'skip' | 'failed'> => {
    const roster: ClassRoster = { classId, className: '', columns: [], rows: [] };
    for (let page = 1; page <= ROSTER_PAGE_LIMIT; page++) {
      const result = await service.gradebook(classId, { page, pageSize: 100 });
      if (result.status === 'expired') expired();
      if (result.status === 'not-found' || result.status === 'refused') return 'skip';
      if (result.status !== 'available') return 'failed';
      roster.className = result.data.data.class.name;
      if (page === 1) roster.columns = result.data.data.columns;
      roster.rows.push(...result.data.data.rows);
      const pagination = result.data.meta.pagination;
      if (page >= pagination.pageCount) return roster.rows.length === pagination.total ? roster : 'failed';
    }
    return 'failed';
  };
  const results = await Promise.all(current.map(read));
  return { applicable: true, rosters: results.filter((result): result is ClassRoster => typeof result === 'object'),
    failedClasses: results.filter(result => result === 'failed').length, truncated: (classes.data.pagination?.total ?? 0) > ROSTER_CLASS_LIMIT };
});
