import { LMS_ROUTE_INVENTORY } from '../../../e2e/route-inventory';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertStudentAccessibilityCoverage, studentAccessibilityCells, studentViews, studentViewports } from '../../../e2e/student-accessibility-matrix';

// Independent requirements prevent the generator and assertion from agreeing on an omitted route/state.
const required = {
  dashboard: 'populated empty refused error', todo: 'populated empty error', results: 'populated empty error', classes: 'populated empty refused error', 'class-detail': 'populated empty refused error',
  homework: 'populated empty refused error', 'homework-detail': 'populated refused error partial',
  tests: 'populated empty refused error', 'test-introduction': 'populated refused error', player: 'populated refused error',
  result: 'populated refused error partial',
  practice: 'populated empty refused error', 'subject-practice': 'populated empty refused error', progress: 'populated empty refused error partial', mastery: 'populated empty refused error',
  announcements: 'populated empty error', announcement: 'populated refused error', material: 'populated refused error scanned', recording: 'populated empty refused error', 'homework-video': 'populated empty refused error', profile: 'populated empty refused error',
};
describe('Student accessibility coverage contract', () => {
  it('lists every implemented view with explicit non-vacuous states', () => {
    expect(studentViews.map(view => view.id).sort()).toEqual(Object.keys(required).sort());
    expect(studentViewports).toEqual([{ width: 375, height: 812 }, { width: 1440, height: 900 }]);
    for (const [id, states] of Object.entries(required)) {
      const view = studentViews.find(view => view.id === id)!;
      expect([...view.states].sort(), id).toEqual(states.split(' ').sort());
      if (!view.states.includes('empty')) expect(view.emptyUnavailable?.length, id).toBeGreaterThan(20);
    }
  });
  it('maps every implemented protected page to a matrix view', () => {
    const root = resolve(process.cwd(), 'src/app/(protected)');
    const pages: string[] = [];
    function visit(directory: string, route: string) {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        // A route group such as (list) adds no URL segment.
        if (entry.isDirectory()) visit(`${directory}/${entry.name}`, /^\(.+\)$/.test(entry.name) ? route : `${route}/${entry.name}`);
        else if (entry.name === 'page.tsx') pages.push(route);
      }
    }
    visit(root, '');
    expect(pages.length).toBeGreaterThan(0);
    // Tutor-only and Parent pages are outside the Student matrix; their scans live in e2e/tutor-marking.spec.ts and e2e/tutor-tests.spec.ts.
    const tutorPages = ['/marking', '/marking/[submissionId]', '/tests/[testId]/preview', '/tests/[testId]/insights',
      // Phase 17 Tutor pages (UI17-01); their scans live in e2e/tutor-workspace.spec.ts.
      '/classes/[classId]/gradebook', '/classes/[classId]/homework/[homeworkId]', '/students/[studentId]',
      // Phase 18 Tutor pages (P18-21, P18-22); their scans live in e2e/tutor-workspace.spec.ts.
      '/students', '/teaching/tests',
      // Phase 19 timetable pages (UI19-01 to UI19-07), for both roles; their scans live in e2e/timetable.spec.ts.
      '/timetable', '/timetable/sessions/[sessionId]/roll', '/attendance',
      // Phase 20 Parent pages (UI20-03 to UI20-10); their scans live in e2e/family.spec.ts.
      '/children', '/children/[studentId]', ...['timetable', 'work', 'results', 'attendance', 'progress', 'consents'].map(tab => `/children/[studentId]/${tab}`),
      // Phase 21 Admin pages (UI21-03, UI21-04), named one by one; their scans live in e2e/admin-enrolment-decisions.spec.ts.
      '/admin/enrolments', '/admin/enrolments/[enrolmentId]'];
    const peoplePages = ['/admin/people', '/admin/people/[personId]', '/admin/people/[personId]/edit', '/admin/people/[personId]/family', '/admin/people/[personId]/history'];
    for (const route of peoplePages) {
      expect(pages).toContain(route);
      const entry = LMS_ROUTE_INVENTORY.find(entry => entry.route === route);
      expect(entry?.actor, route).toBe('admin');
      expect(entry?.coveredBy, route).toContain('admin-people-family.spec.ts');
    }
    const classPages = ['/admin/classes', '/admin/classes/new', '/admin/classes/[classId]', '/admin/classes/[classId]/edit', '/admin/classes/[classId]/roster'];
    for (const route of classPages) {
      expect(pages).toContain(route);
      const entry = LMS_ROUTE_INVENTORY.find(entry => entry.route === route);
      expect(entry?.actor, route).toBe('admin');
      expect(entry?.coveredBy, route).toContain('admin-classes.spec.ts');
    }
    const timetablePages = ['/admin/timetable', '/admin/timetable/sessions/[sessionId]/roll'];
    for (const route of timetablePages) {
      expect(pages).toContain(route);
      const entry = LMS_ROUTE_INVENTORY.find(entry => entry.route === route);
      expect(entry?.actor, route).toBe('admin');
      expect(entry?.coveredBy, route).toEqual(['admin-timetable.spec.ts']);
    }
    const placementPages = ['/admin/placement'];
    for (const route of placementPages) {
      expect(pages).toContain(route);
      const entry = LMS_ROUTE_INVENTORY.find(entry => entry.route === route);
      expect(entry?.actor, route).toBe('admin');
      expect(entry?.coveredBy, route).toEqual(['admin-placement.spec.ts']);
    }
    const auditPages = ['/admin/audit'];
    for (const route of auditPages) {
      expect(pages).toContain(route);
      const entry = LMS_ROUTE_INVENTORY.find(entry => entry.route === route);
      expect(entry?.actor, route).toBe('admin');
      expect(entry?.coveredBy, route).toEqual(['admin-audit.spec.ts']);
    }
    const dataPages = ['/admin/data/export', '/admin/data', '/admin/data/import', '/admin/data/import/[previewId]'];
    for (const route of dataPages) {
      expect(pages).toContain(route);
      const entry = LMS_ROUTE_INVENTORY.find(entry => entry.route === route);
      expect(entry?.actor, route).toBe('admin');
      expect(entry?.coveredBy, route).toEqual(route === '/admin/data/export' ? ['admin-exports.spec.ts'] : route !== '/admin/data' ? ['admin-import-preview.spec.ts', 'admin-import-commit.spec.ts'] : ['admin-import-preview.spec.ts']);
    }
    tutorPages.push(...auditPages, ...dataPages, ...placementPages, ...peoplePages, ...classPages, ...timetablePages);
    for (const route of tutorPages) expect(pages, route).toContain(route);
    // Admitted redirects render nothing of their own; the destination's view owns the scans (route-inventory.ts).
    const redirectPages = ['/submissions/[submissionId]', '/tests/[testId]/analysis'];
    for (const route of redirectPages) expect(pages, route).toContain(route);
    for (const route of pages.filter(route => !tutorPages.includes(route) && !redirectPages.includes(route))) {
      const pattern = new RegExp(`^${route.replace(/\[[^\]]+\]/g, '[^/]+')}$`);
      expect(studentViews.some(view => pattern.test(view.path.split('?')[0]!)), route).toBe(true);
    }
    for (const view of studentViews) expect(pages.some(route => new RegExp(`^${route.replace(/\[[^\]]+\]/g, '[^/]+')}$`).test(view.path.split('?')[0]!)), view.id).toBe(true);
  });
  it('contains every route/state/viewport cell exactly once', () => {
    const count = Object.values(required).reduce((sum, states) => sum + states.split(' ').length * 2, 0);
    expect(studentAccessibilityCells).toHaveLength(count);
    expect(count).toBe(158);
    expect(() => assertStudentAccessibilityCoverage(studentAccessibilityCells)).not.toThrow();
  });
  it.each(studentAccessibilityCells.map((cell, index) => [`${cell.view.id}:${cell.state}:${cell.viewport.width}`, index] as const))('rejects missing cell %s', (_name, index) => {
    expect(() => assertStudentAccessibilityCoverage(studentAccessibilityCells.filter((_, candidate) => candidate !== index))).toThrow('Missing');
  });
  it('rejects empty, duplicate and substituted coverage', () => {
    expect(() => assertStudentAccessibilityCoverage([])).toThrow('Missing');
    expect(() => assertStudentAccessibilityCoverage([...studentAccessibilityCells, studentAccessibilityCells[0]!])).toThrow('Duplicate');
    expect(() => assertStudentAccessibilityCoverage(studentAccessibilityCells.map((cell, i) => i ? cell : { ...cell, view: { id: 'unimplemented' } }))).toThrow('Missing');
  });
});
