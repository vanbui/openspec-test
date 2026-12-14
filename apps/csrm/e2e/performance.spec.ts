import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { expect, test, type Browser, type Locator, type Page, type Response } from '@playwright/test';

import {
  findBudgetBreaches,
  summariseRouteSamples,
  type Budget,
  type RouteSample,
  type RouteSummary,
} from '../src/lib/testing/performance-metrics';
import { attachCspCollector, expectNoCspViolations } from './helpers/csp';
import { signInAs, type SignInRole } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { expectSettled } from './helpers/settle';

/*
 * The production-build performance baseline (plan 08-13, D-24). For each of the 13 key routes, five
 * samples, each in a fresh browser context at 1440×900, measure against the seeded E2E database:
 * - the first-load JavaScript and CSS: every `/_next/static/` script and stylesheet the browser
 *   downloads that the route's own document references (its HTML tags and the chunks its inline RSC
 *   payload names), both as delivered (the encoded body `sizes()` reports, gzip because `next start`
 *   compresses by default) and as decoded (the body's own length). What the router prefetches for the
 *   links in view once the page has hydrated is another route's code, downloaded on no fixed
 *   schedule: it is recorded apart in the JSON record and never budgeted;
 * - the navigation timings: TTFB (`responseStart`), DOMContentLoaded and load (their event ends);
 * - the largest-contentful-paint candidate buffered at settle time. It is a candidate: the browser
 *   finalises LCP only on the first interaction or when the page is hidden.
 * Each route's samples are summarised by median (src/lib/testing/performance-metrics.ts) and the
 * medians of delivered JavaScript, TTFB and LCP are held to the route's budget.
 *
 * The HTTP cache is disabled through CDP for every sample. The measured navigation follows a sign-in
 * that lands on /app, which has already fetched the shared chunks, and `sizes()` reports zero bytes
 * for a cache hit: with the cache on, the shared chunks would silently drop out of every route's
 * figure. The completeness self-check then proves every `/_next/static/` script and stylesheet in the
 * settled document was downloaded and accounted for, with a non-zero delivered size. The one
 * exception is Next's legacy-browser polyfill file: it is rendered as a `nomodule` script, which a
 * module-capable browser never downloads, so it is neither delivered nor counted.
 *
 * The page leaves Home for about:blank before the measured navigation, so no late request
 * of the sign-in landing is counted. Trace recording is off in this file: its DOM snapshots and
 * screencast run inside the browser being timed.
 *
 * Only the `desktop` project runs this file (it is outside the mobile project's testMatch). The budgets
 * live here and in docs/performance/phase-08-baseline.md, which records their derivation, the
 * measured baseline and how to re-run it. Each run writes its medians and samples to
 * apps/csrm/.tmp/performance/baseline-<project>.json (ignored).
 */

test.use({ trace: 'off' });

const SAMPLES = 5;

/** The research ceilings (08-RESEARCH A8, D-24). A route that needs more gets an override below; these never change. */
const PERFORMANCE_BUDGETS: Budget = { deliveredJsBytes: 300_000, ttfbMs: 500, lcpMs: 2_500 };

type KeyRoute =
  | '/app'
  | '/app/requests'
  | '/app/requests/{documentId}'
  | '/app/questionnaires/{documentId}'
  | '/app/review/assessments/{documentId}'
  | '/app/review/assessments/{documentId}/risks'
  | '/app/review/assessments/{documentId}/risks/import'
  | '/app/assessments/{documentId}'
  | '/app/assessments/{documentId}/history'
  | '/app/risks'
  | '/app/risks?display=heat-map'
  | '/app/risks/{documentId}'
  | '/app/reports'
  | '/app/reports/risk-exposure'
  | '/app/reports/cycle-times'
  | '/app/reports/risk-trend'
  | '/app/reports/ai-assistance'
  | '/app/reports/{reportKey}/records'
  | '/app/admin/controls'
  | '/app/admin/change-log'
  | '/app/admin/role-holders'
  | '/app/admin/configuration'
  | '/app/admin/configuration/review-policy'
  | '/app/admin/configuration/ai-data-policy'
  | '/app/admin/configuration/record-retention'
  | '/app/admin/configuration/risk-scale'
  | '/app/admin/configuration/risk-appetite'
  | '/app/admin/divisions'
  | '/app/admin/shared-views'
  | '/app/notifications'
  | '/app/my-risks'
  | '/app/my-risks/{documentId}';

/*
 * Only an inherent cost found by the D-24 triage earns a route its own budget: 1.5 × the measured
 * median, rounded up to the next 10,000 bytes or 50 ms, with a one-line reason beside it and in the
 * baseline record. A real defect is fixed at its source instead.
 */
const ROUTE_BUDGET_OVERRIDES: Partial<Record<KeyRoute, Partial<Budget>>> = {
  // Inherent: the Requestor's answers are validated in the browser by a zod schema built from the questions (react-hook-form's zodResolver), so the route carries zod's full API (64,389 bytes delivered); 1.5 × the 328,599-byte median, rounded up.
  '/app/questionnaires/{documentId}': { deliveredJsBytes: 500_000 },
  // Inherent: Phase 12 D-37 puts the AI review UI in the editor (field markers, per-record review bars and the decision hook beside every Risk form), measured 304,218 bytes after plan 12-16 once a duplicated chunk group was removed (quick 261007-jbs); 1.5 × that median, rounded up.
  '/app/review/assessments/{documentId}': { deliveredJsBytes: 460_000 },
  // Inherent: Phase 18's risk table (a TanStack data grid with cell selection, in-cell editors, the keyboard model, change-set undo and redo, and the clipboard bridge) sits on the 300,000 ceiling, measured 300,175 bytes at 20-21 once Turbopack's shared chunks moved (P20-E5); 1.5 × that median, rounded up.
  '/app/review/assessments/{documentId}/risks': { deliveredJsBytes: 460_000 },
};

type KeyRouteEntry = {
  route: KeyRoute;
  /* Phase 22 (22-19; ruling 25): the Admin signs in through signInAsPersona; every other actor through signInAs. */
  actor: SignInRole | 'Admin';
  title: string;
  heading: string;
  /** A record route's URL, read from the seeded link on its list, with `suffix` appended for a route beneath the record's. */
  resolve?: { list: string; link: (page: Page) => Locator; suffix?: string };
  /** Content only the populated page renders. */
  populated: (page: Page) => Locator;
};

const main = (page: Page) => page.getByRole('main');

/** Signs in as the entry's actor: the Admin through the persona helper (22-17), any other role as before. */
async function signInAsActor(page: Page, actor: KeyRouteEntry['actor']): Promise<void> {
  if (actor === 'Admin') await signInAsPersona(page, 'Admin');
  else await signInAs(page, actor);
}

// Seeded fixtures (apps/backend/src/bootstrap): Jane's navigation lifecycle and questionnaire records, the Risk Register.
const KEY_ROUTES: readonly KeyRouteEntry[] = [
  {
    route: '/app', actor: 'Requestor', title: 'Home | IdamBox CSRM', heading: 'Home',
    populated: (page) => page.getByRole('region', { name: 'Needs your action', exact: true }).getByRole('list'),
  },
  {
    route: '/app/requests', actor: 'Requestor', title: 'My requests | IdamBox CSRM', heading: 'My requests',
    populated: (page) => main(page).locator('a.record-link'),
  },
  {
    route: '/app/requests/{documentId}', actor: 'Requestor', title: 'Assessment Request | IdamBox CSRM', heading: 'Enterprise password manager rollout',
    resolve: { list: '/app/requests?q=RAR-E2E-NAV-OWNER-001', link: (page) => main(page).getByRole('link', { name: 'Enterprise password manager rollout', exact: true }) },
    populated: (page) => page.getByRole('region', { name: 'Request actions' }),
  },
  {
    route: '/app/questionnaires/{documentId}', actor: 'Requestor', title: 'Questionnaire | IdamBox CSRM', heading: 'Customer portal questionnaire draft',
    resolve: { list: `/app/questionnaires?q=${encodeURIComponent('Customer portal questionnaire draft')}`, link: (page) => main(page).getByRole('link', { name: 'Customer portal questionnaire draft', exact: true }) },
    /*
     * Either state of Jane's questionnaire, rendered by the same client modules. Alone, this file finds
     * it a draft being answered. In the full suite it runs last in the desktop project (its worker-scoped
     * `trace: 'off'` gives it a worker of its own), after questionnaire-workflow.spec.ts has submitted
     * the questionnaire, which then renders read-only.
     */
    populated: (page) => page.getByRole('region', { name: 'Questionnaire completion' })
      .or(main(page).getByText('Questionnaire submitted. The Security Analyst is reviewing your answers. Until they start the assessment, you can return the questionnaire to draft to change them.')),
  },
  {
    // The analyst's Home is the review summary (D-16), at the same route as the Requestor's.
    route: '/app', actor: 'Security Analyst', title: 'Home | IdamBox CSRM', heading: 'Home',
    populated: (page) => page.getByRole('region', { name: 'Needs action', exact: true }).locator('[data-slot="kpi-tile"]'),
  },
  {
    route: '/app/review/assessments/{documentId}', actor: 'Security Analyst', title: 'ASM-E2E-NAV-OWNER-001 overview | IdamBox CSRM', heading: 'Risk assessment review',
    resolve: { list: '/app/review/assessments?q=ASM-E2E-NAV-OWNER-001', link: (page) => main(page).getByRole('link', { name: 'ASM-E2E-NAV-OWNER-001', exact: true }) },
    populated: (page) => page.locator('section[aria-labelledby="assessment-lifecycle-heading"]'),
  },
  {
    /*
     * Phase 18 (18-05; 18-PLAN-CHECK ruling 17; F-W15, F-W17): the analyst's Risks route at the default budget, with no
     * override; a breach stops for a D-24 triage. It resolves from the same seeded analyst link with 17.2-14's `suffix`.
     * ASM-E2E-NAV-OWNER-001 is a legacy approved assessment, so the grid reads in its read-only mode; when the seed holds
     * no active risk the route renders the grid's first-use state, from the same client modules, so the figure is the same.
     */
    route: '/app/review/assessments/{documentId}/risks', actor: 'Security Analyst', title: 'ASM-E2E-NAV-OWNER-001 risks | IdamBox CSRM', heading: 'Risk assessment review',
    resolve: { list: '/app/review/assessments?q=ASM-E2E-NAV-OWNER-001', link: (page) => main(page).getByRole('link', { name: 'ASM-E2E-NAV-OWNER-001', exact: true }), suffix: '/risks' },
    populated: (page) => page.getByRole('grid').or(main(page).getByRole('heading', { name: 'No risks yet', exact: true })),
  },
  {
    /*
     * Phase 18 (18-19; ruling 17; form 14; T-18-87): the risk import route at the default budget, with no override; a
     * breach stops for a D-24 triage. It resolves with 17.2-14's `suffix` from the seeded in-review ASM-E2E-P7-MUTABLE-001,
     * which the seeded analyst may edit, so the flow renders: a record that shows the refusal has no `Table` group and
     * fails here rather than measuring the wrong page.
     */
    route: '/app/review/assessments/{documentId}/risks/import', actor: 'Security Analyst', title: 'ASM-E2E-P7-MUTABLE-001 import | IdamBox CSRM', heading: 'Risk assessment review',
    resolve: { list: '/app/review/assessments?q=ASM-E2E-P7-MUTABLE-001', link: (page) => main(page).getByRole('link', { name: 'ASM-E2E-P7-MUTABLE-001', exact: true }), suffix: '/risks/import' },
    populated: (page) => main(page).getByRole('radiogroup', { name: 'Table' }),
  },
  {
    // Phase 17.2 (17.2-PLAN-CHECK ruling 6): the participant page at the default budget, measured before its contest points panel.
    route: '/app/assessments/{documentId}', actor: 'Requestor', title: 'Risk Assessment | IdamBox CSRM', heading: 'Risk assessment',
    resolve: { list: '/app/assessments?q=ASM-E2E-NAV-OWNER-001', link: (page) => main(page).getByRole('link', { name: 'ASM-E2E-NAV-OWNER-001', exact: true }) },
    populated: (page) => page.getByRole('region', { name: 'Request summary' }),
  },
  {
    /*
     * Phase 17.2 (17.2-14; 17.2-PLAN-CHECK ruling 6; form 14): Jane's history of the same assessment at the default budget,
     * with no override. 17.2's code review (TE-10; ruling 41's R14): this entry measures the history's first-use state.
     * The seeded ASM-E2E-NAV-OWNER-001 is a legacy approved assessment with no round of either kind, so the page serves
     * `No history yet`, and the route is budgeted at that render. The populated history (rounds and their events) is
     * rendered and scanned in contest-points.spec.ts's CP9, and its byte measurement goes to Phase 18's re-check (R13, R14).
     * Phase 20 (20-23; ruling 10): the populated render is now measured by the Secondary Requestor's entry below.
     */
    route: '/app/assessments/{documentId}/history', actor: 'Requestor', title: 'History | IdamBox CSRM', heading: 'History',
    resolve: { list: '/app/assessments?q=ASM-E2E-NAV-OWNER-001', link: (page) => main(page).getByRole('link', { name: 'ASM-E2E-NAV-OWNER-001', exact: true }), suffix: '/history' },
    populated: (page) => main(page).getByRole('heading', { name: 'No history yet', exact: true }),
  },
  {
    /*
     * Phase 20 (20-23; ruling 10; R14; F-B17; form 14): the populated history at the default budget, with no override.
     * Maya (the Secondary Requestor) reads 20-14's ASM-E2E-P20-HISTORY-001, with a closed response round and a closed
     * acceptance round, so the page renders both rounds and their events.
     */
    route: '/app/assessments/{documentId}/history', actor: 'Secondary Requestor', title: 'History | IdamBox CSRM', heading: 'History',
    resolve: { list: '/app/assessments?q=ASM-E2E-P20-HISTORY-001', link: (page) => main(page).getByRole('link', { name: 'ASM-E2E-P20-HISTORY-001', exact: true }), suffix: '/history' },
    populated: (page) => main(page).getByRole('heading', { name: 'Acceptance round 1', exact: true }),
  },
  {
    route: '/app/risks', actor: 'Security Analyst', title: 'Risk register | IdamBox CSRM', heading: 'Risk register',
    populated: (page) => main(page).getByRole('link', { name: 'RSK-DEV-MUTABLE-001', exact: true }),
  },
  {
    // Phase 21 (21-13; D-15; forms 14 and 15; F-B23): the register's heat-map display at the default budget, with no override.
    route: '/app/risks?display=heat-map', actor: 'Security Analyst', title: 'Risk register | IdamBox CSRM', heading: 'Risk register',
    populated: (page) => main(page).getByRole('table', { name: /^Inherent risk matrix: / }),
  },
  {
    route: '/app/risks/{documentId}', actor: 'Security Analyst', title: 'Risk Details | IdamBox CSRM', heading: 'RSK-DEV-MUTABLE-001',
    resolve: { list: '/app/risks', link: (page) => page.getByRole('table', { name: 'Risk Register results' }).getByRole('link', { name: 'RSK-DEV-MUTABLE-001', exact: true }) },
    populated: (page) => page.getByRole('region', { name: 'Risk statement and classification' }),
  },
  {
    // Phase 21 (21-17; D-19, D-29; forms 14 and 15; F-B23): the Reports index, led by the leadership view, at the default budget, with no override.
    route: '/app/reports', actor: 'Security Analyst', title: 'Reports | IdamBox CSRM', heading: 'Reports',
    populated: (page) => main(page).getByRole('list', { name: 'Reports' }).getByRole('link'),
  },
  {
    route: '/app/reports/risk-exposure', actor: 'Security Analyst', title: 'Risk Exposure Report | IdamBox CSRM', heading: 'Risk exposure',
    populated: (page) => page.locator('[data-slot="report-section"] table'),
  },
  {
    // Phase 21 (21-08; D-29; forms 14 and 15): the Cycle times report at the default budget, with no override.
    route: '/app/reports/cycle-times', actor: 'Security Analyst', title: 'Cycle Times Report | IdamBox CSRM', heading: 'Cycle times',
    populated: (page) => page.getByRole('region', { name: 'Summary', exact: true }).locator('[data-slot="kpi-tile"]'),
  },
  {
    // Phase 21 (21-11; D-29; forms 14 and 15; F-B23): the Risk trend report at the default budget, with no override.
    route: '/app/reports/risk-trend', actor: 'Security Analyst', title: 'Risk Trend Report | IdamBox CSRM', heading: 'Risk trend',
    populated: (page) => page.locator('[data-slot="report-section"] table'),
  },
  {
    // Phase 21 (21-14; D-29; forms 14 and 15; F-B23): the AI assistance report at the default budget, with no override.
    route: '/app/reports/ai-assistance', actor: 'Security Analyst', title: 'AI Assistance Report | IdamBox CSRM', heading: 'AI assistance',
    populated: (page) => page.locator('[data-slot="report-section"] table'),
  },
  {
    /*
     * Phase 21 (21-10; D-29; forms 14 and 15; F-B23): the figure drill-down at the default budget, with no override,
     * measured as Cycle times' intake episodes. Its link on the Reports index opens the report; `suffix` adds the
     * drill-down. The records table, or, when the seed holds no intake episode, the cleared state: the same page modules
     * render both.
     */
    route: '/app/reports/{reportKey}/records', actor: 'Security Analyst', title: 'Intake: time in stage | IdamBox CSRM', heading: 'Intake: time in stage',
    resolve: { list: '/app/reports', link: (page) => main(page).getByRole('link', { name: 'Cycle times', exact: true }), suffix: '/records?stage=intake' },
    populated: (page) => main(page).getByRole('table', { name: 'Intake: time in stage' })
      .or(main(page).getByRole('heading', { name: 'No episodes', exact: true })),
  },
  {
    route: '/app/admin/controls', actor: 'Security Analyst', title: 'Controls | IdamBox CSRM', heading: 'Controls',
    populated: (page) => page.getByRole('table', { name: 'Controls results', exact: true }).locator('a.record-link'),
  },
  {
    /* Phase 22 (22-19; ruling 25; form 14): the Admin's change log at the default budget, with no override; 22-11 seeds its role changes. */
    route: '/app/admin/change-log', actor: 'Admin', title: 'Change log | IdamBox CSRM', heading: 'Change log',
    populated: (page) => page.getByRole('table', { name: 'Change log', exact: true }).getByRole('row').nth(1),
  },
  {
    /* Phase 22 (22-19; ruling 25; form 14): the Admin's role holders at the default budget, with no override. */
    route: '/app/admin/role-holders', actor: 'Admin', title: 'Role holders | IdamBox CSRM', heading: 'Role holders',
    populated: (page) => page.getByRole('table', { name: 'Roles', exact: true }).getByRole('link').first(),
  },
  {
    /* Phase 22 (22-19; ruling 25; E-1): the Admin's Home, the Requestor Home with the Administration section, at the default budget. */
    route: '/app', actor: 'Admin', title: 'Home | IdamBox CSRM', heading: 'Home',
    populated: (page) => page.getByRole('region', { name: 'Administration', exact: true }).getByRole('list'),
  },
  {
    /* Phase 22 (22-20; ruling 25; form 14): the Admin's configuration index at the default budget, with no override. */
    route: '/app/admin/configuration', actor: 'Admin', title: 'Configuration | IdamBox CSRM', heading: 'Configuration',
    populated: (page) => main(page).getByRole('link', { name: /Peer review/ }),
  },
  {
    /* Phase 22 (22-20; ruling 25; form 14): the peer review page, read mode, at the default budget, with no override. */
    route: '/app/admin/configuration/review-policy', actor: 'Admin', title: 'Peer review | IdamBox CSRM', heading: 'Peer review',
    populated: (page) => main(page).getByText('Peer approval is needed for', { exact: true }),
  },
  {
    /* Phase 22 (22-20; ruling 25; form 14): the AI data policy page, read mode with its source line, at the default budget, with no override. */
    route: '/app/admin/configuration/ai-data-policy', actor: 'Admin', title: 'AI data policy | IdamBox CSRM', heading: 'AI data policy',
    populated: (page) => main(page).getByText('Unclassified requests are treated as', { exact: true }),
  },
  {
    /* Phase 22 (22-20; ruling 25; form 14): the records retention page, read mode, at the default budget, with no override. */
    route: '/app/admin/configuration/record-retention', actor: 'Admin', title: 'Records retention | IdamBox CSRM', heading: 'Records retention',
    populated: (page) => main(page).getByText(/^Keep records for \d+ years? after the request closes\.$/),
  },
  {
    /* Phase 22 (22-20; ruling 25; form 14): the scale page, read mode with the band preview matrix, at the default budget, with no override. */
    route: '/app/admin/configuration/risk-scale', actor: 'Admin', title: 'Scale and rating bands | IdamBox CSRM', heading: 'Scale and rating bands',
    populated: (page) => main(page).getByRole('table', { name: 'Rating bands on the 5 × 5 matrix' }),
  },
  {
    /* Phase 22 (22-20; ruling 25; form 14): the risk appetite page, read mode, at the default budget, with no override. */
    route: '/app/admin/configuration/risk-appetite', actor: 'Admin', title: 'Risk appetite | IdamBox CSRM', heading: 'Risk appetite',
    populated: (page) => main(page).getByText('The AI may propose Accept only for Low or Moderate residual risk, and only where the risk owner decides alone with no treatment expected.', { exact: true }),
  },
  {
    /*
     * Phase 22 (22-21; ruling 25; form 14): the Admin's divisions and business units at the default budget, with no
     * override: the first division card's heading, or the first-use state when no division is listed.
     */
    route: '/app/admin/divisions', actor: 'Admin', title: 'Divisions and business units | IdamBox CSRM', heading: 'Divisions and business units',
    populated: (page) => main(page).getByRole('list', { name: 'Divisions', exact: true }).getByRole('heading').first()
      .or(main(page).getByRole('heading', { name: 'No divisions yet', exact: true })),
  },
  {
    /*
     * Phase 22 (22-23; ruling 25; form 14): the Admin's shared views at the default budget, with no override: the
     * table's first view row, or the first-use state when no view is shared.
     */
    route: '/app/admin/shared-views', actor: 'Admin', title: 'Shared views | IdamBox CSRM', heading: 'Shared views',
    populated: (page) => main(page).getByRole('table', { name: 'Shared views', exact: true }).getByRole('row').nth(1)
      .or(main(page).getByRole('heading', { name: 'No shared views yet', exact: true })),
  },
  {
    /*
     * Phase 19.1 (D-27, D-32): the Notifications page under the default budget, with no override. Jane's list, or, when
     * this file runs alone before any journey has told her anything, its first-use state: the same page modules render both.
     */
    route: '/app/notifications', actor: 'Requestor', title: 'Notifications | IdamBox CSRM', heading: 'Notifications',
    populated: (page) => main(page).getByRole('list', { name: 'All notifications' })
      .or(main(page).getByRole('heading', { name: 'No notifications yet', exact: true })),
  },
  {
    /*
     * Phase 20 (20-18; form 14; F-W17): My risks and treatments and its risk page at the default budget, with no override,
     * for Maya (the Secondary Requestor), the risk owner of 20-14's released RSK-E2E-P20-LATER30-001 (resolve today+30).
     */
    route: '/app/my-risks', actor: 'Secondary Requestor', title: 'My risks and treatments | IdamBox CSRM', heading: 'My risks and treatments',
    populated: (page) => page.getByRole('table', { name: 'My risks and treatments' }).getByRole('link', { name: 'RSK-E2E-P20-LATER30-001', exact: true }),
  },
  {
    route: '/app/my-risks/{documentId}', actor: 'Secondary Requestor', title: 'RSK-E2E-P20-LATER30-001 | IdamBox CSRM', heading: 'RSK-E2E-P20-LATER30-001',
    resolve: { list: '/app/my-risks?q=RSK-E2E-P20-LATER30-001', link: (page) => page.getByRole('table', { name: 'My risks and treatments' }).getByRole('link', { name: 'RSK-E2E-P20-LATER30-001', exact: true }) },
    populated: (page) => main(page).getByRole('heading', { level: 2, name: 'Treatment', exact: true }),
  },
];

/** One downloaded asset; `requestedAtMs` is its Resource Timing start, on the same clock as the navigation timings. */
type Asset = {
  url: string;
  kind: 'js' | 'css';
  deliveredBytes: number;
  decodedBytes: number;
  requestedAtMs: number | null;
  referencedByDocument?: boolean;
};

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pathOf = (value: string) => {
  const url = new URL(value);
  return `${url.pathname}${url.search}`;
};
const assetKind = (value: string): Asset['kind'] | undefined => {
  const { pathname } = new URL(value);
  if (!pathname.startsWith('/_next/static/')) return undefined;
  return pathname.endsWith('.js') ? 'js' : pathname.endsWith('.css') ? 'css' : undefined;
};

function budgetFor(route: KeyRoute): Budget {
  return { ...PERFORMANCE_BUDGETS, ...ROUTE_BUDGET_OVERRIDES[route] };
}

/*
 * The `/_next/static/` scripts and stylesheets the current document references, as paths. A `nomodule`
 * script is left out: Next renders its legacy-browser polyfill file that way, and a module-capable
 * browser never downloads it, so it is not part of what the route delivers.
 */
async function referencedAssets(page: Page): Promise<string[]> {
  return page.evaluate(() => [
    ...Array.from(document.scripts).filter((script) => !script.noModule).map((script) => script.src),
    ...Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'), (link) => link.href),
  ].flatMap((value) => {
    if (!value) return [];
    const url = new URL(value);
    return url.pathname.startsWith('/_next/static/') ? [`${url.pathname}${url.search}`] : [];
  }));
}

/* A record route's path, read in a throwaway context from the seeded link on its list; a static route is its own path. */
async function resolveRouteUrl(browser: Browser, entry: KeyRouteEntry): Promise<string> {
  if (!entry.resolve) return entry.route;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await signInAsActor(page, entry.actor);
    await page.goto(entry.resolve.list);
    const link = entry.resolve.link(page).filter({ visible: true }).first();
    await expect(link, `PERFORMANCE_ROUTE_UNRESOLVED:${entry.route}`).toBeVisible();
    const href = await link.getAttribute('href');
    if (!href || !/^\/app\/[^?#]+$/.test(href)) throw new Error(`PERFORMANCE_ROUTE_UNRESOLVED:${entry.route}`);
    return `${href}${entry.resolve.suffix ?? ''}`;
  } finally {
    await context.close();
  }
}

/*
 * The scripts a sample downloaded that the route's document does not reference (the router's prefetch
 * of the routes behind the links in view), recorded outside the budget; and how many of the document's
 * own scripts were requested after its load event, which shows why the load event is not the cut.
 */
type Unreferenced = { jsBytes: number; scriptCount: number; documentScriptsAfterLoad: number };

/* One measured navigation of the signed-in route in a fresh context with the HTTP cache disabled. */
async function measureSample(browser: Browser, entry: KeyRouteEntry, path: string): Promise<{ sample: RouteSample; assets: Asset[]; unreferenced: Unreferenced }> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript(() => {
      const target = window as Window & { __csrmLcp?: number };
      try {
        new PerformanceObserver((list) => {
          const latest = list.getEntries().at(-1);
          if (latest) target.__csrmLcp = latest.startTime;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      } catch {
        // No LCP support: the sample records null and the LCP budget is not applied to it.
      }
    });
    const page = await context.newPage();
    await attachCspCollector(page);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

    await signInAsActor(page, entry.actor);
    await page.goto('about:blank');
    const responses: Response[] = [];
    const keep = (response: Response) => {
      if (assetKind(response.url())) responses.push(response);
    };
    page.on('response', keep);

    const documentResponse = await page.goto(path, { waitUntil: 'load' });
    expect(documentResponse?.status(), `${entry.route} answers 200`).toBe(200);
    // The route itself, settled and populated: a redirect to sign-in or an error state fails here.
    await expectSettled(page, { url: new RegExp(`${escapeRegExp(path)}$`), title: entry.title, heading: entry.heading }, entry.route);
    await expect(entry.populated(page).filter({ visible: true }).first(), `${entry.route} shows its populated content`).toBeVisible();
    await expect(page.locator('[data-state-kind="error"]'), `${entry.route} renders no error state`).toHaveCount(0);

    // Every referenced asset must have been downloaded before the accounting closes.
    await expect.poll(async () => {
      const seen = new Set(responses.map((response) => pathOf(response.url())));
      return (await referencedAssets(page)).filter((url) => !seen.has(url));
    }, { message: `PERFORMANCE_ACCOUNTING_INCOMPLETE:${entry.route}: a referenced asset has no counted response` }).toEqual([]);
    page.off('response', keep);

    const requestedAt = new Map(await page.evaluate(() => performance.getEntriesByType('resource').map((resource): [string, number] => {
      const url = new URL(resource.name);
      return [`${url.pathname}${url.search}`, resource.startTime];
    })));
    const assets: Asset[] = [];
    for (const response of responses) {
      const failure = await response.finished();
      if (failure) throw new Error(`PERFORMANCE_ACCOUNTING_INCOMPLETE:${entry.route}: ${pathOf(response.url())} failed`);
      const sizes = await response.request().sizes();
      const body = await response.body();
      const url = pathOf(response.url());
      assets.push({ url, kind: assetKind(response.url())!, deliveredBytes: sizes.responseBodySize, decodedBytes: body.byteLength, requestedAtMs: requestedAt.get(url) ?? null });
    }
    // A cache hit reports zero delivered bytes; with the cache disabled none may appear.
    const zeroSized = assets.filter((asset) => asset.deliveredBytes <= 0).map((asset) => asset.url);
    if (zeroSized.length > 0) throw new Error(`PERFORMANCE_ACCOUNTING_INCOMPLETE:${entry.route}: zero delivered bytes for ${zeroSized.join(', ')}`);

    await expect.poll(() => page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).loadEventEnd), {
      message: `${entry.route} has finished its load event`,
    }).toBeGreaterThan(0);
    const { loadEventStartMs, ...timings } = await page.evaluate(() => {
      const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      return {
        ttfbMs: navigation.responseStart,
        domContentLoadedMs: navigation.domContentLoadedEventEnd,
        loadMs: navigation.loadEventEnd,
        lcpMs: (window as Window & { __csrmLcp?: number }).__csrmLcp ?? null,
        loadEventStartMs: navigation.loadEventStart,
      };
    });
    await expectNoCspViolations(page, entry.route);

    /*
     * First load is what the route's own document references: the script and stylesheet tags of its
     * server-rendered HTML and the chunks its inline RSC payload names for the client components it
     * renders. Once hydrated, the router prefetches the routes behind the links in view and loads the
     * chunks their payloads name: another route's code, downloaded on no fixed schedule (sometimes
     * before the load event of a page that streams for longer), recorded apart and never budgeted.
     */
    const html = await documentResponse!.text();
    const referencedByDocument = (asset: Asset) => html.includes(asset.url.split('?')[0].split('/').at(-1)!);
    const firstLoad = assets.filter(referencedByDocument);
    const otherScripts = assets.filter((asset) => !referencedByDocument(asset) && asset.kind === 'js');
    const scripts = firstLoad.filter((asset) => asset.kind === 'js');
    const sum = (list: readonly Asset[], read: (asset: Asset) => number) => list.reduce((total, asset) => total + read(asset), 0);
    return {
      assets: assets.map((asset) => ({ ...asset, referencedByDocument: referencedByDocument(asset) })),
      unreferenced: {
        jsBytes: sum(otherScripts, (asset) => asset.deliveredBytes),
        scriptCount: otherScripts.length,
        documentScriptsAfterLoad: scripts.filter((asset) => asset.requestedAtMs !== null && asset.requestedAtMs > loadEventStartMs).length,
      },
      sample: {
        route: entry.route,
        actor: entry.actor,
        deliveredJsBytes: sum(scripts, (asset) => asset.deliveredBytes),
        decodedJsBytes: sum(scripts, (asset) => asset.decodedBytes),
        deliveredCssBytes: sum(firstLoad.filter((asset) => asset.kind === 'css'), (asset) => asset.deliveredBytes),
        scriptCount: scripts.length,
        ...timings,
        assetUrls: firstLoad.map((asset) => asset.url),
      },
    };
  } finally {
    await context.close();
  }
}

/*
 * The Phase 8 baseline's largest post-hydration prefetch download, on the analyst's former dashboard at
 * /app/review (docs/performance/phase-08-baseline.md, finding 1). Phase 11 records the analyst's /app
 * beside it after rebuilding the sidebar (UI-SPEC §1.7, UI-D8). A record, never a budget.
 */
const PHASE_8_POST_HYDRATION_BASELINE = { route: '/app/review', actor: 'Security Analyst', maxDeliveredJsBytes: 176_293 } as const;

/* What the router prefetched after hydration across a route's samples: recorded apart, never budgeted. */
type PostHydrationPrefetch = {
  medianDeliveredJsBytes: number;
  maxDeliveredJsBytes: number;
  samplesWithPrefetch: number;
  phase8Baseline?: typeof PHASE_8_POST_HYDRATION_BASELINE;
};

type RecordedRoute = RouteSummary & {
  budget: Budget;
  browserVersion: string;
  measuredAt: string;
  samples: (Omit<RouteSample, 'assetUrls'> & { unreferencedJsBytes: number; unreferencedScriptCount: number; documentScriptsAfterLoad: number })[];
  postHydrationPrefetch: PostHydrationPrefetch;
  firstSampleAssets: Asset[];
};

function postHydrationPrefetch(summary: RouteSummary, unreferenced: readonly Unreferenced[]): PostHydrationPrefetch {
  const bytes = unreferenced.map((sample) => sample.jsBytes).sort((left, right) => left - right);
  const middle = Math.floor(bytes.length / 2);
  const medianDeliveredJsBytes = bytes.length === 0 ? 0 : bytes.length % 2 === 1 ? bytes[middle] : Math.round((bytes[middle - 1] + bytes[middle]) / 2);
  const analystHome = summary.route === '/app' && summary.actor === 'Security Analyst';
  return {
    medianDeliveredJsBytes,
    maxDeliveredJsBytes: bytes.at(-1) ?? 0,
    samplesWithPrefetch: bytes.filter((value) => value > 0).length,
    ...(analystHome ? { phase8Baseline: PHASE_8_POST_HYDRATION_BASELINE } : {}),
  };
}

/* Keeps this route's summary, samples and first sample's assets in the run's JSON record, replacing any earlier entry for its route and actor. */
function recordSummary(summary: RouteSummary, samples: readonly RouteSample[], unreferenced: readonly Unreferenced[], firstSampleAssets: Asset[], budget: Budget, browserVersion: string): void {
  const testInfo = test.info();
  const directory = resolve(testInfo.project.testDir, '..', '.tmp', 'performance');
  mkdirSync(directory, { recursive: true });
  const file = resolve(directory, `baseline-${testInfo.project.name}.json`);
  let records: RecordedRoute[] = [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (Array.isArray(parsed)) records = parsed as RecordedRoute[];
  } catch {
    records = [];
  }
  const record: RecordedRoute = {
    ...summary,
    budget,
    browserVersion,
    measuredAt: new Date().toISOString(),
    samples: samples.map(({ assetUrls: _assetUrls, ...measured }, index) => ({
      ...measured,
      unreferencedJsBytes: unreferenced[index].jsBytes,
      unreferencedScriptCount: unreferenced[index].scriptCount,
      documentScriptsAfterLoad: unreferenced[index].documentScriptsAfterLoad,
    })),
    postHydrationPrefetch: postHydrationPrefetch(summary, unreferenced),
    firstSampleAssets,
  };
  // /app is measured once per actor (each actor's Home), so a record is one route and one actor.
  writeFileSync(file, `${JSON.stringify([...records.filter((existing) => existing.route !== summary.route || existing.actor !== summary.actor), record], null, 2)}\n`);
}

for (const entry of KEY_ROUTES) {
  test(`${entry.route} as the ${entry.actor} stays within its performance budget`, async ({ browser }) => {
    test.setTimeout(240_000);
    const path = await resolveRouteUrl(browser, entry);
    const samples: RouteSample[] = [];
    const unreferenced: Unreferenced[] = [];
    let firstSampleAssets: Asset[] = [];
    for (let index = 0; index < SAMPLES; index += 1) {
      const measured = await measureSample(browser, entry, path);
      samples.push(measured.sample);
      unreferenced.push(measured.unreferenced);
      if (index === 0) firstSampleAssets = measured.assets;
    }
    const summary = summariseRouteSamples(samples);
    const budget = budgetFor(entry.route);
    await test.info().attach('performance-summary', { body: JSON.stringify({ ...summary, budget, samples, unreferenced }, null, 2), contentType: 'application/json' });
    await test.info().attach('performance-assets', { body: JSON.stringify(firstSampleAssets, null, 2), contentType: 'application/json' });
    recordSummary(summary, samples, unreferenced, firstSampleAssets, budget, browser.version());
    const { assetUrls, ...printed } = summary;
    expect(findBudgetBreaches(summary, budget), JSON.stringify({ ...printed, assetCount: assetUrls.length })).toEqual([]);
  });
}

/*
 * Quick find's dialog stays out of every route's first load (D-52, UI-SPEC §4.7): the header control ships on every
 * route, and the budgets above measure each route with it in the shell. The dialog's own code is fetched only once the
 * Search control takes focus (or a pointer enters it) or the shortcut is pressed. Its module is recognised by a class
 * name only the dialog renders, so a script that holds it is the dialog's chunk, whatever its hashed name. The scripts
 * a page fetched are read from its own resource timing list, and each is read once again through the context's request
 * client, because the body of a request the router abandoned never arrives in the page.
 */
const QUICK_FIND_DIALOG_MARKER = 'quick-find-skeleton-row';

async function quickFindDialogFetched(page: Page, read: Map<string, boolean>): Promise<boolean> {
  const scripts = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name)
    .filter((name) => { const url = new URL(name); return url.pathname.startsWith('/_next/static/') && url.pathname.endsWith('.js'); }));
  for (const script of scripts) {
    if (!read.has(script)) read.set(script, (await (await page.request.get(script)).text()).includes(QUICK_FIND_DIALOG_MARKER));
  }
  return scripts.some((script) => read.get(script));
}

test('quick find’s dialog code is requested only after the Search control is focused or the shortcut is pressed', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const opening of ['focus', 'shortcut'] as const) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await context.newPage();
      const read = new Map<string, boolean>();
      await signInAs(page, 'Requestor');
      await page.waitForLoadState('load');
      expect(await quickFindDialogFetched(page, read), `before the ${opening}, no script holds the dialog`).toBe(false);

      // An open modal hides the page from assistive technology, so the control is found with hidden elements included, which
      // also counts the aria-hidden shortcut hint in its name (Search Ctrl K): the name is matched from its start.
      const control = page.getByRole('banner', { includeHidden: true }).getByRole('button', { name: /^Search\b/, includeHidden: true });
      if (opening === 'focus') {
        await control.focus();
        await expect(page.getByRole('dialog', { name: 'Search' }), 'focus alone does not open quick find').toHaveCount(0);
      } else {
        // Pressed again only until the hydrated shell answers (aria-expanded), never twice once it has.
        await expect(async () => {
          if ((await control.getAttribute('aria-expanded')) !== 'true') await page.keyboard.press('Control+K');
          await expect(control).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 });
        }).toPass();
        await expect(page.getByRole('combobox', { name: 'Search by number or title' })).toBeFocused();
      }
      await expect.poll(() => quickFindDialogFetched(page, read), { message: `after the ${opening}, the dialog’s chunk is requested` }).toBe(true);
    } finally {
      await context.close();
    }
  }
});
