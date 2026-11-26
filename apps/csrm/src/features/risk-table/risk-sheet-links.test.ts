import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { participantRiskCardHref, riskSheetHref } from '@/features/risk-curation/risk-curation-domain';

import { fragmentRisk, landOnCell, risksForwardHref } from './risk-table-arrival';
import { applyRiskTableView, BUILT_IN_VIEWS, viewFromSearchParams, type RiskTableViewRow } from './risk-table-view';

/*
 * 18-17 (ruling 18; F-B23): every link into a risk opens its detail sheet on the Risks route, through riskSheetHref. No
 * shipped module builds a link to a risk card's fragment (`#risk-…`, `riskCardHref(` or `#` before `riskCardId(`) except
 * the helpers' own module and the two that link inside one card or sheet, where the sheet holds the target. The old
 * addresses still land: the Overview's `?risks=` values and a card fragment forward to the Risks route.
 */

const webRoot = process.cwd();
const roots = ['src', 'app'].map((name) => resolve(webRoot, name));
const allowed = new Set([
  'src/features/risk-curation/risk-curation-domain.ts',
  'src/features/assessments/risk-card.tsx',
  'src/features/risk-table/risk-detail-sheet.tsx',
]);
const PRODUCERS: readonly RegExp[] = [/#risk-/, /riskCardHref\(/, /#\$\{\s*riskCardId\(/, /['"`]#['"`]\s*\+\s*riskCardId\(/];

function shippedModules(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      if (entry === 'node_modules' || entry === 'approved-copy' || entry === '__tests__') continue;
      found.push(...shippedModules(path));
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.(test|spec)\.(ts|tsx)$/.test(entry) && !entry.endsWith('.d.ts')) {
      found.push(path);
    }
  }
  return found;
}

describe('every link into a risk opens its sheet (the grep test)', () => {
  it('finds no #risk- link, riskCardHref( or #-prefixed riskCardId( outside the helpers and the card and sheet themselves', () => {
    const modules = roots.flatMap(shippedModules).map((path) => relative(webRoot, path).split(sep).join('/'));
    expect(modules.length).toBeGreaterThan(100);
    expect(modules).toContain('src/features/risk-curation/risk-curation-domain.ts');
    const offenders: string[] = [];
    for (const module of modules) {
      if (allowed.has(module)) continue;
      readFileSync(resolve(webRoot, module), 'utf8').split('\n').forEach((line, index) => {
        if (PRODUCERS.some((pattern) => pattern.test(line))) offenders.push(`${module}:${index + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('catches each producer form the test names', () => {
    const lines = ['href={`#risk-${id}`}', 'href={riskCardHref(id)}', 'const to = `#${riskCardId(id)}`;', "const to = '#' + riskCardId(id);"];
    for (const line of lines) expect(PRODUCERS.some((pattern) => pattern.test(line)), line).toBe(true);
    expect(PRODUCERS.some((pattern) => pattern.test('const id = riskCardId(riskId);'))).toBe(false);
  });
});

describe('riskSheetHref (ruling 18)', () => {
  it('opens a risk by its number on the Risks route, under Withdrawn for a withdrawn risk, with a named part of its card', () => {
    expect(riskSheetHref({ assessmentId: 'a 1', riskNumber: 'RSK-0042', riskId: 'r1' })).toBe('/app/review/assessments/a%201/risks?risk=RSK-0042');
    expect(riskSheetHref({ assessmentId: 'a1', riskNumber: 'RSK-0042', riskId: 'r1', withdrawn: true })).toBe('/app/review/assessments/a1/risks?show=withdrawn&risk=RSK-0042');
    expect(riskSheetHref({ assessmentId: 'a1', riskNumber: 'RSK-0042', riskId: 'r 1', part: '-responses' })).toBe('/app/review/assessments/a1/risks?risk=RSK-0042#risk-r%201-responses');
  });

  it('keeps a participant on their own assessment page, at the risk’s card', () => {
    expect(participantRiskCardHref('a1', 'r 1')).toBe('/app/assessments/a1#risk-r%201');
    expect(participantRiskCardHref('a1', 'r1', '-responses')).toBe('/app/assessments/a1#risk-r1-responses');
  });
});

describe('the old addresses forward to the Risks route (ruling 18)', () => {
  const risks = [
    { documentId: 'r1', riskNumber: 'RSK-1', withdrawal: null },
    { documentId: 'r1-b', riskNumber: 'RSK-2', withdrawal: { at: '2026-11-01T00:00:00.000Z' } },
  ];

  it('reads the risk and the part a card fragment names, and nothing for another fragment or an unknown risk', () => {
    expect(fragmentRisk('risk-r1', risks)).toEqual({ risk: risks[0], part: '' });
    expect(fragmentRisk('risk-r1-responses', risks)).toEqual({ risk: risks[0], part: '-responses' });
    // The longer documentId wins where one is the other's prefix.
    expect(fragmentRisk('risk-r1-b-rewrite', risks)).toEqual({ risk: risks[1], part: '-rewrite' });
    expect(fragmentRisk('risk-r9', risks)).toBeNull();
    expect(fragmentRisk('risk-r12', risks)).toBeNull();
    expect(fragmentRisk('contest-points', risks)).toBeNull();
    expect(fragmentRisk(null, risks)).toBeNull();
  });

  it('forwards the Overview’s fragment to the risk’s sheet, under Withdrawn for a withdrawn risk', () => {
    const forward = (id: string) => {
      const named = fragmentRisk(id, risks);
      return named ? riskSheetHref({ assessmentId: 'a1', riskNumber: named.risk.riskNumber, riskId: named.risk.documentId, part: named.part, withdrawn: named.risk.withdrawal !== null }) : null;
    };
    expect(forward('risk-r1-responses')).toBe('/app/review/assessments/a1/risks?risk=RSK-1#risk-r1-responses');
    expect(forward('risk-r1-b')).toBe('/app/review/assessments/a1/risks?show=withdrawn&risk=RSK-2');
    expect(forward('assessment-details')).toBeNull();
  });

  it('forwards ?risks=withdrawn to Withdrawn and ?risks=awaiting to the active risks awaiting a decision', () => {
    expect(risksForwardHref('a1', 'withdrawn')).toBe('/app/review/assessments/a1/risks?show=withdrawn');
    expect(risksForwardHref('a1', 'active')).toBeNull();
    expect(risksForwardHref('a1', undefined)).toBeNull();
    expect(risksForwardHref('a1', ['awaiting', 'withdrawn'])).toBeNull();
    const awaiting = risksForwardHref('a1', 'awaiting')!;
    expect(awaiting.startsWith('/app/review/assessments/a1/risks?')).toBe(true);
    /* The address reads back as the Standard view under the decision column's two awaiting states, over the active risks. */
    const address = viewFromSearchParams(awaiting.split('?')[1] ?? '', ['riskNumber', 'decision']);
    expect(address.addressed).toBe(true);
    expect(address.show).toBe('active');
    expect(address.filters).toEqual([{ key: 'decision', kind: 'oneOf', value: ['awaiting-owner', 'awaiting-executive'] }]);
    const row = (id: string, tag: string | null): RiskTableViewRow => ({
      id, riskNumber: id, withdrawn: false, people: [],
      values: { decision: tag ? { text: tag, sortKey: tag, tags: [tag] } : { text: null, sortKey: null } },
    } as unknown as RiskTableViewRow);
    const rows = [row('owner', 'awaiting-owner'), row('executive', 'awaiting-executive'), row('decided', 'decided'), row('none', null)];
    const definition = { ...BUILT_IN_VIEWS.standard.definition, filters: address.filters ?? [] };
    expect(applyRiskTableView(rows, { definition, show: 'active' }).map((shown) => shown.id).sort()).toEqual(['executive', 'owner']);
    expect(BUILT_IN_VIEWS.standard.definition.filters).toEqual([]);
  });
});

describe('a card fragment on the Risks route (ruling 18)', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));
  const rows = [{ documentId: 'r1', riskNumber: 'RSK-1' }, { documentId: 'r2', riskNumber: 'RSK-2' }];

  it('opens the named risk’s sheet when the address keeps no risk, and leaves an address that names one alone', () => {
    window.history.replaceState(null, '', '/app/review/assessments/a1/risks#risk-r2-responses');
    const openSheet = vi.fn();
    landOnCell([], rows, { current: null }, null, openSheet);
    expect(openSheet).toHaveBeenCalledExactlyOnceWith('r2');
    openSheet.mockClear();
    landOnCell([['risk', 'RSK-1']], rows, { current: null }, null, openSheet);
    expect(openSheet).not.toHaveBeenCalled();
    window.history.replaceState(null, '', '/app/review/assessments/a1/risks#risk-r9');
    landOnCell([], rows, { current: null }, null, openSheet);
    expect(openSheet).not.toHaveBeenCalled();
  });
});
