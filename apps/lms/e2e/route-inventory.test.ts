import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LMS_ROUTE_INVENTORY, routeOfPage } from './route-inventory';

const appRoot = join(__dirname, '..');
function pages(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? pages(path) : entry.name === 'page.tsx' ? [relative(appRoot, path)] : [];
  });
}

describe('LMS route inventory (09-02, QA-02)', () => {
  it('registers only the audit page with its real journey', () => {
    expect(LMS_ROUTE_INVENTORY.filter(entry => entry.route.startsWith('/admin/audit'))).toEqual([expect.objectContaining({ route: '/admin/audit', actor: 'admin', coveredBy: ['admin-audit.spec.ts'], mode: 'journey' })]);
    expect(readFileSync(join(appRoot, 'playwright.config.ts'), 'utf8')).toContain("'**/admin-audit.spec.ts'");
  });
  it('records the audit proof on learner history alongside its owning family journey', () => {
    expect(LMS_ROUTE_INVENTORY.find(entry => entry.route === '/admin/audit')?.additionalCoverage).toEqual(['admin-people-family.spec.ts']);
    expect(LMS_ROUTE_INVENTORY.find(entry => entry.route === '/admin/people/[personId]/history')).toMatchObject({
      actor: 'admin', coveredBy: ['admin-people-family.spec.ts'], additionalCoverage: ['admin-audit.spec.ts'],
    });
  });
  it('registers the Data hub, import and export slice, with active real-backend coverage', () => {
    const entries = LMS_ROUTE_INVENTORY.filter(entry => entry.route.startsWith('/admin/data'));
    expect(entries.map(entry => entry.route)).toEqual(['/admin/data/import/[previewId]', '/admin/data', '/admin/data/export', '/admin/data/import']);
    for (const entry of entries) {
      expect(entry).toMatchObject({ actor: 'admin', mode: 'journey' });
      expect(entry.coveredBy).toEqual(entry.route === '/admin/data/export' ? ['admin-exports.spec.ts'] : entry.route !== '/admin/data' ? ['admin-import-preview.spec.ts', 'admin-import-commit.spec.ts'] : ['admin-import-preview.spec.ts']);
    }
    expect(entries.find(entry => entry.route === '/admin/data/export')?.states).toEqual(expect.arrayContaining(['empty', 'populated', 'partial', 'refused', 'unknown', 'saved', 'invalid']));
    expect(readFileSync(join(appRoot, 'playwright.config.ts'), 'utf8')).toContain("'**/admin-exports.spec.ts'");
    expect(entries.find(entry => entry.route.endsWith('[previewId]'))?.states).toEqual(expect.arrayContaining(['invalid', 'expired', 'refused', 'confirmation', 'stale', 'unknown', 'saved']));
    expect(readFileSync(join(appRoot, 'playwright.config.ts'), 'utf8')).toContain("'**/admin-import-preview.spec.ts'");
    expect(readFileSync(join(appRoot, 'playwright.config.ts'), 'utf8')).toContain("'**/admin-import-commit.spec.ts'");
  });
  it('registers export return-context coverage alongside the owning route specs', () => {
    for (const route of ['/admin/data', '/admin/classes/[classId]']) {
      expect(LMS_ROUTE_INVENTORY.find(entry => entry.route === route)?.additionalCoverage).toEqual(['admin-exports.spec.ts']);
    }
  });
  it('maps all five implemented People pages to the real Admin spec', () => {
    expect(LMS_ROUTE_INVENTORY.filter(entry => entry.route.startsWith('/admin/people')).map(entry => entry.route).sort()).toEqual([
      '/admin/people', '/admin/people/[personId]', '/admin/people/[personId]/edit', '/admin/people/[personId]/family', '/admin/people/[personId]/history']);
    for (const entry of LMS_ROUTE_INVENTORY.filter(entry => entry.route.startsWith('/admin/people'))) {
      expect(entry.actor).toBe('admin'); expect(entry.coveredBy).toEqual(['admin-people-family.spec.ts']);
    }
  });
  it('maps exactly the five Task 1–2 class pages to the real Admin spec', () => {
    expect(LMS_ROUTE_INVENTORY.filter(entry => entry.route.startsWith('/admin/classes')).map(entry => entry.route).sort()).toEqual([
      '/admin/classes', '/admin/classes/[classId]', '/admin/classes/[classId]/edit', '/admin/classes/[classId]/roster', '/admin/classes/new']);
    for (const entry of LMS_ROUTE_INVENTORY.filter(entry => entry.route.startsWith('/admin/classes'))) {
      expect(entry.actor).toBe('admin'); expect(entry.coveredBy).toEqual(['admin-classes.spec.ts']);
    }
  });
  it('maps exactly the Admin timetable and roll correction pages', () => {
    const entries = LMS_ROUTE_INVENTORY.filter(entry => entry.route.startsWith('/admin/timetable'));
    expect(entries.map(entry => entry.route).sort()).toEqual(['/admin/timetable', '/admin/timetable/sessions/[sessionId]/roll']);
    for (const entry of entries) {
      expect(entry).toMatchObject({ actor: 'admin', coveredBy: ['admin-timetable.spec.ts'] });
      expect(entry.states).toEqual(expect.arrayContaining(['populated', 'empty', 'error', 'refused', 'confirmation', 'stale', 'unknown', 'saved']));
    }
    expect(entries.find(entry => entry.route.endsWith('/roll'))?.states).toContain('read-only');
  });
  it('maps only the placement list page to its real Admin spec', () => {
    const entries = LMS_ROUTE_INVENTORY.filter(entry => entry.route.startsWith('/admin/placement'));
    expect(entries.map(entry => entry.route)).toEqual(['/admin/placement']);
    expect(entries[0]).toMatchObject({ actor: 'admin', coveredBy: ['admin-placement.spec.ts'] });
    expect(entries[0]?.states).toContain('read-only');
  });
  it('binds the private exam journey to the placement spec without adding a route', () => {
    expect(LMS_ROUTE_INVENTORY.find(entry => entry.route === '/exam/[token]')?.coveredBy).toContain('admin-placement.spec.ts');
  });
  it('maps route groups and dynamic segments to inventory keys', () => {
    expect(routeOfPage('src/app/(protected)/tests/[testId]/result/page.tsx')).toBe('/tests/[testId]/result');
    expect(routeOfPage('src/app/(public)/enrol/page.tsx')).toBe('/enrol');
    expect(routeOfPage('src/app/page.tsx')).toBe('/');
  });

  it('has exactly one entry for every page.tsx and no entry without a page', () => {
    const found = pages(join(appRoot, 'src/app')).map(routeOfPage).sort();
    const listed = LMS_ROUTE_INVENTORY.map(entry => entry.route).sort();
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed).toEqual(found);
  });

  it('names covering specs that exist and run axe on rendered routes', () => {
    for (const entry of LMS_ROUTE_INVENTORY) {
      expect(entry.coveredBy.length, entry.route).toBeGreaterThan(0);
      for (const spec of [...entry.coveredBy, ...(entry.additionalCoverage ?? [])]) {
        const source = readFileSync(join(appRoot, 'e2e', spec), 'utf8');
        if (entry.kind === 'rendered') expect(source, `${entry.route} → ${spec}`).toContain('AxeBuilder');
      }
      if (entry.kind === 'rendered') expect(entry.states, entry.route).toContain('populated');
    }
  });

  it('runs the full-inventory gate (P14-06) on every rendered route through a covering spec', () => {
    for (const entry of LMS_ROUTE_INVENTORY.filter(row => row.kind === 'rendered')) {
      const gated = [...entry.coveredBy, ...(entry.additionalCoverage ?? [])].some(spec => readFileSync(join(appRoot, 'e2e', spec), 'utf8').includes('inventoryGate('));
      expect(gated, `${entry.route} has no covering spec that calls inventoryGate()`).toBe(true);
    }
    expect(readFileSync(join(appRoot, 'e2e', 'inventory-gate.ts'), 'utf8')).toContain('[320, 375, 768, 1440]');
  });
});
