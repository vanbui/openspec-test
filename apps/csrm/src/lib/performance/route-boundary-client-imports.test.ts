import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * Phase 17.2 (17.2-PLAN-CHECK ruling 22; D-24's triage): a route's `loading.tsx` or `error.tsx` boundary never imports a
 * 'use client' feature module. Such an import makes the boundary its own client entry for that module and its static
 * imports, and Turbopack builds a second chunk group of the same modules beside the page's: `/app/assessments/
 * {documentId}` loaded 11,060 bytes twice (306,806 against its 300,000) because both `assessments` loading boundaries
 * took their skeletons from `released-assessment.tsx`. A boundary renders a server skeleton, or a component module.
 *
 * The boundaries below did so before the ruling and lie outside 17.2-11's scope; each is a candidate for the same fix,
 * carried to the operator. The list only shrinks: a boundary that stops importing its module must leave it. 17.2-12 took
 * the editor's two loading boundaries off it (ruling 26); 18-03 took the review lists' three (18-PLAN-CHECK ruling 14);
 * the other 9, and the six WD-07's transitive walk found, are the operator's backlog, each fixed in the phase that next
 * owns its route.
 */
const knownBoundaryImports: ReadonlyArray<readonly [boundary: string, module: string]> = [
  ['app/(app)/app/alerts/loading.tsx', 'src/features/alerts/alert-list.tsx'],
  ['app/(app)/app/notifications/error.tsx', 'src/features/notifications/notification-page-list.tsx'],
  ['app/(app)/app/notifications/loading.tsx', 'src/features/notifications/notification-page-list.tsx'],
  ['app/(app)/app/questionnaires/loading.tsx', 'src/features/questionnaires/questionnaire-list.tsx'],
  ['app/(app)/app/requests/(my-requests)/loading.tsx', 'src/features/requests/request-table.tsx'],
  ['app/(app)/app/review/requests/[documentId]/loading.tsx', 'src/features/assessments/assessment-detail.tsx'],
  ['app/(app)/app/risks/(register)/loading.tsx', 'src/features/risks/risk-register-loading.tsx'],
  ['app/(app)/app/risks/[documentId]/error.tsx', 'src/features/risks/risk-details-states.tsx'],
  ['app/(app)/app/risks/[documentId]/loading.tsx', 'src/features/risks/risk-details-states.tsx'],
  /*
   * WD-07: the transitive walk found these six, each through a server module the boundary imports, and each older than
   * Phase 17.2 (Phase 11, 19-12 and quick-261018-1al): the reports through report-detail.tsx and assessment-report.tsx,
   * and My requests and the Risk Register through app-shell.tsx's PageHeader, which imports the file store provider. They
   * join the operator's backlog on the same terms; app-shell.tsx loads on every route, so its fix needs its own measures.
   * 21-08 took the report route's loading boundary off it: its skeletons now live in report-detail-skeleton.tsx.
   */
  ['app/(app)/app/assessments/[documentId]/report/loading.tsx', 'src/features/assessments/report-toolbar.tsx'],
  ['app/(app)/app/requests/(my-requests)/loading.tsx', 'src/features/attachments/file-store.tsx'],
  ['app/(app)/app/review/assessments/[documentId]/report/loading.tsx', 'src/features/assessments/report-toolbar.tsx'],
  ['app/(app)/app/risks/(register)/loading.tsx', 'src/features/attachments/file-store.tsx'],
];

/*
 * Phase 18 (18-PLAN-CHECK ruling 14, as the re-check's ruling 1 amends it): every loading or error boundary Phase 18 adds
 * or changes reaches no 'use client' module at all, under any root, directly or through server modules. This holds ruling
 * 14's purpose more strictly than widening the scan's root to `src/components/`, with no new exception: the scan below
 * keeps its `src/features/` root, and WD-07's 16 chains through `app-shell.tsx` and `local-time.tsx` stay in the
 * operator's report. 18-05, 18-17 and 18-19 add their boundaries here.
 */
const PHASE18_SERVER_BOUNDARIES: readonly string[] = [
  // 18-05: the Risks route's boundary renders RiskTableSkeleton, a server module.
  'app/(app)/app/review/assessments/[documentId]/(record)/risks/loading.tsx',
  // 18-19: the risk import route's boundary renders the same RiskTableSkeleton.
  'app/(app)/app/review/assessments/[documentId]/(record)/risks/import/loading.tsx',
  // 18-17: the record's own boundary renders AssessmentRecordSkeleton (risk-table-skeleton.tsx), a server module.
  'app/(app)/app/review/assessments/[documentId]/loading.tsx',
  'app/(app)/app/review/assigned/loading.tsx',
  'app/(app)/app/review/questionnaires/loading.tsx',
  'app/(app)/app/review/requests/loading.tsx',
];

/*
 * Phase 21 (21-10; F-B23; ruling 22's form): every loading boundary Phase 21 adds reaches no 'use client' module at all,
 * as Phase 18's do. knownBoundaryImports gains nothing. 21-10: the figure drill-down's boundary renders
 * ReportDrillDownSkeleton, a server module, never the drill-down's view or its table island.
 */
const PHASE21_SERVER_BOUNDARIES: readonly string[] = [
  'app/(app)/app/reports/[reportKey]/records/loading.tsx',
];

const webRoot = process.cwd();
const display = (path: string) => relative(webRoot, path).split(sep).join('/');

function boundaries(directory: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) found.push(...boundaries(path));
    else if (/^(loading|error)\.tsx?$/.test(name)) found.push(path);
  }
  return found;
}

/* The modules a file imports at run time: `import type` and `export type` are erased, so they never count. */
function runtimeSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const statement = /(?:^|\n)\s*(import|export)\s+(type\s+)?([^;]*?)\s*from\s*['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(statement)) {
    if (match[2]) continue;
    specifiers.push(match[4]!);
  }
  return specifiers;
}

function resolveModule(from: string, specifier: string): string | null {
  const base = specifier.startsWith('@/') ? resolve(webRoot, 'src', specifier.slice(2)) : specifier.startsWith('.') ? resolve(dirname(from), specifier) : null;
  if (!base) return null;
  return [`${base}.tsx`, `${base}.ts`, join(base, 'index.tsx'), join(base, 'index.ts')].find((path) => existsSync(path)) ?? null;
}

/* A module's 'use client' directive, after any leading comments. */
function isClientModule(path: string): boolean {
  return /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*['"]use client['"]/.test(readFileSync(path, 'utf8'));
}

/*
 * WD-07: the first 'use client' modules a file reaches at run time, walking value imports transitively through server
 * modules and stopping at each client module, as zod-client-boundary.test.ts's clientChainsToZodFrom walks. A boundary
 * that imports a server skeleton which imports a client feature module builds the same second chunk group as a direct
 * import, so the walk does not stop at the boundary's own imports.
 */
function firstClientModules(entry: string): string[] {
  const found = new Set<string>();
  const visited = new Set<string>();
  const visit = (file: string): void => {
    if (visited.has(file)) return;
    visited.add(file);
    for (const specifier of runtimeSpecifiers(readFileSync(file, 'utf8'))) {
      const target = resolveModule(file, specifier);
      if (!target) continue;
      if (isClientModule(target)) found.add(target);
      else visit(target);
    }
  };
  visit(entry);
  return [...found];
}

function clientFeatureImports(): Array<readonly [string, string]> {
  const features = resolve(webRoot, 'src', 'features') + sep;
  const pairs: Array<readonly [string, string]> = [];
  for (const boundary of boundaries(resolve(webRoot, 'app'))) {
    for (const target of firstClientModules(boundary)) {
      if (target.startsWith(features)) pairs.push([display(boundary), display(target)]);
    }
  }
  return pairs;
}

describe('route boundaries and client feature modules (17.2-PLAN-CHECK ruling 22)', () => {
  it('finds the boundaries and reads a client directive', () => {
    expect(boundaries(resolve(webRoot, 'app')).map(display)).toContain('app/(app)/app/assessments/[documentId]/loading.tsx');
    expect(isClientModule(resolve(webRoot, 'src/features/assessments/released-assessment.tsx'))).toBe(true);
    expect(runtimeSpecifiers("import type { A } from './a';\nimport { B } from './b';\nexport { C } from './c';")).toEqual(['./b', './c']);
  });

  /* WD-07: the walk passes through server modules and stops at the first client module of each chain. */
  it('walks a boundary’s value imports through server modules to the first client module', () => {
    const register = resolve(webRoot, 'app/(app)/app/risks/(register)/loading.tsx');
    expect(isClientModule(resolve(webRoot, 'src/components/shell/app-shell.tsx'))).toBe(false);
    const reached = firstClientModules(register).map(display);
    /* Two hops: the boundary -> app-shell.tsx (server) -> file-store.tsx (client). */
    expect(reached).toContain('src/features/attachments/file-store.tsx');
    expect(reached).toContain('src/features/risks/risk-register-loading.tsx');
    /* It stops at a client module: the editor's boundary reaches no module behind the client components its skeleton renders. */
    expect(firstClientModules(resolve(webRoot, 'app/(app)/app/review/assessments/[documentId]/loading.tsx')).map(display)).not.toContain('src/features/assessments/assessment-editor.tsx');
  });

  it('keeps every loading and error boundary off client feature modules, apart from the known ones', () => {
    const known = new Set(knownBoundaryImports.map(([boundary, module]) => `${boundary} -> ${module}`));
    const found = clientFeatureImports().map(([boundary, module]) => `${boundary} -> ${module}`);
    expect(found.filter((pair) => !known.has(pair))).toEqual([]);
    /* The list only shrinks: a fixed boundary leaves it. */
    expect([...known].filter((pair) => !found.includes(pair))).toEqual([]);
  });

  it('renders the participant page’s loading boundaries from a server module (the route budget’s fix)', () => {
    for (const boundary of ['app/(app)/app/assessments/loading.tsx', 'app/(app)/app/assessments/[documentId]/loading.tsx']) {
      const source = readFileSync(resolve(webRoot, boundary), 'utf8');
      expect(source).toContain('@/features/assessments/released-assessment-skeleton');
      expect(source).not.toMatch(/from '@\/features\/assessments\/released-assessment'/);
    }
    expect(isClientModule(resolve(webRoot, 'src/features/assessments/released-assessment-skeleton.tsx'))).toBe(false);
  });

  it('reaches no client module at all from any boundary Phase 18 adds or changes (the re-check’s ruling 1)', () => {
    for (const boundary of PHASE18_SERVER_BOUNDARIES) {
      const path = resolve(webRoot, boundary);
      expect(existsSync(path), boundary).toBe(true);
      expect(firstClientModules(path).map(display), boundary).toEqual([]);
    }
  });

  it('reaches no client module at all from any boundary Phase 21 adds, and renders the drill-down’s server skeleton (21-10)', () => {
    for (const boundary of PHASE21_SERVER_BOUNDARIES) {
      const path = resolve(webRoot, boundary);
      expect(existsSync(path), boundary).toBe(true);
      expect(firstClientModules(path).map(display), boundary).toEqual([]);
    }
    for (const [boundary, server, client] of [
      ['app/(app)/app/reports/[reportKey]/records/loading.tsx', '@/features/reports/report-drill-down-skeleton', '@/features/reports/report-drill-down'],
    ] as const) {
      const source = readFileSync(resolve(webRoot, boundary), 'utf8');
      expect(source, boundary).toContain(`'${server}'`);
      expect(source, boundary).not.toContain(`'${client}'`);
    }
    expect(isClientModule(resolve(webRoot, 'src/features/reports/report-drill-down-skeleton.tsx'))).toBe(false);
  });

  it('renders the review lists’ loading boundaries from server modules (18-PLAN-CHECK ruling 14)', () => {
    for (const [boundary, server, client] of [
      ['app/(app)/app/review/assigned/loading.tsx', '@/features/assessments/assessment-list-skeleton', '@/features/assessments/assessment-list'],
      ['app/(app)/app/review/requests/loading.tsx', '@/features/assessments/assessment-list-skeleton', '@/features/assessments/assessment-list'],
      ['app/(app)/app/review/questionnaires/loading.tsx', '@/features/questionnaires/questionnaire-review-list-skeleton', '@/features/questionnaires/questionnaire-review-list'],
    ] as const) {
      const source = readFileSync(resolve(webRoot, boundary), 'utf8');
      expect(source, boundary).toContain(`'${server}'`);
      expect(source, boundary).not.toContain(`'${client}'`);
    }
    for (const server of ['src/features/assessments/assessment-list-skeleton.tsx', 'src/features/questionnaires/questionnaire-review-list-skeleton.tsx']) {
      expect(existsSync(resolve(webRoot, server)), server).toBe(true);
      expect(isClientModule(resolve(webRoot, server)), server).toBe(false);
    }
  });

  it('renders the Risks route’s loading boundary from the server skeleton, never the client grid (18-05)', () => {
    const boundary = 'app/(app)/app/review/assessments/[documentId]/(record)/risks/loading.tsx';
    const source = readFileSync(resolve(webRoot, boundary), 'utf8');
    expect(source).toContain("'@/features/risk-table/risk-table-skeleton'");
    expect(source).not.toMatch(/from '@\/features\/risk-table\/(risk-table|analyst-risk-table)'/);
    expect(isClientModule(resolve(webRoot, 'src/features/risk-table/risk-table-skeleton.tsx'))).toBe(false);
  });

  it('renders the editor routes’ loading boundaries from server modules (17.2-PLAN-CHECK ruling 26)', () => {
    /*
     * 18-17 (F-B21): the record's own boundary fronts the Overview, Risks, Import, the report and the history, so it renders
     * the record-neutral AssessmentRecordSkeleton from the server module risk-table-skeleton.tsx, never the editor.
     */
    const record = readFileSync(resolve(webRoot, 'app/(app)/app/review/assessments/[documentId]/loading.tsx'), 'utf8');
    expect(record).toContain("'@/features/risk-table/risk-table-skeleton'");
    expect(record).toContain('AssessmentRecordSkeleton');
    expect(record).not.toMatch(/from '@\/features\/assessments\/assessment-editor'/);
    expect(isClientModule(resolve(webRoot, 'src/features/risk-table/risk-table-skeleton.tsx'))).toBe(false);
    for (const [boundary, server, client] of [
      ['app/(app)/app/review/assessments/loading.tsx', 'assessment-list-skeleton', 'assessment-list'],
    ] as const) {
      const source = readFileSync(resolve(webRoot, boundary), 'utf8');
      expect(source).toContain(`@/features/assessments/${server}'`);
      expect(source).not.toContain(`@/features/assessments/${client}'`);
      expect(isClientModule(resolve(webRoot, `src/features/assessments/${server}.tsx`))).toBe(false);
    }
  });
});
