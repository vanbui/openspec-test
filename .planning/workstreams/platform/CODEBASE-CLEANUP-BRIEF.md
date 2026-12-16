# Platform Phase 1 Brief: Codebase cleanup of apps/backend, apps/csrm and apps/lms

**Workstream:** `platform`, a new platform workstream (`.planning/workstreams/platform/`). Section 0 says how to set it up.
**Milestone:** v1.0 Codebase health. The workplan gives it four phases in this order: cleanup, security review, hardening, architecture.
**Phase:** 1, Codebase cleanup. Directory `.planning/workstreams/platform/phases/01-codebase-cleanup/`. A new workstream numbers its phases from 1 (`.planning/PROJECT.md`, "What lives where").
**Workplan item:** #3 Cleanup, from "IdamBox workplan: next phase" (13 Dec 2026). Owners there: Dylan for CSRM, Van for LMS and the backend.
**Stack, as read from main at `a1216562` (13 Dec 2026):** pnpm 11.24 and Turborepo 2.11. `apps/backend` is Strapi 5.51 in TypeScript, with tests on `node:test`. `apps/csrm` and `apps/lms` are Next.js 16.3 App Router apps on React 19.2, with Vitest 4.1 and Playwright 1.58. Shared code lives in `packages/*`.
**Reference:** `Cleanup.md` (12 Dec 2026), a generic Next.js and Strapi milestone brief. This brief keeps its structure, ground rules, false-positive map, gates, stop-and-ask list and definition of done, rewritten for this repo. Appendix A lists what changed and why.
**Status:** Draft input for `/gsd-phase --ws platform`, and then for `/gsd-discuss-phase 1 --ws platform`. Section 13 lists the questions the discussion has to settle. Once the workstream exists, this file can live at `.planning/workstreams/platform/CODEBASE-CLEANUP-BRIEF.md`, at the workstream root, the way `demo` and `iam` keep their briefs (`DEMO-ENVIRONMENT-BRIEF.md`, `IDENTITY-PROVISIONING-BRIEF.md`).
**Start condition (workplan):** both v2.0 milestones are closed. That means csrm v2.0 is audited and closed, and the LMS v2.0 leftovers are done (the PostgreSQL gate and a full backend rerun). Also, no phase in any workstream is executing.

---

## 0. Setting up the platform workstream

This is the first workstream with no application of its own that changes all three apps, so it needs a few repo-wide records before `/gsd-phase` runs. GSD and `.planning/PROJECT.md` give the order:

1. **Create the workstream:** `/gsd-workstreams create platform`. This makes `.planning/workstreams/platform/` with `PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md` and `phases/`, under the shared `.planning/config.json`.
2. **Start the milestone:** `/gsd-new-milestone --ws platform` for v1.0 Codebase health. Its four phases are, in order: 1 Codebase cleanup (this brief), 2 Security review, 3 Hardening, 4 Architecture (workplan items 3, 4 and 5).
3. **Update `.planning/PROJECT.md`, "GSD Workstreams".** The edit that records the new workstream:
   - add a `platform` row to the workstream table: no application folder; codebase health across `apps/backend`, `apps/csrm`, `apps/lms` and `packages/*`;
   - change "The exceptions are two platform workstreams" to three, adding that `platform` plans cross-application cleanup, security, hardening and architecture work, and the backend changes it needs.

   The shared-backend rules keep applying unchanged. In particular, a `platform` change to a content type, a grant or the contract names csrm and lms in its `docs/contract-gaps/` record, because their applications read it.
4. **Add the phase:** `/gsd-phase --ws platform` with this brief, then `/gsd-discuss-phase 1 --ws platform`.
5. **Requirements:** this phase's requirements go into the platform `REQUIREMENTS.md` with their own prefix (Q1).

Other workstreams should see a notice in their `STATE.md` when this phase changes shared code. demo's "Shared platform notice" entries show the form.

---

## 1. Context

IdamBox was built with GSD, with parallel executors each working in a fresh context window against their own plan, in four workstreams that share one Strapi backend. That leaves predictable residue:

- **Cross-phase and cross-workstream duplication.** Executors in the same wave could not see each other's work, and csrm and lms built on `apps/backend` independently. Helpers, types, fetchers, formatters and seed helpers were probably written more than once.
- **Speculative implementation.** Plans had to show every requirement covered, which encourages defensive fallbacks, unused options and abstractions with no real caller.
- **Stub and scaffold code.** Code written to satisfy a plan but never wired into a live path.
- **Screens that lost their reason to exist.** For example, LMS Phase 21 moved operational admin work into the portal and planned to retire the matching Strapi admin pages, actions and routes after the portal E2E passed (`docs/contract-gaps/lms-phase-21-admin-operations.md`, summary item 9). Whether that happened in full has not been checked.
- **Schema elements nobody reads.** Attributes and content types added for a phase and later bypassed.
- **Tests that satisfy specs rather than catch regressions.** For example, per-page assertions that a global guard already enforces, source-text assertions, and tests that read `.planning/` (see `docs/agents/test-suite-review-prompt.md`).

The size makes this worth doing before the v3.0 UI rebuilds: about 500,000 lines of TypeScript (backend about 148k, CSRM web about 270k, LMS web about 83k). The goal is not tidiness. The goal is less surface to maintain, review and reason about, with no change in behaviour.

---

## 2. Objective

Remove provably unused and low-value code, screens, dependencies, schema elements and tests from `apps/backend`, `apps/csrm` and `apps/lms`, in small verified batches, with evidence recorded for every deletion.

**Success looks like this:** every app builds, typechecks, lints and passes the tests its changes reach (section 8). Every removed item has two independent pieces of evidence that it was unused. Every schema change went through an approved `docs/contract-gaps/` record. A CI check stops the same residue from building up again.

---

## 3. Scope

### In scope

- Unused dependencies and devDependencies in the three app workspaces.
- Unused files, exports, types and functions in `apps/csrm` (`app/`, `src/`) and `apps/lms` (`src/`).
- Unused custom code in `apps/backend`: `src/api/*/{controllers,routes,services}`, `src/middlewares`, `src/policies`, the domain folders (`src/csrm`, `src/lms`, `src/iam`, `src/platform`, `src/keycloak`, `src/bootstrap`, `src/utils`), `src/admin` (Strapi admin customisations) and `config/`.
- **Screens:** routed pages in both web apps (CSRM has 43 `page.tsx` files, LMS 67) and the LMS pages in the Strapi admin (`apps/backend/src/admin/lms/`) that nothing reaches any more. A screen is never deleted on static evidence alone (section 5.4).
- **Schema elements:** unused attributes, components and content types in `apps/backend/src/api/*/content-types/*/schema.json` (74 files) and `apps/backend/src/components/**`, gated by the contract-gap process in section 5.5.
- Retired feature flags and dead conditional branches, including application-enablement branches whose flag no longer changes anything.
- Commented-out code blocks.
- Near-duplicate implementations, consolidated into one module, but only if the discussion keeps deduplication in this phase rather than Phase 4, Architecture (section 13, Q5).
- Low-value, duplicated, permanently skipped and implementation-coupled tests, starting from `docs/agents/test-suite-review-prompt.md`.
- The old verification scripts that prompt's Part C1 names (`scripts/verify-phase-0*-integrity.*`, `scripts/verify-csrm-model.mjs`, `scripts/verify-keycloak-*.mjs`).

### Out of scope

- **`packages/*`**: analysed and reported, but changed only if the discussion brings them in (Q6).
- **`docker/`, `infra/` and the midPoint E2E tools**: they belong to the `demo` and `iam` workstreams. They count as consumers when deciding whether something is dead, but nothing in them is deleted here, apart from edits forced by a deletion (for example a showcase spec that names a removed screen), and then only after asking.
- **Historical planning records.** Phase summaries, plans, verification and UAT records under `.planning/` record what was true at the time and stay as they are, even where they name removed code.
- **Behaviour changes and redesign.** Restructuring working code for design reasons belongs to Phase 4 (Architecture) of this milestone. UI changes belong to the v3.0 rebuilds.
- **Security fixes.** Phases 2 (Security review) and 3 (Hardening) of this milestone cover them. A security finding met here is written down for Phase 2, not fixed.
- **Tailwind or CSS purge warnings.** Unused class strings are not dead code. The semantic-style check (`scripts/lms/check-semantic-styles.mjs`) stays as it is.
- **Untracked assets in `public/`** and the font files. They are a separate, lower-risk pass.
- **Generated code**: `apps/backend/types/generated/**` and both apps' `src/lib/api/generated/schema.d.ts`. They change only by regeneration.

---

## 4. Ground rules for executors

These rules beat convenience. If a rule blocks progress, stop and record the blocker. Don't work around it.

1. **No deletion on one signal.** Every removal needs (a) a static finding (knip, jscpd, or the schema or screen inventory) and (b) a second confirmation. That is a repo-wide `git grep` covering TS, TSX, MJS, JSON, YAML, Markdown under `docs/`, `docker/`, `infra/` and `.github/`, or a runtime signal such as an E2E or showcase trace. One signal makes a candidate for investigation, not a deletion.
2. **Declare entry points before running any analyser.** Next.js and Strapi both load code by convention, and this repo adds its own string-based loading on top (operation ids, catalogue grants, admin menu links, job names, worker paths). Configure knip with the real entry points (section 6) and record the configuration in the phase's first SUMMARY.
3. **Classify before touching.** Label every candidate `SAFE`, `CAREFUL` or `RISKY` with the evidence behind the label. A `RISKY` item gets a recommendation and a human decision (Dylan for CSRM, Van for LMS and the backend), never an edit.
4. **One category per commit, never mixed with a refactor.** Use a conventional message naming the app and the category, for example `chore(csrm): remove unused exports`. Deduplication ships only after the pure deletions have landed and passed their gates.
5. **Gate after every batch** (section 8). A failing gate means reverting that batch and reclassifying the item as live.
6. **Delete in dependency order:** unused dependencies, then screens decided at the checkpoint, then unused files, then unused exports and types, then dead branches and retired flags, then commented-out code. Deleting a screen or file often orphans more, so re-run knip between categories.
7. **For convention-loaded code, never delete on "no importer" alone.** Search for the registration string, not only the symbol (section 5).
8. **Tests are pruned last.** The suite is the safety net for every other deletion.
9. **Follow the repo's own rules.** Those are `AGENTS.md`, `.planning/PROJECT.md` ("GSD Workstreams": shared-backend rules and portable briefs) and `SingleAgentPrompt.md` ("Validation scope"). In particular:
   - write paths from the repository root;
   - never name a branch;
   - never run two agents on `apps/backend` at once;
   - before executing, pull in the latest backend changes from the other workstreams and re-run the plan check against them.
10. **Never edit historical `.planning/` records.** A live doc that names removed code is updated to say what replaced it. A phase record is left alone.

---

## 5. False-positive map for this repo

### 5.1 Next.js App Router (apps/csrm and apps/lms)

Knip's Next.js plugin turns on by itself because `next` is a dependency. It adds the App Router conventions under both `app/` and `src/app/`: `layout`, `page`, `route`, `template`, `default`, `error`, `global-error`, `loading`, `not-found`, `forbidden`, `unauthorized`, metadata files, and root `instrumentation`, `instrumentation-client`, `middleware` and `proxy`. Check that the plugin is active before trusting any result. If route files show up as unused, it isn't.

Where these files live:

| Item | apps/csrm | apps/lms |
|---|---|---|
| App Router root | `apps/csrm/app/` (at the app root, not in `src/`) | `apps/lms/src/app/` |
| Proxy (Next 16's middleware) | `apps/csrm/proxy.ts` | `apps/lms/src/proxy.ts` |
| Instrumentation | `apps/csrm/instrumentation.ts`, `instrumentation-client.ts` | none |
| Server Actions | `apps/csrm/app/actions/`, plus `"use server"` modules under `src/` | `"use server"` modules under `src/` (for example `src/lib/auth/actions.ts`) |
| Route handlers | `app/api/**/route.ts` | `src/app/api/**/route.ts` |
| Path alias | `@/*` → `src/*` | `@/*` → `src/*` |

Treat these as live, never as deletable:

| Pattern | Why it is live |
|---|---|
| `page.tsx`, `layout.tsx`, `template.tsx`, `default.tsx` | Routed by the framework. Whether a *screen* is still wanted is a separate question (5.4) |
| `route.ts` | HTTP handler, called by URL (Auth.js under `api/auth`) |
| `loading`, `error`, `global-error`, `not-found`, `forbidden`, `unauthorized` | Reserved UI states |
| `proxy.ts`, `instrumentation*.ts` | Loaded at server start. `proxy.ts` sets the per-request CSP nonce |
| `generateStaticParams`, `generateMetadata`, `metadata` exports | Called by the framework |
| `icon.png`, `fonts.ts`, `globals.css` in `app/` | Metadata and root assets |
| `"use server"` exports | Called from forms and `action` props |
| LMS `@lms-fonts` and `@lms-theme.css` | Aliases chosen in `apps/lms/next.config.ts` from `IDAMBOX_LMS_THEME`. Each build uses one of `src/lib/theme/fonts.ts` and `src/lib/theme/build-theme.ts`, so the other always looks dead. Both are entries |
| `apps/lms/scripts/pdf-resources.mjs` | Imported by `next.config.ts` at build time |
| shadcn primitives in `src/components/ui/` | Kept as a toolkit (AGENTS.md: "Use shadcn/ui before creating custom primitives"). An unused primitive is `CAREFUL`, not `SAFE` |
| `next/dynamic` targets with variable specifiers | Invisible to static analysis |

Knip does not report unused exports in plugin-added entry files by default. Leave it that way.

Real findings look like this: a component or hook in `src/features/**` or `src/components/**` with no importer, a typed-client wrapper superseded by a later phase, a type-only file with no consumer, and duplicate formatters or date helpers (both apps use `date-fns`).

### 5.2 Strapi 5 (apps/backend)

Knip has no Strapi plugin, so without explicit entries every Strapi file looks unused. This backend also wires a lot by string, so the registration sites below are part of every check.

| Candidate | Verify against |
|---|---|
| Global middleware in `src/middlewares/` (11 files) | Its `global::<name>` entry in `config/middlewares.ts`. A file missing from that list is never loaded, which makes it the highest-confidence finding in the backend |
| Global policy in `src/policies/` (8 files) | `global::<name>` in any route's `config.policies` under `src/api/*/routes/`, in programmatic routes (below), and in `src/platform/application-config.ts` (`assertApplicationRoutePolicies`) |
| Controller action | `handler: 'api::<api>.<controller>.<action>'` in a route file or a programmatic route |
| Route | A file under that API's `routes/`, **or** a `host.server.routes({ type: 'admin', prefix: '/lms', … })` call: `src/lms/admin/exam-links.ts`, `src/lms/admin/extensions.ts`, `src/lms/admin/assignments/routes.ts`, and `registerScimRoutes` in `src/iam/scim/routes.ts`, all wired from `src/index.ts` |
| Operation | The `*_OPERATIONS` maps in `src/api/*/operations.ts`, the operation ids in `docs/references/specification.json`, `docs/references/served-operations.json`, and the FunctionAPI entries in `src/bootstrap/idambox-{csrm,lms}-role-function-api-catalogue.json` |
| Service | `strapi.service('api::<api>.<service>')`, a direct import, or `src/index.ts` (several services are called from register or bootstrap) |
| Content type or attribute | Out of scope for code deletion. Goes through section 5.5 |
| Job handler | Its name in `src/platform/jobs/production-registry.ts` and the handlers composed in `src/index.ts` |
| Worker thread | `src/csrm/files/extraction-worker.ts`, loaded by path from `src/csrm/files/extraction.ts` (`new Worker(path.join(__dirname, 'extraction-worker.js'))`) |
| CLI | `package.json` scripts run compiled files from `dist/`, which knip cannot map back to `src/`: `src/iam/scim/token-cli.ts`, `src/iam/demo/bootstrap-cli.ts`, `src/iam/password-setup/resend-cli.ts`, `src/bootstrap/application-slugs-cli.ts`, `scripts/lms-uat-fixtures/cli.ts` |
| Seed or bootstrap module | Imported by `src/index.ts`. Development and UAT seeds (`seed-lms-uat*.ts`, `seed-development-api-token.ts` and others) may also be relied on by `docker/showcase`, `infra/demo` bootstrap and reset, and E2E fixtures. A JSON seed is read by path, so grep its file name |
| Strapi admin customisation | `src/admin/app.tsx` registers the custom fields `math-markdown` and `math-markdown-inline` (named by string in `schema.json` files) and adds menu links whose page component is picked by string from `./lms/pages`. Grep the component name, not just the import |
| Development identity and fixed Keycloak ids | `src/keycloak/development-fixture-subjects.ts`, `docker/keycloak/import/idambox-realm.json` and `docker/showcase/personas.json`, guarded by `tests/fixed-keycloak-ids.unit.test.ts`. Never `SAFE` |

**Dependencies loaded by name.** knip will report some of these as unused. Confirm each load path before acting, and record the confirmation:

| Dependency | How it is loaded |
|---|---|
| `react`, `react-dom`, `react-router-dom`, `styled-components` | Peer dependencies of the Strapi admin build. Not imported by our code |
| `@strapi/plugin-users-permissions`, `@strapi/plugin-cloud` | Loaded by Strapi by package name. `users-permissions` is configured in `config/plugins.ts`. `plugin-cloud` has no reference in our code (a real candidate, but `CAREFUL`) |
| `@strapi/provider-upload-aws-s3` | Selected as provider `aws-s3` in `src/platform/files/config.ts` |
| `better-sqlite3`, `pg` | Knex drivers picked by `DATABASE_CLIENT` in `config/database.ts` |
| `@codemirror/*`, `mathlive`, `@strapi/design-system`, `@strapi/icons` | Used only by the admin customisations under `src/admin/` |

**Strapi scaffold files.** `src/admin/app.example.tsx` and `src/admin/vite.config.example.ts` are Strapi's generated examples and are never loaded. They are low-value candidates, not false positives. `src/extensions/` is empty.

### 5.3 Cross-application contracts

The backend and both web apps are one system, which static analysis cannot see:

- **A backend operation is dead only if:**
  - no web caller uses it. Search `apps/csrm/src`, `apps/lms/src` and `packages/strapi-client` for the path, the operation id, the typed-client call and the generated `schema.d.ts` key;
  - no other consumer uses it. Search `docker/showcase`, `docker/midpoint` (SCIM), `infra/demo`, `scripts/` and E2E fixtures;
  - and no catalogue grant still names it.

  Removing one changes `specification.json`, `served-operations.json` and the catalogue together. That makes it a contract change (5.5) and runs every app's `api:check`.
- **A web client method or Server Action is dead only if** no page, component, action or route handler uses it.
- **Shared contract types** are checked on both sides before removal.
- **`packages/strapi-client`, `packages/web-auth`, `packages/math-markdown`, `packages/online-test-grading` and `packages/design-tokens`** are imported by more than one app. An export that looks dead from one app may be live in another.

### 5.4 Screens

A route file is always "live" to static analysis, so whether a screen is still wanted takes its own evidence. A screen is a candidate only when **all** of these come back empty, and each one is recorded:

1. **Navigation.** No entry for it:
   - CSRM: `apps/csrm/src/config/navigation/navigation.ts` and `page-headings.ts`;
   - LMS: the `menuPath` values in `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json`, which drive role-based menus;
   - Strapi admin LMS pages: `addMenuLink` in `apps/backend/src/admin/app.tsx`.
2. **In-app links.** No `href`, `Link`, `redirect(`, `router.push(` or breadcrumb points to it.
3. **Links the backend makes.** No notification destination (`apps/backend/src/api/csrm-notification/services/`), email template (`src/csrm/email/`), exam or password-setup link (`src/lms/exam/`, `src/lms/enrolment/`) or seeded URL points to it.
4. **Tests and docs.** No E2E or showcase spec visits it (`apps/*/e2e/**`, `apps/csrm/e2e/showcase/**`), and no user guide (`docs/user-guide-skeleton.md`, `docs/guides/**`) or design document describes it as current.
5. **Requirements.** No active requirement in `.planning/workstreams/{csrm,lms}/REQUIREMENTS.md` names it.

Every screen removal is `RISKY`. It gets a recommendation and a decision from its owner at the checkpoint in Plan 01-01. A screen tied to a catalogue `menuPath` or Function also changes grants, so it goes through 5.5 as well.

### 5.5 Schema elements and contracts

This is in VD's scope, although the reference brief kept it out. The workplan's rule applies: **removing a schema element is a datamodel change, so it needs an approved `docs/contract-gaps/` record first, naming csrm and lms** (and iam and demo where they read the type). The `platform` workstream owns the record. `.planning/PROJECT.md` sets the same gate for any content-type change.

An attribute or content type is a candidate only when it has no read and no write outside its own `schema.json`, seeds and tests. Check each of these:

- backend `src/**`: `strapi.documents('api::…')`, `db.query`, knex column names, `populate` and `fields` lists, sanitisers;
- the request and response schemas in `docs/references/specification.json`;
- `docs/references/idambox-datamodel.jdl`;
- the generated `schema.d.ts` keys used in `apps/csrm` and `apps/lms`;
- seed JSON under `apps/backend/src/bootstrap/`;
- `docker/showcase` and the demo reset;
- the `*-database-invariants.ts` and `ensure-lms-indexes.ts` modules, which name columns and indexes directly.

Before any removal, two facts need research, because `apps/backend/database/migrations/` is empty (only `.gitkeep`) and the project has no migration practice:

1. What Strapi 5.51 does on boot with a column or table whose attribute or type was removed (dropped, or left behind).
2. What that means for data in the live Demo environment and in any database a developer keeps.

**Guard tests that pin the contract.** These must pass, or be updated deliberately in the same change:

- `contract-catalogue.integration.test.ts`
- `served-operations.integration.test.ts`
- `authorization-matrix.integration.test.ts`
- `lms-authorization-matrix.integration.test.ts`
- `authorization-matrix-provenance.unit.test.ts`

### 5.6 Generated and build output

Exclude from analysis entirely:

- `apps/backend/types/generated/**`, `dist/**`, `.tmp/**` (the backend compiles its tests into `.tmp/tests-dist/`), `.cache/**`, `build/**`;
- `apps/*/.next/**`, `apps/lms/.tmp/**`, `apps/*/src/lib/api/generated/**`;
- `node_modules`, `coverage/`, `playwright-report/`, `test-results/`.

---

## 6. Detection setup

Add knip and jscpd at the repository root (as devDependencies, or run through `pnpm dlx`: Q8). The config below is a starting point. Every `entry` is a claim about how the app starts, so Plan 01-01 checks each one against the repo. Knip reads `knip.jsonc`, which allows the comments below.

```jsonc
// knip.jsonc at the repository root
{
  "$schema": "https://unpkg.com/knip@6/schema.json",
  "workspaces": {
    ".": {},
    "apps/csrm": {
      // The Next.js, Vitest and Playwright plugins enable themselves. Only non-standard entries are listed.
      "entry": ["scripts/*.{mjs,mts}", "e2e/**/*.ts"],
      "project": ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}", "*.ts", "e2e/**/*.ts", "scripts/**/*.{mjs,mts}"],
      "ignore": ["src/lib/api/generated/**"],
      "playwright": {
        "config": ["playwright.config.ts", "playwright.iam-journey.config.ts", "playwright.showcase.config.ts"]
      }
    },
    "apps/lms": {
      "entry": [
        "src/lib/theme/fonts.ts",        // @lms-fonts when IDAMBOX_LMS_THEME=bproton
        "src/lib/theme/build-theme.ts",  // @lms-fonts otherwise
        "scripts/*.mjs",
        "e2e/**/*.{spec,test}.ts"        // e2e/*.test.ts are Vitest checks of the E2E inventory
      ],
      "project": ["src/**/*.{ts,tsx}", "*.{ts,mjs}", "e2e/**/*.ts", "scripts/**/*.mjs"],
      "ignore": ["src/lib/api/generated/**", ".tmp/**"]
    },
    "apps/backend": {
      "entry": [
        "src/index.ts",
        "config/*.ts",
        "src/api/*/controllers/*.ts",
        "src/api/*/routes/*.ts",
        "src/api/*/services/*.ts",
        "src/api/*/policies/*.ts",
        "src/api/*/middlewares/*.ts",
        "src/api/*/content-types/*/lifecycles.ts",  // none today; kept so a new one is not reported dead
        "src/middlewares/*.ts",
        "src/policies/*.ts",
        "src/admin/app.tsx",
        "src/csrm/files/extraction-worker.ts",      // loaded by path as a worker thread
        "src/iam/scim/token-cli.ts",                // package.json scripts run these from dist/
        "src/iam/demo/bootstrap-cli.ts",
        "src/iam/password-setup/resend-cli.ts",
        "src/bootstrap/application-slugs-cli.ts",
        "scripts/**/*.{ts,mjs}",
        "tests/**/*.test.ts",                       // node:test, compiled by tests/tsconfig.json
        "tests/helpers/**/*.ts"
      ],
      "project": ["src/**/*.{ts,tsx}", "config/**/*.ts", "scripts/**/*.{ts,mjs}", "tests/**/*.ts"],
      "ignore": ["types/generated/**", "dist/**", ".tmp/**", ".cache/**", "build/**"],
      "ignoreDependencies": [
        // Each needs a recorded load path (section 5.2) before it stays here.
        "react", "react-dom", "react-router-dom", "styled-components",
        "@strapi/plugin-users-permissions", "@strapi/provider-upload-aws-s3",
        "better-sqlite3", "pg"
      ]
    },
    "packages/*": {}
  },
  "ignoreDependencies": ["@types/*"]
}
```

Notes:

- **Don't use `ignore` to silence a false positive.** Fix the entry or the glob. `ignore` here covers generated and build output only.
- **First run:** `pnpm exec knip --reporter json > <phase dir>/knip-baseline.json` (any reporter is fine). Use `--workspace apps/<name>` per app, and `--production` as a second view that leaves tests out.
- **Duplicates:** jscpd, one run for source and one for tests:
  - source: `pnpm exec jscpd apps/backend/src apps/csrm/app apps/csrm/src apps/lms/src --min-tokens 70 --ignore "**/generated/**,**/*.test.*,**/*.spec.*" --reporters json,console --output <phase dir>/jscpd-src`;
  - tests: the same command against `apps/backend/tests` and the apps' test files.
- **Circular imports (optional):** `madge --circular --extensions ts,tsx` per app. The reference's `depcheck` is dropped, because knip covers dependencies.
- **Second opinion:** Ponytail's `/ponytail-audit`, if it is installed (Q8), reviews the candidate list. The workplan's verdict holds: it is not a dead-code finder, so it never supplies a deletion signal on its own.

---

## 7. Plan structure: one phase, eight plans in six waves

The reference proposed six phases. Here they become plans inside the milestone's Phase 1, so the phase has one CONTEXT, one VERIFICATION and one gate record. Checkpoints sit where a human has to decide. Owners follow the workplan (Dylan for CSRM, Van for LMS and the backend). Q2 asks whether the size calls for a second cleanup phase instead.

| Plan | Wave | Reference phase | Owner |
|---|---|---|---|
| 01-01 Baseline, detection harness and candidate list | 1 | 1 | Van |
| 01-02 CSRM web cleanup | 2 | 2 | Dylan |
| 01-03 LMS web cleanup | 2 | 2 | Van |
| 01-04 Backend cleanup | 3 | 3 | Van |
| 01-05 Deduplication (only if kept, Q5) | 4 | 4 | Both |
| 01-06 Test suite pruning | 5 | 5 | Both |
| 01-07 Schema elements | 5, after its approval | new | Van, with the operator's approval |
| 01-08 Prevent recurrence | 6 | 6 | Van |

Web goes before the backend on purpose: removing dead web callers is what exposes dead endpoints. 01-02 and 01-03 can run in parallel only if they don't share a working tree (`config.json` has `use_worktrees: false`) and dependency removals don't race on `pnpm-lock.yaml` (Q10).

### 01-01: Baseline, detection harness and candidate list (no deletions)

- **Preconditions.** Run Part A of `docs/agents/test-suite-review-prompt.md` (workstreams settled, no orphan test and implementation pairs, clean tree, nothing running). Confirm the start condition in the header and that no phase in any workstream is executing.
- **Revert point.** Tag one, for example `pre-platform-cleanup`. Push it only if the operator agrees.
- **Tools.** Add knip and jscpd, commit `knip.jsonc`, and confirm:
  - the Next.js plugin is active in both apps (no `page.tsx` or `route.ts` reported);
  - no Strapi convention file is reported unused;
  - both LMS theme entries resolve.
- **Baseline.** Run Part B of the same prompt against current suite sizes, not its 18 Oct numbers. Today there are 517 backend test files (257 unit, 250 integration and others), 380 CSRM and 151 LMS unit test files, and 42 CSRM and 58 LMS Playwright specs. Record the metrics in section 10.
- **Harvest leads from GSD records.** That means 778 csrm, 220 lms, 47 iam and 5 demo SUMMARY files, and the VERIFICATION files. The reference's "deviation" and "stub" are too noisy here: GSD's summary template has a Deviations section, so 829 and 514 files match. Use narrower terms:
  - in SUMMARY files: `not wired` (3 files), `dead code` (1), `unused` (40), `placeholder` (89), `out of scope` (13);
  - in VERIFICATION files: `skip` (53) and `todo` (31);
  - in the CONTEXT and REVIEW files: deferred items.
- **Inventories.** Build the screen inventory (5.4), the schema usage inventory (5.5) and the endpoint consumer inventory (5.3).
- **Candidate list.** Write it to `.planning/workstreams/platform/phases/01-codebase-cleanup/01-CANDIDATES.md`. Each row has the app, path or symbol, category, label (`SAFE`/`CAREFUL`/`RISKY`), signal 1, signal 2, owner and decision.
- **Checkpoint (decision).** Dylan reviews the CSRM rows and Van the LMS and backend rows. Every `RISKY` row and every screen gets a recorded decision.

**Acceptance:**
- the config is committed;
- baseline metrics are recorded;
- the candidate list has two signals per row;
- the checkpoint decisions are recorded;
- nothing was deleted.

### 01-02 and 01-03: CSRM and LMS web cleanup

- Triage against 5.1 and 5.4. Delete in the order of rule 6, one category per commit.
- Remove screens only where the checkpoint approved them. A removed screen's E2E spec, page heading and navigation entry go in the same commit. Showcase specs are flagged, not edited (section 3).
- Gate each batch (section 8). LMS builds are checked in both themes.

**Acceptance:**
- every gate is green for the app;
- every deletion is in the candidate list with its two signals;
- no `RISKY` item was removed without a recorded decision;
- `api:check` is clean.

### 01-04: Backend cleanup

- One executor only, per the shared-backend rule.
- Verify each candidate against its registration site (5.2) and its consumers (5.3). Nothing under 5.5 is touched in this plan.
- Endpoints made dead by the web plans are removed together with their operation, catalogue FunctionAPI and `served-operations.json` entry. That counts as a contract change, so it needs a contract-gap record and approval, or it waits for 01-07.
- After each batch, regenerate the Strapi types. The diff must be empty.

**Acceptance:**
- every gate is green;
- no `schema.json`, migration or admin custom-field registration was changed;
- every deleted endpoint is proven to have no caller on any side;
- the guard tests in 5.5 pass unchanged.

### 01-05: Deduplication (if kept in this phase)

- Run only after 02 to 04 are merged and green.
- Group the jscpd results by responsibility:
  - typed-client wrappers (`apps/lms/src/lib/api/*-client.ts` beside `packages/strapi-client`) and CSRM's refusal copy (`apps/csrm/src/lib/api/*refusal-copy.ts`, three modules);
  - date, time and number formatters;
  - schemas and validators;
  - backend seed and test helpers;
  - auth and session helpers (candidates for `packages/web-auth`).
- For each group, pick one canonical module, move every caller to it, delete the rest, and change no contract shape.

**Acceptance:**
- one implementation per responsibility;
- every gate is green;
- no test changed except a deliberate import update.

### 01-06: Test suite pruning

- Apply `docs/agents/test-suite-review-prompt.md` Part B section 3 and Part C1:
  - remove the per-page `not.toMatch(/\bfetch…/)` assertions that `contract-operation-chain.test.ts` covers;
  - move the evidence that `iam-scim-replay*.integration` reads from `.planning/` into `apps/backend/tests/fixtures/`;
  - recommend rendering tests in place of source-text assertions;
  - retire the stale verification scripts.
- Score each test `keep`, `prune` or `investigate`. **The repo's rule is stricter than the reference's:** delete a test only when another named test covers the same behaviour, and record the gate counts.
- Always keep tests that enforce:
  - authorization (Role → Function → FunctionAPI and record scope);
  - Requestor isolation;
  - "AI output cannot release an assessment";
  - SCIM and identity boundaries;
  - fixed Keycloak ids;
  - the contract and catalogue;
  - migrations, seeds and database invariants;
  - performance budgets.
- Delete helpers, fixtures and mocks only together with the tests that alone used them.
- Coverage tolerance only if the discussion adopts coverage tooling (Q7). Neither Vitest config has a coverage provider today, and the backend runs plain `node --test`.

**Acceptance:**
- every pruned test is recorded with its rubric line and the test that now protects that behaviour;
- runtimes are measured before and after;
- suites are green.

### 01-07: Schema elements (gated)

- Write one `docs/contract-gaps/` record for the attributes, components and content types confirmed unused. It names every affected workstream and covers the JDL, the specification, the catalogue, seeds and the data impact (5.5).
- **Operator gate.** Stop until vanbui approves the record.
- Then remove the elements in one batch per content type:
  - regenerate the Strapi types and both apps' `schema.d.ts`;
  - run `api:check` for every app;
  - run the guard tests;
  - run the demo reset against the local stack.

**Acceptance:**
- the approved record is committed;
- the schema, JDL, specification and generated types agree;
- every gate is green;
- the local stack bootstraps and resets.

### 01-08: Prevent recurrence

- Add a knip job to `.github/workflows/ci.yml` in warning mode, outside the 15-minute sanity job or within its budget. Promote each issue type to an error once its count reaches zero.
- Add to `AGENTS.md`:
  - search the shared modules and `packages/*` before creating a helper, type, constant or fetcher;
  - check a backend operation's consumers on both sides before removing either side.

  `AGENTS.md` already says "Do not introduce a dependency without a concrete reason". Keep it and point the CI check at it.
- Optionally, adopt Ponytail as a standing rule for new code in the v3.0 rebuilds, as the workplan suggests.

**Acceptance:**
- the CI check is active and fails on new violations of promoted types;
- the `AGENTS.md` rules are committed.

---

## 8. Gates

Run every gate from the repository root, after every batch, for the workspace the batch changed. Test selection follows `SingleAgentPrompt.md` "Validation scope": typecheck and lint always cover the whole package, and only the test selection narrows.

```bash
# CSRM web
pnpm --dir apps/csrm lint          # next typegen, tsc --noEmit, semantic-style check
pnpm --dir apps/csrm api:check     # contract drift
pnpm --dir apps/csrm exec vitest related --run <changed source files>
pnpm --dir apps/csrm build
pnpm --dir apps/csrm exec playwright test e2e/<specs that drive the changed screens>.spec.ts

# LMS web
pnpm --dir apps/lms lint           # tsc --noEmit, semantic-style check
pnpm --dir apps/lms api:check
pnpm --dir apps/lms exec vitest related --run <changed source files>
pnpm --dir apps/lms build
node apps/lms/scripts/verify-theme-builds.mjs   # both themes build (as ci-full.yml's lms-theme-proof job)
pnpm --dir apps/lms exec playwright test e2e/<specs>.spec.ts

# Backend (from apps/backend: the test script's build steps, then the selected files)
cd apps/backend
pnpm run grading:build && node scripts/refuse-maintenance-switches.mjs \
  && tsc --pretty false && tsc -p tests/tsconfig.json --pretty false
node --test --test-concurrency=1 --test-timeout=600000 \
  .tmp/tests-dist/tests/<area>.unit.test.js .tmp/tests-dist/tests/<area>.integration.test.js
# plus authorization-matrix and lms-authorization-matrix when routes, policies, middlewares or grants change,
# and served-operations and contract-catalogue when operations or the specification change
cd "$(git rev-parse --show-toplevel)"
pnpm --dir apps/backend build                                # grading build, then strapi build
pnpm --dir apps/backend strapi ts:generate-types && git diff --exit-code -- apps/backend/types/generated

# Repo-wide, as ci.yml runs them
pnpm turbo run lint typecheck
node --test docker/tests/images.test.mjs docker/showcase/tests/lib.test.mjs infra/demo/tests/demo.test.mjs infra/demo/tests/environment.test.mjs
node --test apps/csrm/scripts/*.test.mjs apps/lms/scripts/*.test.mjs
pnpm --filter @idambox/csrm exec playwright test --config playwright.showcase.config.ts --project logic

# Analysis, at plan boundaries
pnpm exec knip
pnpm exec jscpd <as in section 6>
```

A batch that fails any gate is reverted, and the item is reclassified as live. A rise in coverage percentage after deleting untested code is expected, not a failure signal. A skipped test has not passed. Never run the backend suite and `pnpm verify:csrm-seed` or the Playwright Strapi server at the same time, because they share `apps/backend/dist`.

**At phase end:** the union of the phase's selections, once, against the final commit. Whether the full suites also run once (backend about 4 hours, CSRM E2E about 2, plus LMS E2E) is Q9. The full suites run by hand in `ci-full.yml`.

---

## 9. Definition of done

- All three apps build, typecheck, lint and pass the tests their changes reach (plus the full suites if Q9 says so).
- Every deletion has two recorded signals and a named verification method in `01-CANDIDATES.md`.
- No `schema.json`, component, content type, catalogue grant or specification entry changed without an approved `docs/contract-gaps/` record.
- No endpoint was removed without proof that no consumer exists on any side (web, packages, showcase, midPoint, demo infra).
- No screen was removed without its owner's recorded decision.
- The contract guard tests pass, every app's `api:check` is clean, and the regenerated Strapi types match the schema.
- The local stack bootstraps, and the Showcase logic project passes.
- Knip findings are at zero for the issue types promoted to CI errors.
- Every pruned test names the test that now protects its behaviour.
- The metrics table below is filled in with before and after values.
- No historical `.planning/` record was edited.

---

## 10. Metrics

Recorded in 01-01 and again at the end of the phase.

| Metric | backend | csrm | lms | Final | Delta |
|---|---|---|---|---|---|
| Dependencies (prod / dev) | | | | | |
| Source LOC (TS/TSX, excluding generated) | about 148k | about 270k | about 83k | | |
| Source files | 740 | 721 | 408 | | |
| Screens (`page.tsx`; Strapi admin LMS pages) | | 43 | 67 | | |
| Content types / components | 74 / 2 | | | | |
| Test files (unit / integration or E2E) | 257 / 250 | 380 / 42 | 151 / 58 | | |
| Test count and suite runtime | | | | | |
| Coverage (only if Q7 adopts it) | | | | | |
| `next build` output size | | | | | |
| knip findings by type | | | | | |
| jscpd duplicated lines (source / tests) | | | | | |

The pre-filled counts were taken from main at `a1216562` on 13 Dec 2026. LOC figures are the workplan's. Re-measure them all in 01-01.

---

## 11. Stop and ask

Halt and get a human decision (Dylan for CSRM, Van for LMS and the backend, the operator vanbui for contract gaps) before any of these:

- Changing any `schema.json`, component, content type, the JDL, `specification.json`, `served-operations.json` or a role-function catalogue (the contract-gap record and approval come first).
- Removing a screen, a navigation entry, a catalogue `menuPath`, or a Strapi admin menu link or custom field.
- Deleting a controller action, route, operation or service whose consumer status is unclear on any side.
- Changing anything in a policy, middleware, the authorization path, record scope, SCIM, the development identity bridge or fixed Keycloak ids, beyond deleting an unregistered file.
- Removing a dependency that Strapi, Next or a build step loads by name (5.2).
- Changing seeds or fixtures that the showcase, demo bootstrap or reset, or E2E rely on.
- Changing anything under `docker/`, `infra/` or `.github/` (except 01-08's CI step).
- Deleting anything labelled `RISKY`.
- Removing a test that is the only coverage for authorization, record scope, authentication, AI-advisory, SCIM, data protection or a migration or invariant.
- Making any change that needs a database migration, or that would drop data in the Demo environment.
- Finding that another workstream has started a phase that touches `apps/backend` while this phase runs.

---

## 12. Risks

| Risk | Mitigation |
|---|---|
| Strapi files reported dead because knip has no Strapi plugin | Explicit entries for every convention and string-loaded location (section 6), checked in 01-01 |
| String-wired code (operations, policies, admin menu components, jobs, worker paths) reported dead | Registration-site checks in 5.2. `git grep` of the string is one of the two signals |
| A deleted endpoint breaks a consumer analysis can't see (showcase, midPoint SCIM, demo reset) | Consumer inventory in 5.3. Contract guard tests and every app's `api:check` |
| A screen removed that a notification, email or exam link still opens | The five checks in 5.4, an owner decision for every screen |
| A schema removal drops live data on boot | The contract-gap gate and the research in 5.5 first. Demo reset run in the local stack |
| Deduplication drifts behaviour at module seams | Runs only after the deletions are green, or moves to Phase 4, Architecture (Q5) |
| Pruning removes the only guard for a security invariant | The keep list in 01-06. Each pruned test names its replacement |
| Large batches make a regression hard to trace | One category per commit, a gate after every batch, revert on failure |
| Cleanup collides with active feature work on the shared backend | Start only once both v2.0 milestones are closed and no phase is executing. Revert tag first. One executor on `apps/backend` |
| Parallel web plans race on the working tree or `pnpm-lock.yaml` | Run them one after another, or with worktrees (Q10). Dependency removals in one commit per app |
| Full suites too slow to run often | Targeted validation per batch, full suites once at the end if Q9 says so |

---

## 13. Open questions for /gsd-discuss-phase

Moving the work into its own `platform` workstream settles the earlier questions about the demo workstream's scope, demo requirement ids and demo Phase 6 ordering. These remain:

1. **Requirement ids.** Which prefix should the platform `REQUIREMENTS.md` use for this phase (for example CLEAN-01 to CLEAN-08), and should the milestone's other three phases get theirs now or as each is added?
2. **One phase or two.** About 500k lines across three apps is a lot for one phase. Keep it whole, or split cleanup into Phase 1 (code, screens, dependencies) and Phase 2 (tests, schema, recurrence)? Splitting would move Security review, Hardening and Architecture down one number each.
3. **Schema elements.** Delete in this phase behind an approved contract-gap record (01-07), or identify them here and remove them later in the milestone? This depends on the 5.5 research into Strapi's behaviour on removed attributes and the Demo environment's data.
4. **Screens.** Is the five-check evidence bar in 5.4 enough? Are Dylan and Van the deciders for CSRM and LMS screens? Should the LMS Strapi admin pages from Phase 21's planned retirement be in scope?
5. **Deduplication.** Keep it as 01-05, or move it to Phase 4 (Architecture) of this milestone, which refactors module boundaries anyway? Moving it is now a change inside one workstream, so I suggest moving it.
6. **`packages/*`.** Report only, or also clean dead exports and dependencies in the shared packages? The platform workstream is the natural owner of `packages/*`, so this may be the time to bring them in.
7. **Test pruning rule and coverage.**
   - Use the repo's rule (delete only when a named test covers the same behaviour, gate counts recorded), or also the reference's "coverage within two points"? The second needs a coverage provider (`@vitest/coverage-v8`) and `node --test --experimental-test-coverage`, which the repo doesn't have.
   - Are Parts C2 (Windows-only failures, E2E attestation expiry) and C3 (backend harness speed-up) of the test review prompt in scope? Neither is cleanup. Phase 3 (Hardening) could take them.
8. **Tools.** Add knip and jscpd as root devDependencies, or run them with `pnpm dlx`? Install Ponytail for the second-opinion pass and as a standing rule for v3.0?
9. **Full suites.** Run the full backend suite (about 4 hours) and the full CSRM and LMS E2E suites once at phase end, as an exception to "Validation scope", or rely on the targeted union?
10. **Parallel web plans.** `config.json` has `use_worktrees: false`. Run 01-02 and 01-03 one after another, or turn on worktrees for this phase?
11. **Knip in CI.** A step in the 15-minute `ci.yml` job, or a separate job?

---

## Appendix A: What changed from the reference brief

| Reference | This brief | Why |
|---|---|---|
| A milestone of six phases | Phase 1 of the `platform` workstream's v1.0 Codebase health, with eight plans in six waves and decision checkpoints | VD's choice, as the workplan proposed. The milestone's other phases are security review, hardening and architecture |
| `apps/web` and `apps/api` | `apps/csrm` (App Router at `app/`), `apps/lms` (`src/app/`), `apps/backend` (Strapi 5.51) | Real layout |
| `pnpm --filter web …`, `next lint`, `pnpm --filter api test` | `pnpm --dir apps/<app> …`. The apps' `lint` scripts are `tsc` plus the semantic-style check (no `next lint`). Backend tests are compiled `node:test` with targeted selection | The real scripts and `SingleAgentPrompt.md` "Validation scope" |
| Strapi schemas out of scope | In scope behind the contract-gap gate (5.5, 01-07) | VD's scope ("schema elements") and the workplan's rule |
| Screens not mentioned | Screen inventory and a five-check evidence bar (5.4) | VD's scope |
| Plugin glob `src/plugins/**` | No local plugins. Added root `src/policies`, programmatic admin routes, the admin customisation, the worker, CLIs from `dist/`, and test entries | What this backend actually loads |
| No string-wired contracts | Operations, `specification.json`, `served-operations.json`, role-function catalogues, `menuPath`, and their guard tests | IdamBox's authorization model |
| `depcheck`, `madge`, an unnamed copy-paste detector | knip and jscpd (named in the workplan). madge optional, depcheck dropped | knip covers dependencies |
| `.planning/cleanup/CANDIDATES.md` | `.planning/workstreams/platform/phases/01-codebase-cleanup/01-CANDIDATES.md` | The root of `.planning/` holds only shared files |
| Grep summaries for `deviation`, `stub` | Narrower terms, with counts | GSD's summary template has a Deviations section, so 829 files match |
| Coverage within two points | Named-replacement rule first. Coverage only if adopted (Q7) | The repo's rule and its lack of coverage tooling |
| "Run when the tree is quiet" | Tied to both v2.0 closes, the shared-backend rule (one executor on `apps/backend`) and the test review prompt's Part A | `.planning/PROJECT.md` and the workplan |
| Generic stop-and-ask | Adds catalogue, `menuPath`, admin custom fields, seeds used by showcase and demo, `docker/` and `infra/`, fixed Keycloak ids, AGENTS.md non-negotiables | Project invariants |

## Appendix B: Sources read

- `vanbui/idambox` main at `a1216562`:
  - `AGENTS.md`, `.planning/PROJECT.md`, `.planning/config.json`, `SingleAgentPrompt.md`;
  - `.planning/workstreams/demo/{ROADMAP,STATE,REQUIREMENTS,PROJECT}.md` and `iam/ROADMAP.md`, and the two workstream briefs (`DEMO-ENVIRONMENT-BRIEF.md`, `IDENTITY-PROVISIONING-BRIEF.md`), for how a workstream and its milestone start;
  - the csrm and lms `STATE.md`, csrm Phase 22's directory;
  - the three apps' `package.json`, the Next and Vitest configs, `apps/backend/config/*`, `src/index.ts`, `src/admin/app.tsx`, `tests/tsconfig.json`;
  - `docs/agents/test-suite-review-prompt.md`, `docs/contract-gaps/lms-phase-21-admin-operations.md`;
  - `.github/workflows/ci.yml` and `ci-full.yml`.
- "IdamBox workplan: next phase" (revision 19): Work item #3, the Sequence and milestones table (the `platform` workstream's v1.0 Codebase health), the Tool and skill verdicts, Where things stand.
- `Cleanup.md` (12 Dec 2026), the reference brief.
