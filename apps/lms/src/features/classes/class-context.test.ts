// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createClassContextService, type ClassContext } from './class-context';

const classId = 'a'.repeat(24), moduleId = 'm'.repeat(24), resourceId = 'r'.repeat(24);
const baseUrl = 'https://strapi.example.test/api', getCredentials = async () => ({ authorization: 'Bearer local-fixture' });
const safe = [{ href: '/classes', label: 'My classes' }];
const context: ClassContext = { classId, moduleId, resourceId, resource: 'materials' };
const pagination = (total: number, page = 1, pageSize = 100) => ({ page, pageSize, total, pageCount: Math.ceil(total / pageSize) });
function fixture(mode = 'normal') {
  return vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname.includes('/classes/')) return mode === 'refused-class' ? Response.json({ data: { className: 'Refused private class' } }, { status: 403 }) : Response.json({ data: { documentId: classId, className: 'Admitted class' } });
    if (url.pathname.endsWith('/announcements')) {
      const row = { documentId: resourceId, targetAudience: 'STUDENTS' };
      return Response.json({ data: mode === 'duplicate-announcement' ? [row, row] : [row], meta: { pagination: pagination(mode === 'duplicate-announcement' ? 2 : 1, 1, 25) } });
    }
    const row = { documentId: moduleId, materials: [{ documentId: resourceId }], classRecordings: [{ documentId: resourceId }], homeworkVideos: [{ documentId: resourceId }] };
    const rows = mode === 'duplicate' ? [row, row] : mode === 'missing' ? [{ documentId: moduleId }] : [row];
    return Response.json({ data: rows, ...(mode === 'no-pagination' ? {} : { meta: { pagination: pagination(rows.length) } }) });
  });
}
describe('verified class breadcrumb context', () => {
  it.each(['materials', 'classRecordings', 'homeworkVideos', 'announcement'] as const)('names the scoped %s class only after relationship proof', async resource => {
    const fetch = fixture(), resolve = createClassContextService({ baseUrl, getCredentials, fetch });
    expect(await resolve({ ...context, resource })).toEqual([...safe, { href: `/classes/${classId}`, label: 'Admitted class' }]);
    expect(fetch.mock.calls.at(-1)![0].url).toContain(`/classes/${classId}`);
  });
  it.each(['missing', 'duplicate', 'no-pagination', 'refused-class', 'duplicate-announcement'])('falls back without exposing class data for %s', async mode => {
    const fetch = fixture(mode), resolve = createClassContextService({ baseUrl, getCredentials, fetch });
    const trail = await resolve({ ...context, resource: mode === 'duplicate-announcement' ? 'announcement' : 'materials' });
    expect(trail).toEqual(safe);
    expect(JSON.stringify(trail)).not.toContain('Refused private class');
    if (mode !== 'refused-class') expect(fetch.mock.calls.some(([request]) => request.url.includes('/classes/'))).toBe(false);
  });
  it('does not trust another module, absent context, invalid input or an unrelated resource', async () => {
    const fetch = fixture(), resolve = createClassContextService({ baseUrl, getCredentials, fetch });
    expect(await resolve({ ...context, moduleId: 'b'.repeat(24) })).toEqual(safe);
    expect(await resolve({ ...context, resourceId: 'b'.repeat(24) })).toEqual(safe);
    expect(await resolve({ ...context, classId: undefined })).toEqual(safe);
    expect(await resolve({ ...context, classId: '../secret' })).toEqual(safe);
    expect(fetch.mock.calls.some(([request]) => request.url.includes('/classes/'))).toBe(false);
  });
  it('shares collection and class-name reads locally but never between callers', async () => {
    const fetch = fixture(), resolve = createClassContextService({ baseUrl, getCredentials, fetch });
    await Promise.all([resolve(context), resolve({ ...context, resource: 'homeworkVideos' })]);
    expect(fetch).toHaveBeenCalledTimes(2);
    await createClassContextService({ baseUrl, getCredentials, fetch })(context);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  it('rejects a supplied class whose scoped module listing does not own the resource', async () => {
    const fetch = vi.fn(async () => Response.json({ data: [], meta: { pagination: pagination(0) } }));
    expect(await createClassContextService({ baseUrl, getCredentials, fetch })({ ...context, classId: 'b'.repeat(24) })).toEqual(safe);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
