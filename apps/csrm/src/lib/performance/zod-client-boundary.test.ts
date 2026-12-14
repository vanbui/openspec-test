import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * Zod stays out of the browser on the key routes that validate nothing there (plan 08-13, D-24).
 * zod's classic API cannot be tree-shaken, so a client module that imports any value from a module
 * which also defines a zod schema downloads the whole library: 64,389 bytes delivered (284,738 raw)
 * on the Phase 8 baseline. The baseline found it on eight of the ten key routes, where each client
 * component needed only a constant, a formatter or a sibling component from such a module.
 *
 * For each route below the walk starts at the files Next renders for it (the page and every layout,
 * template, loading, error and not-found on its path), follows server imports into each
 * 'use client' boundary, and fails if any client module reaches zod through a static import. A
 * type-only import is erased, and a 'use server' module reaches the client as references only, so
 * neither counts. docs/performance/phase-08-baseline.md records the measured effect.
 *
 * The walk stops at a dynamic import(), so the AI assistance modules on the assessment editor route, whose run sheet
 * and source view load their bodies that way, are also walked from their own files (Phase 12 D-36, WR-407, below).
 */

const webRoot = process.cwd();
const appDirectory = resolve(webRoot, 'app');
const display = (path: string) => relative(webRoot, path).split(sep).join('/');

const segmentConventions = ['layout', 'template', 'loading', 'error', 'not-found', 'global-error'];
const moduleExtensions = ['.tsx', '.ts'];

function moduleNamed(directory: string, name: string): string | undefined {
  return moduleExtensions.map((extension) => join(directory, `${name}${extension}`)).find((path) => existsSync(path));
}

/** The files Next renders for the route whose page lives in `routeDirectory` (relative to app/). */
function segmentChain(routeDirectory: string): string[] {
  let directory = resolve(appDirectory, routeDirectory);
  const page = moduleNamed(directory, 'page');
  if (!page) throw new Error(`NO_PAGE:${routeDirectory}`);
  const files = [page];
  for (;;) {
    for (const name of segmentConventions) {
      const file = moduleNamed(directory, name);
      if (file) files.push(file);
    }
    if (directory === appDirectory) return files;
    directory = dirname(directory);
  }
}

/** An application module the specifier names, or undefined for a package. */
function resolveModule(from: string, specifier: string): string | undefined {
  const base = specifier.startsWith('@/')
    ? resolve(webRoot, 'src', specifier.slice(2))
    : specifier.startsWith('.') ? resolve(dirname(from), specifier) : undefined;
  if (!base) return undefined;
  const candidates = [base, ...moduleExtensions.map((extension) => `${base}${extension}`), ...moduleExtensions.map((extension) => join(base, `index${extension}`))];
  const found = candidates.find((path) => existsSync(path) && statSync(path).isFile());
  if (!found) throw new Error(`UNRESOLVED_IMPORT:${specifier} from ${display(from)}`);
  return found;
}

/** The source from its first statement on, so a directive after a leading comment is still seen. */
function fromFirstStatement(source: string): string {
  let rest = source.replace(/^﻿/, '');
  for (;;) {
    rest = rest.trimStart();
    if (rest.startsWith('//')) rest = rest.slice(rest.indexOf('\n') === -1 ? rest.length : rest.indexOf('\n') + 1);
    else if (rest.startsWith('/*')) rest = rest.slice(rest.indexOf('*/') === -1 ? rest.length : rest.indexOf('*/') + 2);
    else return rest;
  }
}

const hasDirective = (source: string, directive: string) => new RegExp(`^(['"])${directive}\\1`).test(fromFirstStatement(source));

// import/export … from '…' and bare import '…', at the start of a statement.
const importPattern = /(?:^|[\n;])\s*(?:import|export)\s+(type\s+)?(?:([^;'"]*?)\s+from\s+)?['"]([^'"]+)['"]/g;

/** The specifiers a module imports as values: `import type` and all-`type` named clauses are erased. */
function valueImports(source: string): string[] {
  return [...source.matchAll(importPattern)].flatMap(([, typeOnly, clause = '', specifier]) => {
    if (typeOnly) return [];
    const named = /^\{([\s\S]*)\}$/.exec(clause.trim());
    const bindings = named?.[1].split(',').map((binding) => binding.trim()).filter(Boolean) ?? [];
    return named && bindings.every((binding) => binding.startsWith('type ')) ? [] : [specifier];
  });
}

// The full API; the instrumentation's lean `zod/v4/core` config import is not it.
const isZod = (specifier: string) => specifier === 'zod' || (specifier.startsWith('zod/') && specifier !== 'zod/v4/core')
  || specifier.startsWith('@hookform/resolvers/zod');

/**
 * Every import chain by which a client module reached from the entry files imports zod. An entry is server code until
 * a 'use client' directive says otherwise, unless `asClient` says the browser may load it whichever side renders it.
 */
function clientChainsToZodFrom(entries: readonly string[], asClient = false): string[] {
  const chains: string[] = [];
  const visited = new Set<string>();
  const visit = (file: string, client: boolean, path: readonly string[]): void => {
    const key = `${client ? 'client' : 'server'}:${file}`;
    if (visited.has(key)) return;
    visited.add(key);
    const source = readFileSync(file, 'utf8');
    if (hasDirective(source, 'use server')) return;
    const inClient = client || hasDirective(source, 'use client');
    const here = [...path, display(file)];
    for (const specifier of valueImports(source)) {
      if (inClient && isZod(specifier)) chains.push([...here, specifier].join(' -> '));
      else if (!isZod(specifier)) {
        const target = resolveModule(file, specifier);
        if (target) visit(target, inClient, here);
      }
    }
  };
  for (const file of entries) visit(file, asClient, []);
  return chains;
}

/** Every import chain by which a client module rendered for the route reaches zod. */
function clientChainsToZod(routeDirectory: string): string[] {
  return clientChainsToZodFrom(segmentChain(routeDirectory));
}

/*
 * Every route under app/(app) whose pages validate nothing in the browser, with the directory of each page
 * (UI-SPEC Notes carried, plan 11-09). It began as the Phase 8 key routes (plan 08-13, D-24) and now lists every
 * route, so no route ships zod to the browser by accident. A route that validates in the browser by design is
 * listed in routesWithClientValidation instead, with why; the coverage test below fails on a route in neither.
 */
const routesWithoutClientValidation = [
  ['/app', '(app)/app'],
  ['/app/requests', '(app)/app/requests/(my-requests)'],
  ['/app/requests/{documentId}', '(app)/app/requests/[documentId]'],
  ['/app/questionnaires', '(app)/app/questionnaires'],
  ['/app/assessments', '(app)/app/assessments'],
  ['/app/assessments/{documentId}', '(app)/app/assessments/[documentId]'],
  // Phase 19 (19-12, D-23): the Requestor's print-ready report; its toolbar is its one new client module.
  ['/app/assessments/{documentId}/report', '(app)/app/assessments/[documentId]/report'],
  // Phase 17.2 (17.2-14; F-W6): the participant history, server-rendered; its islands are history-controls.tsx.
  ['/app/assessments/{documentId}/history', '(app)/app/assessments/[documentId]/history'],
  ['/app/review/assigned', '(app)/app/review/assigned'],
  ['/app/review/requests', '(app)/app/review/requests'],
  // The phase 8 code review found it carried zod through one import (WR-07, R-08-32).
  ['/app/review/requests/{documentId}', '(app)/app/review/requests/[documentId]'],
  ['/app/review/questionnaires', '(app)/app/review/questionnaires'],
  ['/app/review/questionnaires/{documentId}', '(app)/app/review/questionnaires/[documentId]'],
  ['/app/review/assessments', '(app)/app/review/assessments'],
  // 18-17: the Overview moved into the record's route group, with the record's layout (D-06; X-58).
  ['/app/review/assessments/{documentId}', '(app)/app/review/assessments/[documentId]/(record)'],
  // Phase 19 (19-12, D-23): the analyst's print-ready report, once released.
  ['/app/review/assessments/{documentId}/report', '(app)/app/review/assessments/[documentId]/report'],
  // Phase 18 (18-05; D-06, D-27): the analyst's risk table; the grid, its cells and its editors are zod-free client modules.
  ['/app/review/assessments/{documentId}/risks', '(app)/app/review/assessments/[documentId]/(record)/risks'],
  // Phase 18 (18-19; D-23; F-B17): the risk import; the browser checks only a file's extension and size, so its flow is zod-free.
  ['/app/review/assessments/{documentId}/risks/import', '(app)/app/review/assessments/[documentId]/(record)/risks/import'],
  // Phase 17.2 (17.2-14; F-W6): the analyst's history, server-rendered with the same islands.
  ['/app/review/assessments/{documentId}/history', '(app)/app/review/assessments/[documentId]/history'],
  ['/app/risks', '(app)/app/risks/(register)'],
  ['/app/risks/{documentId}', '(app)/app/risks/[documentId]'],
  // Phase 20 (20-18): My risks and treatments; its query is closed by the zod-free domain module.
  ['/app/my-risks', '(app)/app/my-risks/(list)'],
  // Phase 20 (20-16, 20-17): the owner risk page; its forms validate on the server.
  ['/app/my-risks/{documentId}', '(app)/app/my-risks/[documentId]'],
  ['/app/alerts', '(app)/app/alerts'],
  // Phase 19.1 (D-27, D-32; plan 19.1-10): the Notifications page parses its URL on the server; its list is zod-free.
  ['/app/notifications', '(app)/app/notifications'],
  ['/app/reports', '(app)/app/reports/(report-index)'],
  ['/app/reports/risk-exposure', '(app)/app/reports/[reportKey]'],
  // Phase 21 (21-10; X-72): the figure drill-down parses its address on the server; its table island imports types only.
  ['/app/reports/{reportKey}/records', '(app)/app/reports/[reportKey]/records'],
  ['/app/admin/controls', '(app)/app/admin/[collection]'],
  // Phase 22 (22-19; D-12): the change log parses its address with the zod-free domain; its table imports types only.
  ['/app/admin/change-log', '(app)/app/admin/change-log'],
  ['/app/admin/role-holders', '(app)/app/admin/role-holders'],
  // Phase 22 (22-20; D-25): the configuration index and setting pages; the forms check on blur with the zod-free domain.
  ['/app/admin/configuration', '(app)/app/admin/configuration'],
  ['/app/admin/configuration/{settingKey}', '(app)/app/admin/configuration/[settingKey]'],
  // Phase 22 (22-21; D-19): divisions and business units; the editor checks a name with the zod-free domain.
  ['/app/admin/divisions', '(app)/app/admin/divisions'],
  // Phase 22 (22-23; D-20): shared views; the table island reads the zod-free domain and its Server Actions.
  ['/app/admin/shared-views', '(app)/app/admin/shared-views'],
] as const;

/*
 * The routes whose pages validate input in the browser by design, so zod is expected there: each renders a form
 * that checks its fields with the shared schema before the Server Action checks them again.
 * - The request form, to create a request and to edit a draft (request-form.tsx).
 * - The administration form, to create a record and to edit one (administration-form.tsx).
 * - The CSV import, which checks a file's rows before it sends them (csv-import-flow.tsx).
 * - The questionnaire a Requestor answers (questionnaire-renderer.tsx), proved below.
 */
const routesWithClientValidation = [
  '(app)/app/requests/new',
  '(app)/app/requests/[documentId]/edit',
  '(app)/app/admin/[collection]/new',
  '(app)/app/admin/[collection]/[documentId]',
  '(app)/app/admin/[collection]/import',
  '(app)/app/questionnaires/[documentId]',
] as const;

/** Every directory under app/(app) holding a page, relative to app/. */
function appRouteDirectories(): string[] {
  const directories: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(directory, entry.name));
    }
    if (moduleNamed(directory, 'page')) directories.push(relative(appDirectory, directory).split(sep).join('/'));
  };
  walk(resolve(appDirectory, '(app)'));
  return directories.sort();
}

describe('zod in the browser', () => {
  it('guards every route under app/(app): each is listed, or documented as validating in the browser', () => {
    const classified = [...routesWithoutClientValidation.map(([, directory]) => directory), ...routesWithClientValidation].sort();
    expect(classified).toEqual(appRouteDirectories());
  });

  it.each(routesWithoutClientValidation)('%s downloads no zod: no client module it renders imports it', (_route, directory) => {
    expect(clientChainsToZod(directory)).toEqual([]);
  });

  it('is found on the one key route that validates in the browser: the questionnaire a Requestor answers', () => {
    expect(clientChainsToZod('(app)/app/questionnaires/[documentId]')).toEqual(
      expect.arrayContaining([expect.stringMatching(/questionnaire-renderer\.tsx -> (zod|@hookform\/resolvers\/zod)$/)]),
    );
  });
});

/*
 * The AI assistance modules on the assessment editor route (Phase 12 D-36, WR-407). The route's own budget is now
 * 460,000 bytes (docs/performance/phase-08-baseline.md), so it would no longer catch the regressions D-36 guards
 * against: zod reaching the editor's AI code, or a body that loads on demand joining the first load. These checks do.
 *
 * The modules that import zod are listed, each with why the browser never loads it, in the manner of the parser-free
 * inventory (features/parser-free-modules.ts): an unlisted module that imports zod fails, and so does a listed one
 * that no longer does. Any other module may reach the browser, whichever side renders it, so none of them may reach zod
 * through a static import chain. The route walk above stops at a dynamic import(), so this walk is what keeps the run
 * sheet's and the source view's lazily loaded bodies zod-free.
 */
type AiZodModule = {
  readonly modulePath: string;
  readonly boundary: 'server-action' | 'server-only' | 'server-schema';
  readonly reason: string;
};

const aiAssistanceZodModules: readonly AiZodModule[] = [
  {
    modulePath: 'ai-assistance-actions.ts',
    boundary: 'server-action',
    reason: "A 'use server' module: the browser holds references to its actions, never their code.",
  },
  {
    modulePath: 'ai-assistance-schema.ts',
    boundary: 'server-schema',
    reason: 'The AI run and decision parsers: only the Server Action and the service import its values; components import its types.',
  },
  {
    modulePath: 'ai-assistance-service.ts',
    boundary: 'server-only',
    reason: "It starts with import 'server-only', so a build that pulls it into the browser fails.",
  },
  {
    modulePath: 'ai-generation-facts-schema.ts',
    boundary: 'server-schema',
    reason: 'The generation facts and AI-inputs signal parsers: only the assessment, questionnaire and request schemas import it, and the route walks above keep them out of the browser.',
  },
];

const aiAssistanceDirectory = resolve(webRoot, 'src', 'features', 'ai-assistance');
const aiAssistanceModules = readdirSync(aiAssistanceDirectory).filter((name) => /\.tsx?$/.test(name) && !/\.(test|spec)\./.test(name)).sort();
const aiSource = (name: string) => readFileSync(join(aiAssistanceDirectory, name), 'utf8');

/** Every module under the directory, its tests and declarations excepted. */
function sourceModules(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceModules(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') && !/\.(test|spec)\./.test(entry.name) ? [path] : [];
  });
}

/* The two bodies D-36 loads on demand, and the module that loads each; their frames load with the route (WR-307). */
const lazyBodies = [
  { body: 'ai-run-sheet', loader: 'ai-run-sheet-trigger.tsx' },
  { body: 'ai-source-popover', loader: 'ai-citations.tsx' },
] as const;

describe('the AI assistance modules on the editor route (D-36, WR-407)', () => {
  it('lists every AI assistance module that imports zod, each with why the browser never loads it', () => {
    const importingZod = aiAssistanceModules.filter((name) => valueImports(aiSource(name)).some((specifier) => isZod(specifier)));
    expect(importingZod).toEqual(aiAssistanceZodModules.map((module) => module.modulePath).sort());
    for (const module of aiAssistanceZodModules) expect(module.reason, module.modulePath).not.toBe('');
  });

  it('keeps each listed module where its reason puts it', () => {
    for (const { boundary, modulePath } of aiAssistanceZodModules) {
      const source = aiSource(modulePath);
      expect(hasDirective(source, 'use client'), modulePath).toBe(false);
      if (boundary === 'server-action') expect(hasDirective(source, 'use server'), modulePath).toBe(true);
      if (boundary === 'server-only') expect(fromFirstStatement(source), modulePath).toMatch(/^import\s+(['"])server-only\1/);
    }
  });

  it('reaches no zod from any other AI assistance module, whichever side renders it, the lazily loaded bodies included', () => {
    const listed = new Set(aiAssistanceZodModules.map((module) => module.modulePath));
    const entries = aiAssistanceModules.filter((name) => !listed.has(name)).map((name) => join(aiAssistanceDirectory, name));
    expect(entries.map(display)).toEqual(expect.arrayContaining(lazyBodies.map(({ body }) => `src/features/ai-assistance/${body}.tsx`)));
    expect(clientChainsToZodFrom(entries, true)).toEqual([]);
  });

  it.each(lazyBodies)('loads $body only through import(), so the editor’s first load never carries it', ({ body, loader }) => {
    expect(aiSource(loader)).toContain(`import('./${body}')`);
    const namesBody = new RegExp(`(^|/)${body}(\\.tsx)?$`);
    const staticImporters = [resolve(webRoot, 'app'), resolve(webRoot, 'src')].flatMap(sourceModules)
      .filter((file) => valueImports(readFileSync(file, 'utf8')).some((specifier) => namesBody.test(specifier)))
      .map(display);
    expect(staticImporters).toEqual([]);
  });
});

/*
 * The assign picker (13-UI-SPEC §6; Phase 13 WR-503). The analyst request page's assignment block loads it with
 * import(), where the route walk above stops, so it is walked here as a client entry: anything it reaches, through any
 * name, is downloaded when an analyst opens it. It may be loaded no other way, so the request page's first load never
 * carries it.
 */
describe('the lazily loaded assign picker (WR-503)', () => {
  const picker = resolve(webRoot, 'src/features/request-assignment/assign-picker.tsx');

  it('reaches no zod through any static import chain, whichever side renders it', () => {
    expect(clientChainsToZodFrom([picker], true)).toEqual([]);
  });

  it('is loaded only through import() from the assignment block', () => {
    expect(readFileSync(resolve(webRoot, 'src/features/request-assignment/assignment-block.tsx'), 'utf8')).toContain("import('./assign-picker')");
    const staticImporters = [resolve(webRoot, 'app'), resolve(webRoot, 'src')].flatMap(sourceModules)
      .filter((file) => valueImports(readFileSync(file, 'utf8')).some((specifier) => /(^|\/)assign-picker(\.tsx)?$/.test(specifier)))
      .map(display);
    expect(staticImporters).toEqual([]);
  });
});

/*
 * The attachments feature (Phase 14; IN-604). These replace the feature tests' source greps, which a multi-line import,
 * a re-export or an `import type` could pass or fail by accident: each claim is read from the module graph the walks
 * above use. The AI control and the text preview are client modules; the files variant of the context failure renders
 * on either side, so it carries no directive. None of them, nor the file store the shell loads on every route, reaches
 * zod through any static import chain. The preview sheet loads only through import(), where the route walks stop, so it
 * is walked as a client entry here and has no static importer. And the store reaches the queue's plain model only, never
 * the feature's words, its checks or the refusal copy they read, so the shell's first load on every route stays lean.
 */
describe('the attachments feature’s client modules (Phase 14; IN-604)', () => {
  const attachmentsDirectory = resolve(webRoot, 'src', 'features', 'attachments');
  const attachmentModule = (name: string) => join(attachmentsDirectory, name);
  const attachmentSource = (name: string) => readFileSync(attachmentModule(name), 'utf8');

  /** Every application module the entry reaches through static value imports; a 'use server' module's code stays on the server. */
  function valueImportClosure(entry: string): string[] {
    const reached = new Set<string>();
    const visit = (file: string): void => {
      if (reached.has(file)) return;
      reached.add(file);
      const source = readFileSync(file, 'utf8');
      if (hasDirective(source, 'use server')) return;
      for (const specifier of valueImports(source)) {
        const target = resolveModule(file, specifier);
        if (target) visit(target);
      }
    };
    visit(entry);
    return [...reached].map(display).sort();
  }

  it.each(['file-ai-control.tsx', 'file-text-sheet.tsx'])('%s is a client module', (name) => {
    expect(hasDirective(attachmentSource(name), 'use client')).toBe(true);
  });

  it('renders the files variant of the context failure on either side: it carries no directive', () => {
    expect(hasDirective(attachmentSource('context-too-large-files.tsx'), 'use client')).toBe(false);
    expect(hasDirective(attachmentSource('context-too-large-files.tsx'), 'use server')).toBe(false);
  });

  it('reaches no zod from the AI control, the text preview, the context failure or the file store, whichever side renders them', () => {
    const entries = ['file-ai-control.tsx', 'file-text-sheet.tsx', 'context-too-large-files.tsx', 'file-store.tsx'].map(attachmentModule);
    expect(clientChainsToZodFrom(entries, true)).toEqual([]);
  });

  it('loads the text preview only through import() from the AI control, so no request page’s first load carries it', () => {
    expect(attachmentSource('file-ai-control.tsx')).toContain("import('./file-text-sheet')");
    const staticImporters = [resolve(webRoot, 'app'), resolve(webRoot, 'src')].flatMap(sourceModules)
      .filter((file) => valueImports(readFileSync(file, 'utf8')).some((specifier) => /(^|\/)file-text-sheet(\.tsx)?$/.test(specifier)))
      .map(display);
    expect(staticImporters).toEqual([]);
  });

  it('keeps the shell’s file store to the queue’s plain model: never the attachments domain or the refusal copy', () => {
    const reached = valueImportClosure(attachmentModule('file-store.tsx'));
    expect(reached).toContain('src/features/attachments/upload-queue-model.ts');
    expect(reached).not.toContain('src/features/attachments/attachments-domain.ts');
    expect(reached).not.toContain('src/lib/api/refusal-copy.ts');
    expect(valueImports(attachmentSource('upload-queue-model.ts'))).toEqual([]);
  });
});

/*
 * Phase 16's risk curation client modules (16-UI-SPEC §6, §8; D-48; plan 16-12). The card actions, the withdraw form and
 * its hook, the withdrawn card and the history pill and frame load with the assessment editor; the history sheet's body
 * loads only through import() from its trigger, where the route walks stop, so it is walked as a client entry here. None
 * reaches zod through any static import chain, and none of the modules that load with the page reaches family R's
 * refusal copy, which only the lazily loaded history sheet reads.
 */
describe('the risk curation client modules (Phase 16; D-48)', () => {
  const curationDirectory = resolve(webRoot, 'src', 'features', 'risk-curation');
  const curationModule = (name: string) => join(curationDirectory, name);
  const firstLoad = ['risk-card-actions.tsx', 'withdraw-risk-form.tsx', 'use-risk-withdrawal.ts', 'withdrawn-risk-card.tsx', 'risk-history-trigger.tsx', 'risk-history-frame.tsx'];

  /** Every application module the entry reaches through static value imports; a 'use server' module's code stays on the server. */
  function valueImportClosure(entry: string): string[] {
    const reached = new Set<string>();
    const visit = (file: string): void => {
      if (reached.has(file)) return;
      reached.add(file);
      const source = readFileSync(file, 'utf8');
      if (hasDirective(source, 'use server')) return;
      for (const specifier of valueImports(source)) {
        const target = resolveModule(file, specifier);
        if (target) visit(target);
      }
    };
    visit(entry);
    return [...reached].map(display).sort();
  }

  it('reaches no zod from any of them, the lazily loaded history sheet included', () => {
    expect(clientChainsToZodFrom([...firstLoad, 'risk-history-sheet.tsx'].map(curationModule), true)).toEqual([]);
  });

  it('loads the history sheet only through import() from its trigger', () => {
    expect(readFileSync(curationModule('risk-history-trigger.tsx'), 'utf8')).toContain("import('./risk-history-sheet')");
    const staticImporters = [resolve(webRoot, 'app'), resolve(webRoot, 'src')].flatMap(sourceModules)
      .filter((file) => valueImports(readFileSync(file, 'utf8')).some((specifier) => /(^|\/)risk-history-sheet(\.tsx)?$/.test(specifier)))
      .map(display);
    expect(staticImporters).toEqual([]);
  });

  it.each(firstLoad)('%s reaches no refusal copy module', (name) => {
    const reached = valueImportClosure(curationModule(name));
    expect(reached).not.toContain('src/features/risk-curation/risk-curation-refusal-copy.ts');
    expect(reached).not.toContain('src/lib/api/refusal-copy.ts');
  });
});

/*
 * Plan 16-13's AI proposals and rewrite modules (16-UI-SPEC §2 to §5; D-48). The section's loader, the rewrite control,
 * the signal's Suggest more risks and the job hand-off load with the assessment editor; the section's body loads only
 * through next/dynamic from its loader, and the rewrite form's body only through next/dynamic from the control, where the
 * route walks stop, so they are walked as client entries here with the cards, the AI rewrite and the decisions hook that
 * they reach. None reaches zod, and none of the first-load modules reaches a refusal copy module.
 */
describe('the AI proposals and rewrite client modules (Phase 16 plan 16-13; D-48)', () => {
  const curationDirectory = resolve(webRoot, 'src', 'features', 'risk-curation');
  const curationModule = (name: string) => join(curationDirectory, name);
  const firstLoad = ['ai-proposals-section-loader.tsx', 'rewrite-form.tsx', 'suggest-more-risks-button.tsx', 'risk-proposal-job-handoff.ts'];
  const onDemand = ['ai-proposals-section-client.tsx', 'proposed-risk-card.tsx', 'rewrite-form-body.tsx', 'risk-rewrite.tsx', 'risk-proposal-job.tsx', 'use-risk-proposal-decisions.ts'];

  function valueImportClosure(entry: string): string[] {
    const reached = new Set<string>();
    const visit = (file: string): void => {
      if (reached.has(file)) return;
      reached.add(file);
      const source = readFileSync(file, 'utf8');
      if (hasDirective(source, 'use server')) return;
      for (const specifier of valueImports(source)) {
        const target = resolveModule(file, specifier);
        if (target) visit(target);
      }
    };
    visit(entry);
    return [...reached].map(display).sort();
  }

  it('reaches no zod from any of them, the on-demand bodies included', () => {
    expect(clientChainsToZodFrom([...firstLoad, ...onDemand].map(curationModule), true)).toEqual([]);
  });

  it.each([
    ['ai-proposals-section-client', 'ai-proposals-section-loader.tsx'],
    ['rewrite-form-body', 'rewrite-form.tsx'],
  ])('loads %s only through import() from %s', (body, loader) => {
    expect(readFileSync(curationModule(loader), 'utf8')).toContain(`import('./${body}')`);
    const staticImporters = [resolve(webRoot, 'app'), resolve(webRoot, 'src')].flatMap(sourceModules)
      .filter((file) => valueImports(readFileSync(file, 'utf8')).some((specifier) => new RegExp(`(^|/)${body}(\.tsx)?$`).test(specifier)))
      .map(display);
    expect(staticImporters).toEqual([]);
  });

  /*
   * 16-15: next/dynamic gives a body a Suspense boundary of its own only when it has `loading` (or ssr: false). A body
   * first rendered after an interaction without one suspends the page's boundary, hiding the whole editor behind its
   * skeleton and losing the scroll position, which left the rewrite popover anchored to nothing.
   */
  it.each([
    ['rewrite-form-body', resolve(curationDirectory, 'rewrite-form.tsx')],
    ['risk-rewrite', resolve(webRoot, 'src', 'features', 'assessments', 'risk-card.tsx')],
  ])('gives %s a Suspense boundary of its own (a loading option)', (body, loader) => {
    const source = readFileSync(loader, 'utf8');
    const start = source.indexOf(`/${body}')`);
    expect(start, `${body} is loaded through import()`).toBeGreaterThan(-1);
    const call = source.slice(source.lastIndexOf('dynamic', start), source.indexOf('\n});', start) + 4);
    expect(call).toContain('loading:');
  });

  it.each(firstLoad)('%s reaches no refusal copy module', (name) => {
    const reached = valueImportClosure(curationModule(name));
    expect(reached).not.toContain('src/features/risk-curation/risk-curation-refusal-copy.ts');
    expect(reached).not.toContain('src/lib/api/refusal-copy.ts');
  });
});

/*
 * Phase 19.1's notification centre (D-32; UI-SPEC §4.6; pilot ruling 2026-10-18, C-B5). The header control and the
 * bell's count load on every route, so they ship only themselves: neither reaches zod, the Popover or Sheet primitives,
 * the panel, the item or any refusal copy module through a static value import. The frame and the panel load only
 * through import() from the trigger, with a loading option so the body has a Suspense boundary of its own, and the panel
 * module, walked as a client entry here because the route walks stop at import(), reaches no zod either.
 */
/*
 * Phase 17.2 (17.2-10; D-24, D-25; F-W6): the contest wording modules. Every contest surface, client components among
 * them, reads its words from contest-domain.ts, and the editor’s marker from contest-marker-text.ts alone (the editor
 * budget rule), so each is walked here as a client entry, whichever side renders it, and reaches no zod. The contest
 * parsers stay in contest-schema.ts, which only the server-only service and the Server Actions load.
 */
describe('the contest wording modules (Phase 17.2; D-24, D-25, F-W6)', () => {
  const wordingModules = ['src/features/contest-points/contest-domain.ts', 'src/features/contest-points/contest-marker-text.ts'];

  it.each(wordingModules)('%s reaches no zod when the browser loads it', (path) => {
    expect(clientChainsToZodFrom([resolve(webRoot, path)], true)).toEqual([]);
  });

  /* Phase 17.2 (17.2-14; F-W6): the history's wording module and its client islands, whichever side renders them. */
  it.each(['src/features/assessment-history/history-domain.ts', 'src/features/assessment-history/history-controls.tsx'])('%s reaches no zod when the browser loads it', (path) => {
    expect(clientChainsToZodFrom([resolve(webRoot, path)], true)).toEqual([]);
  });

  it('keeps the marker text to the shared English helpers, so the editor’s marker loads nothing else', () => {
    expect(valueImports(readFileSync(resolve(webRoot, 'src/features/contest-points/contest-marker-text.ts'), 'utf8'))).toEqual(['@/lib/copy/english']);
  });
});

describe('the notification centre’s first load (Phase 19.1; D-32, C-B5)', () => {
  const firstLoad = ['src/components/shell/notification-trigger.tsx', 'src/features/notifications/notification-count.tsx'];
  const onDemandOnly = [
    'src/components/ui/popover.tsx',
    'src/components/ui/sheet.tsx',
    'src/features/notifications/notification-panel.tsx',
    'src/features/notifications/notification-item.tsx',
    'src/features/notifications/notification-refusal-copy.ts',
    'src/lib/api/refusal-copy.ts',
  ];
  const trigger = resolve(webRoot, firstLoad[0]);

  /** Every application module the entry reaches through static value imports; a 'use server' module's code stays on the server. */
  function valueImportClosure(entry: string): string[] {
    const reached = new Set<string>();
    const visit = (file: string): void => {
      if (reached.has(file)) return;
      reached.add(file);
      const source = readFileSync(file, 'utf8');
      if (hasDirective(source, 'use server')) return;
      for (const specifier of valueImports(source)) {
        const target = resolveModule(file, specifier);
        if (target) visit(target);
      }
    };
    visit(entry);
    return [...reached].map(display).sort();
  }

  it('reaches no zod from the trigger, the count or the on-demand panel', () => {
    expect(clientChainsToZodFrom(firstLoad.map((path) => resolve(webRoot, path)), true)).toEqual([]);
    expect(clientChainsToZodFrom([resolve(webRoot, 'src/features/notifications/notification-panel.tsx')], true)).toEqual([]);
  });

  it.each(firstLoad)('%s reaches none of the on-demand modules through a static import', (path) => {
    const reached = valueImportClosure(resolve(webRoot, path));
    for (const module of onDemandOnly) expect(reached, module).not.toContain(module);
  });

  it('loads the panel only through import() from the trigger', () => {
    expect(readFileSync(trigger, 'utf8')).toContain("import('@/features/notifications/notification-panel')");
    const staticImporters = [resolve(webRoot, 'app'), resolve(webRoot, 'src')].flatMap(sourceModules)
      .filter((file) => valueImports(readFileSync(file, 'utf8')).some((specifier) => /(^|\/)notification-panel(\.tsx)?$/.test(specifier)))
      .map(display);
    expect(staticImporters).toEqual([]);
  });

  /** The whole call that opens at `start`, up to its balancing parenthesis. */
  function callAt(source: string, start: number): string {
    let depth = 0;
    for (let index = source.indexOf('(', start); index < source.length; index += 1) {
      if (source[index] === '(') depth += 1;
      if (source[index] === ')') depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
    return '';
  }

  it('gives the panel a Suspense boundary of its own (a loading option on its dynamic call)', () => {
    const source = readFileSync(trigger, 'utf8');
    const start = source.indexOf('dynamic(');
    expect(start, 'the trigger calls next/dynamic').toBeGreaterThan(-1);
    const call = callAt(source, start);
    expect(call).toContain("import('@/features/notifications/notification-panel')");
    expect(call).toContain('ssr: false');
    expect(call).toContain('loading:');
  });

  /*
   * UI-08 (node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md): "`dynamic()` can't be used inside of React
   * rendering as it needs to be marked in the top level of the module for preloading to work", and "the `import()` has
   * to be inside the `dynamic()` call". So the trigger makes one call, as a top-level declaration.
   */
  it('creates its one next/dynamic at the top level of the module, with the import inside the call (UI-08)', () => {
    const source = readFileSync(trigger, 'utf8');
    expect([...source.matchAll(/\bdynamic\(/g)], 'one next/dynamic call').toHaveLength(1);
    const declaration = /^const \w+ = dynamic\(/m.exec(source);
    expect(declaration, 'a top-level declaration, not a call made while rendering').not.toBeNull();
    expect(callAt(source, declaration!.index)).toMatch(/^const \w+ = dynamic\(\s*\(\) => import\('@\/features\/notifications\/notification-panel'\)/);
  });
});

/*
 * Phase 17 (17-15; D-72; cross-lane revision, item 3): the response stage's bodies the assessment editor loads with
 * next/dynamic. The route walk stops at a dynamic import(), so each body is walked here as a client entry, as Phases 12,
 * 13 and 16 walk theirs: none reaches zod, none is imported statically by any module of the app, and each loader's
 * dynamic call has a loading option, so a body first rendered after an interaction never suspends the editor's boundary
 * (16-15's rule). 17-16 and 17-17 append their bodies to the same list. Paths are relative to apps/csrm.
 */
describe('the response stage’s lazily loaded bodies (Phase 17; D-72)', () => {
  const responseStageLazyBodies = [
    {
      body: 'src/features/responses/release-for-response-card.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/responses/release-for-response-card',
    },
    {
      body: 'src/features/responses/nomination-sheet.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/responses/nomination-sheet',
    },
    /* 17-16 (§8, §9): a Risk card's `Responses`, and the decision form it loads in turn. */
    {
      body: 'src/features/responses/response-items.tsx',
      loader: 'src/features/assessments/risk-card.tsx',
      specifier: '@/features/responses/response-items',
    },
    {
      body: 'src/features/responses/decision-form.tsx',
      loader: 'src/features/responses/response-items.tsx',
      specifier: './decision-form',
    },
    /* 17-16 (§10.1): Reassess residual risk, from the editor's Risk card and from the AI proposals section. */
    {
      body: 'src/features/risk-curation/residual-reassessment-form.tsx',
      loader: 'src/features/assessments/risk-card.tsx',
      specifier: '@/features/risk-curation/residual-reassessment-form',
    },
    {
      body: 'src/features/risk-curation/residual-reassessment-form.tsx',
      loader: 'src/features/risk-curation/ai-proposals-section-client.tsx',
      specifier: './residual-reassessment-form',
    },
    /* 17-17 (§6.1, §7; D-72): `Your response` and a Risk's `Responses`, from the participant page's view. */
    {
      body: 'src/features/responses/response-form.tsx',
      loader: 'src/features/assessments/released-assessment.tsx',
      specifier: '@/features/responses/response-form',
    },
    {
      body: 'src/features/responses/response-items.tsx',
      loader: 'src/features/assessments/released-assessment.tsx',
      specifier: '@/features/responses/response-items',
    },
    /* 17-17 (§5.3; D-37): `Your response` for an analyst who takes part, from the editor. */
    {
      body: 'src/features/responses/response-form.tsx',
      loader: 'src/features/assessments/risk-card.tsx',
      specifier: '@/features/responses/response-form',
    },
    /* Phase 17.1 (17.1-13; 17.1-UI-SPEC §2.1; D-65; X6): the Review and submit panel, from the editor. */
    {
      body: 'src/features/review/review-panel.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/review/review-panel',
    },
    /* 17.1-13 (§2.3, §3): the peer approver's section, from the editor, and the colleague picker, from the panel. */
    {
      body: 'src/features/review/peer-approval.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/review/peer-approval',
    },
    {
      body: 'src/features/review/peer-approval.tsx',
      loader: 'src/features/review/review-panel.tsx',
      specifier: './peer-approval',
    },
    /* Phase 17.1 (17.1-14; 17.1-UI-SPEC §5; D-65; X6): the acceptance round panel, from the editor, while a round is open. */
    {
      body: 'src/features/acceptance/acceptance-round-panel.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/acceptance/acceptance-round-panel',
    },
    /* 17.1-14 (17.1-UI-SPEC §4; D-65): the executive approver sheet, from the editor, when the analyst opens it. */
    {
      body: 'src/features/acceptance/executive-approver-sheet.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/acceptance/executive-approver-sheet',
    },
    /*
     * 17.1-14 (ruling 30; D-65): the editor's code that renders only in some states loads on demand: each risk's in-round
     * Decision group, between-rounds outlook and released exemption, and the Risk form's Executive approver field, from
     * the Risk form; the approver coverage and its action, from Participants.
     */
    {
      body: 'src/features/acceptance/risk-acceptance-parts.tsx',
      loader: 'src/features/assessments/risk-editor.tsx',
      specifier: '@/features/acceptance/risk-acceptance-parts',
    },
    {
      body: 'src/features/acceptance/executive-approver-field.tsx',
      loader: 'src/features/assessments/risk-editor.tsx',
      specifier: '@/features/acceptance/executive-approver-field',
    },
    {
      body: 'src/features/acceptance/approver-coverage.tsx',
      loader: 'src/features/responses/participants-section.tsx',
      specifier: '@/features/acceptance/approver-coverage',
    },
    /*
     * Phase 17.1 (17.1-15; 17.1-UI-SPEC §7; D-65; X6): the decider's area and the record bar, from the participant page's
     * view. This is the second module named decision-form.tsx (I5): it is always named by its full path, and Phase 17's
     * src/features/responses/decision-form.tsx keeps its own `./decision-form` from response-items.tsx.
     */
    {
      body: 'src/features/acceptance/decision-form.tsx',
      loader: 'src/features/assessments/released-assessment.tsx',
      specifier: '@/features/acceptance/decision-form',
    },
    {
      body: 'src/features/acceptance/record-bar.tsx',
      loader: 'src/features/assessments/released-assessment.tsx',
      specifier: '@/features/acceptance/record-bar',
    },
    /*
     * 17.1-15 Task 4 (17.1-UI-SPEC §5.4, §6.3; decision 11; ruling 30): the participant round panel from the participant
     * page, and, for an analyst named on a risk, the decision area, the record bar and the same panel from the editor.
     */
    {
      body: 'src/features/acceptance/acceptance-round-panel.tsx',
      loader: 'src/features/assessments/released-assessment.tsx',
      specifier: '@/features/acceptance/acceptance-round-panel',
    },
    {
      body: 'src/features/acceptance/decision-form.tsx',
      loader: 'src/features/assessments/risk-card.tsx',
      specifier: '@/features/acceptance/decision-form',
    },
    {
      body: 'src/features/acceptance/record-bar.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/acceptance/record-bar',
    },
    /* Phase 17.2 (17.2-11; F-W6): the contest points panel from the participant page, and the point sheet from the panel. */
    {
      body: 'src/features/contest-points/contest-points-panel.tsx',
      loader: 'src/features/assessments/released-assessment.tsx',
      specifier: '@/features/contest-points/contest-points-panel',
    },
    {
      body: 'src/features/contest-points/contest-point-sheet.tsx',
      loader: 'src/features/contest-points/contest-points-panel.tsx',
      specifier: './contest-point-sheet',
    },
    /* Phase 17.2 (17.2-11; the editor budget rule): the contest points panel from the editor, on demand. */
    {
      body: 'src/features/contest-points/contest-points-panel.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/contest-points/contest-points-panel',
    },
    /* Phase 17.2 (17.2-12; D-25; F-W6): the raise form, on demand, from each place that opens it. */
    {
      body: 'src/features/contest-points/raise-contest-point.tsx',
      loader: 'src/features/assessments/released-assessment.tsx',
      specifier: '@/features/contest-points/raise-contest-point',
    },
    {
      body: 'src/features/contest-points/raise-contest-point.tsx',
      loader: 'src/features/contest-points/contest-points-panel.tsx',
      specifier: './raise-contest-point',
    },
    {
      body: 'src/features/contest-points/raise-contest-point.tsx',
      loader: 'src/features/acceptance/decision-form.tsx',
      specifier: '@/features/contest-points/raise-contest-point',
    },
    {
      body: 'src/features/contest-points/raise-contest-point.tsx',
      loader: 'src/features/assessments/assessment-editor.tsx',
      specifier: '@/features/contest-points/raise-contest-point',
    },
    /* Phase 17.2 (17.2-13; F-B11; ruling 33): the one decision comparison body, from the trail, the outlook and decide again. */
    {
      body: 'src/features/acceptance/decision-comparison.tsx',
      loader: 'src/features/acceptance/decision-record.tsx',
      specifier: './decision-comparison',
    },
    {
      body: 'src/features/acceptance/decision-comparison.tsx',
      loader: 'src/features/acceptance/risk-acceptance-parts.tsx',
      specifier: './decision-comparison',
    },
    {
      body: 'src/features/acceptance/decision-comparison.tsx',
      loader: 'src/features/acceptance/decision-form.tsx',
      specifier: './decision-comparison',
    },
    /* 17.2-13 (ruling 33): the send-back confirmation and the returned round's body, from the round panel. */
    {
      body: 'src/features/contest-points/send-back-dialog.tsx',
      loader: 'src/features/acceptance/acceptance-round-panel.tsx',
      specifier: '@/features/contest-points/send-back-dialog',
    },
    {
      body: 'src/features/acceptance/returned-round.tsx',
      loader: 'src/features/acceptance/acceptance-round-panel.tsx',
      specifier: './returned-round',
    },
  ] as const;

  /** The whole call that opens at `start`, up to its balancing parenthesis. */
  function balancedCall(source: string, start: number): string {
    let depth = 0;
    for (let index = source.indexOf('(', start); index < source.length; index += 1) {
      if (source[index] === '(') depth += 1;
      if (source[index] === ')') depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
    return '';
  }

  it('reaches no zod from any body, each walked as a client entry', () => {
    expect(clientChainsToZodFrom(responseStageLazyBodies.map(({ body }) => resolve(webRoot, body)), true)).toEqual([]);
  });

  /*
   * 17.1-14 (ruling 30): the executive approver naming's work (its Server Action, toasts and Undo) loads with import() on
   * the first apply, so Participants carries only its state; it reaches no zod, and no module imports it statically.
   */
  it('loads the approver naming only through import() from Participants, and reaches no zod from it', () => {
    const body = 'src/features/acceptance/approver-naming.ts';
    expect(clientChainsToZodFrom([resolve(webRoot, body)], true)).toEqual([]);
    expect(readFileSync(resolve(webRoot, 'src/features/responses/participants-section.tsx'), 'utf8')).toContain(`import('@/features/acceptance/approver-naming')`);
    const staticImporters = [resolve(webRoot, 'app'), resolve(webRoot, 'src')].flatMap(sourceModules)
      .filter((file) => valueImports(readFileSync(file, 'utf8')).some((imported) => imported.endsWith('/approver-naming') || imported.endsWith('/approver-naming.ts')))
      .map(display);
    expect(staticImporters).toEqual([]);
  });

  /*
   * 17.1-14 (ruling 30): the editor's first load carries none of the acceptance domain; only its few static lines. Code
   * review WD-07: the whole static import graph from the editor is walked (import() is not followed), so a value import
   * of the domain through any statically loaded module fails here, not only through the editor's own three files.
   */
  it('keeps the acceptance domain out of the editor’s statically loaded modules', () => {
    const chains: string[] = [];
    const visited = new Set<string>();
    const visit = (file: string, path: readonly string[]): void => {
      if (visited.has(file)) return;
      visited.add(file);
      const here = [...path, display(file)];
      if (/[/\\]acceptance-domain[.]tsx?$/.test(file)) {
        chains.push(here.join(' -> '));
        return;
      }
      for (const specifier of valueImports(readFileSync(file, 'utf8'))) {
        const target = resolveModule(file, specifier);
        if (target) visit(target, here);
      }
    };
    visit(resolve(webRoot, 'src/features/assessments/assessment-editor.tsx'), []);
    expect(visited.size).toBeGreaterThan(20);
    expect(visited.has(resolve(webRoot, 'src/features/responses/participants-section.tsx'))).toBe(true);
    expect(chains).toEqual([]);
  });

  /*
   * 17.2-12 (the editor budget rule; F-B11; F-W6): the editor's first load carries the contest marker leaf and its text
   * alone: walking its static value imports (import() not followed) reaches contest-marker.tsx and contest-marker-text.ts,
   * and none of the contest domain, its parser, its service, the comparison or the raise form.
   */
  it('keeps the editor’s first load to the contest marker leaf', () => {
    const visited = new Set<string>();
    const visit = (file: string): void => {
      if (visited.has(file)) return;
      visited.add(file);
      for (const specifier of valueImports(readFileSync(file, 'utf8'))) {
        const target = resolveModule(file, specifier);
        if (target) visit(target);
      }
    };
    visit(resolve(webRoot, 'src/features/assessments/assessment-editor.tsx'));
    const reached = new Set([...visited].map(display));
    expect(reached).toContain('src/features/contest-points/contest-marker.tsx');
    expect(reached).toContain('src/features/contest-points/contest-marker-text.ts');
    for (const module of [
      'src/features/contest-points/contest-domain.ts',
      'src/features/contest-points/contest-schema.ts',
      'src/features/contest-points/contest-service.ts',
      'src/features/ai-assistance/field-comparison.tsx',
      'src/features/ai-assistance/snapshot-comparison-rows.ts',
      'src/features/contest-points/raise-contest-point.tsx',
    ]) expect(reached, module).not.toContain(module);
  });

  /*
   * 17.2-07 (the editor budget rule; 17.1's ruling 30; 17.2-PLAN-CHECK chunk B): the contest badges' five icons live in
   * contest-status-badge.tsx, which only lazily loaded bodies and the participant and history pages import, so the
   * editor's static import graph never reaches it.
   */
  it('keeps the contest status badge out of the editor’s statically loaded modules', () => {
    const chains: string[] = [];
    const visited = new Set<string>();
    const visit = (file: string, path: readonly string[]): void => {
      if (visited.has(file)) return;
      visited.add(file);
      const here = [...path, display(file)];
      if (/[/\\]contest-status-badge[.]tsx?$/.test(file)) {
        chains.push(here.join(' -> '));
        return;
      }
      for (const specifier of valueImports(readFileSync(file, 'utf8'))) {
        const target = resolveModule(file, specifier);
        if (target) visit(target, here);
      }
    };
    visit(resolve(webRoot, 'src/features/assessments/assessment-editor.tsx'), []);
    expect(visited.size).toBeGreaterThan(20);
    expect(visited.has(resolve(webRoot, 'src/components/csrm/status-badge.tsx'))).toBe(true);
    expect(existsSync(resolve(webRoot, 'src/components/csrm/contest-status-badge.tsx'))).toBe(true);
    expect(chains).toEqual([]);
  });

  it.each(responseStageLazyBodies)('loads $body only through import() from its loader', ({ body, loader, specifier }) => {
    expect(readFileSync(resolve(webRoot, loader), 'utf8')).toContain(`import('${specifier}')`);
    const name = body.slice(body.lastIndexOf('/') + 1).replace(/[.]tsx$/, '');
    const namesBody = (imported: string) => imported === specifier || imported.endsWith(`/${name}`) || imported.endsWith(`/${name}.tsx`);
    const staticImporters = [resolve(webRoot, 'app'), resolve(webRoot, 'src')].flatMap(sourceModules)
      .filter((file) => valueImports(readFileSync(file, 'utf8')).some(namesBody))
      .map(display);
    expect(staticImporters).toEqual([]);
  });

  it.each(responseStageLazyBodies)('gives $body a Suspense boundary of its own (a loading option on its dynamic call)', ({ loader, specifier }) => {
    const source = readFileSync(resolve(webRoot, loader), 'utf8');
    const at = source.indexOf(`import('${specifier}')`);
    expect(at, 'the loader names the body through import()').toBeGreaterThan(-1);
    const start = source.lastIndexOf('dynamic(', at);
    expect(start, 'inside a dynamic() call').toBeGreaterThan(-1);
    expect(balancedCall(source, start)).toContain('loading:');
  });
});
