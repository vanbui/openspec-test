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
      for (const spec of entry.coveredBy) {
        const source = readFileSync(join(appRoot, 'e2e', spec), 'utf8');
        if (entry.kind === 'rendered') expect(source, `${entry.route} → ${spec}`).toContain('AxeBuilder');
      }
      if (entry.kind === 'rendered') expect(entry.states, entry.route).toContain('populated');
    }
  });

  it('runs the full-inventory gate (P14-06) on every rendered route through a covering spec', () => {
    for (const entry of LMS_ROUTE_INVENTORY.filter(row => row.kind === 'rendered')) {
      const gated = entry.coveredBy.some(spec => readFileSync(join(appRoot, 'e2e', spec), 'utf8').includes('inventoryGate('));
      expect(gated, `${entry.route} has no covering spec that calls inventoryGate()`).toBe(true);
    }
    expect(readFileSync(join(appRoot, 'e2e', 'inventory-gate.ts'), 'utf8')).toContain('[320, 375, 768, 1440]');
  });
});
