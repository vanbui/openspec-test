import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertStudentAccessibilityCoverage, studentAccessibilityCells, studentViews, studentViewports } from '../../../e2e/student-accessibility-matrix';

// Independent requirements prevent the generator and assertion from agreeing on an omitted route/state.
const required = {
  dashboard: 'populated empty refused error', classes: 'populated empty refused error', 'class-detail': 'populated empty refused error',
  homework: 'populated empty refused error', 'homework-detail': 'populated refused error partial', submission: 'populated refused error',
  tests: 'populated empty refused error', 'test-introduction': 'populated refused error', player: 'populated refused error',
  result: 'populated refused error partial', analysis: 'populated refused error partial',
  practice: 'populated empty refused error', 'subject-practice': 'populated empty refused error', progress: 'populated empty refused error partial', mastery: 'populated empty refused error',
  announcement: 'populated refused error', material: 'populated refused error scanned', recording: 'populated empty refused error', 'homework-video': 'populated empty refused error', profile: 'populated empty refused error',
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
        if (entry.isDirectory()) visit(`${directory}/${entry.name}`, `${route}/${entry.name}`);
        else if (entry.name === 'page.tsx') pages.push(route);
      }
    }
    visit(root, '');
    expect(pages.length).toBeGreaterThan(0);
    // Tutor-only pages are outside the Student matrix; their scans live in e2e/tutor-marking.spec.ts and e2e/tutor-tests.spec.ts.
    const tutorPages = ['/marking', '/marking/[submissionId]', '/tests/[testId]/preview', '/tests/[testId]/insights'];
    for (const route of tutorPages) expect(pages, route).toContain(route);
    for (const route of pages.filter(route => !tutorPages.includes(route))) {
      const pattern = new RegExp(`^${route.replace(/\[[^\]]+\]/g, '[^/]+')}$`);
      expect(studentViews.some(view => pattern.test(view.path.split('?')[0]!)), route).toBe(true);
    }
    for (const view of studentViews) expect(pages.some(route => new RegExp(`^${route.replace(/\[[^\]]+\]/g, '[^/]+')}$`).test(view.path.split('?')[0]!)), view.id).toBe(true);
  });
  it('contains every route/state/viewport cell exactly once', () => {
    const count = Object.values(required).reduce((sum, states) => sum + states.split(' ').length * 2, 0);
    expect(studentAccessibilityCells).toHaveLength(count);
    expect(count).toBe(154);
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
