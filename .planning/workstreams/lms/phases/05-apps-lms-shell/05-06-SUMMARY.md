---
phase: 05-apps-lms-shell
plan: "06"
status: in-progress
tasks_completed: 3
---

# 05-06 execution summary

## Task 1 (executor)

Implemented only the Task 1 source/test paths. Acceptance remains pending with the orchestrator; Tasks 2 and 3 were not started.

- Added strict effective-access response validation aligned to the shared specification, including limits, unique operation keys and rejection of extra fields. The server-only service uses the typed LMS client with `application=lms`, private/no-store transport and request-local memoization. Expiry, authenticated refusal, rate limiting, malformed responses and service failures stay distinct; upstream bodies never enter presentation props.
- Added the exact local Dashboard / My Classes / Profile registry and inactive future capability seams. Common classes access does not depend on Student membership; future Student eligibility requires both its capability/operation and confirmed membership. Neither names nor arbitrary menuPath strings supply routes or grants.
- Added the protected Server Component layout and first `/profile` identity route. Session/access resolve before the layout includes any private children. Profile separately requires its Function/operation. Refusal offers the granted dashboard recovery where applicable and sign-out; access failure offers retry/sign-out. Membership unavailability preserves verified common navigation and has its own exact retry copy. Identity contains only supplied session name/email and access display name, with the ownership note.
- Added the responsive shell, three static loading rows, error/recovery states, semantic shell classes, skip link, current navigation, modal Sheet, account dropdown, separator and sign-out pending/failure controls using the installed `radix-ui` package. Drawer behavior includes close-button initial focus, focus trapping, inert background, Escape/overlay/link dismissal, heading focus and desktop transition cleanup. Account and drawer state cannot overlap. Existing page-title/button and theme rules are unchanged.
- The lockups use text. The UI-SPEC explicitly allows a text fallback when the local mark is missing; `apps/lms/public` does not exist. No asset copy or additional source path was needed.
- Added access/navigation unit tests and the `navigation` browser slice. The browser slice owns an explicitly enabled, loopback-only API fixture inside the allowed spec file, since browser request interception cannot intercept private server requests. It covers capability allowlisting, membership variants, separate users, refusal without private body, retry, drawer/account keyboard behavior and narrow reflow. These browser tests were authored and have **not** been run.

### Commands and outcomes

The precondition was run exactly once, before the first edit. No manifest or approval record was edited or regenerated.

| Command | Outcome |
| --- | --- |
| `node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-06` | Exit 0: 2 records, 15 progress observations, next plan 05-06/task 1; digest agreement and observed tree verified. Not rerun after edits. |
| `node --version` | v24.20.0. |
| `pnpm --version` | 11.24.0. |
| `mkdir -p apps/lms/.tmp/phase5-05-06 apps/lms/src/features/access` and inline Node `lstatSync` / `realpathSync` containment check | Passed; temporary directory and its repository parents are not symlinks. |
| `pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts` (first red) | Exit 1, expected: route registry did not exist. |
| Same targeted command (first green) | Exit 0: 1/1 test. |
| Same targeted command (second red) | Exit 1, expected: access service did not exist. |
| Same targeted command (second green) | Exit 0: 20/20 tests. |
| `pnpm --dir apps/lms typecheck` | Exit 0. |
| `pnpm --dir apps/lms lint` (three runs, including after final changes) | All exit 0; TypeScript passed and 562 files scanned with zero semantic-style violations. |
| `pnpm --dir apps/lms test` | Exit 0: 72/72 tests across 8 files, six-worker configured maximum. |
| `git diff --check` (three inspections) | Exit 0; no whitespace errors. |
| `git status --short` / `git status --short --untracked-files=all`, `git diff -- apps/lms/src/app/globals.css`, `git ls-files apps/lms/.tmp apps/lms/tsconfig.tsbuildinfo` | Read-only scope inspections: only allowed source/test files changed; temporary/typecheck artifacts are untracked ignored outputs. |
| `cat`, `sed -n`, `rg -n`, `rg --files`, inline Node read-only JSON inspections | Read AGENTS.md, plan/preconditions/verification, UI-SPEC, context, prior summaries, existing LMS auth/API/UI/styles/tests/config, shared client/auth code, domain context and testing guidance. Inspected the effective-access/membership specification and existing catalogue keys. The `rg --files apps/lms/public` probe reported that the directory does not exist; no asset path was created. |

Each pnpm check above was invoked with this environment/idle-sleep wrapper from the repository root:

```sh
TMPDIR="$PWD/apps/lms/.tmp/phase5-05-06" TMP="$PWD/apps/lms/.tmp/phase5-05-06" TEMP="$PWD/apps/lms/.tmp/phase5-05-06" pnpm_config_verify_deps_before_run=false caffeinate -i pnpm --dir apps/lms <command above>
```

No build, server, browser, database, container, installation, staging, commit or branch/history operation was run. Tracked enablement flags remain false. No shared package/backend/CSRM/configuration, approval or manifest change was made.

### Pending orchestrator commands

The orchestrator must record the in-scope drift before using the contract verifier again. Task acceptance and all browser/visual claims remain pending. The new isolated navigation slice requires these explicit runner settings (the existing Playwright configuration creates its attested development runtime):

```sh
LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep navigation
```

Run it for both build-time themes using isolated build outputs and the existing orchestrator-owned runner; port 3902 must be free. Without those explicit fixture settings the navigation slice is skipped, which is not passing evidence. Verify real scoped transport separately as required by the plan.

The plan's standing gates remain orchestrator-owned and pending for this change:

```sh
pnpm --dir apps/backend test
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm test --maxWorkers=6
pnpm --dir apps/csrm test:e2e
pnpm --dir apps/csrm api:check
pnpm --dir packages/web-auth typecheck
pnpm --dir packages/web-auth test
pnpm --dir packages/web-auth lint
pnpm --dir packages/strapi-client typecheck
pnpm --dir packages/strapi-client test
pnpm --dir packages/strapi-client lint
pnpm --dir packages/design-tokens test
pnpm --dir packages/design-tokens lint
pnpm --dir packages/design-tokens test:themes
pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms test --maxWorkers=6
pnpm --dir apps/lms api:check
pnpm --dir apps/lms build
IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build
pnpm --dir apps/lms test:e2e
```

Also pending: stale-schema negative control in disposable local copies; actual both-theme typography/geometry/contrast, 200% zoom, reduced-motion and forced-colours proof; and remaining plan journeys as Tasks 2 and 3 introduce their screens. No shared backend/specification change was made here, so the conditional performance gate is not newly triggered by Task 1. Prior-plan passes are not claimed for this change.

## Orchestrator review and proof for Task 1

Review: the diff stays inside the Task 1 files. The protected layout resolves the session and `GET /v1/me/access?application=lms` server-side before it renders any children: an expired session redirects to sign-in, and a refused or failed check renders only the recovery panel. Navigation comes from the allow-listed registry (Dashboard, My Classes, Profile). A destination needs both its exact `menuPath` and its operation key, and both match `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json`. Unknown keys never become links. Membership affects only Student-only eligibility, so a Tutor without enrolment keeps My Classes. The code has no raw fetch and no hard-coded colour.

The live slice found three defects, which the orchestrator fixed in Task 1 files:

1. `mobile-navigation.tsx`: `focusHeading` used `querySelector('main h1, main')`. A selector list matches in document order, so it always picked `<main>`, and choosing the current page in the drawer never focused the heading. It now looks for `main h1` first, then `main`.
2. `mobile-navigation.tsx`: the same problem existed on the switch to desktop. `'.lms-sidebar [aria-current="page"], .lms-sidebar a'` picked the brand link. It now looks for the current link first, then the first navigation link.
3. `e2e/shell.spec.ts`: while the drawer is open, the background is inert and leaves the accessibility tree, so the role locator for the Menu trigger cannot find it. The test now reads `aria-expanded` through the `.lms-mobile-menu` class.

| Command | Outcome |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts` | PASS: 20/20 |
| `pnpm --dir apps/lms typecheck`, `lint` | PASS |
| `pnpm --dir apps/lms test --maxWorkers=6` | PASS: 72/72 (8 files) |
| `LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep navigation` | PASS (EdBright): 21 passed, 1 skipped (the drawer test at desktop width); `--repeat-each=2`: 42/42 |
| Same, with `IDAMBOX_LMS_THEME=bproton` | PASS (BProton): 21 passed, 1 skipped |

The standing gate runs once 05-06 is complete.

## Task 2 (executor)

Implemented Task 2 only. Task 1's existing sections and summary frontmatter are unchanged. Task 3 has not started; acceptance and live verification remain orchestrator-owned.

- Created the reusable server-only classes schema/service and service tests before wiring Dashboard. The typed client requests only scoped server pages (defaults 1/25, maximum page size 100); Dashboard requests page 1 with page size six. Results retain API order and supplied metadata, use safe title/optional-field fallbacks, and contain no roster, module payload, meeting URL or internal identifier field. Validated documentIds appear only in the intended class destination. Missing identifiers produce plain summaries. Non-shell nested payloads are discarded rather than passed to views. Pagination and stale-page handling are available for Task 3 without implementing its routes.
- Added Dashboard with validated effective-access greeting, independently permitted Profile/classes destinations, up to six class summaries, and distinct empty/refused/error/rate-limit states. It uses the common class grant regardless of Student membership. No contract field establishes Tutor assignment, so empty copy stays neutral; no role is inferred from identity, capabilities or the class union. No partial-page totals, metrics, recency inference or feeds are rendered.
- Preserved Profile's Task 1 access check and supplied identity/ownership section, then added the read-only learner definition list. Only Phone, Gender, Date of birth, Address, School, School year, Campus name and ordinary Points are mapped into presentation data. Gender/year labels are mapped explicitly and calendar birth dates use en-AU formatting with UTC calendar preservation. Guardian data, identifiers and enrolment source never enter the presentation result. Optional null learner fields use the UI contract's Not provided semantics; a null data envelope remains malformed. HTTP 404 from the self-profile operation is the backend's documented missing-profile outcome, separate from HTTP 403, malformed success and service failure. Identity remains visible for safe learner-section failures.
- Added shared safe result handling for expiry, refusal, not-found, rate limiting, malformed data, service and network failures. Retry-After accepts safe delay seconds or a valid canonical HTTP date, formats SSR time with an explicit UTC suffix, then uses the viewer zone when available. Expired content requests redirect to the existing session-ended sign-in destination before private page content is rendered. No response bodies, credentials, exception strings or stack traces enter presentation errors or logs.
- Added semantic Card, Alert and static Skeleton primitives, bounded Suspense placeholders (Dashboard heading/two cards; Profile two definition-list groups), polite pending status and region-only aria-busy. Layout uses the existing theme aliases and permitted spacing/breakpoints. Cards are neutral, text wraps, and neither new CSS nor a dependency was needed. Section refusals retain the page's single h1 and reuse Task 1's sign-out control; whole-page refusals reuse its access recovery.
- Section retry uses server actions that recheck Task 1 access before rereading the failed feature. The returned section replaces only its recovery region; there is no full-page refresh or automatic request loop. Rate-limit time passing only enables the manual action. Tests cover manual recovery and retry transport failure in addition to bounded reads, schema failures, absence/refusal distinctions, redaction, independent identities, request-local deduplication, grant checks and expiry.

### Commands and outcomes

The precondition ran exactly once, before any edit. Neither the manifest nor approval records were changed or regenerated.

| Command | Outcome |
| --- | --- |
| `node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-06` | Exit 0: 2 records, 16 progress observations, next plan 05-06/task 2; digest agreement and observed working tree verified. Not rerun after edits. |
| `node --version` | v24.20.0. |
| `pnpm --version` | 11.24.0. |
| Inline Node `lstatSync` / `realpathSync` containment inspection | Exit 0: existing `apps/lms/.tmp/phase5-05-06` and repository parents have no symlinks and resolve within the repository. No new temporary directory was required. |
| `pnpm --dir apps/lms exec vitest run src/features/profile/profile-service.test.ts src/features/shell/result.test.ts src/features/classes/classes-service.test.ts` | Two runs, both exit 0: initially 58/58; subsequently 67/67 after expanding optional-null, Dashboard-consumer, HTTP-date and manual-recovery coverage. Final full-suite run includes these tests. |
| `pnpm --dir apps/lms typecheck` | Exit 0. Subsequent lint runs also passed TypeScript after later edits. |
| `pnpm --dir apps/lms lint` | Two runs, both exit 0: TypeScript passed; 575 files scanned, zero semantic-style violations. |
| `pnpm --dir apps/lms test` | Two runs, both exit 0: initially 131/131; final 139/139 across 11 files. Configured maximum six workers. |
| `git diff --check` | Read-only whitespace inspections passed before the summary append and in the final scope check. |
| `git status --short`, `git status --short --untracked-files=all`, `git diff --stat`, `git diff -- apps/lms/src/app/(protected)/profile/page.tsx` (quoted path) | Read-only inspections confirmed only the 17 authorized Task 2 source/test paths, plus this explicitly requested summary append, were changed. |
| `cat`, `sed -n`, `rg --files`, `rg -n`, inline Node read-only specification/schema inspections | Exit 0: read repository instructions, Task 2 action/preconditions/threat model/execution and verification contracts, UI-SPEC/context, Task 1 summary/review, access/shell/protected routes, typed client/auth, existing test/tooling and semantic token mappings. Checked own-profile backend absence behavior against the supplied operation. |
| Inline `python3` optional-field normalization edit; source edits through patch application | Completed within the authorized source files. The Python edit changed only optional learner schema fields to accept UI-specified null missing values. |

All pnpm checks used the following environment and idle-sleep wrapper from the repository root:

```sh
TMPDIR="$PWD/apps/lms/.tmp/phase5-05-06" TMP="$PWD/apps/lms/.tmp/phase5-05-06" TEMP="$PWD/apps/lms/.tmp/phase5-05-06" pnpm_config_verify_deps_before_run=false caffeinate -i pnpm --dir apps/lms <command above>
```

No build, development/production server, browser, container, database, installation, staging, commit, stash, push or branch change was run. The unit tests use existing in-process test tooling and stubbed transport. No shared package/backend/CSRM/configuration, Task 1 shell/access source, E2E file, token, manifest, approval record or operational enablement flag was edited.

### Pending orchestrator commands

Record Task 2's authorized drift through the orchestrator process before rerunning the contract verifier. The executor did not modify progress/approval records. Task 3 remains pending and will extend the same classes service and the shell browser journeys.

The complete plan standing gate remains pending for final 05-06 acceptance:

```sh
pnpm --dir apps/backend test
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm test --maxWorkers=6
pnpm --dir apps/csrm test:e2e
pnpm --dir apps/csrm api:check
pnpm --dir packages/web-auth typecheck
pnpm --dir packages/web-auth test
pnpm --dir packages/web-auth lint
pnpm --dir packages/strapi-client typecheck
pnpm --dir packages/strapi-client test
pnpm --dir packages/strapi-client lint
pnpm --dir packages/design-tokens test
pnpm --dir packages/design-tokens lint
pnpm --dir packages/design-tokens test:themes
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms test --maxWorkers=6
pnpm --dir apps/lms api:check
pnpm --dir apps/lms build
IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build
pnpm --dir apps/lms test:e2e
```

The plan's focused shell command is `pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts`; Task 1's navigation-only fixture invocation and its prerequisites remain documented above. Dashboard/profile browser assertions and real scoped transport verification are pending orchestrator integration with the progressively expanded shell journeys, rather than claimed by the existing navigation fixture.

Both actual theme builds/rendering, all seven contrast pairs, keyboard/focus, mobile/desktop and 320px reflow, 200% zoom, reduced motion, forced colours, bounded loading/empty/populated/partial/refusal/error/rate-limit states, independent sessions, inactive/app-disabled/cross-application admission, refresh/sign-out and foreign record scope remain orchestrator proofs. Run the stale-schema negative control in disposable repository-local copies, then restore and prove api:check passes. No backend/specification change was made here; the conditional CSRM performance command is not newly triggered. No prior pass is claimed as acceptance for Task 2.

## Orchestrator review and proof for Task 2

Review: the diff stays inside the Task 2 files. The class and profile schemas match `LmsClassSafe`, `LmsLearnerProfileSafe` and their nested schemas in `docs/references/specification.json` field for field, including the documentId pattern and the gender and school-level enums. The specification forbids extra properties, so strict parsing is correct. Rosters, modules and cover images are discarded at parse time. Guardian fields, `documentId` and `enrolmentSource` are parsed but never mapped into the page model. The dashboard asks the shared classes service for page 1 with a page size of six, in API order. A missing learner profile (404 on the self-only operation) is its own `absent` state, separate from refusal and failure. The section retry server actions re-check session and access before they return anything. The code has no raw fetch and no logging.

| Command | Outcome |
| --- | --- |
| `pnpm --dir apps/lms typecheck`, `lint` | PASS |
| `pnpm --dir apps/lms test --maxWorkers=6` | PASS: 139/139 (11 files) |
| Task 1 navigation slice (`e2e/shell.spec.ts --grep navigation`, isolated fixture) | PASS: 21 passed, 1 skipped; no regression |

Live dashboard and profile journeys in both themes are covered by Task 3's `e2e/shell.spec.ts` expansion and the plan's standing gate.

## Task 3 (executor)

Implemented Task 3 only, extending the committed Task 2 classes schema/service. Existing sections and frontmatter are unchanged. Acceptance and live verification remain orchestrator-owned.

- Added `/classes` and `/classes/[classId]` Server Component routes and the generic class not-found view. Pages use typed feature services. Route admission rechecks effective access and operation grants; Student membership does not remove common classes access. Detail requires its operation grant, and modules require their own operation grant. Expired content requests redirect to the existing session-ended destination.
- Extended the existing private/no-store typed transport with request-local detail/module deduplication, specification-aligned documentId/module schemas, validated page/pageSize defaults 1/25 and maximum page size 100, and the documented optional module classId filter. Route parsing rejects repeated, fractional, unsafe and out-of-range page values. Unrelated URL parameters are discarded rather than forwarded as filters. Each detail request validates the authorized class before requesting modules; a mismatched returned documentId fails closed. API ordering is preserved.
- Added neutral semantic class cards, breadcrumb and wrapping server pagination. Cards have one class link and supplied subject/level, period and schedule, with exact missing-value/title copy. Successful no-classes, stale page, refused, malformed, service failure and rate limiting remain distinct. Four bounded list skeleton cards and three detail module skeleton rows reuse the existing static primitives and announcements.
- Detail presents escaped description text with paragraph breaks and a linear, noninteractive module summary list. Only titles/descriptions/type/supplied dates enter module presentation. Rosters, nested materials/recordings/homework/tests, guardian fields and internal identifier properties are excluded. Independent module failures preserve the authorized class header and have manual section recovery. Retry rechecks access and class authorization before reading the scoped module page.
- Meeting destinations require an explicitly supplied absolute HTTPS URL with an authority and no credentials, whitespace or backslashes. Invalid URLs render the exact unavailable copy. Valid links use the external icon, new-tab help, `target="_blank"` and `rel="noopener noreferrer"`. Tests caught and prompted rejection of malformed authorities that the URL parser would otherwise normalize.
- Extended the existing gated loopback fixture with scoped list/detail/module/profile responses and journeys for foreign/malformed class URLs, Tutor access without Student enrolment, the Tutor/Student union, no enrolment, long names/schedules, pagination/stale pages, unsafe meetings, subordinate failure/retry, 403/404/429/service errors and independent users. Added Dashboard zero/one/many and section-failure assertions and Profile absent/refused/failed/retry assertions. Existing desktop/mobile projects exercise these journeys; the long-text test additionally covers 320px. Moved the fixture lifecycle to file scope so both describes share the same exclusive listener. Its gating environment, loopback restrictions, port validation and collision failure are preserved. A read-only comparison confirmed every existing navigation test body is byte-for-byte unchanged. These journeys were authored, not executed.
- Used existing dependencies and semantic classes/utilities only. No additional source file, configuration, shared contract, backend or theme edit was necessary.

### Commands and outcomes

The precondition ran exactly once, before any edit. No manifest or approval record was edited or regenerated.

| Command | Outcome |
| --- | --- |
| `node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-06` | Exit 0: 2 records, 17 progress observations, next plan 05-06/task 3; digest agreement and observed working tree verified. Not rerun after edits. |
| `node --version` | v24.20.0. |
| `pnpm --version` | 11.24.0. |
| Inline Python containment inspection of the existing temporary directory and repository parents | Passed: existing `apps/lms/.tmp/phase5-05-06` is contained in the repository and its inspected parents are not symlinks. |
| `pnpm --dir apps/lms exec vitest run src/features/classes/classes-service.test.ts` | First run exit 1: 62 passed, two URL authority rejection tests failed. After tightening the parser, second run exit 0: 73/73. Later route-admission tests are included in the final full suite. |
| `pnpm --dir apps/lms typecheck` | First run exit 2: the test fetch stub lacked its Request argument type. After correcting the stub, second run exit 0. Final lint also passed TypeScript after later test changes. |
| `pnpm --dir apps/lms lint` | Two runs, both exit 0: TypeScript passed, 583 files scanned, zero semantic-style violations. |
| `pnpm --dir apps/lms test` | First run exit 1: 191 passed, two new admission tests used a spy on a same-module binding that did not intercept the call. Corrected those tests to stub the existing typed client with an in-process transport. Final run exit 0: 193/193 across 11 files, including 76 classes-service tests; configured maximum six workers. |
| Inline Node read-only navigation comparison using `git show HEAD:apps/lms/e2e/shell.spec.ts` | Exit 0: every original navigation test body is unchanged. |
| Inline Node TypeScript source parse of `apps/lms/e2e/shell.spec.ts` | Exit 0: no syntax diagnostics; did not execute or import the fixture. This is syntax evidence only, not browser verification. |
| `git diff --check` | Both read-only inspections passed. |
| `git status --short`, `git status --short --untracked-files=all`, `git diff --stat`, `git diff -- apps/lms/e2e/shell.spec.ts` | Read-only scope/diff inspections; only the 12 authorized Task 3 source/test files, plus this requested summary append, are changed. |
| `cat`, `sed -n`, `rg --files`, `rg -n`, inline Node read-only specification/schema inspections | Read repository instructions, Task 3 execution/action/threat/verification contracts, UI-SPEC/context, both prior executor summaries and orchestrator reviews, existing access/classes/dashboard/profile/shell/components/protected routes, typed transport, fixed actor registry and test configuration. Checked class list/detail and module operation parameters and response schemas. |
| Inline Python source edits, `cat >` / `cat >>` source writes and `mkdir -p` for the authorized class route directories | Completed within the authorized Task 3 paths. This summary is the separately requested append. |

All pnpm checks used this environment and idle-sleep wrapper from the repository root:

```sh
TMPDIR="$PWD/apps/lms/.tmp/phase5-05-06" TMP="$PWD/apps/lms/.tmp/phase5-05-06" TEMP="$PWD/apps/lms/.tmp/phase5-05-06" pnpm_config_verify_deps_before_run=false caffeinate -i pnpm --dir apps/lms <command above>
```

No build, development/production server, browser, container, database, installation, staging, commit, stash, push or branch change was run. Tracked operational flags, manifest and approval records are unchanged. No Task 1/2 source path outside the Task 3 list was edited.

### Pending orchestrator commands

Record the authorized Task 3 drift through the orchestrator process before using the contract verifier again. The executor did not update progress/approval records. Run the full shell journeys with the existing isolated runner; port 3902 must be free. The fixture is deliberately skipped without both explicit gating variables, and a skip is not passing evidence:

```sh
LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts
```

Use isolated theme build outputs and the existing orchestrator-owned runtime/attestation procedure. The unchanged navigation slice can additionally be selected with `--grep navigation`. Prove real backend scope separately; the loopback fixture proves frontend behavior against controlled scoped responses.

The complete plan standing gate is still pending for acceptance of 05-06:

```sh
pnpm --dir apps/backend test
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm test --maxWorkers=6
pnpm --dir apps/csrm test:e2e
pnpm --dir apps/csrm api:check
pnpm --dir packages/web-auth typecheck
pnpm --dir packages/web-auth test
pnpm --dir packages/web-auth lint
pnpm --dir packages/strapi-client typecheck
pnpm --dir packages/strapi-client test
pnpm --dir packages/strapi-client lint
pnpm --dir packages/design-tokens test
pnpm --dir packages/design-tokens lint
pnpm --dir packages/design-tokens test:themes
pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts
pnpm --dir apps/lms exec vitest run src/features/classes/classes-service.test.ts
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms test --maxWorkers=6
pnpm --dir apps/lms api:check
pnpm --dir apps/lms build
IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build
pnpm --dir apps/lms test:e2e
```

Also pending: actual both-theme layout/typography/control/contrast and root-theme checks; 200% zoom, reduced motion, forced colours and keyboard/focus evidence; bounded loading and all state rendering; independent sessions, real foreign-record scope, inactive/app-disabled/cross-application admission and refresh/sign-out; invalid-theme and post-build environment checks; and the disposable stale-schema negative control followed by a restored passing api:check. No shared backend/specification change was made, so the conditional CSRM performance command is not newly triggered. No earlier pass is claimed as acceptance of Task 3.

## Orchestrator review and proof for Task 3

Review: the diff stays inside the Task 3 files. The list and detail pages call the Task 2 classes service, extended for detail and modules. There is no second transport. The operation keys `GET:/api/v1/lms/classes/{classId}` and `GET:/api/v1/lms/modules` match the LMS catalogue and the backend scope descriptors. The module filter uses the documented `classId` parameter with bounded `page`/`pageSize`. A malformed class identifier returns not-found without making a request. A detail response whose `documentId` differs from the requested class is refused as malformed. The meeting link is shown only for an absolute HTTPS URL with no credentials, and opens with `target="_blank"` and `rel="noopener noreferrer"` and the "Opens in a new tab" help. Descriptions render as escaped text with their paragraph breaks preserved. Nested module content is discarded at parse time. The retry server actions re-check session and access. The code has no raw fetch, no unsafe HTML and no hard-coded colour.

One defect fixed by the orchestrator: the Join class link used `rounded-md`, but UI-SPEC gives buttons `--radius-full`. It now uses `rounded-full`.

| Command | Outcome |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/classes/classes-service.test.ts` | PASS: 76/76 |
| `pnpm --dir apps/lms typecheck`, `lint` | PASS |
| `pnpm --dir apps/lms test --maxWorkers=6` | PASS: 193/193 (11 files) |
| `LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --repeat-each=2` | PASS (EdBright): 126/126 |
| Same, once, with `IDAMBOX_LMS_THEME=bproton` | PASS (BProton): 63/63 |

The journeys cover navigation, the Tutor/Student union, no enrolment, membership unavailability, dashboard zero/one/many, profile absent/refused/failed, class list pagination and stale pages, foreign class URLs and modules for two independent users, malformed identifiers, long names and schedules at desktop and narrow mobile widths, unsafe meeting links, partial module failure with independent retry, and 403/404/429, at desktop and mobile widths.

## Standing gate

Standing gate (D-21) at `5f724a51`, plus the LMS checks this plan requires. The performance spec is not required, because 05-06 changes neither shared backend code nor the specification.

| Command | Outcome |
| --- | --- |
| `packages/web-auth` typecheck, test, lint; `packages/strapi-client` typecheck, test; `packages/design-tokens` test | PASS |
| `pnpm --dir packages/design-tokens test:themes` | PASS: 4/4 |
| `pnpm --dir apps/csrm typecheck` | PASS |
| `pnpm --dir apps/csrm test` | PASS: 7454/7454 (266 files) |
| `pnpm --dir apps/csrm api:check` | PASS |
| `pnpm --dir apps/backend test` | **FAIL: 5103 tests, 5057 pass, 1 fail.** `iam-write-discipline.unit.test.ts` "production src writes IdamBox users only through the Document Service" took 60322 ms against its 60-second budget. The inventory itself found no violation; only the time assertion failed. Rerun alone: 61935 ms, failed again. No backend file has changed since 05-04. On this host the same test took 58673 ms (05-03), 59064 ms (05-04) and 59790 ms (05-05). The check builds a full type-checked TypeScript program over `apps/backend/src`. |
| `pnpm --dir apps/csrm test:e2e` | 286 passed, 9 failed, 40 skipped: exactly the 9 allow-listed failures |
| `pnpm --dir apps/lms typecheck`, `lint`, `api:check` | PASS |
| `pnpm --dir apps/lms test --maxWorkers=6` | PASS: 193/193 (11 files) |
| `pnpm --dir apps/lms build`; `IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build` | PASS |
| `pnpm --dir apps/lms test:e2e` | PASS: 2 passed, 156 skipped (fixture-gated and runner-gated cells; the shell fixture run is recorded under Task 3) |

**05-06 is BLOCKED on the backend gate.** The budget is not relaxed and the guard is not changed here. `apps/backend/scripts/idambox-user-write-guard.ts` and its test are outside every approved 05-06 path, so either fix needs an operator decision and, for a code change, an approved amendment.

**Update 2026-11-11:** amendment 7 (approved) makes the guard faster with identical findings. The inventory now takes 36553 ms against the unchanged 60-second budget; see 05-07-SUMMARY.md, Task 1 part A. By operator ruling, the backend rerun that closes 05-06 is part of the full standing gate after 05-07.

**Closed 2026-11-11 by operator ruling:** the full standing gate after 05-07 reran `pnpm --dir apps/backend test`: PASS, exit 0, 0 failures (4 h 34 min on the Windows host accepted for P5-21). That run closes this plan's failed backend command. See 05-07-SUMMARY.md, "Full standing gate after 05-07", and `05-EVIDENCE.md`.
